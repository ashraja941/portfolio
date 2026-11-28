/**
 * Window-manager behaviour for the home page: workspaces, pane focus and the
 * BSP tiling animation for the projects workspace (ported from the original site).
 */

const WM_QUERY = '(min-width: 900px) and (min-height: 560px)';
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let active = 'home';
let tiledOnce = false;
const lastPane = new Map<string, HTMLElement>();

export const isWM = () => document.documentElement.classList.contains('wm');
export const hasDesktop = () => !!document.querySelector('[data-desktop]');
export const activeWorkspace = () => active;

export function workspaces(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('section[data-ws]')];
}

/* ------------------------------------------------------------------ */
/* Workspaces                                                          */
/* ------------------------------------------------------------------ */

export function activate(id: string, opts: { focus?: boolean; instant?: boolean; updateHash?: boolean } = {}) {
  const { focus = true, instant = false, updateHash = true } = opts;
  const list = workspaces();
  const idx = list.findIndex((w) => w.id === id);
  if (idx < 0) return;
  const target = list[idx]!;
  active = id;

  if (isWM()) {
    const desktop = document.querySelector<HTMLElement>('[data-desktop]');
    if (instant && desktop) {
      desktop.classList.add('no-anim');
      requestAnimationFrame(() => requestAnimationFrame(() => desktop.classList.remove('no-anim')));
    }
    list.forEach((w, i) => {
      w.classList.toggle('is-active', i === idx);
      w.classList.toggle('is-before', i < idx);
      w.inert = i !== idx;
    });
    if (id === 'projects') runTiling();
  } else if (!instant) {
    target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  if (updateHash) {
    const hash = id === 'home' ? '' : `#${id}`;
    history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
  }
  document.querySelectorAll<HTMLElement>('[data-ws-link]').forEach((a) => {
    a.setAttribute('aria-current', String(a.dataset.wsLink === id));
  });

  if (focus) {
    const remembered = lastPane.get(id);
    const p = remembered && target.contains(remembered) ? remembered : panes(target)[0];
    if (p) focusPane(p, { scroll: false });
  }
}

export function activateByNumber(n: number) {
  const w = workspaces()[n - 1];
  if (w) activate(w.id);
}

export function activateRelative(step: number) {
  const list = workspaces();
  const i = list.findIndex((w) => w.id === active);
  const next = list[(i + step + list.length) % list.length];
  if (next) activate(next.id);
}

/** Reset classes so the layout matches the current mode (called on load + mode change). */
function applyMode() {
  const list = workspaces();
  const tiles = document.querySelector<HTMLElement>('[data-tiles]');
  if (!isWM()) {
    list.forEach((w) => {
      w.classList.remove('is-active', 'is-before');
      w.inert = false;
    });
    if (tiles) {
      tiles.classList.remove('is-tiled');
      tiles.querySelectorAll<HTMLElement>('[data-tile]').forEach((t) => {
        t.removeAttribute('style');
        t.classList.remove('is-pending');
      });
    }
    tiledOnce = false;
  }
  activate(active, { focus: false, instant: true, updateHash: false });
}

export function initDesktop(signal: AbortSignal) {
  if (!hasDesktop()) return;
  tiledOnce = false;
  lastPane.clear();
  const fromHash = decodeURIComponent(location.hash.slice(1));
  active = workspaces().some((w) => w.id === fromHash) ? fromHash : 'home';
  applyMode();
  if (!isWM() && fromHash && active === fromHash) {
    document.getElementById(fromHash)?.scrollIntoView({ block: 'start' });
  }

  let raf = 0;
  window.addEventListener(
    'resize',
    () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const want = window.matchMedia(WM_QUERY).matches;
        if (want !== isWM()) {
          document.documentElement.classList.toggle('wm', want);
          applyMode();
        } else if (isWM()) {
          layoutTiles();
        }
      });
    },
    { signal },
  );
}

/* ------------------------------------------------------------------ */
/* Panes                                                               */
/* ------------------------------------------------------------------ */

export function panes(scope?: Element): HTMLElement[] {
  const root = scope ?? (isWM() ? document.querySelector('section[data-ws].is-active') : null) ?? document;
  return [...root.querySelectorAll<HTMLElement>('[data-pane]')];
}

export function currentPane(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-pane].is-focused');
}

export function focusTarget(p: HTMLElement): HTMLElement {
  return p.matches('a, button') ? p : (p.querySelector<HTMLElement>(':scope > .pane-body') ?? p);
}

export function focusPane(p: HTMLElement, { scroll = true } = {}) {
  focusTarget(p).focus({ preventScroll: true });
  if (scroll && !isWM()) p.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'nearest' });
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
  if (!cur || !list.includes(cur)) return focusPane(list[0]!);

  if (!isWM()) {
    const i = list.indexOf(cur);
    const next = list[dir === 'j' || dir === 'l' ? i + 1 : i - 1];
    if (next) focusPane(next);
    return;
  }

  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const p of list) {
    if (p === cur) continue;
    const q = p.getBoundingClientRect();
    const qx = q.left + q.width / 2;
    const qy = q.top + q.height / 2;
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
    if (primary < -4) continue; // not in that direction
    const offAxis = overlap > 0 ? 0 : -overlap;
    const score = primary + offAxis * 3 + Math.hypot(qx - cx, qy - cy) * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (best) focusPane(best);
}

/** Scroll the focused pane (desktop) or the page / buffer (elsewhere). */
export function scrollTarget(): HTMLElement {
  const pane = currentPane();
  if (isWM() && pane && pane.closest('section.is-active')) {
    const body = pane.querySelector<HTMLElement>(':scope > .pane-body');
    if (body && body.scrollHeight > body.clientHeight) return body;
  }
  const root = document.querySelector<HTMLElement>('[data-scroll-root]');
  if (root && isWM()) return root;
  return document.scrollingElement as HTMLElement;
}

export function scrollBy(kind: 'down' | 'up' | 'half-down' | 'half-up' | 'top' | 'bottom') {
  const el = scrollTarget();
  const behavior: ScrollBehavior = reduceMotion() ? 'auto' : 'smooth';
  const h = el === document.scrollingElement ? window.innerHeight : el.clientHeight;
  switch (kind) {
    case 'down':
      return el.scrollBy({ top: 70, behavior });
    case 'up':
      return el.scrollBy({ top: -70, behavior });
    case 'half-down':
      return el.scrollBy({ top: h / 2, behavior });
    case 'half-up':
      return el.scrollBy({ top: -h / 2, behavior });
    case 'top':
      return el.scrollTo({ top: 0, behavior });
    case 'bottom':
      return el.scrollTo({ top: el.scrollHeight, behavior });
  }
}

/* ------------------------------------------------------------------ */
/* BSP tiling for the projects workspace                               */
/* ------------------------------------------------------------------ */

interface Tile {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
}
let tiles: Tile[] = [];
const GAP = 10;

function layoutTiles() {
  const box = document.querySelector<HTMLElement>('[data-tiles]');
  if (!box || !box.classList.contains('is-tiled')) return;
  const W = box.clientWidth + GAP;
  const H = box.clientHeight + GAP;
  for (const t of tiles) {
    t.el.style.left = `${Math.round(t.x * W)}px`;
    t.el.style.top = `${Math.round(t.y * H)}px`;
    t.el.style.width = `${Math.max(0, Math.round(t.w * W) - GAP)}px`;
    t.el.style.height = `${Math.max(0, Math.round(t.h * H) - GAP)}px`;
  }
}

/** Split the largest tile in two (along its longer on-screen side) to make room for `el`. */
function addTile(el: HTMLElement, W: number, H: number): Tile {
  if (!tiles.length) {
    const t = { el, x: 0, y: 0, w: 1, h: 1 };
    tiles.push(t);
    return t;
  }
  let target = tiles[0]!;
  for (const t of tiles) if (t.w * t.h >= target.w * target.h) target = t;
  const vertical = target.w * W >= target.h * H;
  let t: Tile;
  if (vertical) {
    target.w /= 2;
    t = { el, x: target.x + target.w, y: target.y, w: target.w, h: target.h };
  } else {
    target.h /= 2;
    t = { el, x: target.x, y: target.y + target.h, w: target.w, h: target.h };
  }
  tiles.push(t);
  return t;
}

export function runTiling() {
  const box = document.querySelector<HTMLElement>('[data-tiles]');
  if (!box || !isWM()) return;
  if (tiledOnce) return layoutTiles();
  tiledOnce = true;

  const cards = [...box.querySelectorAll<HTMLElement>('[data-tile]')];
  const W = box.clientWidth;
  const H = box.clientHeight;
  tiles = [];
  box.classList.add('is-tiled');

  // Simulate the splits first so we know where each new tile ends up, then hand the
  // cards out in reading order (left→right, top→bottom) so the final grid keeps the
  // project order, even though tiles appear in split order.
  tiles = [];
  const dummies = cards.map(() => document.createElement('div'));
  dummies.forEach((d) => addTile(d, W, H));
  const finalRects = tiles.map((t, step) => ({ step, x: t.x, y: t.y }));
  const reading = [...finalRects].sort((a, b) => a.y - b.y || a.x - b.x);
  const cardForStep = new Map<number, HTMLElement>();
  reading.forEach((r, rank) => cardForStep.set(r.step, cards[rank]!));
  tiles = [];

  if (reduceMotion()) {
    cards.forEach((_c, i) => addTile(cardForStep.get(i)!, W, H));
    layoutTiles();
    return;
  }

  cards.forEach((c) => c.classList.add('is-pending'));
  const STAGGER = 115;
  cards.forEach((_c, i) => {
    window.setTimeout(() => {
      const card = cardForStep.get(i)!;
      const t = addTile(card, box.clientWidth, box.clientHeight);
      // Place the new tile instantly (it is invisible), animate its neighbour shrinking, then fade it in.
      card.style.transition = 'none';
      layoutTiles();
      void card.offsetWidth;
      card.style.transition = '';
      window.setTimeout(() => t.el.classList.remove('is-pending'), i === 0 ? 0 : 200);
    }, i * STAGGER);
  });
}
