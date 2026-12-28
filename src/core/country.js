'use strict';

const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const net = require('node:net');
const { setImmediate: yieldWork } = require('node:timers/promises');

const ISO = new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '));
const PIN = '0a59266fff0ef3289ff8463662b853a7aac2a7e4c18ea372886095040a5bd4a0';
const VALID = (code) => typeof code === 'string' && ISO.has(code);
const names = { en: new Intl.DisplayNames(['en'], {type:'region'}), ru: new Intl.DisplayNames(['ru'], {type:'region'}) };
const aliases = new Map();
for (const code of ISO) {
  for (const locale of ['en','ru']) {
    const name = names[locale].of(code);
    if (name && name !== code) aliases.set(name.normalize('NFKC').toLowerCase(), code);
  }
}
for (const [label,code] of Object.entries({
  'usa':'US','united states of america':'US','сша':'US','соединенные штаты':'US','соединённые штаты':'US',
  'uk':'GB','great britain':'GB','великобритания':'GB','англия':'GB','england':'GB',
  'russia':'RU','россия':'RU','рф':'RU','российская федерация':'RU','holland':'NL','голландия':'NL',
  'south korea':'KR','южная корея':'KR','north korea':'KP','северная корея':'KP',
  'czech republic':'CZ','чешская республика':'CZ','turkey':'TR','турция':'TR',
  'uae':'AE','оаэ':'AE','united arab emirates':'AE','singapore':'SG','сингапур':'SG'
})) aliases.set(label,code);
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const namePattern = new RegExp('(?<![\\p{L}\\p{N}])('+[...aliases.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|')+')(?![\\p{L}\\p{N}])','gu');

function explicitCountry(server) {
  const validated = String(server?.countryCode || '').toUpperCase();
  if (VALID(validated)) return {code:validated,source:'label'};
  const label = String(server?.name || '').normalize('NFKC').slice(0,512);
  const flags = new Set();
  for (const m of label.matchAll(/(?<![\u{1F1E6}-\u{1F1FF}])[\u{1F1E6}-\u{1F1FF}]{2}(?![\u{1F1E6}-\u{1F1FF}])/gu)) {
    const code = Array.from(m[0],ch=>String.fromCharCode(65+ch.codePointAt(0)-0x1F1E6)).join('');
    if (VALID(code)) flags.add(code);
  }
  if (flags.size > 1) return {ambiguous:true};
  if (flags.size === 1) return {code:[...flags][0],source:'label'};
  // A clear leading ISO tag is authoritative, except an ambiguous list.
  const tag = /^(?:\[|\()?([A-Z]{2})(?=$|[\s\]\)\-:|/])/u.exec(label.trim());
  const isoTokens = [...label.matchAll(/(?<![\p{L}\p{N}])([A-Z]{2})(?![\p{L}\p{N}])/gu)].map(m=>m[1]).filter(VALID);
  if (tag && VALID(tag[1])) {
    if (new Set(isoTokens).size > 1 && /[\/|]/.test(label)) return {ambiguous:true};
    return {code:tag[1],source:'label'};
  }
  const countries = new Set();
  for (const m of label.toLowerCase().matchAll(namePattern)) countries.add(aliases.get(m[1]));
  if (countries.size > 1) return {ambiguous:true};
  if (countries.size === 1) return {code:[...countries][0],source:'label'};
  return null;
}

function parseIP(value) {
  if (typeof value !== 'string' || value.length > 64 || value.includes('%')) return null;
  let ip = value;
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1,-1);
  const version = net.isIP(ip);
  if (version===4) return Buffer.from(ip.split('.').map(Number));
  if (version!==6) return null;
  if (ip.includes('.')) {
    const offset=ip.lastIndexOf(':')+1;
    const tail=Buffer.from(ip.slice(offset).split('.').map(Number));
    ip=ip.slice(0,offset)+tail.readUInt16BE(0).toString(16)+':'+tail.readUInt16BE(2).toString(16);
  }
  const [left,right] = ip.split('::');
  const a=left?left.split(':'):[], b=right?right.split(':'):[];
  const parts=right===undefined?a:[...a,...Array(8-a.length-b.length).fill('0'),...b];
  if(parts.length!==8)return null;
  const bytes=Buffer.alloc(16);
  for(let i=0;i<8;i++)bytes.writeUInt16BE(parseInt(parts[i],16),i*2);
  if(bytes.subarray(0,10).equals(Buffer.alloc(10))&&bytes.readUInt16BE(10)===0xffff)return bytes.subarray(12);
  return bytes;
}
function prefix(bytes, network, bits) {
  for(let i=0;i<Math.floor(bits/8);i++) if(bytes[i]!==network[i])return false;
  const remaining=bits%8;
  return !remaining || (((bytes[Math.floor(bits/8)]^network[Math.floor(bits/8)]) & (0xff<<(8-remaining)))===0);
}
const ranges = list=>list.map(x=>{const [ip,bits]=x.split('/');return [parseIP(ip),Number(bits)]});
const special4=ranges(['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/4','240.0.0.0/4']);
const special6=ranges(['2001::/23','2001:db8::/32','2002::/16','3fff::/20']);
const global6=parseIP('2000::');
function isGlobal(bytes) {
  if(!bytes)return false;
  return bytes.length===4?!special4.some(([n,b])=>prefix(bytes,n,b)):
    prefix(bytes,global6,3)&&!special6.some(([n,b])=>prefix(bytes,n,b));
}

class CountryIndex {
  constructor(buffer) {
    if(!Buffer.isBuffer(buffer)||buffer.length<48||buffer.toString('latin1',0,4)!=='LFCI'||buffer.readUInt32BE(4)!==1)throw Error('Invalid country index header');
    this.buffer=buffer; this.n4=buffer.readUInt32BE(8); this.n6=buffer.readUInt32BE(12);
    this.v6=48+10*this.n4;
    if(this.n4+this.n6>2000000||buffer.length!==this.v6+34*this.n6)throw Error('Invalid country index length');
  }
  *validate() {
    const buf=this.buffer;
    for(const [count,base,n] of [[this.n4,48,4],[this.n6,this.v6,16]]){
      const size=2*n+2; let previous=-1;
      for(let i=0;i<count;i++){
        const pos=base+i*size, end=pos+n;
        const code=buf.toString('latin1',end+n,end+n+2);
        if(!VALID(code)||buf.compare(buf,end,end+n,pos,end)>0||
          (previous>=0&&buf.compare(buf,pos,end,previous,previous+n)>=0))throw Error('Invalid country index range');
        previous=end;
        if(i%8192===8191)yield;
      }
    }
    return this;
  }
  static fromBuffer(buffer){const index=new CountryIndex(buffer);for(const _ of index.validate()){}return index;}
  static async load(file,pin=PIN) {
    const stat=await fs.stat(file);
    if(!stat.isFile()||stat.size>24*1024*1024)throw Error('Invalid country index size');
    const buf=await fs.readFile(file);
    if(crypto.createHash('sha256').update(buf).digest('hex')!==pin)throw Error('Country index checksum mismatch');
    const index=new CountryIndex(buf);
    for(const _ of index.validate())await yieldWork();
    return index;
  }
  lookup(ip) {
    const bytes=parseIP(ip); if(!isGlobal(bytes))return null;
    const n=bytes.length, count=n===4?this.n4:this.n6, base=n===4?48:this.v6,size=2*n+2,buf=this.buffer;
    let lo=0,hi=count;
    while(lo<hi){const mid=(lo+hi)>>1,pos=base+mid*size;if(bytes.compare(buf.subarray(pos,pos+n))>=0)lo=mid+1;else hi=mid;}
    if(!lo)return null;
    const pos=base+(lo-1)*size;
    return bytes.compare(buf.subarray(pos+n,pos+2*n))<=0?buf.toString('ascii',pos+2*n,pos+size):null;
  }
  lookupAll(ips) {
    if(!Array.isArray(ips)||!ips.length||ips.length>64)return null;
    let result=null;
    for(const ip of ips){const code=this.lookup(ip);if(!code||result&&result!==code)return null;result=code;}
    return result;
  }
}
let index=null, pending=null;
const observed=new Map();
const literalCache=new Map();
const explicitCache=new WeakMap();
function bounded(map,key,value) { if(map.size>=4096&&!map.has(key))map.delete(map.keys().next().value);map.set(key,value); }
function load(file,change=()=>{}) {
  if(!pending) pending=CountryIndex.load(file).then(value=>{index=value;literalCache.clear();change();return true;},()=>false);
  return pending;
}
// Only called from the already-occurring Node TCP ping lookup, not a new DNS
// request. getaddrinfo supplies no TTL, keep the observation briefly and
// replace/invalidate it on every subsequent answer.
function observe(host,addresses) {
  if(typeof host!=='string'||host.length>253||net.isIP(host))return;
  const key=host.toLowerCase();
  bounded(observed,key,{addresses:Array.isArray(addresses)&&addresses.length<=64?addresses.slice():[],expires:performance.now()+15000});
}
function metadata(server) {
  let explicit;
  if(server&&typeof server==='object'){
    const cached=explicitCache.get(server);
    if(cached&&cached.name===server.name&&cached.code===server.countryCode)explicit=cached.result;
    else{explicit=explicitCountry(server);explicitCache.set(server,{name:server.name,code:server.countryCode,result:explicit});}
  }else explicit=explicitCountry(server);
  if(explicit?.ambiguous)return null;
  if(explicit?.code)return explicit;
  if(!index)return null;
  const host=String(server?.address||'');
  let code=null;
  if(parseIP(host)){
    if(literalCache.has(host))code=literalCache.get(host);
    else {code=index.lookup(host);bounded(literalCache,host,code);}
  } else {
    const hit=observed.get(host.toLowerCase());
    if(hit&&performance.now()<hit.expires){
      if(!Object.hasOwn(hit,'code'))hit.code=index.lookupAll(hit.addresses);
      code=hit.code;
    }
    else if(hit)observed.delete(host.toLowerCase());
  }
  return code?{code,source:'geoip'}:null;
}
module.exports={ISO,PIN,CountryIndex,explicitCountry,parseIP,isGlobal,load,observe,metadata};
