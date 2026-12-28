'use strict';
const LEGACY = 'stailegrow/LifeVPN-Win';
const CANONICAL = 'stailegrow/Life';
const sources = [
  { repo: CANONICAL, prefix: 'windows-v', list: true },
  { repo: LEGACY, prefix: 'v', list: false },
];
const parseVersion = (s) => typeof s === 'string' && /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.test(s) ? s.split('.').map(Number) : null;
function compare(a,b) { const x=parseVersion(a),y=parseVersion(b); if(!x||!y)return 0; for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i]; return 0; }
const hex = (s) => typeof s==='string' && /^sha256:[a-f0-9]{64}$/.test(s);
function assetURL(repo, tag, name) { return `https://github.com/${repo}/releases/download/${tag}/${name}`; }
function isOwnAsset(url) { return sources.some(s => {
  try { const u=new URL(url), p=u.pathname.split('/'); const tag=p[5],name=p[6],v=tag?.startsWith(s.prefix)?tag.slice(s.prefix.length):'';
    return !!parseVersion(v) && p.length===7 && [ `LifeVPN-Setup-${v}.exe`,`LifeVPN-Setup-${v}.exe.sig` ].includes(name) && url===assetURL(s.repo,tag,name); } catch { return false; }
}); }
function candidate(payload, source) {
  if (!payload || payload.draft !== false || payload.prerelease !== false || typeof payload.tag_name!=='string' || !payload.tag_name.startsWith(source.prefix)) return null;
  const tag=payload.tag_name, version=tag.slice(source.prefix.length); if(!parseVersion(version)||!Array.isArray(payload.assets)||payload.assets.length>100) return null;
  const name=`LifeVPN-Setup-${version}.exe`, find=(n)=>{const a=payload.assets.filter(x=>x&&x.name===n);return a.length===1&&a[0].browser_download_url===assetURL(source.repo,tag,n)?a[0]:null;};
  const a=find(name),s=find(name+'.sig');
  if(!a||!s||!hex(a.digest)||!Number.isSafeInteger(a.size)||a.size<=0||a.size>512*1024*1024||!Number.isSafeInteger(s.size)||s.size<=0||s.size>4096) return null;
  return {version,name,installer:a.browser_download_url,signature:s.browser_download_url,sha256:a.digest.slice(7),size:a.size,notes:typeof payload.body==='string'?payload.body.slice(0,65536):'',page:`https://github.com/${source.repo}/releases/tag/${tag}`};
}
async function discover(current, load, verify) {
  if(!parseVersion(current)) return null;
  const results=await Promise.allSettled(sources.map(async s=>{
    const response=await load(s); const payloads=s.list?response:[response];
    if(!Array.isArray(payloads)||payloads.length>100)throw Error('Invalid release list');
    const valid=payloads.map(p=>candidate(p,s)).filter(x=>x&&compare(x.version,current)>0).sort((a,b)=>compare(b.version,a.version));
    // Bound network/verification work per source. Invalid newest does not mask valid older candidate.
    for(const c of valid.slice(0,3)) {try {if(await verify(c))return c;}catch{}}
    return null;
  }));
  const good=results.filter(r=>r.status==='fulfilled').map(r=>r.value).filter(Boolean).sort((a,b)=>compare(b.version,a.version));
  if(good.length)return good[0];
  if(results.every(r=>r.status==='rejected'))throw Error('Could not check either Life update source');
  return null;
}
module.exports={sources,parseVersion,compare,isOwnAsset,candidate,discover};
