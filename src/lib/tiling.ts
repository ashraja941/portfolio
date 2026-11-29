/**
 * Dwindle tiling, modelled on Hyprland's default `dwindle` layout (a binary space
 * partition, like bspwm):
 *
 *  - Windows are leaves of a binary tree; every internal node is a split with an
 *    orientation and a ratio.
 *  - A new window splits the *focused* window. Focus follows new windows, so the
 *    target is the most recently opened one (which gives dwindle its spiral).
 *  - The split orientation comes from the target's on-screen box: wider than tall
 *    → side by side, otherwise top / bottom (Hyprland: `w > h * split_width_multiplier`,
 *    multiplier 1.0). The new window takes the right / bottom half.
 *  - Gaps follow Hyprland: `gapsOut` between windows and the workspace edge,
 *    `gapsIn` on each side of an inner edge (so 2 × gapsIn between windows).
 *
 * Pure and DOM-free so it can be unit tested.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Leaf = { kind: 'leaf'; id: string };
type Split = { kind: 'split'; sideBySide: boolean; ratio: number; a: Node; b: Node };
type Node = Leaf | Split;

export interface Gaps {
  gapsIn: number;
  gapsOut: number;
}

export class Dwindle {
  private root: Node | null = null;
  private focused: string | null = null;
  private order: string[] = [];

  constructor(private gaps: Gaps = { gapsIn: 5, gapsOut: 0 }) {}

  get ids(): readonly string[] {
    return this.order;
  }

  /** Open a window: split the focused window inside `box` (the workspace area). */
  insert(id: string, box: Rect): void {
    this.order.push(id);
    const leaf: Leaf = { kind: 'leaf', id };
    if (!this.root) {
      this.root = leaf;
      this.focused = id;
      return;
    }
    const area = inset(box, this.gaps.gapsOut);
    const target = this.focused ?? this.order[0]!;
    const replace = (node: Node, r: Rect): Node => {
      if (node.kind === 'leaf') {
        if (node.id !== target) return node;
        return { kind: 'split', sideBySide: r.w > r.h, ratio: 0.5, a: node, b: leaf };
      }
      const [ra, rb] = splitRect(r, node.sideBySide, node.ratio);
      return { ...node, a: replace(node.a, ra), b: replace(node.b, rb) };
    };
    this.root = replace(this.root, area);
    this.focused = id;
  }

  /** Window rectangles in pixels (edges rounded so neighbours share exact edges). */
  layout(box: Rect): Map<string, Rect> {
    if (!this.root) return new Map();
    return place(this.root, inset(box, this.gaps.gapsOut), this.gaps.gapsIn);
  }
}

/** Turn a split tree into pixel rectangles with Hyprland-style inner gaps. */
function place(root: Node, area: Rect, gi: number): Map<string, Rect> {
  const out = new Map<string, Rect>();
  const ax0 = Math.round(area.x);
  const ay0 = Math.round(area.y);
  const ax1 = Math.round(area.x + area.w);
  const ay1 = Math.round(area.y + area.h);
  const walk = (node: Node, r: Rect) => {
    if (node.kind === 'split') {
      const [ra, rb] = splitRect(r, node.sideBySide, node.ratio);
      walk(node.a, ra);
      walk(node.b, rb);
      return;
    }
    // Round edges (not sizes) so shared edges land on the same pixel.
    let x0 = Math.round(r.x);
    let y0 = Math.round(r.y);
    let x1 = Math.round(r.x + r.w);
    let y1 = Math.round(r.y + r.h);
    // Inner edges get gapsIn; edges on the workspace border already have gapsOut.
    if (x0 > ax0) x0 += gi;
    if (y0 > ay0) y0 += gi;
    if (x1 < ax1) x1 -= gi;
    if (y1 < ay1) y1 -= gi;
    out.set(node.id, { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) });
  };
  walk(root, area);
  return out;
}

function inset(r: Rect, by: number): Rect {
  return { x: r.x + by, y: r.y + by, w: Math.max(0, r.w - by * 2), h: Math.max(0, r.h - by * 2) };
}

function splitRect(r: Rect, sideBySide: boolean, ratio: number): [Rect, Rect] {
  if (sideBySide) {
    const wa = r.w * ratio;
    return [
      { x: r.x, y: r.y, w: wa, h: r.h },
      { x: r.x + wa, y: r.y, w: r.w - wa, h: r.h },
    ];
  }
  const ha = r.h * ratio;
  return [
    { x: r.x, y: r.y, w: r.w, h: ha },
    { x: r.x, y: r.y + ha, w: r.w, h: r.h - ha },
  ];
}

/** Convenience: lay out `ids` by opening them in order. */
export function dwindleLayout(ids: string[], box: Rect, gaps?: Gaps): Map<string, Rect> {
  const d = new Dwindle(gaps);
  for (const id of ids) d.insert(id, box);
  return d.layout(box);
}

/**
 * Balanced BSP (bspwm's 'balance' / Hyprland dwindle after re-balancing): every split
 * divides the windows evenly between its two halves, along the box's longer side, with
 * a ratio proportional to the window counts, so all windows get the same area.
 * 8 windows on a wide screen → a 4 × 2 grid. Windows are assigned to the resulting
 * slots in reading order (top-to-bottom, then left-to-right), so the first id is top-left.
 */
export function balancedLayout(ids: string[], box: Rect, gaps: Gaps = { gapsIn: 5, gapsOut: 0 }): Map<string, Rect> {
  const steps = balancedSteps(ids.length, box, gaps);
  const last = steps.at(-1) ?? new Map<number, Rect>();
  return new Map(ids.map((id, i) => [id, last.get(i)!]));
}

/**
 * The balanced tree, one depth at a time (for the open animation). Step 0 is one window
 * covering everything; at each next step *every* window splits at once, so 8 windows
 * take 4 steps (1 → 2 → 4 → 8) instead of 8. Each map goes from a window's final
 * reading-order index to its rectangle at that step; a group of windows is shown by
 * its first window in reading order. The last step is the final layout.
 */
export function balancedSteps(n: number, box: Rect, gaps: Gaps = { gapsIn: 5, gapsOut: 0 }): Array<Map<number, Rect>> {
  if (n < 1) return [];
  const area = inset(box, gaps.gapsOut);
  let next = 0;
  const build = (count: number, r: Rect): Node => {
    if (count === 1) return { kind: 'leaf', id: String(next++) };
    const na = Math.ceil(count / 2);
    const sideBySide = r.w > r.h;
    const ratio = na / count;
    const [ra, rb] = splitRect(r, sideBySide, ratio);
    return { kind: 'split', sideBySide, ratio, a: build(na, ra), b: build(count - na, rb) };
  };
  const tree = build(n, area);
  // Reading order of the final windows: top-to-bottom, then left-to-right.
  const final = place(tree, area, gaps.gapsIn);
  const rank = new Map([...final.entries()].sort(([, p], [, q]) => p.y - q.y || p.x - q.x).map(([id], i) => [id, i]));
  const firstOf = (node: Node): number =>
    node.kind === 'leaf' ? rank.get(node.id)! : Math.min(firstOf(node.a), firstOf(node.b));
  const depth = (node: Node): number => (node.kind === 'leaf' ? 0 : 1 + Math.max(depth(node.a), depth(node.b)));
  const cut = (node: Node, d: number): Node =>
    node.kind === 'leaf' || d === 0 ? { kind: 'leaf', id: String(firstOf(node)) } : { ...node, a: cut(node.a, d - 1), b: cut(node.b, d - 1) };
  const steps: Array<Map<number, Rect>> = [];
  for (let d = 0; d <= depth(tree); d++) {
    const m = new Map<number, Rect>();
    for (const [id, r] of place(cut(tree, d), area, gaps.gapsIn)) m.set(Number(id), r);
    steps.push(m);
  }
  return steps;
}
