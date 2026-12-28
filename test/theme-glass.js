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
    rose: [0xFDF0F5, 0xFFFFFF, 0xEEA6C1, 0xF3BFD4, 0x564650, 0xA6919C, 0xF9DCE9, 0xF6D9DE, 0xF7E9C4],
    holiday: [0x0B2D2E, 0x1B4132, 0xC62820, 0xD63220, 0xFBF1DF, 0xC2D3C7, 0x2D7654, 0x653025, 0xB38F5C]
  };
  const roles = ['background','card','accentStart','accentEnd','textPrimary','textSecondary','blob1','blob2','blob3'];
  assert.deepEqual(PALETTES.map((p) => p.id), PALETTE_IDS);
  assert.equal(palette('invalid').id, 'holiday');
  for (const p of PALETTES) {
    assert.deepEqual(roles.map((role) => rgb(p[role])), expected[p.id], p.id + ' palette RGB');
    assert.equal(rgb(p.glass), rgb(p.card));
    assert.equal(p.glass.a, p.isDark ? 0.20 : 0.16);
    assert.equal(p.glassSolid.a, 1);
    assert.equal(rgb(p.glassSolid), rgb(p.card));
    assert.equal(rgb(p.glassEdge), 0xFFFFFF);
    assert.equal(p.glassEdge.a, p.isDark ? 0.15 : 0.70);
    assert.equal(p.rowFill.a, 0.035);
    assert.equal(p.hoverFill.a, p.isDark ? 0.07 : 0.06);
    const vars = cssVariables(p);
    assert.match(vars['--glass-solid'], /, 1\)$/);
  }
  const holiday=palette('holiday');
  assert.equal(rgb(holiday.accentText),0xFF6A60);
  assert.equal(rgb(holiday.good),0x78E0B0);
  assert.equal(rgb(holiday.connectedEnd),0x46B77C);
  assert.equal(rgb(holiday.onAccent),0xFFFFFF);
  assert.equal(rgb(holiday.warn),0xF4D591);
  assert.equal(rgb(holiday.bad),0xFF8796);
  assert.deepEqual(holiday.orbs.map(rgb),[0x2D7654,0x653025,0xB38F5C]);
  const clockSource=fs.readFileSync(path.join(__dirname,'../src/renderer/js/background-clock.js'),'utf8');
  const {createBackgroundClock}=await import('data:text/javascript;base64,'+Buffer.from(clockSource).toString('base64'));
  const clock=createBackgroundClock();
  assert.equal(clock.step(100),0);
  assert.equal(clock.step(101),1);
  assert.equal(clock.pause(),1);
  assert.equal(clock.step(900),1);
  assert.equal(clock.step(902),3);
  assert.equal(clock.step(901),3);
  const draw=fs.readFileSync(path.join(__dirname,'../src/renderer/js/draw.js'),'utf8');
  assert.match(draw,/time \* 1\.25/);
  const drawModule=draw.replace("'./theme.js'","'data:text/javascript;base64,"+Buffer.from(source).toString('base64')+"'");
  const {snowParticles}=await import('data:text/javascript;base64,'+Buffer.from(drawModule).toString('base64'));
  for(const [w,h,n] of [[620,600,42],[160,160,32],[1400,900,48]]){
    const first=snowParticles(w,h,0);
    assert.equal(first.length,n);
    assert.deepEqual(first,snowParticles(w,h,0));
    assert.notDeepEqual(first,snowParticles(w,h,1));
    assert.ok(first.every(p=>p.radius>=2.5&&p.radius<=5.4&&Number.isFinite(p.rotation)&&p.alpha>=.20&&p.alpha<=.45&&p.y>=-10&&p.y<=h+10));
  }
  const treePath=path.join(__dirname,'../src/renderer/assets/holiday-tree');
  const manifest=JSON.parse(fs.readFileSync(path.join(treePath,'holiday-tree-lights.json'),'utf8'));
  const treeSource=fs.readFileSync(path.join(__dirname,'../src/renderer/js/holiday-tree.js'),'utf8').replace(/^import .*;$/gm,'');
  const tree=await import('data:text/javascript;base64,'+Buffer.from(treeSource).toString('base64'));
  const sha=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(treePath,'holiday-tree.png'))).digest('hex');
  assert.equal(sha,tree.TREE_SHA256);
  assert.equal(sha,manifest.sha256);
  assert.deepEqual(tree.TREE_LIGHTS, manifest.lights.map(({id,...light})=>light));
  assert.deepEqual(tree.TREE_STAR,manifest.star);
  assert.equal(tree.TREE_ASPECT,manifest.width/manifest.height);
  assert.equal(tree.TREE_PERIOD,manifest.animation.periodSeconds);
  assert.equal(tree.treeHeight(300,220,150),0,'never overlap navigation');
  assert.equal(tree.treeHeight(400,220,150),150);
  assert.ok(tree.treeHeight(310,180,120)<=310-180-16);
  assert.equal(tree.treeHeight(500,100,60),0,'hide in narrow space');
  assert.ok(Math.abs(tree.treePulse(0,0)-tree.treePulse(3.4,0))<1e-8);
  assert.equal(tree.treePulse(.85,0),.42);
  assert.ok(tree.treePulse(0,0,.34)<=.34);
  assert.ok(require('../package.json').build.files.includes('src/**/*'));
  const styles = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
  assert.match(styles, /backdrop-filter: blur\(18px\) saturate\(1.4\)/);
  assert.match(styles, /prefers-reduced-transparency: reduce/);
  assert.match(styles, /inset 0 0 0 1\.7px var\(--module-edge\)/);
  assert.match(styles, /padding: \.8px/);
  assert.match(styles, /\.module-frame::before/);
  assert.match(styles, /\.module-frame, \.glass\.module-frame \{/);
  assert.match(styles, /\.module-frame\.sheet \{ --module-radius: 19\.8px/);
  assert.match(styles, /\.module-frame\.menu-panel \{ position:absolute; --module-radius:19\.8px/);
  assert.match(styles, /\.module-frame\.confirm \{ --module-radius:19\.8px/);
  assert.match(styles, /border-radius: calc\(var\(--module-radius\) - 3\.15px\)/);
  assert.match(styles, /\.theme-grid \{[^}]*overflow-x: auto/);
  console.log('Life glass: retained palette RGB, glass/edge opacity, opaque fallback and theme row verified');
})().catch((error) => { console.error(error); process.exitCode = 1; });
