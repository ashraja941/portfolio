/**
 * Desktop behaviour for the home page: workspaces are stacked screens that scroll
 * like a normal page (mouse wheel, trackpad, touch, keyboard). This module tracks
 * the current workspace, pages between screens and moves pane focus.
 */

const WM_QUERY = '(min-width: 900px) and (min-height: 560px)';
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollBehavior = (): ScrollBehavior => (reduceMotion() ? 'auto' : 'smooth');

let current = 'home';
// While a scripted smooth scroll runs, ignore the sections it passes through.
let lockUntil = 0;
const lastPane = new Map<string, HTMLElement>();

export const isWM = () => document.documentElement.classList.contains('wm');
export const hasDesktop = () => !!document.querySelector('[data-desktop]');
export const activeWorkspace = () => current;

export function workspaces(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('section[data-ws]')];
}

/* ------------------------------------------------------------------ */
/* Workspaces                                                          */
/* ------------------------------------------------------------------ */

function setCurrent(id: string, updateHash = true) {
  current = id;
  document.querySelectorAll<HTMLElement>('[data-ws-link]').forEach((a) => {
    a.setAttribute('aria-current', String(a.dataset.wsLink === id));
  });
  if (updateHash) {
    const hash = id === 'home' ? '' : `#${id}`;
    if (location.hash !== hash) history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
  }
}

/** Scroll to a workspace (smoothly unless reduced motion) and focus its first / last-used pane. */
export function activate(id: string, opts: { focus?: boolean; instant?: boolean } = {}) {
  const { focus = true, instant = false } = opts;
  const target = workspaces().find((w) => w.id === id);
  if (!target) return;
  setCurrent(id);
  lockUntil = instant || reduceMotion() ? 0 : performance.now() + 1000;
  if (id === 'home') window.scrollTo({ top: 0, behavior: instant ? 'auto' : scrollBehavior() });
  else target.scrollIntoView({ behavior: instant ? 'auto' : scrollBehavior(), block: 'start' });
  if (focus) {
    const remembered = lastPane.get(id);
    const p = remembered && target.contains(remembered) ? remembered : panes(target)[0];
    if (p) focusTarget(p).focus({ preventScroll: true });
  }
}

export function activateByNumber(n: number) {
  const w = workspaces()[n - 1];
  if (w) activate(w.id);
}

export function activateRelative(step: number) {
  const list = workspaces();
  const i = Math.max(0, list.findIndex((w) => w.id === current));
  const next = list[Math.min(list.length - 1, Math.max(0, i + step))];
  if (next) activate(next.id);
}

export function initDesktop(signal: AbortSignal) {
  if (!hasDesktop()) return;
  lastPane.clear();
  const fromHash = decodeURIComponent(location.hash.slice(1));
  const initial = workspaces().some((w) => w.id === fromHash) ? fromHash : 'home';
  setCurrent(initial, false);
  if (initial !== 'home') {
    // After a view-transition navigation the router may not scroll to the hash for us.
    requestAnimationFrame(() => document.getElementById(initial)?.scrollIntoView({ block: 'start' }));
  }

  // The workspace crossing the upper-middle of the viewport is "current".
  const io = new IntersectionObserver(
    (entries) => {
      if (performance.now() < lockUntil) return;
      for (const e of entries) if (e.isIntersecting) setCurrent((e.target as HTMLElement).id);
    },
    { rootMargin: '-35% 0px -60% 0px' },
  );
  workspaces().forEach((w) => io.observe(w));
  signal.addEventListener('abort', () => io.disconnect());

  // A short last section never reaches the trigger line: treat the page bottom as "last section".
  // When any scroll finishes, re-read the current section from the position (the observer
  // ignores changes while a scripted glide runs).
  let idle = 0;
  const sync = () => {
    lockUntil = 0;
    const line = window.innerHeight * 0.35;
    const el = document.documentElement;
    const atBottom = el.scrollTop > 0 && el.scrollTop + window.innerHeight >= el.scrollHeight - 2;
    const list = workspaces();
    const hit = atBottom ? list.at(-1) : list.find((w) => { const r = w.getBoundingClientRect(); return r.top <= line && r.bottom > line; });
    if (hit) setCurrent(hit.id);
    focusInView();
  };
  window.addEventListener('scrollend', sync, { signal });
  window.addEventListener('scroll', () => { clearTimeout(idle); idle = window.setTimeout(() => performance.now() >= lockUntil && sync(), 400); }, { passive: true, signal });
  signal.addEventListener('abort', () => clearTimeout(idle));
  window.addEventListener(
    'scroll',
    () => {
      if (performance.now() < lockUntil) return;
      const el = document.documentElement;
      if (el.scrollTop > 0 && el.scrollTop + window.innerHeight >= el.scrollHeight - 2) {
        const last = workspaces().at(-1);
        if (last) setCurrent(last.id);
      }
    },
    { passive: true, signal },
  );

  initSettle(signal);

  let raf = 0;
  window.addEventListener(
    'resize',
    () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const want = window.matchMedia(WM_QUERY).matches;
        if (want !== isWM()) document.documentElement.classList.toggle('wm', want);
      });
    },
    { signal },
  );
}

/* ------------------------------------------------------------------ */
/* Directional settle (large screens)                                   */
/* ------------------------------------------------------------------ */

/**
 * Screen paging: when scrolling stops with two screens partly visible, glide to the next
 * screen in the direction you were scrolling (one gesture = one screen). Inside a section
 * that is taller than the viewport, scrolling stays free until its end comes into view.
 */
const SETTLE_IDLE_MS = 140;

function snapPoints(): number[] {
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  return [...document.querySelectorAll<HTMLElement>('section[data-ws]:not(.ws-projects), [data-tile-screen]')].map(
    (el) => Math.round(el.getBoundingClientRect().top + window.scrollY - pad),
  );
}

function initSettle(signal: AbortSignal) {
  let lastY = window.scrollY;
  let dir = 0;
  let timer = 0;
  const settle = () => {
    if (!isWM() || reduceMotion() || performance.now() < lockUntil || !dir) return;
    const y = window.scrollY;
    const vh = window.innerHeight - (document.querySelector<HTMLElement>('[data-statusbar]')?.offsetHeight ?? 0);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const pts = [...new Set(snapPoints().map((p) => Math.min(Math.max(p, 0), max)))].sort((m, n) => m - n);
    // Screens around the current position: p0 <= y < p1.
    let i = pts.findIndex((p) => p > y + 1);
    if (i === -1) return; // already at (or past) the last screen
    const p0 = i > 0 ? pts[i - 1]! : 0;
    const p1 = pts[i]!;
    // The end of a tall section: the furthest you can scroll while only seeing that section.
    const end = Math.max(p0, p1 - vh);
    if (y <= end + 1) return; // free reading zone (or resting exactly on a screen)
    const target = dir > 0 ? p1 : end;
    lockUntil = performance.now() + 900;
    window.scrollTo({ top: target, behavior: 'smooth' });
  };
  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      if (y !== lastY) dir = Math.sign(y - lastY);
      lastY = y;
      clearTimeout(timer);
      timer = window.setTimeout(settle, SETTLE_IDLE_MS);
    },
    { passive: true, signal },
  );
  signal.addEventListener('abort', () => clearTimeout(timer));
}

/* ------------------------------------------------------------------ */
/* Panes                                                               */
/* ------------------------------------------------------------------ */

const visible = (el: HTMLElement) => el.getClientRects().length > 0;

export function panes(scope?: Element): HTMLElement[] {
  return [...(scope ?? document).querySelectorAll<HTMLElement>('[data-pane]')].filter(visible);
}

export function currentPane(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-pane].is-focused');
}

export function focusTarget(p: HTMLElement): HTMLElement {
  return p.matches('a, button') ? p : (p.querySelector<HTMLElement>(':scope > .pane-body') ?? p);
}

/** Focus a pane and bring it into view (its top edge, if it is taller than the viewport). */
export function focusPane(p: HTMLElement) {
  focusTarget(p).focus({ preventScroll: true });
  const r = p.getBoundingClientRect();
  const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0;
  const bar = document.querySelector<HTMLElement>('[data-statusbar]')?.offsetHeight ?? 0;
  const viewBottom = window.innerHeight - bar;
  if (r.top < top + 4 || r.bottom > viewBottom - 4) {
    const fits = r.height <= viewBottom - top - 20;
    const dy = fits && r.top > 0 ? r.bottom - viewBottom + 10 : r.top - top - 10;
    window.scrollBy({ top: dy, behavior: scrollBehavior() });
  }
}

/** Called from a global focusin listener: highlight the pane that owns focus. */
export function trackFocus(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const pane = target.closest<HTMLElement>('[data-pane]');
  if (!pane) return;
  document.querySelectorAll('[data-pane].is-focused').forEach((el) => el !== pane && el.classList.remove('is-focused'));
  pane.classList.add('is-focused');
  const ws = pane.closest<HTMLElement>('section[data-ws]');
  if (ws) lastPane.set(ws.id, pane);
  document.querySelectorAll('[data-pane-name]').forEach((el) => (el.textContent = pane.dataset.title ?? ''));
}

/** How much of a pane is on screen (1 = all of it, or it fills the whole view). */
function inView(p: HTMLElement): number {
  const r = p.getBoundingClientRect();
  const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0;
  const bottom = window.innerHeight - (document.querySelector<HTMLElement>('[data-statusbar]')?.offsetHeight ?? 0);
  const seen = Math.min(r.bottom, bottom) - Math.max(r.top, top);
  return seen <= 0 ? 0 : seen / Math.min(r.height, bottom - top);
}

/**
 * After a scroll or jump (wheel, gg, G, Space, number keys) the focus follows the view: if the
 * focused pane has mostly left the screen, the first pane on screen takes over.
 */
function focusInView() {
  if (!isWM()) return;
  const active = document.activeElement;
  // Leave overlays (finder, help) alone.
  if (active && active !== document.body && !active.closest('[data-pane]')) return;
  const cur = currentPane();
  if (cur && inView(cur) >= 0.5) return;
  const list = panes();
  const next = list.find((p) => inView(p) >= 0.6) ?? list.find((p) => inView(p) > 0);
  if (next && next !== cur) focusTarget(next).focus({ preventScroll: true });
}

type Dir = 'h' | 'j' | 'k' | 'l';

export function moveFocus(dir: Dir) {
  const list = panes();
  if (!list.length) return;
  const cur = currentPane();
  if (!cur || !list.includes(cur)) {
    // Start from the first pane that is on screen.
    const onScreen = list.find((p) => {
      const r = p.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    });
    return focusPane(onScreen ?? list[0]!);
  }

  if (!isWM()) {
    const i = list.indexOf(cur);
    const next = list[dir === 'j' || dir === 'l' ? i + 1 : i - 1];
    if (next) focusPane(next);
    return;
  }

  // Geometric search in page coordinates (panes may be off-screen).
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const p of list) {
    if (p === cur) continue;
    const q = p.getBoundingClientRect();
    let primary: number;
    let overlap: number;
    switch (dir) {
      case 'h':
        primary = r.left - q.right;
        overlap = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
        break;
      case 'l':
        primary = q.left - r.right;
        overlap = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
        break;
      case 'k':
        primary = r.top - q.bottom;
        overlap = Math.min(r.right, q.right) - Math.max(r.left, q.left);
        break;
      default:
        primary = q.top - r.bottom;
        overlap = Math.min(r.right, q.right) - Math.max(r.left, q.left);
    }
    if (primary < -4) continue;
    const offAxis = overlap > 0 ? 0 : -overlap;
    const score = primary + offAxis * 3 + Math.hypot(q.left + q.width / 2 - cx, q.top + q.height / 2 - cy) * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (best) focusPane(best);
}

export function scrollBy(kind: 'down' | 'up' | 'half-down' | 'half-up' | 'top' | 'bottom') {
  const behavior = scrollBehavior();
  const h = window.innerHeight;
  switch (kind) {
    case 'down':
      return window.scrollBy({ top: 70, behavior });
    case 'up':
      return window.scrollBy({ top: -70, behavior });
    case 'half-down':
      return window.scrollBy({ top: h / 2, behavior });
    case 'half-up':
      return window.scrollBy({ top: -h / 2, behavior });
    case 'top':
      return window.scrollTo({ top: 0, behavior });
    case 'bottom':
      return window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
  }
}
