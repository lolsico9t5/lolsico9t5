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
  let observer, frame=0;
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
      const dpr=Math.min(1.5,devicePixelRatio);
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
      for(const s of stars) {
        const u=limit((t-s.delay)/s.duration);
        if(!u) continue;
        const rest=(1-u)**3;
        const a=s.angle + (1-rest)*(.55+s.seed*.9);
        const x=s.x+Math.cos(a)*s.length*rest, y=s.y+Math.sin(a)*s.length*rest*.64;
        const fade=s.group ? ease(limit((4390-t)/1050)) : ease(limit((s.order-focus*1.3+.32)/.35));
        ctx.globalAlpha=fade*ease(Math.min(1,u*5))*(.38+.62*u);
        if(ctx.globalAlpha<=.01) continue;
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

const map = document.querySelector(".orbit-map");
const worlds = [...map.querySelectorAll(".world")];
const hosts = [...worlds.map(link => link.querySelector(".globe")), map.querySelector(".sun")];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 820px)");
const radii = worlds.map(link => Number(link.style.getPropertyValue("--radius")));
const angles = worlds.map(link => parseFloat(link.style.getPropertyValue("--angle")) * Math.PI / 180);
let rx, ry, phase = 0, seconds = 0, frame = 0, previous = 0, lastSurface = -1;
let visible = false, held = false, focus = false, hover = false;
let worker, busy = false, disabled = false;

function disconnectSurfaces() {
  worker?.terminate();
  worker = null;
  disabled = true;
  map.classList.remove("surfaces-live");
  hosts.forEach(host => host.querySelector("canvas")?.remove());
}
function startSurfaces() {
  if (disabled || worker || !window.Worker || !HTMLCanvasElement.prototype.transferControlToOffscreen) return;
  try {
    worker = new Worker(new URL("./planet-worker.js", import.meta.url), {type:"module"});
    worker.onerror = disconnectSurfaces;
    worker.onmessage = ({data}) => {
      if (data === "failed") { disconnectSurfaces(); return; }
      busy = false;
      if (data === "painted") map.classList.add("surfaces-live");
    };
    const surfaces = hosts.map(host => {
      const canvas = document.createElement("canvas");
      host.append(canvas);
      return canvas.transferControlToOffscreen();
    });
    busy = true;
    worker.postMessage({surfaces, compact: compact.matches}, surfaces);
  } catch { disconnectSurfaces(); }
}
function position() {
  worlds.forEach((world,i) => {
    const start = angles[i], angle = start + phase;
    const x = rx * radii[i] * (Math.cos(angle) - Math.cos(start));
    const y = ry * radii[i] * (Math.sin(angle) - Math.sin(start));
    world.style.transform = phase ? `translate3d(${x}px,${y}px,0)` : "";
  });
}
function measure() {
  const style = getComputedStyle(map);
  rx = map.clientWidth/2 - parseFloat(style.getPropertyValue("--pad-x"));
  ry = map.clientHeight/2 - parseFloat(style.getPropertyValue("--pad-y"));
  if (compact.matches) phase = 0;
  position();
}
function tick(now) {
  frame = requestAnimationFrame(tick);
  if (!previous) previous = now;
  const dt = (now-previous)/1000;
  if (dt < 1/30) return;
  previous = now;
  seconds += Math.min(.1,dt);
  if (!compact.matches && !held && !hover && !focus) {
    phase += Math.min(.1,dt)*.036;
    position();
  }
  if (worker && !busy && seconds-lastSurface >= (compact.matches ? .12 : .075)) {
    busy = true;
    worker.postMessage({seconds,phase});
    lastSurface = seconds;
  }
}
function sync() {
  cancelAnimationFrame(frame);
  previous = 0;
  if (visible && !motion.matches && !document.hidden) {
    startSurfaces();
    frame = requestAnimationFrame(tick);
  }
}
map.addEventListener("pointerover", e => {hover = e.pointerType !== "touch" && !!e.target.closest(".world");});
map.addEventListener("pointerleave", () => {hover = false;});
map.addEventListener("pointerdown", () => {held = true;});
for (const type of ["pointerup","pointercancel","blur"]) window.addEventListener(type, () => {held = false;});
map.addEventListener("focusin", () => {focus = true;});
map.addEventListener("focusout", e => {focus = map.contains(e.relatedTarget);});
motion.addEventListener("change", sync);
document.addEventListener("visibilitychange", sync);
new ResizeObserver(measure).observe(map);
new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; sync();}).observe(map);
measure();
gatherPortrait();
