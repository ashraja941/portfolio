import { site } from './data';
import type { ThemeId } from '../lib/themes';

export function currentTheme(): ThemeId {
  return (document.documentElement.dataset.theme as ThemeId) || 'gruvbox-dark';
}

export function themeName(id: string): string {
  return site().themes.find((t) => t.id === id)?.name ?? id;
}

/** Apply a theme. `persist: false` is used for live previews in the finder. */
export function setTheme(id: ThemeId, { persist = true, animate = true } = {}) {
  const d = document.documentElement;
  if (persist) {
    try {
      localStorage.setItem('theme', id);
    } catch {
      /* storage unavailable: theme still applies for this visit */
    }
  }
  if (d.dataset.theme === id) return syncThemeLabels();
  const apply = () => {
    d.dataset.theme = id;
    syncThemeLabels();
  };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (animate && !reduce && 'startViewTransition' in document) {
    d.classList.add('theme-anim');
    const vt = (document as Document & { startViewTransition: (cb: () => void) => { finished: Promise<void> } }).startViewTransition(apply);
    vt.finished.finally(() => d.classList.remove('theme-anim'));
  } else {
    apply();
  }
}

export function cycleTheme(step = 1) {
  const list = site().themes;
  const i = list.findIndex((t) => t.id === currentTheme());
  const next = list[(i + step + list.length) % list.length]!;
  setTheme(next.id);
}

export function syncThemeLabels() {
  const name = themeName(currentTheme());
  document.querySelectorAll('[data-theme-name]').forEach((el) => (el.textContent = name));
  const meta = document.querySelector('meta[name="theme-color"]');
  const wall = getComputedStyle(document.documentElement).getPropertyValue('--wall').trim();
  if (meta && wall) meta.setAttribute('content', wall);
}
