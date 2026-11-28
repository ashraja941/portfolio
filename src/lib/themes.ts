export const THEMES = [
  { id: 'gruvbox-dark', name: 'Gruvbox Dark', mode: 'dark' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', mode: 'dark' },
  { id: 'tokyo-night', name: 'Tokyo Night', mode: 'dark' },
  { id: 'rose-pine', name: 'Rosé Pine', mode: 'dark' },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', mode: 'light' },
  { id: 'gruvbox-light', name: 'Gruvbox Light', mode: 'light' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
export const DEFAULT_DARK: ThemeId = 'gruvbox-dark';
export const DEFAULT_LIGHT: ThemeId = 'catppuccin-latte';
