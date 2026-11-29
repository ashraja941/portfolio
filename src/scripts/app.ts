import { isMac, copyText, setMode, spinner, CHECK_SVG } from './data';
import { installKeymap } from './keymap';
import { initDesktop, trackFocus, activate, hasDesktop, workspaces } from './wm';
import { initShell, focusShell } from './shell';
import { initFinder } from './finder';
import { syncThemeLabels } from './theme';

installKeymap();

// Highlight the pane that owns focus (keyboard, click or Tab).
document.addEventListener('focusin', (e) => trackFocus(e.target));

/*
 * One selection, shared by keyboard and mouse. A key press hides the cursor and mutes hover
 * styles (html.kb-nav) so a tile under a parked mouse doesn't look selected next to the
 * focused one. Moving the mouse brings it back, and pointing at a project tile focuses it,
 * so the two never disagree.
 */
const root = document.documentElement;
document.addEventListener(
  'keydown',
  (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    root.classList.add('kb-nav');
  },
  true,
);
document.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse') return;
    // Ignore the synthetic zero-distance moves some browsers send after scrolling.
    if (root.classList.contains('kb-nav')) {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) < 3) return;
      root.classList.remove('kb-nav');
    }
    const tile = (e.target as Element).closest?.<HTMLElement>('[data-tile]');
    const active = document.activeElement;
    if (!tile || tile === active || active?.matches('input, textarea, [contenteditable]')) return;
    tile.focus({ preventScroll: true });
  },
  { passive: true },
);

// In window-manager mode, in-page workspace links switch workspace instead of scrolling.
// Capture phase so this runs before the view-transition router sees the click.
document.addEventListener(
  'click',
  (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (!a || !hasDesktop()) return;
    const u = new URL(a.href, location.href);
    if (u.pathname !== location.pathname || !u.hash) return;
    const id = decodeURIComponent(u.hash.slice(1));
    if (!workspaces().some((w) => w.id === id)) return;
    e.preventDefault();
    activate(id);
  },
  true,
);

/*
 * Page loads: if one takes longer than 120ms (not prefetched), the mode pill shows a braille
 * spinner until the new page swaps in. Prefetched pages never flash it.
 */
let navTimer = 0;
let stopSpin: (() => void) | undefined;
const endNavSpinner = () => {
  window.clearTimeout(navTimer);
  stopSpin?.();
  stopSpin = undefined;
};
document.addEventListener('astro:before-preparation', () => {
  endNavSpinner();
  navTimer = window.setTimeout(() => {
    const pill = document.querySelector<HTMLElement>('.sb-mode[data-mode]');
    if (pill) stopSpin = spinner(pill, 'LOADING');
  }, 120);
});
document.addEventListener('astro:before-swap', endNavSpinner);
document.addEventListener('astro:after-swap', endNavSpinner);

let pageAbort: AbortController | null = null;
let clockTimer = 0;

function initPage() {
  pageAbort?.abort();
  pageAbort = new AbortController();
  const { signal } = pageAbort;

  initDesktop(signal);
  initShell(signal);
  initFinder(signal);
  syncThemeLabels();
  setMode('NORMAL');

  if (isMac) document.querySelectorAll('[data-mod]').forEach((el) => (el.textContent = '⌘'));

  // Status-bar clock; the colon blinks like tmux.
  const fmt = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit' });
  const tick = () => {
    const now = new Date();
    const parts = fmt.formatToParts(now);
    document.querySelectorAll<HTMLTimeElement>('[data-clock]').forEach((el) => {
      el.replaceChildren(
        ...parts.map((p) => {
          if (p.type !== 'literal' || p.value.trim() !== ':') return document.createTextNode(p.value);
          const colon = document.createElement('span');
          colon.className = 'clock-colon';
          colon.textContent = p.value;
          return colon;
        }),
      );
      el.dateTime = now.toISOString();
    });
  };
  tick();
  window.clearInterval(clockTimer);
  clockTimer = window.setInterval(tick, 30_000);

  // Click-to-copy email (falls back to the mailto: link if the clipboard is unavailable).
  document.querySelectorAll<HTMLAnchorElement>('[data-copy-email]').forEach((a) => {
    a.addEventListener(
      'click',
      async (e) => {
        e.preventDefault();
        const ok = await copyText(a.textContent?.trim() ?? '');
        if (!ok) return void (location.href = a.href);
        const hint = a.parentElement?.querySelector<HTMLElement>('[data-copy-hint]');
        if (hint) {
          hint.innerHTML = `copied ${CHECK_SVG}`;
          hint.classList.add('is-copied');
          window.setTimeout(() => {
            hint.textContent = '(click to copy)';
            hint.classList.remove('is-copied');
          }, 1500);
        }
      },
      { signal },
    );
  });

  // Project page: show scroll position in the status bar like Vim ("Top", "42%", "Bot").
  const root = document.querySelector<HTMLElement>('[data-scroll-root]');
  const pct = document.querySelector<HTMLElement>('[data-scroll-pct]');
  if (root && pct) {
    const scroller = document.scrollingElement as HTMLElement;
    const target: EventTarget = window;
    const update = () => {
      const max = scroller.scrollHeight - scroller.clientHeight;
      const y = scroller.scrollTop;
      pct.textContent = max <= 4 ? 'All' : y <= 2 ? 'Top' : y >= max - 2 ? 'Bot' : `${Math.round((y / max) * 100)}%`;
    };
    update();
    target.addEventListener('scroll', update, { passive: true, signal });
    // Focus the buffer so keyboard users land in the content (arrows still scroll the page).
    root.focus({ preventScroll: true });
  }

  // Remember the project that was opened; when we come back, that tile is focused again.
  try {
    if (document.querySelector('[data-case]')) {
      sessionStorage.setItem('return-tile', location.pathname);
    } else {
      const from = sessionStorage.getItem('return-tile');
      sessionStorage.removeItem('return-tile');
      const tile = [...document.querySelectorAll<HTMLAnchorElement>('a[data-tile]')].find(
        (a) => new URL(a.href).pathname === from,
      );
      tile?.focus({ preventScroll: true });
    }
  } catch {
    /* ignore */
  }

  // Coming from another page with ":" — focus the shell once we're home.
  try {
    if (sessionStorage.getItem('focus-shell')) {
      sessionStorage.removeItem('focus-shell');
      window.setTimeout(focusShell, 50);
    }
  } catch {
    /* ignore */
  }

  // Let the boot animation finish, then drop the class so it never replays mid-session.
  window.setTimeout(() => document.documentElement.classList.remove('boot'), 1600);
}

document.addEventListener('astro:page-load', initPage);

/*
 * Never swallow a click during a page transition. While a view transition runs, Chrome
 * sends every click to <html>, so a click on a project card mid-animation did nothing.
 * Instead: end the transition at once and click whatever is really under the pointer.
 */
let runningTransition: ViewTransition | undefined;
document.addEventListener('astro:before-swap', (e) => {
  const vt = (e as Event & { viewTransition?: ViewTransition }).viewTransition;
  if (!vt || typeof vt.skipTransition !== 'function') return;
  runningTransition = vt;
  vt.finished.finally(() => {
    if (runningTransition === vt) runningTransition = undefined;
  });
});
document.addEventListener(
  'click',
  (e) => {
    const vt = runningTransition;
    if (!vt || e.target !== document.documentElement || e.button !== 0) return;
    const { clientX: x, clientY: y } = e;
    vt.skipTransition();
    vt.finished.finally(() =>
      requestAnimationFrame(() => document.elementFromPoint(x, y)?.closest<HTMLElement>('a[href], button')?.click()),
    );
  },
  true,
);
