import { getCollection, type CollectionEntry } from 'astro:content';
import profile from '../data/profile.json';

export { profile };
export type Profile = typeof profile;
export type Project = CollectionEntry<'projects'>;
export { splitMetrics } from './text';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Build an internal URL that respects the deploy base path ("/portfolio"). */
export function url(path = ''): string {
  if (/^(https?:|mailto:)/.test(path)) return path;
  const clean = path.replace(/^\//, '');
  return clean ? `${BASE}/${clean}` : `${BASE}/`;
}

export async function getProjects(): Promise<Project[]> {
  const all = await getCollection('projects');
  return all.sort((a, b) => a.data.order - b.data.order);
}

export function projectUrl(p: Project): string {
  return url(`projects/${p.id}/`);
}

/** First paragraph of a project's markdown body, used as its one-line summary. */
export function summaryOf(p: Project): string {
  const body = (p.body ?? '').replace(/<!--[\s\S]*?-->/g, '').trim();
  return body.split(/\n\s*\n/)[0]?.replace(/\s+/g, ' ').trim() ?? '';
}

/** Short, stable pseudo commit hash for the git-log view. */
export function shortHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtMonth(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return ym;
  return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** Ordered by hiring value: who → experience → projects → about → education → contact. */
export const WORKSPACES = [
  { id: 'home', num: 1, label: '~', title: 'home' },
  { id: 'work', num: 2, label: 'work', title: 'work' },
  { id: 'projects', num: 3, label: 'projects', title: 'projects' },
  { id: 'about', num: 4, label: 'about', title: 'about' },
  { id: 'education', num: 5, label: 'edu', title: 'education' },
  { id: 'contact', num: 6, label: 'contact', title: 'contact' },
] as const;

export const firstName = profile.full_name.split(' ')[0];
export const resumeUrl = url(profile.contact.resume_pdf_url);

/** Resolve a highlight's source ("work", "education", "project:<slug>") to a link. */
export function sourceUrl(source: string): string {
  return source.startsWith('project:') ? url(`projects/${source.slice(8)}/`) : `#${source}`;
}

/** Format a GPA for display: 4 → "4.0", 9.68 → "9.68". */
export function fmtGpa(gpa: number): string {
  return Number.isInteger(gpa) ? gpa.toFixed(1) : String(gpa);
}
