/**
 * Central keyboard dispatcher. Rules:
 *  - Standard keys (Tab, Enter, Space on controls, arrows) keep their native behaviour.
 *  - Nothing fires while typing in an input, or with Alt/Ctrl/Meta held (except Ctrl/⌘+K).
 *  - Every shortcut also has a clickable equivalent.
 */
import { navigate } from 'astro:transitions/client';
import { LEADER, LEADER_KEY, type ActionId } from '../lib/keys';
import { site, setMode, isTypingTarget, copyText, CHECK_SVG } from './data';
import { closeFinder, finderOpen, openFinder, toggleFinder } from './finder';
import { focusShell } from './shell';
import { goTo, openExternal } from './commands';
import { cycleTheme } from './theme';
import { activateByNumber, activateRelative, currentPane, focusTarget, hasDesktop, moveFocus, panes, scrollBy } from './wm';

/* ---------- toasts ---------- */

export function toast(msg: string, check = false) {
  let el = document.querySelector<HTMLElement>('[data-toast]');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.dataset.toast = '';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = msg;
  if (check) el.insertAdjacentHTML('beforeend', ` ${CHECK_SVG}`);
  el.classList.remove('is-on');
  void el.offsetWidth;
  el.classList.add('is-on');
  window.clearTimeout(Number(el.dataset.t));
  el.dataset.t = String(window.setTimeout(() => el!.classList.remove('is-on'), 1800));
}

/* ---------- overlays ---------- */

const helpDialog = () => document.querySelector<HTMLDialogElement>('[data-help]');
const helpOpen = () => !!helpDialog()?.open;

export function openHelp() {
  const d = helpDialog();
  if (d && !d.open) d.showModal();
}
export function toggleHelp() {
  const d = helpDialog();
  if (!d) return;
  if (d.open) d.close();
  else d.showModal();
}

/* ---------- actions ---------- */

export const actions: Record<ActionId, () => void> = {
  'ws:home': () => goTo('home'),
  'ws:about': () => goTo('about'),
  'ws:work': () => goTo('work'),
  'ws:projects': () => goTo('projects'),
  'ws:education': () => goTo('education'),
  'ws:contact': () => goTo('contact'),
  resume: () => openExternal(site().contact.resume),
  email: () => {
    void copyText(site().contact.email).then((ok) => ok ? toast(`copied ${site().contact.email}`, true) : toast(site().contact.email));
  },
  github: () => openExternal(site().contact.github),
  linkedin: () => openExternal(site().contact.linkedin),
  'theme-picker': () => openFinder('theme'),
  finder: () => openFinder(),
  shell: () => shell(),
  help: () => openHelp(),
};

function shell() {
  if (focusShell()) return;
  if (hasDesktop()) {
    goTo('home');
    window.setTimeout(focusShell, 260);
  } else {
    try {
      sessionStorage.setItem('focus-shell', '1');
    } catch {
      /* ignore */
    }
    navigate(site().base);
  }
}

/* ---------- leader (which-key) ---------- */

let leader = false;
let leaderTimer = 0;
const whichkey = () => document.querySelector<HTMLElement>('[data-whichkey]');

function startLeader() {
  leader = true;
  setMode('LEADER');
  leaderTimer = window.setTimeout(() => {
    const wk = whichkey();
    if (wk) wk.hidden = false;
  }, 280);
}

export function endLeader() {
  leader = false;
  window.clearTimeout(leaderTimer);
  const wk = whichkey();
  if (wk) wk.hidden = true;
  setMode(isTypingTarget(document.activeElement) ? 'INSERT' : 'NORMAL');
}

export function runLeader(key: string) {
  const item = LEADER.find((l) => l.key === key);
  endLeader();
  if (item) actions[item.action]();
}

/* ---------- project page helpers ---------- */

function caseData() {
  return document.querySelector<HTMLElement>('[data-case]')?.dataset;
}

function backToProjects() {
  navigate(`${site().base}#projects`);
}

/** True if the user has text selected (page text or inside a text field): Ctrl+C should copy. */
function hasSelection(target: EventTarget | null) {
  if ((window.getSelection()?.toString() ?? '') !== '') return true;
  const el = target as HTMLInputElement | null;
  return !!el && typeof el.selectionStart === 'number' && el.selectionStart !== el.selectionEnd;
}

/* ---------- dispatcher ---------- */

let pendingG = 0;
const INTERACTIVE = 'a[href], button, summary, select, [role="button"], [role="option"], input, textarea, label';

function onKeydown(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing) return;
  const k = e.key;
  document.documentElement.classList.remove('boot');

  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && k.toLowerCase() === 'k') {
    e.preventDefault();
    endLeader();
    if (helpOpen()) helpDialog()?.close();
    toggleFinder();
    return;
  }
  // Ctrl+C closes things, like in Vim: the finder, help, leader menu, or a project page.
  // If text is selected it stays a normal copy.
  if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && k.toLowerCase() === 'c' && !hasSelection(e.target)) {
    if (finderOpen()) {
      e.preventDefault();
      return closeFinder();
    }
    if (helpOpen()) {
      e.preventDefault();
      return helpDialog()?.close();
    }
    if (leader) {
      e.preventDefault();
      return endLeader();
    }
    if (!isTypingTarget(e.target as Element | null) && caseData()) {
      e.preventDefault();
      return backToProjects();
    }
  }
  if (finderOpen()) return; // the finder handles its own keys
  if (helpOpen()) {
    if (k === '?' || k === 'q') {
      e.preventDefault();
      helpDialog()?.close();
    }
    return;
  }
  if (leader) {
    e.preventDefault();
    if (k === 'Escape' || k === LEADER_KEY) return endLeader();
    if (k.length === 1 || k === '?') return k === '?' ? (endLeader(), openHelp()) : runLeader(k);
    return endLeader();
  }

  const target = e.target as Element | null;
  if (isTypingTarget(target)) {
    if (k === 'Escape') {
      e.preventDefault();
      (target as HTMLElement).blur();
      const pane = target?.closest<HTMLElement>('[data-pane]');
      if (pane) focusTarget(pane).focus({ preventScroll: true });
      setMode('NORMAL');
    }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const onControl = !!target?.closest?.(INTERACTIVE);
  const isCase = !!caseData();
  const home = hasDesktop();
  const handled = () => e.preventDefault();

  // "gg"
  if (k === 'g') {
    handled();
    const now = Date.now();
    if (now - pendingG < 500) {
      pendingG = 0;
      scrollBy('top');
    } else pendingG = now;
    return;
  }
  pendingG = 0;

  switch (k) {
    case '/':
      handled();
      return openFinder();
    case '?':
      handled();
      return toggleHelp();
    case ':':
    case 'i':
      handled();
      return shell();
    case LEADER_KEY:
      handled();
      return startLeader();
    case 't':
      handled();
      return cycleTheme(1);
    case 'T':
      handled();
      return cycleTheme(-1);
    case 'G':
      handled();
      return scrollBy('bottom');
    case 'd':
      handled();
      return scrollBy('half-down');
    case 'u':
      handled();
      return scrollBy('half-up');
    case 'Escape':
      if (isCase) {
        handled();
        return backToProjects();
      }
      endLeader();
      return;
  }

  if (/^[1-6]$/.test(k)) {
    handled();
    if (home) return activateByNumber(Number(k));
    const ws = site().workspaces[Number(k) - 1];
    if (ws) goTo(ws.id);
    return;
  }

  if (isCase) {
    const data = caseData()!;
    switch (k) {
      case 'j':
        handled();
        return scrollBy('down');
      case 'k':
        handled();
        return scrollBy('up');
      case 'q':
      case 'Backspace':
        handled();
        return backToProjects();
      case '[':
        if (data.prev) {
          handled();
          navigate(data.prev);
        }
        return;
      case ']':
        if (data.next) {
          handled();
          navigate(data.next);
        }
        return;
    }
    return;
  }

  if (home) {
    switch (k) {
      case 'h':
      case 'j':
      case 'k':
      case 'l':
        handled();
        return moveFocus(k);
      case 'H':
        handled();
        return activateRelative(-1);
      case 'L':
        handled();
        return activateRelative(1);
      case 'Enter': {
        if (onControl) return;
        const pane = currentPane();
        const primary = pane?.querySelector<HTMLElement>('[data-primary]');
        if (primary) {
          handled();
          primary.click();
        }
        return;
      }
    }
  }
}

let installed = false;
export function installKeymap() {
  if (installed) return;
  installed = true;
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('pointerdown', () => document.documentElement.classList.remove('boot'), { passive: true });

  // which-key popup is clickable too
  document.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-leader]');
    if (btn) return runLeader(btn.dataset.leader ?? '');
    if (leader && !(e.target as Element).closest('[data-whichkey]')) endLeader();

    const action = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (action) {
      const a = action.dataset.action;
      if (a === 'finder') openFinder();
      else if (a === 'help') toggleHelp();
      else if (a === 'theme-cycle') cycleTheme(1);
      else if (a === 'email') actions.email();
    }
    if ((e.target as Element).closest('[data-help-close]')) helpDialog()?.close();
    if ((e.target as Element).closest('[data-finder-close]')) closeFinder();
    // backdrop click closes help
    if (e.target === helpDialog()) helpDialog()?.close();
  });

  document.addEventListener('portfolio:help', () => openHelp());

  // Mode indicator follows focus.
  document.addEventListener('focusin', (e) => {
    if (finderOpen() || leader) return;
    setMode(isTypingTarget(e.target) ? 'INSERT' : 'NORMAL');
  });
  document.addEventListener('focusout', () => {
    window.setTimeout(() => {
      if (!finderOpen() && !leader && !isTypingTarget(document.activeElement)) setMode('NORMAL');
    }, 0);
  });
}

export { panes };
