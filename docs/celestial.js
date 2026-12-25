import {light} from "./quality.js?v=1";
const map=document.querySelector(".orbit-map");
const viewport=map.parentElement;
const worlds=[...map.querySelectorAll(".world")];
const hosts=[...worlds.map(world=>world.querySelector(".globe")),map.querySelector(".sun")];
const surfaceIndices=hosts.map(host=>Number((host.closest(".world") || host).dataset.surface));
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const small=matchMedia("(max-width: 650px)");
const radii=worlds.map(world=>Number(world.style.getPropertyValue("--radius")));
const angles=worlds.map(world=>parseFloat(world.style.getPropertyValue("--angle"))*Math.PI/180);
let width=1,height=1,rx=1,ry=1,sizes=[],phase=0,seconds=0;
let frame=0,previous=0,visible=false,held=false,hover=false,focused=false;
let renderer,staticSurfaces,panDistance=0,loading=false,failed=false,disposed=false;

function bodies() {
  return [...worlds.map((world,i)=>{
    const angle=angles[i]+phase;
    const x=width/2+rx*radii[i]*Math.cos(angle);
    const y=height/2+ry*radii[i]*Math.sin(angle);
    const dx=rx*radii[i]*(Math.cos(angle)-Math.cos(angles[i]));
    const dy=ry*radii[i]*(Math.sin(angle)-Math.sin(angles[i]));
    world.style.transform=`translate3d(${dx}px,${dy}px,0)`;
    return {x,y,size:sizes[i],angle,surface:surfaceIndices[i]};
  }),{x:width/2,y:height/2,size:sizes[worlds.length],angle:0,surface:surfaceIndices[worlds.length]}];
}
function paint() {
  const positions=bodies();
  renderer?.draw(seconds,positions);
}
function measure() {
  width=map.clientWidth; height=map.clientHeight;
  const style=getComputedStyle(map);
  rx=width/2-parseFloat(style.getPropertyValue("--pad-x"));
  ry=height/2-parseFloat(style.getPropertyValue("--pad-y"));
  sizes=hosts.map(host=>host.clientWidth);
  worlds.forEach((world,i)=>{
    world.style.left=(width/2+rx*radii[i]*Math.cos(angles[i]))+"px";
    world.style.top=(height/2+ry*radii[i]*Math.sin(angles[i]))+"px";
  });
  renderer?.resize(width,height);
  paint();
  const overflow=Math.max(0,width-viewport.clientWidth);
  if(overflow!==panDistance) {
    const fraction=panDistance ? viewport.scrollLeft/panDistance : .5;
    panDistance=overflow;
    viewport.scrollLeft=overflow*fraction;
  }
}
async function startSurfaces() {
  if(disposed || loading || renderer || staticSurfaces) return;
  loading=true;
  try {
    if(failed || light) throw new Error("Use the static surface fallback");
    const {createPlanetRenderer}=await import("./planet-renderer.js?v=4");
    if(disposed) return;
    renderer=await createPlanetRenderer(map);
    if(disposed) {renderer.dispose();renderer=null;return;}
    measure();
    map.classList.add("surfaces-live");
  } catch {
    renderer?.dispose();renderer=null;
    if(disposed) return;
    // Keep the same texture maps when the GPU is unavailable.
    const {loadSurfaces}=await import("./planet-surfaces.js?v=7");
    const canvases=hosts.map(host=>{
      const canvas=document.createElement("canvas");host.append(canvas);return canvas;
    });
    staticSurfaces=await loadSurfaces(canvases,small.matches,surfaceIndices);
    staticSurfaces.forEach((draw,i)=>draw(0,i<worlds.length?angles[i]:0));
    map.classList.add("surfaces-live");
  } finally {loading=false;sync();}
}
map.addEventListener("planet-renderer-lost",()=>{
  if(disposed) return;
  map.classList.remove("surfaces-live");
  renderer?.dispose();renderer=null;failed=true;startSurfaces().catch(()=>{});
});
function tick(now) {
  frame=requestAnimationFrame(tick);
  if(!previous) previous=now;
  const dt=(now-previous)/1000;
  if(dt<(small.matches?1/30:1/60)-.001) return;
  previous=now;
  seconds+=Math.min(dt,.1);
  if(!held && !hover && !focused) phase+=Math.min(dt,.1)*.036;
  paint();
}
function sync() {
  cancelAnimationFrame(frame);previous=0;
  if(!disposed && renderer && visible && !motion.matches && !document.hidden) frame=requestAnimationFrame(tick);
}
viewport.addEventListener("pointerover",e=>{hover=e.pointerType!=="touch" && !!e.target.closest(".world");});
viewport.addEventListener("pointerleave",()=>{hover=false;});
viewport.addEventListener("pointerdown",()=>{held=true;});
for(const event of ["pointerup","pointercancel","blur"]) window.addEventListener(event,()=>{held=false;});
map.addEventListener("focusin",()=>{focused=true;});
map.addEventListener("focusout",e=>{focused=map.contains(e.relatedTarget);});
motion.addEventListener("change",sync);
document.addEventListener("visibilitychange",sync);
new ResizeObserver(measure).observe(map);
new ResizeObserver(measure).observe(viewport);
// Start preparing the orbit as its heading approaches. Only draw while the map is visible.
const approachObserver=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting) return;
  approachObserver.disconnect();
  startSurfaces().catch(()=>{});
});
approachObserver.observe(document.querySelector(".map-heading"));
// Get the planets ready while the visitor is still reading the first screen.
if(!navigator.connection?.saveData) setTimeout(()=>{
  (window.requestIdleCallback ?? setTimeout)(()=>{startSurfaces().catch(()=>{});});
},7500);
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if(visible) startSurfaces().catch(()=>{});
  sync();
}).observe(map);
window.addEventListener("pagehide",event=>{
  cancelAnimationFrame(frame);previous=0;
  if(!event.persisted) {disposed=true;renderer?.dispose();renderer=null;}
});
window.addEventListener("pageshow",event=>{if(event.persisted) sync();});
measure();
