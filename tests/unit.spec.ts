import { test, expect } from '@playwright/test';
import { Dwindle, balancedLayout, balancedSteps, dwindleLayout, type Rect } from '../src/lib/tiling';
import { splitMetrics } from '../src/lib/text';

const BOX: Rect = { x: 0, y: 0, w: 1400, h: 820 };
const GI = 5;

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

test.describe('dwindle tiling', () => {
  test('first window fills the workspace (minus outer gaps)', () => {
    const r = dwindleLayout(['a'], BOX, { gapsIn: GI, gapsOut: 12 }).get('a')!;
    expect(r).toEqual({ x: 12, y: 12, w: 1376, h: 796 });
  });

  test('follows Hyprland dwindle split order (spiral into the newest window)', () => {
    const r = dwindleLayout(['1', '2', '3', '4'], BOX, { gapsIn: 0, gapsOut: 0 });
    // 1: left half · 2: top-right · 3/4: bottom-right split side by side
    expect(r.get('1')).toEqual({ x: 0, y: 0, w: 700, h: 820 });
    expect(r.get('2')).toEqual({ x: 700, y: 0, w: 700, h: 410 });
    expect(r.get('3')).toEqual({ x: 700, y: 410, w: 350, h: 410 });
    expect(r.get('4')).toEqual({ x: 1050, y: 410, w: 350, h: 410 });
  });

  test('split orientation uses pixel aspect ratio', () => {
    const tall: Rect = { x: 0, y: 0, w: 600, h: 1000 };
    const r = dwindleLayout(['a', 'b'], tall, { gapsIn: 0, gapsOut: 0 });
    expect(r.get('a')).toEqual({ x: 0, y: 0, w: 600, h: 500 });
    expect(r.get('b')).toEqual({ x: 0, y: 500, w: 600, h: 500 });
  });

  for (const n of [2, 3, 4, 5, 7]) {
    test(`${n} windows: no overlaps, consistent gaps, full coverage`, () => {
      const box: Rect = { x: 0, y: 0, w: 1337, h: 791 }; // odd sizes exercise rounding
      const ids = Array.from({ length: n }, (_, i) => `w${i}`);
      const rects = [...dwindleLayout(ids, box, { gapsIn: GI, gapsOut: 0 }).values()];
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
      // Every inner gap between horizontally/vertically adjacent windows is exactly 2*GI.
      for (const a of rects)
        for (const b of rects) {
          const vOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
          const hOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0;
          if (vOverlap && b.x > a.x + a.w && b.x - (a.x + a.w) <= 2 * GI + 1) expect(b.x - (a.x + a.w)).toBe(2 * GI);
          if (hOverlap && b.y > a.y + a.h && b.y - (a.y + a.h) <= 2 * GI + 1) expect(b.y - (a.y + a.h)).toBe(2 * GI);
        }
      // Area: windows + gaps account for the whole box (each window grows back by its inner gaps).
      const grown = rects.map((r) => ({
        x: r.x > 0 ? r.x - GI : r.x,
        y: r.y > 0 ? r.y - GI : r.y,
        r: r.x + r.w < box.w ? r.x + r.w + GI : r.x + r.w,
        b: r.y + r.h < box.h ? r.y + r.h + GI : r.y + r.h,
      }));
      const area = grown.reduce((s, g) => s + (g.r - g.x) * (g.b - g.y), 0);
      expect(area).toBe(box.w * box.h);
    });
  }

  test('insert order is preserved', () => {
    const d = new Dwindle();
    ['x', 'y', 'z'].forEach((id) => d.insert(id, BOX));
    expect(d.ids).toEqual(['x', 'y', 'z']);
  });
});

test.describe('metric highlighting', () => {
  test('marks impact numbers without changing text', () => {
    const s = 'achieving 15% higher accuracy on 500,000+ records, 40x faster and 2× better; ResNet-18 stays plain.';
    const parts = splitMetrics(s);
    expect(parts.map((p) => p.text).join('')).toBe(s);
    expect(parts.filter((p) => p.metric).map((p) => p.text)).toEqual(['15%', '500,000+', '40x', '2×']);
  });
});

test.describe('balanced tiling', () => {
  test('8 windows on a wide screen form a 4 × 2 grid in reading order', () => {
    const r = balancedLayout(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], { x: 0, y: 0, w: 2560, h: 1280 }, { gapsIn: 0, gapsOut: 0 });
    const row = (id: string) => r.get(id)!.y;
    const col = (id: string) => r.get(id)!.x;
    expect(['a', 'b', 'c', 'd'].map(row)).toEqual([0, 0, 0, 0]);
    expect(['e', 'f', 'g', 'h'].map(row)).toEqual([640, 640, 640, 640]);
    expect(['a', 'b', 'c', 'd'].map(col)).toEqual([0, 640, 1280, 1920]);
    for (const v of r.values()) expect([v.w, v.h]).toEqual([640, 640]);
  });

  for (const n of [1, 2, 3, 5, 6, 7, 8]) {
    test(`${n} windows: equal-ish areas, no overlaps, full coverage`, () => {
      const ids = Array.from({ length: n }, (_, i) => String(i));
      const rects = [...balancedLayout(ids, BOX, { gapsIn: GI, gapsOut: 0 }).values()];
      expect(rects).toHaveLength(n);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
      const area = rects.reduce((s, q) => s + (q.w + (q.x > 0 ? GI : 0) + (q.x + q.w < BOX.w ? GI : 0)) * (q.h + (q.y > 0 ? GI : 0) + (q.y + q.h < BOX.h ? GI : 0)), 0);
      expect(Math.abs(area - BOX.w * BOX.h)).toBeLessThan(n * 4 * (BOX.w + BOX.h) * 0.01 + 50);
      const areas = rects.map((q) => q.w * q.h);
      expect(Math.max(...areas) / Math.min(...areas)).toBeLessThan(1.15);
    });
  }
});

test.describe('parallel split animation steps', () => {
  test('8 windows split level by level: 1 → 2 → 4 → 8, ending on the final layout', () => {
    const box = { x: 0, y: 0, w: 2560, h: 1280 };
    const steps = balancedSteps(8, box);
    expect(steps.map((m) => m.size)).toEqual([1, 2, 4, 8]);
    expect(steps[0]!.get(0)).toEqual(box);
    const final = balancedLayout(['0', '1', '2', '3', '4', '5', '6', '7'], box);
    for (const [i, r] of steps.at(-1)!) expect(r).toEqual(final.get(String(i)));
  });

  test('every window at a step lies inside the window it split from', () => {
    const steps = balancedSteps(7, { x: 0, y: 0, w: 1400, h: 820 });
    for (let k = 1; k < steps.length; k++) {
      for (const r of steps[k]!.values()) {
        const parent = [...steps[k - 1]!.values()].find((p) => r.x >= p.x - 6 && r.y >= p.y - 6 && r.x + r.w <= p.x + p.w + 6 && r.y + r.h <= p.y + p.h + 6);
        expect(parent).toBeTruthy();
      }
    }
  });
});
