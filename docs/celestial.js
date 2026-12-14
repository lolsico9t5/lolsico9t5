const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const limit = value => Math.max(0, Math.min(1, value));
const ease = value => value*value*(3-2*value);

// Sample the real glyphs at their final layout positions so the dust settles
// into the same lettering that remains selectable after the reveal.
function sampleLetters(line, bounds, lineIndex, addStar) {
  const text = line.firstChild;
  const style = getComputedStyle(line);
  const marker = document.createElement("i");
  marker.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
  line.append(marker);
  const baseline = marker.getBoundingClientRect().top;
  marker.remove();
  const rect = line.getBoundingClientRect();
  const tile = document.createElement("canvas");
  tile.width = Math.ceil(rect.width);
  tile.height = Math.ceil(rect.height);
  const pen = tile.getContext("2d");
  pen.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
  // Use each rendered character's actual position, including the browser's
  // kerning and tracking. Both the sampling tile and the mask include the ink
  // below the baseline and the overhang at the ends of the line.
  const range = document.createRange();
  let offset = 0;
  for (const glyph of text.data) {
    range.setStart(text,offset);
    offset += glyph.length;
    range.setEnd(text,offset);
    const left = range.getBoundingClientRect().left - rect.left;
    pen.fillText(glyph,left,baseline-rect.top);
  }
  const ink = pen.getImageData(0,0,tile.width,tile.height).data;
  const step = parseFloat(style.fontSize) < 70 ? 3 : 4;
  const color = lineIndex ? [212,203,252] : [255,244,227];
  for(let y=1;y<tile.height;y+=step) for(let x=1;x<tile.width;x+=step) {
    if(ink[(y*tile.width+x)*4+3]<80) continue;
    addStar(rect.left-bounds.left+x,rect.top-bounds.top+y,
      color,.18+lineIndex*.16+.36*x/tile.width,lineIndex+1);
  }
}

function gatherPortrait() {
  const image = document.querySelector(".portrait");
  const lines = Array.from(document.querySelectorAll(".identity .name-ink"));
  const canvas = document.querySelector(".gathering");
  const ctx = canvas.getContext("2d");
  const root = document.documentElement;
  if (!ctx || motionPreference.matches || !root.classList.contains("awaiting-portrait")) {
    root.classList.remove("awaiting-portrait");
    canvas.hidden = true;
    return;
  }
  const layers = [image,...lines];
  let observer, frame=0, lastDraw=0;
  function finish() {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    root.classList.remove("awaiting-portrait");
    canvas.hidden = true;
    layers.forEach(el=>{ el.style.opacity="1"; el.style.maskImage=""; });
  }
  layers.forEach(el=>el.style.opacity="0");
  root.classList.remove("awaiting-portrait");
  try {
    const stars=[];
    let width,height,cols,rows,pixels;
    const palettes=new Map();
    function addStar(x,y,rgb,order,group) {
      const seed=Math.random(), fromLeft=Math.random()<.5;
      const pathAngle=(fromLeft ? Math.PI : 0) + (seed-.5)*2.1;
      const length=width*(.16+Math.random()*.69);
      const light=group ? [252,229,190] : seed>.72 ? [243,220,174] : [190,204,250];
      const key=(light[0]<<16)|((rgb[0]>>4)<<8)|((rgb[1]>>4)<<4)|(rgb[2]>>4);
      let palette=palettes.get(key);
      if(!palette) {
        palette=Array.from({length:5},(_,k)=>
          "rgb("+rgb.map((v,c)=>Math.round(light[c]+(v-light[c])*k/4)).join(",")+")");
        palettes.set(key,palette);
      }
      stars.push({x,y,order,group,palette,angle:pathAngle,length,seed,
        delay:order*1100+Math.random()*680, duration:1500+seed*800, glint:seed>.964});
    }
    function addPortraitStars() {
      const area=canvas.getBoundingClientRect(), photo=image.getBoundingClientRect();
      for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
        const u=(col+.5)/cols,v=(row+.5)/rows,i=4*(row*cols+col);
        const distance=Math.hypot((u-.52)*.88,v-.29);
        addStar(photo.left-area.left+u*photo.width,photo.top-area.top+v*photo.height,
          [pixels[i],pixels[i+1],pixels[i+2]],distance,0);
      }
    }
    function measure() {
      const area=canvas.getBoundingClientRect();
      width=area.width; height=area.height;
      const dpr=Math.min(matchMedia("(max-width: 650px)").matches?1:1.25,devicePixelRatio);
      canvas.width=Math.round(width*dpr); canvas.height=Math.round(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      stars.length=0;
      if(pixels) addPortraitStars();
      lines.forEach((line,i)=>sampleLetters(line,area,i,addStar));
    }
    measure();
    image.decode().then(()=>{
      if(canvas.hidden) return;
      cols=Math.max(30,Math.min(54,Math.round(image.clientWidth/7)));
      rows=Math.round(cols*image.naturalHeight/image.naturalWidth);
      const sample=document.createElement("canvas");
      sample.width=cols; sample.height=rows;
      const pen=sample.getContext("2d");
      pen.drawImage(image,0,0,cols,rows);
      pixels=pen.getImageData(0,0,cols,rows).data;
      addPortraitStars();
    }).catch(()=>{});
    observer=new ResizeObserver(([entry])=>{
      const box=entry.contentRect;
      if(Math.abs(box.width-width)>.5 || Math.abs(box.height-height)>.5) measure();
    });
    observer.observe(canvas);
    const start=performance.now();
    function draw(now) {
      const t=(now-start)*1.25;
      if(t>=4900 || motionPreference.matches) {finish();return;}
      if(lastDraw && now-lastDraw<1000/30-1) {frame=requestAnimationFrame(draw);return;}
      lastDraw=now;
      const focus=ease(limit((t-1250)/3050));
      image.style.opacity=focus>0?"1":"0";
      const edge=focus*150-20;
      image.style.maskImage="radial-gradient(ellipse farthest-corner at 52% 29%, black "+(edge-12)+"%, transparent "+(edge+15)+"%)";
      lines.forEach((line,i)=>{
        const edge=ease(limit((t-1710-i*380)/2070))*145-20;
        line.style.opacity="1";
        line.style.maskImage="linear-gradient(102deg, black "+(edge-10)+"%, transparent "+(edge+14)+"%)";
      });
      ctx.clearRect(0,0,width,height);
      const letterFade=ease(limit((4390-t)/1050));
      for(const s of stars) {
        const u=limit((t-s.delay)/s.duration);
        if(!u) continue;
        const fade=s.group ? letterFade : ease(limit((s.order-focus*1.3+.32)/.35));
        const alpha=fade*ease(Math.min(1,u*5))*(.38+.62*u);
        if(alpha<=.01) continue;
        ctx.globalAlpha=alpha;
        const rest=(1-u)**3;
        const a=s.angle + (1-rest)*(.55+s.seed*.9);
        const x=s.x+Math.cos(a)*s.length*rest, y=s.y+Math.sin(a)*s.length*rest*.64;
        const color=s.palette[Math.round(4*u*u)];
        ctx.fillStyle=color;
        const r=(s.glint ? 1.85 : .65+s.seed*.65)*(1-.16*u);
        ctx.fillRect(x-r,y-r,2*r,2*r);
        if(s.glint) {
          // Trace back along the same curved flight path. The streak shortens
          // naturally as a star settles into a letter or into the portrait.
          const past=(1-Math.max(0,u-.018))**3;
          const pastAngle=s.angle+(1-past)*(.55+s.seed*.9);
          ctx.globalAlpha*=.6;
          ctx.strokeStyle=color; ctx.lineWidth=.8;
          ctx.beginPath();ctx.moveTo(x,y);
          ctx.lineTo(s.x+Math.cos(pastAngle)*s.length*past,s.y+Math.sin(pastAngle)*s.length*past*.64);
          ctx.stroke();
          const flare=1.2+2.8*Math.sin(Math.PI*u)**2;
          ctx.fillRect(x-flare,y-.35,2*flare,.7);ctx.fillRect(x-.35,y-flare,.7,2*flare);
        }
      }
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
  } catch {finish();}
}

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
    if(failed) throw new Error("Use the static surface fallback");
    const {createPlanetRenderer}=await import("./planet-renderer.js?v=3");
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
gatherPortrait();
