import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { paletteFromToml, cssVars, contrast, prettyName, BUILTIN } from '../src/lib/themes.js';

test('builtin themes keep text readable', () => {
  for (const t of BUILTIN) {
    const v = cssVars(t.colors);
    assert.ok(contrast(v['--ink'], v['--sheet']) > 7, t.id);
    assert.ok(contrast(v['--ink-2'], v['--sheet']) >= 3, t.id);
    assert.ok(contrast(v['--on-accent'], v['--accent']) >= 3, t.id);
  }
});

test('reads omarchy colors.toml and alacritty.toml', () => {
  const p = paletteFromToml('mode = "dark"\naccent = "#8be9fd"\nbackground = "#282a36" # bg\nforeground = "#f8f8f2"\nred = "#ff5555"\n');
  assert.deepEqual([p.mode, p.background, p.accent, p.red], ['dark', '#282A36', '#8BE9FD', '#FF5555']);
  const a = paletteFromToml('[colors.primary]\nbackground = "0x1a1b26"\nforeground = "#c0caf5"\n[colors.normal]\nblue = "#7aa2f7"\n', 'alacritty');
  assert.deepEqual([a.mode, a.background, a.accent], ['dark', '#1A1B26', '#7AA2F7']);
  assert.equal(prettyName('afterburn-lite'), 'Afterburn Lite');
});

// Every theme installed on this machine (if any) must give readable text.
const dirs = ['/usr/share/omarchy/themes', `${process.env.HOME}/.config/omarchy/themes`].filter(existsSync);
test('installed omarchy themes are readable', { skip: !dirs.length }, () => {
  let n = 0;
  for (const dir of dirs) {
    for (const id of readdirSync(dir)) {
      const c = `${dir}/${id}/colors.toml`;
      const a = `${dir}/${id}/alacritty.toml`;
      const p = existsSync(c) ? paletteFromToml(readFileSync(c, 'utf8')) : existsSync(a) ? paletteFromToml(readFileSync(a, 'utf8'), 'alacritty') : null;
      if (!p) continue;
      const v = cssVars(p);
      assert.ok(contrast(v['--ink'], v['--sheet']) >= 4.5, `${id} ink`);
      assert.ok(contrast(v['--ink-2'], v['--sheet']) >= 3, `${id} muted`);
      assert.ok(contrast(v['--red'], v['--sheet']) >= 3, `${id} red`);
      n++;
    }
  }
  assert.ok(n > 0);
});
