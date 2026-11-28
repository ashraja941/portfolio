/**
 * Tiny fzf-style scorer: characters must appear in order; consecutive runs,
 * word starts and early matches score higher. Returns null when no match.
 */
export interface Match {
  score: number;
  positions: number[];
}

export function fuzzy(query: string, text: string): Match | null {
  const q = query.toLowerCase().replace(/\s+/g, '');
  if (!q) return { score: 0, positions: [] };
  const t = text.toLowerCase();
  const positions: number[] = [];
  let score = 0;
  let ti = 0;
  let prev = -2;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return null;
    let s = 1;
    if (found === prev + 1) s += 4; // consecutive
    const before = text[found - 1];
    if (found === 0 || (before && /[\s\-_/.:@]/.test(before))) s += 3; // word start
    if (found < 4) s += 1;
    score += s;
    positions.push(found);
    prev = found;
    ti = found + 1;
  }
  // Prefer shorter targets and exact substrings.
  if (t.includes(q)) score += 6;
  score -= text.length * 0.02;
  return { score, positions };
}

export function highlight(text: string, positions: number[], escape: (s: string) => string): string {
  if (!positions.length) return escape(text);
  const set = new Set(positions);
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = escape(text[i]!);
    out += set.has(i) ? `<mark>${c}</mark>` : c;
  }
  return out;
}
