'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PALETTE_IDS } = require('../src/core/settings');

(async () => {
  // The actual renderer uses ES modules inside a CommonJS Electron app.
  const source = fs.readFileSync(path.join(__dirname, '../src/renderer/js/theme.js'), 'utf8');
  const { PALETTES, palette, cssVariables } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  const rgb = (c) => (c.r << 16) | (c.g << 8) | c.b;
  const expected = {
    amoled: [0x000000, 0x121214, 0x9AC2F2, 0xC2AEF7, 0xF5F6FA, 0x8C8F9C, 0x121722, 0x17121F, 0x0F1A18],
    panel: [0x0C0A09, 0x1C1714, 0xF97316, 0xFF9A4D, 0xF5F1ED, 0x9C9087, 0x4A2310, 0x2E1608, 0x3A1C0C],
    peach: [0xFDF5EC, 0xFFFFFF, 0xF0B583, 0xF6CDA3, 0x564A3E, 0xA69A8C, 0xFAE2C8, 0xF8D9D2, 0xF7EEC4],
    rose: [0xFDF0F5, 0xFFFFFF, 0xEEA6C1, 0xF3BFD4, 0x564650, 0xA6919C, 0xF9DCE9, 0xF6D9DE, 0xF7E9C4]
  };
  const roles = ['background','card','accentStart','accentEnd','textPrimary','textSecondary','blob1','blob2','blob3'];
  assert.deepEqual(PALETTES.map((p) => p.id), PALETTE_IDS);
  assert.equal(palette('invalid').id, 'amoled');
  for (const p of PALETTES) {
    assert.deepEqual(roles.map((role) => rgb(p[role])), expected[p.id], p.id + ' palette RGB');
    assert.equal(rgb(p.glass), rgb(p.card));
    assert.equal(p.glass.a, p.isDark ? 0.38 : 0.32);
    assert.equal(p.glassSolid.a, 1);
    assert.equal(rgb(p.glassSolid), rgb(p.card));
    assert.equal(rgb(p.glassEdge), 0xFFFFFF);
    assert.equal(p.glassEdge.a, p.isDark ? 0.15 : 0.70);
    assert.equal(p.rowFill.a, 0.035);
    assert.equal(p.hoverFill.a, p.isDark ? 0.07 : 0.06);
    const vars = cssVariables(p);
    assert.match(vars['--glass-solid'], /, 1\)$/);
  }
  const styles = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
  assert.match(styles, /backdrop-filter: blur\(18px\) saturate\(1.4\)/);
  assert.match(styles, /prefers-reduced-transparency: reduce/);
  assert.match(styles, /\.theme-grid \{[^}]*overflow-x: auto/);
  console.log('Life glass: retained palette RGB, glass/edge opacity, opaque fallback and theme row verified');
})().catch((error) => { console.error(error); process.exitCode = 1; });
