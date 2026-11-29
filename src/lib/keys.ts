/** Single source of truth for shortcuts shown in the which-key popup and the help sheet. */

export type ActionId =
  | 'ws:home'
  | 'ws:about'
  | 'ws:work'
  | 'ws:projects'
  | 'ws:education'
  | 'ws:contact'
  | 'resume'
  | 'email'
  | 'github'
  | 'linkedin'
  | 'theme-picker'
  | 'finder'
  | 'shell'
  | 'help';

/** Leader key (Space stays a normal page-scroll key). */
export const LEADER_KEY = ',';

export const LEADER: Array<{ key: string; label: string; action: ActionId }> = [
  { key: 'p', label: 'projects', action: 'ws:projects' },
  { key: 'r', label: 'open résumé', action: 'resume' },
  { key: 'c', label: 'contact', action: 'ws:contact' },
  { key: 'e', label: 'copy email', action: 'email' },
  { key: 'g', label: 'GitHub', action: 'github' },
  { key: 'l', label: 'LinkedIn', action: 'linkedin' },
  { key: 't', label: 'pick theme', action: 'theme-picker' },
  { key: 'f', label: 'find anything', action: 'finder' },
  { key: 's', label: 'shell', action: 'shell' },
  { key: 'a', label: 'about', action: 'ws:about' },
  { key: 'w', label: 'work history', action: 'ws:work' },
  { key: 'h', label: 'home', action: 'ws:home' },
];

export const HELP: Array<{ group: string; keys: Array<[string[], string]> }> = [
  {
    group: 'Anywhere',
    keys: [
      [['Ctrl', 'K'], 'fuzzy finder (also /)'],
      [['?'], 'this cheatsheet'],
      [[','], 'leader menu (which-key)'],
      [['t'], 'cycle colorscheme'],
      [['Esc'], 'close / back to NORMAL (also Ctrl C)'],
    ],
  },
  {
    group: 'Home page',
    keys: [
      [['1', '–', '6'], 'jump to section'],
      [['H', 'L'], 'previous / next section'],
      [['h', 'j', 'k', 'l'], 'focus pane left / down / up / right'],
      [['Space', '↑', '↓'], 'scroll the page'],
      [['d', 'u'], 'half-page down / up'],
      [['g', 'g'], 'top'],
      [['G'], 'bottom'],
      [['Enter'], 'open focused item'],
      [[':'], 'focus the shell (also i)'],
    ],
  },
  {
    group: 'Project page',
    keys: [
      [['j', 'k'], 'scroll'],
      [['[', ']'], 'previous / next project'],
      [['q'], 'close, back to projects (also Esc, Ctrl C)'],
    ],
  },
  {
    group: 'Shell & finder',
    keys: [
      [['Tab'], 'complete'],
      [['↑', '↓'], 'history / move selection'],
      [['Ctrl', 'L'], 'clear screen'],
      [['Ctrl', 'C'], 'cancel line'],
    ],
  },
];
