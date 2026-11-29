import { isMac, copyText, setMode } from './data';
import { installKeymap } from './keymap';
import { initDesktop, trackFocus, activate, hasDesktop, workspaces } from './wm';
import { initShell, focusShell } from './shell';
import { initFinder } from './finder';
import { syncThemeLabels } from './theme';

installKeymap();

// Highlight the pane that owns focus (keyboard, click or Tab).
document.addEventListener('focusin', (e) => trackFocus(e.target));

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

  // Status-bar clock.
  const tick = () => {
    const now = new Date();
    document.querySelectorAll<HTMLTimeElement>('[data-clock]').forEach((el) => {
      el.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
          hint.textContent = 'copied ✓';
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
