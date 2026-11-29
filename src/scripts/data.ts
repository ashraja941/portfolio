import type { ThemeId } from '../lib/themes';

export interface SiteProject {
  slug: string;
  name: string;
  year: number;
  stack: string[];
  aliases: string[];
  summary: string;
  url: string;
  repo: string;
  live: string;
}
export interface SiteData {
  base: string;
  name: string;
  tagline: string;
  location: string;
  bio: string[];
  skills: Record<string, string[]>;
  contact: { email: string; github: string; linkedin: string; resume: string };
  jobs: Array<{ title: string; company: string; dates: string }>;
  schools: Array<{ degree: string; field: string; institution: string; year: number }>;
  workspaces: ReadonlyArray<{ id: string; num: number; label: string; title: string }>;
  themes: ReadonlyArray<{ id: ThemeId; name: string; mode: 'dark' | 'light' }>;
  projects: SiteProject[];
}

let cached: SiteData | null = null;
export function site(): SiteData {
  if (!cached) {
    const el = document.getElementById('site-data');
    cached = JSON.parse(el?.textContent ?? '{}') as SiteData;
  }
  return cached;
}

export type Mode = 'NORMAL' | 'INSERT' | 'FINDER' | 'LEADER';
export function setMode(mode: Mode) {
  document.documentElement.dataset.mode = mode;
  document.querySelectorAll<HTMLElement>('[data-mode]').forEach((el) => {
    if (el !== document.documentElement) el.textContent = mode === 'LEADER' ? 'SPC' : mode;
  });
}

const FRAMES = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

/** Braille spinner in front of `label`; returns a stop function that restores the old text. */
export function spinner(el: HTMLElement, label: string): () => void {
  const old = el.textContent;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = `… ${label}`;
    return () => (el.textContent = old);
  }
  let i = 0;
  const draw = () => (el.textContent = `${FRAMES[i++ % FRAMES.length]} ${label}`);
  draw();
  const t = window.setInterval(draw, 80);
  return () => {
    window.clearInterval(t);
    el.textContent = old;
  };
}

export const CHECK_SVG =
  '<svg class="check-draw" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.1L13 4.6"/></svg>';

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color'].includes(type);
  }
  return false;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
