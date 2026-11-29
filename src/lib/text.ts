/**
 * Split text so impact numbers ("15%", "500,000+", "40x", "2×") can be emphasised
 * without changing the wording. Dependency-free so it can be unit tested.
 */
const METRIC_SRC = String.raw`\d[\d,]*(?:\.\d+)?(?:\s?%|\+|×|x(?=[\s,.;)]|$))`;
const METRIC_SPLIT = new RegExp(`(${METRIC_SRC})`, 'g');
const METRIC_WHOLE = new RegExp(`^${METRIC_SRC}$`);

export function splitMetrics(text: string): Array<{ text: string; metric: boolean }> {
  return text
    .split(METRIC_SPLIT)
    .filter(Boolean)
    .map((part) => ({ text: part, metric: METRIC_WHOLE.test(part) }));
}
