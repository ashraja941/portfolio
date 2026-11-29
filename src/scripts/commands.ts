/** Command registry for the shell. The finder reuses `goTo`, `openProject` and friends. */
import { navigate } from 'astro:transitions/client';
import { site, esc, copyText, type SiteProject } from './data';
import { activate, hasDesktop } from './wm';
import { setTheme, currentTheme } from './theme';
import { fuzzy } from './fuzzy';
import type { ThemeId } from '../lib/themes';

export interface IO {
  print(html: string): void;
  text(s: string, cls?: string): void;
  clear(): void;
  history(): string[];
  setCwd(path: string): void;
}

export interface Command {
  name: string;
  desc: string;
  usage?: string;
  hidden?: boolean;
  run(args: string[], io: IO): void | Promise<void>;
  complete?(prefix: string): string[];
}

/* ---------- navigation helpers (shared with finder / keymap) ---------- */

export function goTo(ws: string) {
  if (hasDesktop()) {
    activate(ws);
  } else {
    navigate(`${site().base}${ws === 'home' ? '' : `#${ws}`}`);
  }
}

export function openProject(p: SiteProject) {
  navigate(p.url);
}

export function openExternal(href: string) {
  window.open(href, '_blank', 'noopener');
}

export function findProject(q: string): SiteProject | null {
  const query = q.toLowerCase().replace(/\/$/, '');
  if (!query) return null;
  const list = site().projects;
  const exact = list.find((p) => p.slug === query || p.aliases.includes(query));
  if (exact) return exact;
  let best: SiteProject | null = null;
  let bestScore = -Infinity;
  for (const p of list) {
    for (const key of [p.slug, p.name, ...p.aliases]) {
      const m = fuzzy(query, key);
      if (m && m.score > bestScore) {
        bestScore = m.score;
        best = p;
      }
    }
  }
  return bestScore > query.length * 2 ? best : null;
}

export function findTheme(q: string): ThemeId | null {
  const themes = site().themes;
  const query = q.toLowerCase();
  const exact = themes.find((t) => t.id === query || t.name.toLowerCase() === query);
  if (exact) return exact.id;
  let best: ThemeId | null = null;
  let bestScore = -Infinity;
  for (const t of themes) {
    const m = fuzzy(query, `${t.id} ${t.name}`);
    if (m && m.score > bestScore) {
      bestScore = m.score;
      best = t.id;
    }
  }
  return best;
}

/* ---------- output helpers ---------- */

const run = (cmd: string, label = cmd) => `<button type="button" class="shell-cmd" data-run="${esc(cmd)}">${esc(label)}</button>`;
const link = (href: string, label: string, ext = false) =>
  `<a href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${esc(label)}</a>`;

const DIRS = ['work', 'projects', 'about', 'education', 'contact'];
const FILES = ['about.md', 'skills.txt', 'contact.txt', 'resume.pdf'];

/* ---------- commands ---------- */

export const COMMANDS: Command[] = [
  {
    name: 'help',
    desc: 'list available commands',
    run(_a, io) {
      const rows = COMMANDS.filter((c) => !c.hidden)
        .map((c) => `<div class="row"><span>${run(c.usage ? `${c.name} ` : c.name, c.usage ?? c.name)}</span><span class="c-muted">${esc(c.desc)}</span></div>`)
        .join('');
      io.print(`<div>${rows}</div>`);
      io.print(`<p class="c-muted">Tip: <span class="c-accent">Tab</span> completes, <span class="c-accent">↑/↓</span> walks history, <span class="c-accent">?</span> shows every keyboard shortcut.</p>`);
    },
  },
  {
    name: 'ls',
    desc: 'list directory contents',
    usage: 'ls [dir]',
    complete: (p) => [...DIRS, '~'].filter((d) => d.startsWith(p)),
    run(args, io) {
      const target = (args.find((a) => !a.startsWith('-')) ?? '~').replace(/^~\/?/, '').replace(/\/$/, '');
      if (!target) {
        io.print(
          `<div class="grid">${DIRS.map((d) => `<span>${run(`cd ${d}`, `${d}/`)}</span>`).join('')}${FILES.map((f) => `<span>${run(f === 'resume.pdf' ? 'open resume' : `cat ${f}`, f)}</span>`).join('')}</div>`,
        );
        return;
      }
      if (target === 'projects') {
        io.print(
          `<div class="grid">${site()
            .projects.map((p) => `<span>${run(`open ${p.slug}`, `${p.slug}/`)}</span>`)
            .join('')}</div>`,
        );
        return;
      }
      if (DIRS.includes(target)) {
        io.print(`<p>${run(`cd ${target}`, `${target}/`)} <span class="c-muted">— cd into it to look around</span></p>`);
        return;
      }
      io.text(`ls: cannot access '${target}': No such file or directory`, 'c-red');
    },
  },
  {
    name: 'cd',
    desc: 'switch workspace',
    usage: 'cd <dir>',
    complete: (p) => [...DIRS, '~'].filter((d) => d.startsWith(p)),
    run(args, io) {
      const raw = (args[0] ?? '~').replace(/^~\/?/, '').replace(/\/$/, '');
      const target = raw === '..' || raw === '' ? 'home' : raw === 'edu' ? 'education' : raw;
      if (target !== 'home' && !DIRS.includes(target)) {
        const p = findProject(raw);
        if (p) {
          io.text(`opening ~/projects/${p.slug} …`, 'c-muted');
          window.setTimeout(() => openProject(p), 250);
          return;
        }
        io.text(`cd: no such file or directory: ${raw}`, 'c-red');
        return;
      }
      io.setCwd(target === 'home' ? '~' : `~/${target}`);
      goTo(target);
    },
  },
  {
    name: 'cat',
    desc: 'print a file',
    usage: 'cat <file>',
    complete: (p) => [...FILES, ...site().projects.map((x) => x.slug)].filter((f) => f.startsWith(p)),
    run(args, io) {
      const f = (args[0] ?? '').replace(/\.(md|txt)$/, '');
      const s = site();
      if (!f) return io.text('usage: cat <file>   (try: cat about.md)', 'c-muted');
      if (f === 'about') {
        io.print(`<p class="c-accent">${esc(s.name)}</p><p class="c-accent2">${esc(s.tagline)}</p>`);
        s.bio.forEach((b) => io.text(b));
        return;
      }
      if (f === 'skills') {
        Object.entries(s.skills).forEach(([k, v]) => io.print(`<p><span class="c-purple">${esc(k)}:</span> ${esc(v.join(', '))}</p>`));
        return;
      }
      if (f === 'contact') {
        io.print(`<p>email    ${link(`mailto:${s.contact.email}`, s.contact.email)}</p>`);
        io.print(`<p>linkedin ${link(s.contact.linkedin, s.contact.linkedin, true)}</p>`);
        io.print(`<p>github   ${link(s.contact.github, s.contact.github, true)}</p>`);
        return;
      }
      if (f === 'resume.pdf' || f === 'resume') {
        io.print(`<p class="c-muted">cat: resume.pdf is a binary file. Try ${run('open resume')}</p>`);
        return;
      }
      const p = findProject(f);
      if (p) {
        io.print(`<p class="c-accent">${esc(p.name)} <span class="c-muted">(${p.year})</span></p>`);
        io.text(p.summary);
        io.print(`<p>${run(`open ${p.slug}`, 'open case study →')}</p>`);
        return;
      }
      io.text(`cat: ${args[0]}: No such file or directory`, 'c-red');
    },
  },
  {
    name: 'open',
    desc: 'open a project, resume, github or linkedin',
    usage: 'open <name>',
    complete: (p) => ['resume', 'github', 'linkedin', ...site().projects.map((x) => x.slug)].filter((f) => f.startsWith(p)),
    run(args, io) {
      const what = (args[0] ?? '').toLowerCase();
      const c = site().contact;
      if (!what) return io.text('usage: open <project|resume|github|linkedin>', 'c-muted');
      if (what.startsWith('resume')) return (io.text('opening resume.pdf …', 'c-muted'), openExternal(c.resume));
      if (what === 'github') return (io.text('opening GitHub …', 'c-muted'), openExternal(c.github));
      if (what === 'linkedin') return (io.text('opening LinkedIn …', 'c-muted'), openExternal(c.linkedin));
      const p = findProject(what);
      if (!p) return io.text(`open: no such project: ${what}   (try: ls projects)`, 'c-red');
      io.text(`opening ~/projects/${p.slug} …`, 'c-muted');
      window.setTimeout(() => openProject(p), 250);
    },
  },
  {
    name: 'theme',
    desc: 'list or switch colorschemes',
    usage: 'theme [name]',
    complete: (p) => site().themes.map((t) => t.id).filter((t) => t.startsWith(p)),
    run(args, io) {
      if (!args.length) {
        const cur = currentTheme();
        io.print(
          `<div class="grid">${site()
            .themes.map((t) => `<span>${t.id === cur ? '<span class="c-green">●</span> ' : '  '}${run(`theme ${t.id}`, t.id)}</span>`)
            .join('')}</div>`,
        );
        return;
      }
      const id = findTheme(args.join(' '));
      if (!id) return io.text(`theme: unknown theme '${args.join(' ')}'`, 'c-red');
      setTheme(id);
      io.text(`colorscheme → ${id}`, 'c-green');
    },
  },
  {
    name: 'resume',
    desc: 'open my résumé (PDF)',
    run(_a, io) {
      io.text('opening resume.pdf …', 'c-muted');
      openExternal(site().contact.resume);
    },
  },
  {
    name: 'email',
    desc: 'copy my email address',
    async run(_a, io) {
      const e = site().contact.email;
      const ok = await copyText(e);
      io.print(`<p>${ok ? '<span class="c-green">copied ✓</span> ' : ''}${link(`mailto:${e}`, e)}</p>`);
    },
  },
  {
    name: 'whoami',
    desc: 'who is this?',
    run(_a, io) {
      const s = site();
      io.print(`<p><span class="c-accent">${esc(s.name)}</span> — ${esc(s.tagline)}</p><p class="c-muted">${esc(s.location)}</p>`);
    },
  },
  {
    name: 'neofetch',
    desc: 'system info',
    run(_a, io) {
      const s = site();
      const lines: Array<[string, string]> = [
        ['Name', s.name],
        ['Role', s.tagline],
        ['Location', s.location],
        ['Latest', s.jobs[0] ? `${s.jobs[0].title} @ ${s.jobs[0].company}` : ''],
        ['Projects', String(s.projects.length)],
        ['Theme', s.themes.find((t) => t.id === currentTheme())?.name ?? ''],
      ];
      io.print(lines.map(([k, v]) => `<div class="row"><span class="c-accent">${k}</span><span>${esc(v)}</span></div>`).join(''));
    },
  },
  {
    name: 'history',
    desc: 'show command history',
    run(_a, io) {
      const h = io.history();
      if (!h.length) return io.text('(empty)', 'c-muted');
      io.print(h.map((c, i) => `<p><span class="c-muted">${String(i + 1).padStart(4)}</span>  ${run(c)}</p>`).join(''));
    },
  },
  { name: 'clear', desc: 'clear the screen (Ctrl+L)', run: (_a, io) => io.clear() },
  { name: 'pwd', desc: 'print working directory', hidden: true, run: (_a, io) => io.text('/home/ashwin/portfolio') },
  { name: 'echo', desc: 'print text', hidden: true, run: (a, io) => io.text(a.join(' ')) },
  { name: 'date', desc: 'print the date', hidden: true, run: (_a, io) => io.text(new Date().toString()) },
  {
    name: 'sudo',
    desc: 'try it',
    usage: 'sudo hire-me',
    complete: (p) => ['hire-me'].filter((x) => x.startsWith(p)),
    run(args, io) {
      if (args[0] === 'hire-me') {
        io.text('[sudo] password for recruiter: ********', 'c-muted');
        window.setTimeout(() => io.text('✔ access granted. Opening ~/contact …', 'c-green'), 450);
        window.setTimeout(() => goTo('contact'), 1100);
        return;
      }
      io.text(`${site().name.split(' ')[0]?.toLowerCase()} is not in the sudoers file. This incident will be reported.`, 'c-red');
    },
  },
  { name: 'exit', desc: 'leave', hidden: true, run: (_a, io) => io.print(`<p>There is no exit. Try ${run('ls projects')} instead.</p>`) },
  { name: 'rm', desc: 'remove', hidden: true, run: (_a, io) => io.text('rm: permission denied. Nice try.', 'c-red') },
  { name: 'vim', desc: 'editor', hidden: true, run: (_a, io) => io.text("You're already in it. Press ? for the keymap (and :q never worked anyway).", 'c-muted') },
  { name: 'nvim', desc: 'editor', hidden: true, run: (a, io) => COMMANDS.find((c) => c.name === 'vim')!.run(a, io) },
  { name: 'man', desc: 'manual', hidden: true, run: (a, io) => COMMANDS[0]!.run(a, io) },
];

export function getCommand(name: string): Command | undefined {
  return COMMANDS.find((c) => c.name === name);
}

export function suggest(name: string): string | null {
  let best: string | null = null;
  let bestScore = -Infinity;
  for (const c of COMMANDS) {
    const m = fuzzy(name, c.name);
    if (m && m.score > bestScore) {
      bestScore = m.score;
      best = c.name;
    }
  }
  return best && bestScore > name.length * 1.5 ? best : null;
}
