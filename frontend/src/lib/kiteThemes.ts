export interface KiteTheme {
  id: string;
  label: string;
  /** CSS custom properties applied to the terminal surface; null uses site tokens. */
  vars: Record<string, string> | null;
}

const theme = (
  id: string,
  label: string,
  vars: { bg: string; panel: string; text: string; muted: string; dim: string; line: string; line2: string; accent: string; up: string; down: string; amber: string },
): KiteTheme => ({
  id,
  label,
  vars: {
    '--bg': vars.bg,
    '--bg2': vars.bg,
    '--panel': vars.panel,
    '--panel2': vars.panel,
    '--text': vars.text,
    '--muted': vars.muted,
    '--dim': vars.dim,
    '--line': vars.line,
    '--line2': vars.line2,
    '--accent': vars.accent,
    '--up': vars.up,
    '--down': vars.down,
    '--amber': vars.amber,
  },
});

/** 22 terminal themes, applied only inside the Kite CLI terminal surface. */
export const KITE_THEMES: KiteTheme[] = [
  { id: 'paper', label: 'Paper', vars: null },
  theme('midnight', 'Midnight', { bg: '#0d1117', panel: '#11161f', text: '#e6edf3', muted: '#9aa7b4', dim: '#6e7a88', line: '#222b36', line2: '#34404d', accent: '#6aa8ff', up: '#3fb984', down: '#f47067', amber: '#d29922' }),
  theme('nord', 'Nord', { bg: '#242933', panel: '#2e3440', text: '#eceff4', muted: '#b9c2d0', dim: '#7d8799', line: '#3b4252', line2: '#4c566a', accent: '#88c0d0', up: '#a3be8c', down: '#bf616a', amber: '#ebcb8b' }),
  theme('dracula', 'Dracula', { bg: '#1e1f29', panel: '#282a36', text: '#f8f8f2', muted: '#b8b9c7', dim: '#7d7f92', line: '#383a4a', line2: '#4b4d63', accent: '#bd93f9', up: '#50fa7b', down: '#ff5555', amber: '#f1fa8c' }),
  theme('gruvbox', 'Gruvbox', { bg: '#1d2021', panel: '#282828', text: '#ebdbb2', muted: '#bdae93', dim: '#928374', line: '#3c3836', line2: '#504945', accent: '#fabd2f', up: '#b8bb26', down: '#fb4934', amber: '#fe8019' }),
  theme('monokai', 'Monokai', { bg: '#1b1b17', panel: '#272822', text: '#f8f8f2', muted: '#c5c5b8', dim: '#8c8c80', line: '#3b3c35', line2: '#54554b', accent: '#66d9ef', up: '#a6e22e', down: '#f92672', amber: '#e6db74' }),
  theme('solarized-dark', 'Solarized Dark', { bg: '#00212b', panel: '#002b36', text: '#eee8d5', muted: '#93a1a1', dim: '#657b83', line: '#073642', line2: '#0d4b5a', accent: '#268bd2', up: '#859900', down: '#dc322f', amber: '#b58900' }),
  theme('solarized-light', 'Solarized Light', { bg: '#eee8d5', panel: '#fdf6e3', text: '#073642', muted: '#586e75', dim: '#839496', line: '#d8d2c0', line2: '#c4beac', accent: '#268bd2', up: '#586e00', down: '#b58900', amber: '#a05e00' }),
  theme('tokyo-night', 'Tokyo Night', { bg: '#16161e', panel: '#1a1b26', text: '#c0caf5', muted: '#9aa5ce', dim: '#565f89', line: '#292e42', line2: '#3b4261', accent: '#7aa2f7', up: '#9ece6a', down: '#f7768e', amber: '#e0af68' }),
  theme('catppuccin', 'Catppuccin', { bg: '#181825', panel: '#1e1e2e', text: '#cdd6f4', muted: '#a6adc8', dim: '#7f849c', line: '#313244', line2: '#45475a', accent: '#89b4fa', up: '#a6e3a1', down: '#f38ba8', amber: '#f9e2af' }),
  theme('one-dark', 'One Dark', { bg: '#1e2127', panel: '#282c34', text: '#abb2bf', muted: '#9da5b4', dim: '#5c6370', line: '#3b4048', line2: '#4b5263', accent: '#61afef', up: '#98c379', down: '#e06c75', amber: '#e5c07b' }),
  theme('github-light', 'GitHub Light', { bg: '#f6f8fa', panel: '#ffffff', text: '#1f2328', muted: '#57606a', dim: '#6e7781', line: '#d0d7de', line2: '#afb8c1', accent: '#0969da', up: '#1a7f37', down: '#cf222e', amber: '#9a6700' }),
  theme('contrast', 'High Contrast', { bg: '#000000', panel: '#050505', text: '#ffffff', muted: '#d0d0d0', dim: '#9a9a9a', line: '#333333', line2: '#555555', accent: '#00a2ff', up: '#00d26a', down: '#ff4d4d', amber: '#ffca00' }),
  theme('amber', 'Amber Tube', { bg: '#1a1200', panel: '#201600', text: '#ffc861', muted: '#d9a548', dim: '#9f7a2c', line: '#4a3507', line2: '#6a4d0c', accent: '#ffb000', up: '#ffd166', down: '#ff7b54', amber: '#ffcf70' }),
  theme('ocean', 'Ocean', { bg: '#0a1922', panel: '#0f2430', text: '#d8f0f5', muted: '#9fc3cd', dim: '#6b919c', line: '#1b3a47', line2: '#27505f', accent: '#4fd1c5', up: '#6ee7b7', down: '#fb7185', amber: '#fbbf24' }),
  theme('forest', 'Forest', { bg: '#0f1a12', panel: '#142118', text: '#d9eed9', muted: '#a5c3a7', dim: '#77917a', line: '#243b28', line2: '#34533a', accent: '#8bd17c', up: '#8bd17c', down: '#e07a5f', amber: '#e9c46a' }),
  theme('carbon', 'Carbon', { bg: '#111111', panel: '#181818', text: '#e8e8e8', muted: '#b0b0b0', dim: '#808080', line: '#2c2c2c', line2: '#424242', accent: '#ff7a45', up: '#7ad991', down: '#ff6b6b', amber: '#ffc069' }),
  theme('slate', 'Slate', { bg: '#171b22', panel: '#1f2530', text: '#e4e9f0', muted: '#a8b2c1', dim: '#7a8698', line: '#313a48', line2: '#465264', accent: '#8ab4f8', up: '#81c995', down: '#f28b82', amber: '#fdd663' }),
  theme('rose', 'Rose Pine', { bg: '#191724', panel: '#1f1d2e', text: '#e0def4', muted: '#908caa', dim: '#6e6a86', line: '#2a273f', line2: '#403d52', accent: '#c4a7e7', up: '#9ccfd8', down: '#eb6f92', amber: '#f6c177' }),
  theme('sepia', 'Sepia', { bg: '#f0e6d2', panel: '#f8efdc', text: '#3b2f22', muted: '#6b5b47', dim: '#8a7a64', line: '#d6c7ad', line2: '#b8a88e', accent: '#8c4a1c', up: '#2f6b3b', down: '#a83232', amber: '#8a5a00' }),
  theme('matrix', 'Matrix', { bg: '#020a03', panel: '#041206', text: '#b8ffb8', muted: '#7cd67c', dim: '#4d934d', line: '#123b16', line2: '#1d5923', accent: '#40ff70', up: '#40ff70', down: '#ff5d5d', amber: '#d7ff5d' }),
  theme('minimal', 'Minimal', { bg: '#ffffff', panel: '#ffffff', text: '#111111', muted: '#555555', dim: '#888888', line: '#dddddd', line2: '#bbbbbb', accent: '#111111', up: '#0a7d5a', down: '#bf2436', amber: '#9a5b00' }),
];

export const KITE_THEME_IDS = KITE_THEMES.map((t) => t.id);

export function kiteTheme(id: string): KiteTheme {
  const key = id.trim().toLowerCase();
  return KITE_THEMES.find((t) => t.id === key) ?? KITE_THEMES[0];
}
