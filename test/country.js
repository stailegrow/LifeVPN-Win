'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const dns=require('node:dns');
const Country=require('../src/core/country');
const { observedLookup }=require('../src/core/pingTester');
const fixture=fs.readFileSync(path.join(__dirname,'country-fixture.bin'));
(async()=>{
 const t=Country.CountryIndex.fromBuffer(fixture);
 for(const [ip,c] of Object.entries({
  '8.8.8.0':'US','8.8.8.255':'US','8.8.7.255':null,'8.8.9.0':null,
  '9.9.9.0':'CH','9.9.9.255':'CH','10.1.2.3':null,'192.0.2.10':null,
  '100.64.0.1':null,'127.0.0.1':null,'169.254.1.2':null,'224.0.0.1':null,
  '203.0.113.15':null,'::1':null,'fc00::1':null,'2001:db8::1':null,
  '2606:4700::':'US','2606:4700::ffff':'US','2606:4700::1:0':null,
  '2a00:1450::1':'GB','::ffff:8.8.8.8':'US','[::ffff:8.8.8.8]':'US',
  '::ffff:10.1.2.3':null,'not-a-host.example':null,'fe80::1%1':null
 }))assert.equal(t.lookup(ip),c,ip);
 assert.equal(t.lookupAll(['8.8.8.8','2606:4700::1']),'US');
 for(const list of [[],['8.8.8.8','9.9.9.9'],['8.8.8.8','10.1.2.3'],['8.8.8.8','6.6.6.6']])assert.equal(t.lookupAll(list),null);
 for(const [name,code] of Object.entries({'Singapore #2':'SG','Сингапур #2':'SG','🇸🇬 Singapore':'SG','SG - Singapore 2':'SG','Netherlands':'NL','США 01':'US','UK - London':'GB','Fast node':null,'USSR':null,'NL / SG':null,'Singapore / Netherlands':null})){
   const r=Country.explicitCountry({name});assert.equal(r?.code||null,code,name);
 }
 assert.equal(Country.explicitCountry({countryCode:'SG',name:'🇳🇱 Netherlands'}).code,'SG');
 assert.ok(Country.explicitCountry({name:'NL / SG'}).ambiguous);
 assert.ok(Country.explicitCountry({name:'🇳🇱 🇸🇬'}).ambiguous);
 for (const bad of [fixture.subarray(0,-1),Buffer.from(fixture).fill(0,0,4),Buffer.from(fixture).fill(0,4,8),Buffer.from(fixture).fill(0xff,56,58),Buffer.from(fixture).fill(0,58,66)]) assert.throws(()=>Country.CountryIndex.fromBuffer(bad));
 const full=path.join(__dirname,'../resources/country/country-v1.bin');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex'),Country.PIN);
 assert.equal(Country.ISO.size,249);
 const flags=path.join(__dirname,'../src/renderer/assets/flags');
 const flagCodes=fs.readdirSync(flags).filter(x=>x.endsWith('.svg')).map(x=>x.slice(0,-4).toUpperCase());
 assert.deepEqual(new Set(flagCodes),Country.ISO);
 const pack=require('../package.json').build;
 assert.ok(pack.extraResources.some(x=>x.from==='resources/country'&&x.to==='country'));
 assert.ok(pack.files.includes('src/**/*'));
 const fixturePath=path.join(__dirname,'country-fixture.bin');
 await assert.rejects(Country.CountryIndex.load(fixturePath),/checksum/);
 assert.equal(await Country.load(full),true);
 assert.equal(Country.metadata({name:'SG - Singapore 2',address:'8.8.8.8'}).code,'SG');
 assert.equal(Country.metadata({name:'NL / SG',address:'8.8.8.8'}),null);
 assert.equal(Country.metadata({name:'Fast node',address:'8.8.8.8'}).source,'geoip');
 assert.equal(Country.metadata({name:'Fast node',address:'10.0.0.1'}),null);
 assert.equal(Country.metadata({name:'Fast node',address:'host.example'}),null);
 // Stub DNS; the wrapper must pass the same lookup arguments and make only
 // the already-requested call. No network or real endpoint is used.
 const original=dns.lookup;
 let calls=0;
 try{
  dns.lookup=(host,opts,cb)=>{calls++;assert.equal(host,'host.example');assert.equal(opts.all,true);cb(null,[{address:'8.8.8.8',family:4}],undefined);};
  observedLookup('host.example',{all:true},(error,result)=>{assert.ifError(error);assert.equal(result.length,1);});
  assert.equal(calls,1);
  assert.equal(Country.metadata({address:'host.example'}).code,'US');
  Country.observe('host.example',['8.8.8.8','10.0.0.1']);
  assert.equal(Country.metadata({address:'host.example'}),null);
 }finally{dns.lookup=original;}
 console.log('Country flags: 50+ offline range, label, precedence, corrupt DB, DNS observation, packaging and fallback assertions passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
