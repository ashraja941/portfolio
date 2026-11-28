import { COMMANDS, getCommand, suggest, type IO } from './commands';
import { esc } from './data';

const HISTORY_KEY = 'shell-history';
let history: string[] = [];
try {
  history = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? '[]');
} catch {
  history = [];
}
let cwd = '~';

export function focusShell(): boolean {
  const input = document.querySelector<HTMLInputElement>('[data-shell-input]');
  if (!input) return false;
  const ws = input.closest<HTMLElement>('section[data-ws]');
  if (ws && !ws.classList.contains('is-active') && document.documentElement.classList.contains('wm')) return false;
  input.focus({ preventScroll: true });
  if (!document.documentElement.classList.contains('wm')) input.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return true;
}

export function initShell(signal: AbortSignal) {
  const root = document.querySelector<HTMLElement>('[data-shell]');
  if (!root) return;
  const out = root.querySelector<HTMLElement>('[data-shell-out]')!;
  const form = root.querySelector<HTMLFormElement>('[data-shell-form]')!;
  const input = root.querySelector<HTMLInputElement>('[data-shell-input]')!;
  const cwdEl = root.querySelector<HTMLElement>('[data-shell-cwd]');
  const scroller = root.closest<HTMLElement>('.pane-body');
  let hIndex = history.length;
  let draft = '';

  const login = root.querySelector('[data-last-login]');
  if (login) {
    const d = new Date();
    login.textContent = `Last login: ${d.toDateString()} ${d.toTimeString().slice(0, 5)} on ttys001`;
  }
  if (cwdEl) cwdEl.textContent = cwd;

  const scrollDown = () => {
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  };
  const io: IO = {
    print(html) {
      const div = document.createElement('div');
      div.innerHTML = html;
      out.append(...div.childNodes);
      scrollDown();
    },
    text(s, cls) {
      const p = document.createElement('p');
      if (cls) p.className = cls;
      p.textContent = s;
      out.append(p);
      scrollDown();
    },
    clear() {
      out.replaceChildren();
    },
    history: () => history.slice(),
    setCwd(path) {
      cwd = path;
      if (cwdEl) cwdEl.textContent = path;
    },
  };

  async function exec(line: string) {
    const trimmed = line.trim();
    io.print(`<p class="cmd-echo"><span class="c-purple">${esc(cwd)}</span> <span class="c-accent">❯</span> ${esc(trimmed)}</p>`);
    if (!trimmed) return;
    if (history[history.length - 1] !== trimmed) history.push(trimmed);
    history = history.slice(-50);
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      /* ignore */
    }
    hIndex = history.length;
    const [name = '', ...args] = trimmed.split(/\s+/);
    const cmd = getCommand(name.toLowerCase());
    if (!cmd) {
      const s = suggest(name.toLowerCase());
      io.print(
        `<p class="c-red">zsh: command not found: ${esc(name)}</p>${s ? `<p class="c-muted">did you mean <button type="button" class="shell-cmd" data-run="${esc(s)}">${esc(s)}</button>? or try <button type="button" class="shell-cmd" data-run="help">help</button></p>` : ''}`,
      );
      return;
    }
    await cmd.run(args, io);
  }

  function complete() {
    const value = input.value;
    const parts = value.split(/\s+/);
    let candidates: string[];
    let prefix: string;
    if (parts.length <= 1) {
      prefix = parts[0] ?? '';
      candidates = COMMANDS.filter((c) => !c.hidden && c.name.startsWith(prefix)).map((c) => c.name);
    } else {
      const cmd = getCommand(parts[0]!);
      prefix = parts[parts.length - 1] ?? '';
      candidates = cmd?.complete?.(prefix) ?? [];
    }
    if (!candidates.length) return;
    const head = parts.length <= 1 ? '' : parts.slice(0, -1).join(' ') + ' ';
    if (candidates.length === 1) {
      input.value = `${head}${candidates[0]} `;
      return;
    }
    // extend to the longest common prefix, then list options
    let common = candidates[0]!;
    for (const c of candidates) while (!c.startsWith(common)) common = common.slice(0, -1);
    if (common.length > prefix.length) input.value = head + common;
    else
      io.print(
        `<div class="grid">${candidates.map((c) => `<span class="c-muted">${esc(c)}</span>`).join('')}</div>`,
      );
  }

  form.addEventListener(
    'submit',
    (e) => {
      e.preventDefault();
      const line = input.value;
      input.value = '';
      void exec(line);
    },
    { signal },
  );

  input.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Tab' && !e.shiftKey) {
        if (!input.value) return; // let Tab move focus normally on an empty prompt
        e.preventDefault();
        complete();
      } else if (e.key === 'ArrowUp') {
        if (!history.length) return;
        e.preventDefault();
        if (hIndex === history.length) draft = input.value;
        hIndex = Math.max(0, hIndex - 1);
        input.value = history[hIndex] ?? '';
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        hIndex = Math.min(history.length, hIndex + 1);
        input.value = hIndex === history.length ? draft : (history[hIndex] ?? '');
      } else if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        io.clear();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'c' && input.selectionStart === input.selectionEnd) {
        e.preventDefault();
        io.print(`<p><span class="c-purple">${esc(cwd)}</span> <span class="c-accent">❯</span> ${esc(input.value)}<span class="c-muted">^C</span></p>`);
        input.value = '';
      }
    },
    { signal },
  );

  // Clickable commands anywhere in the output.
  out.addEventListener(
    'click',
    (e) => {
      const btn = (e.target as Element).closest<HTMLElement>('[data-run]');
      if (!btn) return;
      void exec(btn.dataset.run ?? '');
      input.focus({ preventScroll: true });
    },
    { signal },
  );

  // Clicking empty space in the terminal focuses the prompt (unless selecting text).
  root.addEventListener(
    'click',
    (e) => {
      if ((e.target as Element).closest('a, button, input')) return;
      if (window.getSelection()?.toString()) return;
      input.focus({ preventScroll: true });
    },
    { signal },
  );
}
