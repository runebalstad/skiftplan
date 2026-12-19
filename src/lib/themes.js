// Theme palettes. Omarchy themes are read from their colors.toml (or
// alacritty.toml) and mapped onto the app's handful of colour roles.

export const BUILTIN = [
  {
    id: 'skiftplan',
    name: 'Skiftplan',
    colors: { mode: 'light', background: '#E9EDF0', sheet: '#FFFFFF', foreground: '#1B2836', muted: '#566474', selection: '#C7D0D8', accent: '#1B2836', red: '#D31B10', green: '#4DA530', blue: '#283989', yellow: '#FFFBD6' },
  },
  {
    id: 'skiftplan-natt',
    name: 'Skiftplan natt',
    colors: { mode: 'dark', background: '#141C26', sheet: '#1B2531', foreground: '#E4E9EE', muted: '#8C99A8', selection: '#2E3B4A', accent: '#E9E624', red: '#F0736C', green: '#4DA530', blue: '#7E95E6', yellow: '#3A3420' },
  },
];

/** Reads `key = "value"` pairs from TOML. Sections are prefixed: "colors.primary.background". */
export function parseTomlColors(text) {
  const out = {};
  let section = '';
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(/#[^"']*$/, '').trim();
    if (!line) continue;
    const sec = /^\[([^\]]+)\]$/.exec(line);
    if (sec) {
      section = sec[1].trim();
      continue;
    }
    const kv = /^([A-Za-z0-9_.-]+)\s*=\s*["']([^"']*)["']/.exec(line);
    if (kv) out[section ? `${section}.${kv[1]}` : kv[1]] = kv[2];
  }
  return out;
}

const HEX = /^#?[0-9a-f]{6}$/i;
const hex = (v) => (v && HEX.test(v.replace(/^0x/i, '#')) ? `#${v.replace(/^0x|^#/i, '')}`.toUpperCase() : null);

/** Normalises an Omarchy colors.toml or alacritty.toml into a palette, or null. */
export function paletteFromToml(text, kind = 'colors') {
  const t = parseTomlColors(text);
  if (kind === 'alacritty') {
    const bg = hex(t['colors.primary.background']);
    const fg = hex(t['colors.primary.foreground']);
    if (!bg || !fg) return null;
    return {
      mode: luminance(bg) > 0.5 ? 'light' : 'dark',
      background: bg,
      foreground: fg,
      muted: hex(t['colors.bright.black']) || hex(t['colors.normal.white']),
      selection: hex(t['colors.selection.background']),
      accent: hex(t['colors.normal.blue']) || hex(t['colors.normal.cyan']),
      red: hex(t['colors.normal.red']),
      green: hex(t['colors.normal.green']),
      blue: hex(t['colors.normal.blue']),
    };
  }
  const bg = hex(t.background);
  const fg = hex(t.foreground);
  if (!bg || !fg) return null;
  return {
    mode: t.mode === 'light' || t.mode === 'dark' ? t.mode : luminance(bg) > 0.5 ? 'light' : 'dark',
    background: bg,
    foreground: fg,
    sheet: hex(t.lighter_background) || null,
    muted: hex(t.muted) || hex(t.dark_foreground),
    selection: hex(t.selection),
    accent: hex(t.accent) || hex(t.blue),
    red: hex(t.red) || hex(t.color1),
    green: hex(t.green) || hex(t.color2),
    blue: hex(t.blue) || hex(t.color4),
  };
}

function rgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function luminance(h) {
  const [r, g, b] = rgb(h).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Mix a toward b by t (0..1). */
export function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  return `#${A.map((c, i) => Math.round(c + (B[i] - c) * t).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Returns the colour if it reads on bg, otherwise nudges it toward fg until it does. */
function readable(color, bg, fg, min = 3) {
  if (!color) return null;
  let c = color;
  for (let i = 0; i < 6 && contrast(c, bg) < min; i++) c = mix(c, fg, 0.2);
  return c;
}

/** Palette -> CSS custom properties. */
export function cssVars(p) {
  const dark = p.mode === 'dark';
  const bg = p.background;
  const fg = p.foreground;
  const sheet = p.sheet || (dark ? mix(bg, fg, 0.05) : mix(bg, '#FFFFFF', 0.85));
  const accent = readable(p.accent || fg, sheet, fg, 2.2);
  const onAccent = contrast(accent, '#FFFFFF') >= contrast(accent, '#111111') ? '#FFFFFF' : '#111111';
  const muted = readable(p.muted || mix(fg, bg, 0.4), sheet, fg, 3.2);
  return {
    '--board': bg,
    '--sheet': sheet,
    '--ink': fg,
    '--ink-2': muted,
    '--rule': p.selection && contrast(p.selection, sheet) > 1.15 ? p.selection : mix(sheet, fg, dark ? 0.2 : 0.22),
    '--rule-soft': mix(sheet, fg, dark ? 0.1 : 0.1),
    '--hover': mix(sheet, fg, 0.04),
    '--weekend': mix(sheet, fg, 0.035),
    '--banner': p.yellow && !dark ? p.yellow : mix(sheet, accent, 0.14),
    '--red': readable(p.red || '#C62F2A', sheet, fg, 3),
    '--green': readable(p.green || '#227050', sheet, fg, 3),
    '--blue': readable(p.blue || '#2F5DB8', sheet, fg, 3),
    '--accent': accent,
    '--on-accent': onAccent,
    '--focus': accent,
    '--tip-bg': dark ? mix(bg, '#000000', 0.35) : fg,
    '--tip-fg': dark ? fg : sheet,
    '--scheme': dark ? 'dark' : 'light',
  };
}

export function prettyName(id) {
  return id.replace(/(^|-)([a-z])/g, (_, s, c) => `${s}${c.toUpperCase()}`).replace(/-/g, ' ');
}
