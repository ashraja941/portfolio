import { test, expect } from '@playwright/test';
import { splitMetrics } from '../src/lib/text';

test.describe('metric highlighting', () => {
  test('marks impact numbers without changing text', () => {
    const s = 'achieving 15% higher accuracy on 500,000+ records, 40x faster and 2× better; ResNet-18 stays plain.';
    const parts = splitMetrics(s);
    expect(parts.map((p) => p.text).join('')).toBe(s);
    expect(parts.filter((p) => p.metric).map((p) => p.text)).toEqual(['15%', '500,000+', '40x', '2×']);
  });
});
