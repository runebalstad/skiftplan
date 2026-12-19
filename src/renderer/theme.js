import { state } from './state.js';
import { BUILTIN, paletteFromToml, cssVars, prettyName } from '../lib/themes.js';

const api = window.skiftplan;
let installed = []; // [{id: 'omarchy:dracula', name, colors}]
let system = null; // active Omarchy theme

export async function loadThemes() {
  const [list, current] = await Promise.all([api.themes().catch(() => []), api.currentTheme().catch(() => null)]);
  installed = list
    .map((t) => ({ id: `omarchy:${t.id}`, name: prettyName(t.id), colors: paletteFromToml(t.text, t.kind) }))
    .filter((t) => t.colors);
  system = current ? { id: 'system', name: prettyName(current.id), colors: paletteFromToml(current.text, current.kind) } : null;
  if (system && !system.colors) system = null;
}

/** Built-in first, then "follow Omarchy", then every installed theme. */
export function themeChoices() {
  return [...BUILTIN, ...(system ? [{ ...system, name: `Følg Omarchy (${system.name})` }] : []), ...installed];
}

export function findTheme(id) {
  return themeChoices().find((t) => t.id === id) || BUILTIN[0];
}

export function applyTheme(id = state.data.settings.theme) {
  const t = findTheme(id);
  const vars = cssVars(t.colors);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.style.colorScheme = vars['--scheme'];
  root.dataset.mode = t.colors.mode;
}

/** Re-read Omarchy's current theme when it changes and re-apply if followed. */
export function followSystem() {
  api.onThemeChanged(async () => {
    await loadThemes();
    if (state.data.settings.theme === 'system') applyTheme();
  });
}
