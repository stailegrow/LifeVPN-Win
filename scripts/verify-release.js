#!/usr/bin/env node
'use strict';
// Verify the actual extracted portable payload and signed setup before staging
// coordinated approved drafts. No signing material is needed by this process.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const asar = require('@electron/asar');
const { verifySignature, PRODUCT } = require('../src/core/updater');
const { PIN, ISO } = require('../src/core/country');

const [version, setup, zip, extracted] = process.argv.slice(2);
assert.ok(['3.3.0','3.3.1','3.4.0'].includes(version),'only explicitly approved staged versions');
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const read = (file) => fs.readFileSync(file);
function pe(file) {
  const fd=fs.openSync(file,'r');
  try {
    const header=Buffer.alloc(64);
    assert.equal(fs.readSync(fd,header,0,64,0),64);
    assert.equal(header.toString('ascii',0,2),'MZ');
    const off=header.readUInt32LE(60);
    assert.ok(off>=64&&off<1024*1024);
    const sig=Buffer.alloc(4);
    assert.equal(fs.readSync(fd,sig,0,4,off),4);
    assert.equal(sig.toString('hex'),'50450000');
  } finally { fs.closeSync(fd); }
}
pe(setup);
const size=fs.statSync(setup).size;
assert.ok(size>0&&size<=512*1024*1024,'setup size matches updater bound');
const signedHash=sha(read(setup));
const encoded=read(setup+'.sig').toString('utf8').trim();
const signature=Buffer.from(encoded,'base64');
assert.equal(signature.length,64);
assert.equal(signature.toString('base64'),encoded);
assert.ok(verifySignature(signature,{product:PRODUCT,version,sha256:signedHash}),'publisher key mismatch');

// The builder normally stores files at ZIP root. A single wrapper folder
// is also valid, but never accept two candidate executables.
const candidates=fs.readdirSync(extracted,{recursive:true}).filter(name=>path.basename(name)==='LifeVPN.exe');
assert.equal(candidates.length,1,'portable ZIP must have exactly one LifeVPN.exe');
const unpacked=path.dirname(path.join(extracted,candidates[0]));
pe(path.join(unpacked,'LifeVPN.exe'));
const resources=path.join(unpacked,'resources');
const index=read(path.join(resources,'country','country-v1.bin'));
assert.equal(sha(index),PIN);
for(const name of ['ATTRIBUTION.txt','flag-icons-LICENSE.txt']){
  assert.deepEqual(read(path.join(resources,'country',name)),read(path.join(__dirname,'..','resources','country',name)));
}
const xray=path.join(resources,'bin','xray.exe');
pe(xray);
const core=execFileSync(xray,['version'],{encoding:'utf8',timeout:15000});
assert.match(core,/^Xray 26\.12\.22\b/);
assert.match(core,/cb0b20e/);
const archive=path.join(resources,'app.asar');
const contents=JSON.parse(asar.extractFile(archive,'package.json').toString());
assert.equal(contents.version,version);
assert.equal(contents.productName,'Life VPN');
const root=path.join(__dirname,'..');
function matchPackaged(file){
  assert.deepEqual(asar.extractFile(archive,path.normalize(file)),read(path.join(root,file)),file);
}
for(const code of ISO)matchPackaged('src/renderer/assets/flags/'+code.toLowerCase()+'.svg');
matchPackaged('src/renderer/assets/flags/LICENSE');
matchPackaged('src/renderer/assets/holiday-tree/holiday-tree.png');
matchPackaged('src/renderer/assets/holiday-tree/holiday-tree-lights.json');
for(const file of ['src/renderer/js/holiday-tree.js','src/renderer/js/theme.js','src/renderer/js/ui.js','src/renderer/js/app.js','src/renderer/styles.css','src/core/settings.js','src/core/country.js','src/core/updater.js','src/core/release-discovery.js','src/core/http.js'])matchPackaged(file);
console.log('Portable payload, 249 flags, tree, country database, core and existing publisher signature verified.');
for(const file of [setup,zip,setup+'.sig']){
  console.log(sha(read(file)),fs.statSync(file).size,path.basename(file));
}
