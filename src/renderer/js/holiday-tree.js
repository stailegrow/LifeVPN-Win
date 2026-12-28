import { html, useRef, useLayoutEffect, useState } from '../vendor/preact-htm.js';
import { subscribeHolidayFrame } from './holiday-frame.js';
import { prepare } from './draw.js';

// Verified shared artwork manifest: fitted pixel coordinates (top-left).
export const TREE_SHA256 = 'b9566d413ab33c83eac96caecca8c6b7907fcf70422681ffedac487635b2f470';
export const TREE_ASPECT = 512 / 738;
export const TREE_LIGHTS = [
  {x:.44955,y:.20037,color:'#FFE291',radiusWidth:.034,phase:0},
  {x:.50513,y:.27515,color:'#FF6970',radiusWidth:.034,phase:.618},
  {x:.59239,y:.34946,color:'#FFE291',radiusWidth:.034,phase:.2361},
  {x:.33923,y:.41745,color:'#FF6970',radiusWidth:.034,phase:.8541},
  {x:.44163,y:.4808,color:'#FFE291',radiusWidth:.034,phase:.4721},
  {x:.61003,y:.52426,color:'#FF6970',radiusWidth:.034,phase:.0902},
  {x:.66963,y:.60773,color:'#FFE291',radiusWidth:.034,phase:.7082},
  {x:.4027,y:.65348,color:'#FF6970',radiusWidth:.034,phase:.3262},
  {x:.20789,y:.68684,color:'#FFE291',radiusWidth:.034,phase:.9443},
  {x:.50122,y:.75932,color:'#FFE291',radiusWidth:.034,phase:.5623},
  {x:.67284,y:.78898,color:'#FF6970',radiusWidth:.034,phase:.1803}
];
export const TREE_STAR = {x:.50175,y:.07039,color:'#FFDF86',radiusWidth:.075,phase:.1};
export const TREE_PERIOD = 3.4;

// Actual free area below the navigation, never above or alongside controls.
// A tall enough sidebar may display a slightly larger tree; no nav resizing.
export function treeHeight(hostHeight, navHeight, hostWidth) {
  const available=Math.min(150,hostHeight-navHeight-16,(hostWidth-12)/TREE_ASPECT);
  return available>=100?Math.floor(available):0;
}
export function treePulse(phase,offset,max=.42) {
  return max*(.5+.5*Math.sin(2*Math.PI*(phase/TREE_PERIOD+offset)));
}
function drawLights(canvas,{phase,animated}) {
  const {ctx,w,h}=prepare(canvas);
  if(!animated || !w || !h)return; // permanent original asset glow remains
  ctx.globalCompositeOperation='lighter';
  for(const light of [...TREE_LIGHTS,TREE_STAR]){
    const radius=light.radiusWidth*w,x=light.x*w,y=light.y*h;
    const alpha=treePulse(phase,light.phase,light===TREE_STAR?.34:.42);
    const color=light.color.slice(1);
    const rgb=[0,2,4].map(i=>parseInt(color.slice(i,i+2),16)).join(',');
    const g=ctx.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,`rgba(${rgb},${alpha})`);
    g.addColorStop(.42,`rgba(${rgb},${alpha*.46})`);
    g.addColorStop(1,`rgba(${rgb},0)`);
    ctx.fillStyle=g;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  ctx.globalCompositeOperation='source-over';
}
export function HolidayTree({hostRef,navRef}) {
  const [height,setHeight]=useState(0);
  const [failed,setFailed]=useState(false);
  const overlay=useRef(null);
  useLayoutEffect(()=>{
    const host=hostRef.current,nav=navRef.current;
    if(!host||!nav)return;
    const measure=()=>setHeight(treeHeight(host.clientHeight,nav.offsetHeight,host.clientWidth));
    const observer=new ResizeObserver(measure);
    observer.observe(host);observer.observe(nav);measure();
    return()=>observer.disconnect();
  },[hostRef,navRef]);
  useLayoutEffect(()=>{
    if(!height||failed||!overlay.current)return;
    return subscribeHolidayFrame(state=>{if(overlay.current)drawLights(overlay.current,state);});
  },[height,failed]);
  if(!height||failed)return null;
  return html`<div class="holiday-tree" aria-hidden="true" style=${{height:`${height}px`,width:`${height*TREE_ASPECT}px`}}>
    <img src="assets/holiday-tree/holiday-tree.png" alt="" draggable="false" onError=${()=>setFailed(true)} />
    <canvas class="holiday-tree-lights" ref=${overlay} />
  </div>`;
}
