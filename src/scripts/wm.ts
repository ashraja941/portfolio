/**
 * Desktop behaviour for the home page: workspaces are stacked screens that scroll
 * like a normal page (mouse wheel, trackpad, touch, keyboard). This module tracks
 * the current workspace, moves pane focus, and tiles the projects screens with
 * a balanced BSP layout (see src/lib/tiling.ts).
 */
import { balancedLayout, balancedSteps, type Rect } from '../lib/tiling';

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

  initTiling(signal);
  initSettle(signal);

  let raf = 0;
  window.addEventListener(
    'resize',
    () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const want = window.matchMedia(WM_QUERY).matches;
        if (want !== isWM()) document.documentElement.classList.toggle('wm', want);
        relayoutAll();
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

/* ------------------------------------------------------------------ */
/* Tiling for the projects screen                                     */
/* ------------------------------------------------------------------ */

const ANIM_KEY = 'tiling-played';
const GAPS = { gapsIn: 5, gapsOut: 0 }; // outer spacing comes from the page gap
const OPEN_MS = 420; // Hyprland-like window open / move duration
const STEP_MS = 300; // each level of splits starts this long after the previous one
const LAST_STAGGER_MS = 90; // the final level splits window by window, this far apart
const BEZIER = 'cubic-bezier(0.05, 0.9, 0.1, 1.05)';

const screens = () => [...document.querySelectorAll<HTMLElement>('[data-tile-screen]')];
const tilesOf = (s: HTMLElement) => [...s.querySelectorAll<HTMLElement>(':scope > [data-tile]')];
const boxOf = (s: HTMLElement): Rect => ({ x: 0, y: 0, w: s.clientWidth, h: s.clientHeight });
const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i));

function place(el: HTMLElement, r: Rect) {
  el.style.left = `${r.x}px`;
  el.style.top = `${r.y}px`;
  el.style.width = `${r.w}px`;
  el.style.height = `${r.h}px`;
}

function layoutScreen(s: HTMLElement) {
  const tiles = tilesOf(s);
  const rects = balancedLayout(ids(tiles.length), boxOf(s), GAPS);
  tiles.forEach((t, i) => {
    t.getAnimations().forEach((a) => a.cancel());
    t.classList.remove('is-pending');
    const r = rects.get(String(i));
    if (r) place(t, r);
  });
}

function relayoutAll() {
  for (const s of screens()) {
    if (!isWM()) {
      s.classList.remove('is-tiled');
      tilesOf(s).forEach((t) => {
        t.getAnimations().forEach((a) => a.cancel());
        t.classList.remove('is-pending');
        t.style.removeProperty('left');
        t.style.removeProperty('top');
        t.style.removeProperty('width');
        t.style.removeProperty('height');
      });
    } else {
      s.classList.add('is-tiled');
      layoutScreen(s);
    }
  }
}

/**
 * Open the windows level by level: one window fills the screen, then every window splits
 * at the same time (1 → 2 → 4 → 8). Windows that already exist move/resize to their half;
 * the new half pops in (Hyprland "popin 80%").
 */
function animateScreen(s: HTMLElement) {
  const tiles = tilesOf(s);
  const steps = balancedSteps(tiles.length, boxOf(s), GAPS);
  const shown = new Set<number>();
  const apply = (i: number, to: Rect) => {
    if (!isWM() || !s.classList.contains('is-tiled')) return;
    const el = tiles[i]!;
    if (shown.has(i)) {
      const from = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      el.getAnimations().forEach((a) => a.cancel());
      place(el, to);
      el.animate(
        [
          { left: `${from.x}px`, top: `${from.y}px`, width: `${from.w}px`, height: `${from.h}px` },
          { left: `${to.x}px`, top: `${to.y}px`, width: `${to.w}px`, height: `${to.h}px` },
        ],
        { duration: OPEN_MS, easing: BEZIER },
      );
    } else {
      shown.add(i);
      place(el, to);
      el.classList.remove('is-pending');
      el.animate([{ opacity: 0, transform: 'scale(0.8)' }, { opacity: 1, transform: 'scale(1)' }], {
        duration: OPEN_MS,
        easing: BEZIER,
      });
    }
  };
  const last = steps.length - 1;
  steps.forEach((step, k) => {
    const at = k * STEP_MS;
    if (k < last) {
      window.setTimeout(() => step.forEach((to, i) => apply(i, to)), at);
      return;
    }
    // Final level: the windows split one after another (reading order) instead of all at once.
    const prev = steps[k - 1];
    const parents = prev ? [...prev.keys()].sort((m, n) => m - n) : [];
    const groupOf = (r: Rect) => {
      if (!prev) return 0;
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const p = parents.find((pi) => {
        const q = prev.get(pi)!;
        return cx >= q.x && cx <= q.x + q.w && cy >= q.y && cy <= q.y + q.h;
      });
      return p === undefined ? 0 : parents.indexOf(p);
    };
    step.forEach((to, i) => window.setTimeout(() => apply(i, to), at + groupOf(to) * LAST_STAGGER_MS));
  });
}

// True only for the first page view of this document: a hard refresh replays the
// animation, but soft navigations back from a case study (ClientRouter) do not.
let firstView = true;
const isHardReload = () => {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === 'reload';
};

function initTiling(signal: AbortSignal) {
  const list = screens();
  if (!list.length) return;
  if (!isWM()) return relayoutAll();

  let played = false;
  try {
    played = sessionStorage.getItem(ANIM_KEY) === '1';
  } catch {
    played = true; // no storage: don't risk replaying on every visit
  }
  // Decide once per page view: animate only on the first visit of the session.
  const replay = firstView && isHardReload();
  firstView = false;
  const animate = (!played || replay) && !reduceMotion();

  for (const s of list) {
    s.classList.add('is-tiled');
    if (!animate) {
      layoutScreen(s);
      continue;
    }
    // Final layout first (so nothing jumps), windows hidden until the screen is seen.
    layoutScreen(s);
    tilesOf(s).forEach((t) => t.classList.add('is-pending'));
    let done = false;
    const reveal = (play: boolean) => {
      if (done) return;
      done = true;
      io.disconnect();
      try {
        sessionStorage.setItem(ANIM_KEY, '1');
      } catch {
        /* ignore */
      }
      if (play) animateScreen(s);
      else layoutScreen(s);
    };
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && reveal(true), { threshold: 0.3 });
    io.observe(s);
    // Focus arriving inside a still-hidden screen: play if it is on screen, otherwise show it immediately.
    s.addEventListener(
      'focusin',
      () => {
        if (performance.now() < lockUntil) return; // a smooth scroll is bringing it into view
        const r = s.getBoundingClientRect();
        reveal(r.top < window.innerHeight * 0.7 && r.bottom > 0);
      },
      { signal },
    );
    signal.addEventListener('abort', () => io.disconnect());
  }
}
