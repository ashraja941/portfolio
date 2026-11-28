import { navigate } from 'astro:transitions/client';
import { site, esc, setMode, copyText } from './data';
import { fuzzy, highlight } from './fuzzy';
import { goTo, openExternal } from './commands';
import { currentTheme, setTheme } from './theme';
import { focusShell } from './shell';
import type { ThemeId } from '../lib/themes';

interface Item {
  id: string;
  kind: 'project' | 'section' | 'action' | 'theme' | 'work';
  icon: string;
  title: string;
  keywords: string;
  preview: () => string;
  run: () => void;
  theme?: ThemeId;
}

let dialog: HTMLDialogElement | null = null;
let input: HTMLInputElement | null = null;
let list: HTMLUListElement | null = null;
let preview: HTMLElement | null = null;
let count: HTMLElement | null = null;
let items: Item[] = [];
let results: Array<{ item: Item; positions: number[] }> = [];
let sel = 0;
let scope: 'all' | 'theme' = 'all';
let themeBefore: ThemeId | null = null;
let chosen = false;

export const finderOpen = () => !!dialog?.open;

const SECTION_DESC: Record<string, string> = {
  home: 'neofetch, the shell, and featured projects',
  about: 'bio and skills',
  work: 'experience as a git log',
  projects: 'every project as a tiled pane',
  education: 'degrees and coursework',
  contact: 'email, LinkedIn, GitHub, résumé',
};

function buildItems(): Item[] {
  const s = site();
  const out: Item[] = [];
  for (const p of s.projects) {
    out.push({
      id: `p:${p.slug}`,
      kind: 'project',
      icon: '◆',
      title: p.name,
      keywords: `${p.slug} ${p.aliases.join(' ')} ${p.stack.join(' ')}`,
      preview: () =>
        `<h3>${esc(p.name)}</h3><p class="c-muted">~/projects/${esc(p.slug)} · ${p.year}</p><p class="prose">${esc(p.summary)}</p><ul class="tags">${p.stack.map((t) => `<li class="tag">${esc(t)}</li>`).join('')}</ul>`,
      run: () => navigate(p.url),
    });
  }
  for (const w of s.workspaces) {
    out.push({
      id: `s:${w.id}`,
      kind: 'section',
      icon: String(w.num),
      title: w.id === 'home' ? '~ (home)' : `~/${w.title}`,
      keywords: `${w.id} ${w.label} section workspace`,
      preview: () => `<h3>${w.id === 'home' ? '~' : `~/${esc(w.title)}`}</h3><p>${esc(SECTION_DESC[w.id] ?? '')}</p><p class="c-muted">Shortcut: press <span class="kbd">${w.num}</span></p>`,
      run: () => goTo(w.id),
    });
  }
  for (const j of s.jobs) {
    out.push({
      id: `w:${j.title}${j.company}`,
      kind: 'work',
      icon: '●',
      title: `${j.title} @ ${j.company}`,
      keywords: 'experience job work',
      preview: () => `<h3>${esc(j.title)}</h3><p>${esc(j.company)}</p><p class="c-muted">${esc(j.dates)}</p>`,
      run: () => goTo('work'),
    });
  }
  const c = s.contact;
  const actions: Array<[string, string, string, () => void, string]> = [
    ['resume', 'Open résumé (PDF)', 'cv pdf download', () => openExternal(c.resume), 'Opens resume.pdf in a new tab.'],
    ['email', `Copy email — ${c.email}`, 'mail contact', () => void copyText(c.email), 'Copies my email address to your clipboard.'],
    ['github', 'GitHub profile', 'code repos', () => openExternal(c.github), esc(c.github)],
    ['linkedin', 'LinkedIn profile', 'social', () => openExternal(c.linkedin), esc(c.linkedin)],
    ['shell', 'Focus the shell', 'terminal command prompt zsh', () => (focusShell() ? undefined : goTo('home')), 'Jump to the interactive shell on the home workspace. Shortcut: <span class="kbd">:</span>'],
    ['keys', 'Keyboard shortcuts', 'help keymap cheatsheet', () => document.dispatchEvent(new CustomEvent('portfolio:help')), 'Every shortcut on one sheet. Shortcut: <span class="kbd">?</span>'],
    ['theme', 'Change colorscheme…', 'theme color dark light', () => window.setTimeout(() => openFinder('theme'), 0), 'Browse colorschemes with a live preview.'],
  ];
  for (const [id, title, kw, run, desc] of actions) {
    out.push({ id: `a:${id}`, kind: 'action', icon: '❯', title, keywords: kw, preview: () => `<h3>${esc(title)}</h3><p>${desc}</p>`, run });
  }
  for (const t of s.themes) {
    out.push({
      id: `t:${t.id}`,
      kind: 'theme',
      icon: '◐',
      title: `Theme: ${t.name}`,
      keywords: `${t.id} ${t.mode} colorscheme`,
      theme: t.id,
      preview: () =>
        `<h3>${esc(t.name)}</h3><div class="theme-demo" data-theme="${t.id}"><p><span class="c-green">ashwin</span>@<span class="c-blue">portfolio</span> <span class="c-purple">~</span> <span class="c-accent">❯</span> theme ${t.id}</p><p class="c-muted">${t.mode} · preview applies live</p><div class="swatches">${['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple'].map((v) => `<span style="background:var(--${v})"></span>`).join('')}</div></div>`,
      run: () => setTheme(t.id),
    });
  }
  return out;
}

function filter(q: string) {
  const pool = scope === 'theme' ? items.filter((i) => i.kind === 'theme') : items;
  if (!q.trim()) {
    results = pool.map((item) => ({ item, positions: [] }));
  } else {
    const scored: Array<{ item: Item; positions: number[]; score: number }> = [];
    for (const item of pool) {
      const mt = fuzzy(q, item.title);
      const mk = fuzzy(q, item.keywords);
      if (mt) scored.push({ item, positions: mt.positions, score: mt.score + (item.kind === 'project' ? 1 : 0) });
      else if (mk) scored.push({ item, positions: [], score: mk.score - 3 });
    }
    scored.sort((a, b) => b.score - a.score);
    results = scored;
  }
  sel = 0;
  if (scope === 'theme' && !q.trim()) {
    const cur = results.findIndex((r) => r.item.theme === (themeBefore ?? currentTheme()));
    if (cur >= 0) sel = cur;
  }
  render();
}

function render() {
  if (!list || !preview || !input || !count) return;
  if (!results.length) {
    list.innerHTML = `<li class="empty" role="option" aria-selected="false">No matches. Try “sql”, “rag” or “theme”.</li>`;
    preview.innerHTML = '';
    input.removeAttribute('aria-activedescendant');
    count.textContent = '0';
    return;
  }
  count.textContent = `${results.length}/${scope === 'theme' ? results.length : items.length}`;
  list.innerHTML = results
    .map(
      ({ item, positions }, i) =>
        `<li id="fi-${i}" role="option" aria-selected="${i === sel}" data-i="${i}"><span class="ico">${esc(item.icon)}</span><span class="ttl">${highlight(item.title, positions, esc)}</span><span class="kind">${item.kind}</span></li>`,
    )
    .join('');
  updateSelection(false);
}

function updateSelection(rerenderList = true) {
  if (!list || !preview || !input) return;
  if (rerenderList) {
    list.querySelectorAll('li[data-i]').forEach((li) => li.setAttribute('aria-selected', String(Number((li as HTMLElement).dataset.i) === sel)));
  }
  const li = list.querySelector<HTMLElement>(`#fi-${sel}`);
  li?.scrollIntoView({ block: 'nearest' });
  input.setAttribute('aria-activedescendant', `fi-${sel}`);
  const r = results[sel];
  if (!r) return;
  preview.innerHTML = r.item.preview();
  // Live theme preview (Telescope colorscheme picker style).
  if (r.item.theme) setTheme(r.item.theme, { persist: false, animate: false });
  else if (themeBefore && currentTheme() !== themeBefore) setTheme(themeBefore, { persist: false, animate: false });
}

function move(step: number) {
  if (!results.length) return;
  sel = (sel + step + results.length) % results.length;
  updateSelection();
}

function choose(i = sel) {
  const r = results[i];
  if (!r) return;
  chosen = true;
  closeFinder();
  r.item.run();
}

export function openFinder(mode: 'all' | 'theme' = 'all') {
  if (!dialog || !input) return;
  scope = mode;
  chosen = false;
  themeBefore = currentTheme();
  items = buildItems();
  input.value = '';
  input.placeholder = mode === 'theme' ? 'colorscheme…' : 'projects, sections, commands, themes…';
  if (!dialog.open) dialog.showModal();
  setMode('FINDER');
  input.focus();
  filter('');
}

export function closeFinder() {
  if (dialog?.open) dialog.close();
}

export function toggleFinder() {
  if (finderOpen()) closeFinder();
  else openFinder();
}

export function initFinder(signal: AbortSignal) {
  dialog = document.querySelector<HTMLDialogElement>('[data-finder]');
  input = dialog?.querySelector<HTMLInputElement>('[data-finder-input]') ?? null;
  list = dialog?.querySelector<HTMLUListElement>('[data-finder-list]') ?? null;
  preview = dialog?.querySelector<HTMLElement>('[data-finder-preview]') ?? null;
  count = dialog?.querySelector<HTMLElement>('[data-finder-count]') ?? null;
  if (!dialog || !input || !list) return;

  input.addEventListener('input', () => filter(input!.value), { signal });
  input.addEventListener(
    'keydown',
    (e) => {
      const k = e.key;
      if (k === 'ArrowDown' || (e.ctrlKey && (k === 'n' || k === 'j'))) {
        e.preventDefault();
        move(1);
      } else if (k === 'ArrowUp' || (e.ctrlKey && k === 'p')) {
        e.preventDefault();
        move(-1);
      } else if (k === 'PageDown') {
        e.preventDefault();
        move(8);
      } else if (k === 'PageUp') {
        e.preventDefault();
        move(-8);
      } else if (k === 'Enter') {
        e.preventDefault();
        choose();
      }
    },
    { signal },
  );
  list.addEventListener(
    'mousemove',
    (e) => {
      const li = (e.target as Element).closest<HTMLElement>('li[data-i]');
      if (!li) return;
      const i = Number(li.dataset.i);
      if (i !== sel) {
        sel = i;
        updateSelection();
      }
    },
    { signal },
  );
  list.addEventListener(
    'click',
    (e) => {
      const li = (e.target as Element).closest<HTMLElement>('li[data-i]');
      if (li) choose(Number(li.dataset.i));
    },
    { signal },
  );
  // Click on the backdrop closes.
  dialog.addEventListener(
    'click',
    (e) => {
      if (e.target === dialog) closeFinder();
    },
    { signal },
  );
  dialog.addEventListener(
    'close',
    () => {
      // Escape / backdrop: undo any live theme preview.
      if (!chosen && themeBefore && currentTheme() !== themeBefore) setTheme(themeBefore, { persist: false, animate: false });
      setMode('NORMAL');
    },
    { signal },
  );
}
