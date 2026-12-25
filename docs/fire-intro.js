// The dragon's opening breath forges the name and portrait. This file only reads
// the dragon's position. Its flight is controlled entirely by scene.js.
import {light} from "./quality.js?v=1";
const still = matchMedia("(prefers-reduced-motion: reduce)");
const root = document.documentElement;
const hero = document.querySelector(".arrival");
const image = hero.querySelector(".portrait");
const lines = [...hero.querySelectorAll(".name-ink")];
const canvas = hero.querySelector(".gathering");
const dragon = document.querySelector("#creature");
const breath = document.querySelector("#fire");
const layers = [image, ...lines];
const SPREAD = 2.3, COOL = 1.9, FADE = .45;

const quad = `attribute vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;
const noiseCode = `
float hash(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
uniform sampler2D grain;
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); return texture2D(grain,(i+f*f*(3.-2.*f)+.5)/256.).r; }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.1+7.)*.29+noise(p*4.3+3.)*.16; }
vec3 flame(float h){
  vec3 c=mix(vec3(.10,.01,.02),vec3(.80,.13,.03),smoothstep(0.,.35,h));
  c=mix(c,vec3(1.,.50,.10),smoothstep(.3,.62,h));
  c=mix(c,vec3(1.,.86,.48),smoothstep(.58,.84,h));
  return mix(c,vec3(1.,.98,.90),smoothstep(.82,1.,h));
}`;
const forge = `
precision highp float;
uniform sampler2D art, soft;
uniform vec2 size, origin;
uniform vec4 photo, words;
uniform float ratio, reach, time, spread, fade;
${noiseCode}
// Room around the artwork for ripples, glow and rising flames.
bool around(vec2 p, vec4 box){ return p.x>box.x-48.&&p.y>box.y-84.&&p.x<box.x+box.z+48.&&p.y<box.y+box.w+48.; }
// Seconds since the fire front reached this point.
float burned(vec2 p){
  float d=length((p-origin)*vec2(1.,1.15))/reach;
  return time-(d+(fbm(p/70.)-.5)*.42)*spread;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y*ratio-gl_FragCoord.y)/ratio;
  // Open sky away from the name and picture costs nothing.
  float age=burned(p);
  if(age<-1.2||(!around(p,words)&&!around(p,photo))){ gl_FragColor=vec4(0.); return; }
  float heat=age<0.?0.:exp(-age*1.75);
  float wave=fbm(p/26.+vec2(0.,time*3.4));
  float wide=fbm(p/62.+vec2(4.,time*1.7));
  // Hot metal ripples, then sets into the exact final lettering.
  vec2 melt=(vec2(wave,wide)-.5)*heat*vec2(16.,24.);
  vec4 ink=texture2D(art,(p+melt)/size);
  bool face=p.x>photo.x&&p.y>photo.y&&p.x<photo.x+photo.z&&p.y<photo.y+photo.w;
  float show=smoothstep(-.03,.07,age);
  vec3 base=ink.a>.001?ink.rgb/ink.a:vec3(0.);
  vec3 hot;
  float mixHeat;
  if(face){
    float light=dot(base,vec3(.3,.59,.11));
    hot=flame(clamp(light*1.02+heat*.75-.12+(wave-.5)*heat*.5,0.,1.));
    mixHeat=smoothstep(.05,.5,heat);
  } else {
    hot=flame(clamp(.36+heat*.72+(wave-.5)*.3,0.,1.));
    mixHeat=smoothstep(.04,.42,heat);
  }
  vec4 result=vec4(mix(base,hot,mixHeat),1.)*ink.a*show;
  // Tongues of fire lick upward from freshly lit edges.
  float lick=0.;
  float jitter=hash(gl_FragCoord.xy+floor(time*24.));
  for(int i=0;i<8;i++){
    float k=(float(i)+jitter)*.72+.2;
    vec2 q=p+vec2((wave-.5)*k*9.,k*(5.+wide*7.));
    float young=burned(q);
    lick+=texture2D(art,q/size).a*(young<0.?0.:exp(-young*3.2))*(1.-k/6.5)*.27;
  }
  lick*=smoothstep(.28,.72,wave+.12);
  if(face) lick*=.28;
  float halo=texture2D(soft,p/size).a*heat*(face?.12:.55);
  // A thin bright rim follows the front across the picture.
  float rim=exp(-abs(age-.03)*13.)*ink.a*(.6+wave);
  vec3 glow=flame(clamp(lick*.9+.12,0.,1.))*lick+vec3(1.,.36,.08)*halo+vec3(1.,.72,.32)*rim;
  result.rgb+=glow;
  result.a=clamp(result.a+max(glow.r,0.)*.35,0.,1.);
  gl_FragColor=vec4(min(result.rgb,vec3(1.)),result.a)*fade;
}`;
const rekindle = `
precision highp float;
uniform sampler2D art, field;
uniform vec2 size, dragon;
uniform vec4 photo;
uniform float ratio, time, light, throwName, throwPhoto;
${noiseCode}
float burn(vec2 p){ return texture2D(field,p/size).r; }
vec3 soften(vec3 b, vec3 s){ return (1.-2.*s)*b*b+2.*s*b; }
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y*ratio-gl_FragCoord.y)/ratio;
  float b=burn(p);
  bool warm=b+burn(p+vec2(0.,22.))+burn(p+vec2(0.,48.))+burn(p+vec2(0.,80.))>0.;
  vec4 plain=texture2D(art,p/size);
  if(!warm&&plain.a<.004){ gl_FragColor=vec4(0.); return; }
  float wave=fbm(p/26.+vec2(0.,time*3.2));
  float wide=fbm(p/58.+vec2(4.,time*1.5));
  float e=b+(wide-.5)*.75*smoothstep(0.,.3,b);
  vec2 melt=(vec2(wave,wide)-.5)*b*vec2(20.,30.);
  vec4 ink=texture2D(art,(p+melt)/size);
  vec3 base=ink.a>.001?ink.rgb/ink.a:vec3(0.);
  bool face=p.x>photo.x&&p.y>photo.y&&p.x<photo.x+photo.z&&p.y<photo.y+photo.w;
  // Match the light the dragon is casting on the real name and portrait.
  float away=length(p-dragon);
  if(face){
    float r=away/throwPhoto;
    vec3 tint=mix(vec3(1.,.81,.54),vec3(1.,.54,.24),smoothstep(0.,.45,r));
    float strength=r<.45?mix(1.,.53,r/.45):.53*max(0.,1.-(r-.45)/.55);
    base=mix(base,soften(base,tint),strength*light*.95);
  } else {
    float r=away/throwName;
    vec3 near=mix(base,vec3(1.,.765,.42),light), mid=mix(base,vec3(1.,.553,.27),light*.85);
    base=r<.48?mix(near,mid,r/.48):mix(mid,base,clamp((r-.48)/.52,0.,1.));
  }
  float ember=smoothstep(.03,.5,e), fire=smoothstep(.46,.7,e);
  float tone=dot(base,vec3(.3,.59,.11));
  vec3 hot=face?flame(clamp(tone*.95+e*.55-.08,0.,1.)):flame(clamp(.42+e*.6+(wave-.5)*.3,0.,1.));
  vec4 solid=vec4(mix(base,hot,ember),1.);
  // Fully alight: rising sheets of flame with open sky between them.
  float sheet=fbm(vec2(p.x/34.,p.y/62.)+vec2(wide*1.3,time*2.7));
  float open=face?smoothstep(.34,.62,sheet+tone*.12):smoothstep(.18,.45,sheet);
  vec4 blaze=vec4(flame(clamp(sheet*1.35-.12+tone*.12,0.,1.)),1.)*open;
  vec4 result=mix(solid,blaze,fire)*ink.a;
  float lick=0., jitter=hash(gl_FragCoord.xy+floor(time*24.));
  for(int i=0;i<8;i++){
    float k=(float(i)+jitter)*.8+.2;
    vec2 q=p+vec2((wave-.5)*k*10.,k*(5.+wide*9.));
    lick+=texture2D(art,q/size).a*burn(q)*(1.-k/7.)*.3;
  }
  lick*=smoothstep(.28,.72,wave+.12);
  if(face) lick*=.3;
  else if(p.x>photo.x&&p.x<photo.x+photo.z&&p.y<photo.y+photo.w) lick*=.42;
  float rim=exp(-abs(e-.5)*17.)*ink.a*smoothstep(.02,.12,b)*(.35+wave*.6);
  vec3 glow=flame(clamp(lick*.9+.12,0.,1.))*lick+vec3(1.,.68,.28)*rim;
  result.rgb+=glow;
  result.a=clamp(result.a+glow.r*.35,0.,1.);
  gl_FragColor=vec4(min(result.rgb,vec3(1.)),result.a);
}`;
const sparkVertex = `attribute vec4 a; uniform vec2 size; uniform float ratio; varying float glow;
void main(){ gl_Position=vec4(a.x/size.x*2.-1.,1.-a.y/size.y*2.,0.,1.); gl_PointSize=a.z*ratio; glow=a.w; }`;
const sparkFragment = `precision mediump float; varying float glow;
void main(){ float d=length(gl_PointCoord-.5)*2.; float k=pow(max(0.,1.-d),1.8)*glow;
  gl_FragColor=vec4(vec3(1.,.42+.45*k,.12+.5*k*k)*k,0.); }`;

function reveal() {
  root.classList.remove("awaiting-portrait");
  layers.forEach(el => { el.style.opacity = ""; });
  canvas.hidden = true;
  firelight();
  // Prepared after the intro so the first touch responds at once.
  setTimeout(() => { try { hoverFire(); } catch { /* The page is complete without it. */ } },120);
}

function build(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source); gl.compileShader(shader); gl.attachShader(program,shader);
  }
  gl.bindAttribLocation(program,0,"a");
  gl.linkProgram(program);
  // The driver finishes this in the background. Asking for the result early would freeze the page.
  const background = gl.getExtension("KHR_parallel_shader_compile"), places = new Map();
  let linked = false;
  return {program,
    ready() {
      if (linked) return true;
      if (background && !gl.getProgramParameter(program,background.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error("Fire shader unavailable");
      return linked = true;
    },
    at(name) {
      if (!places.has(name)) places.set(name,gl.getUniformLocation(program,name));
      return places.get(name);
    }};
}

// Smooth noise is read from a small random tile, which keeps the fire light to draw.
function grainTile(gl) {
  const tile = new Uint8Array(256*256).map(() => Math.random()*256);
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,256,256,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,tile);
  for (const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  return texture;
}

// Picks a drawing resolution the computer can keep up with.
function pacer(gl, width, height) {
  let ratio = light ? .6 : Math.min(devicePixelRatio,1.5), slow = 0, frames = 0;
  function apply() {
    canvas.width = Math.round(width*ratio); canvas.height = Math.round(height*ratio);
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  apply();
  return {get ratio() { return ratio; }, apply,
    note(seconds) {
      frames++;
      if (seconds > .03) slow++;
      if (frames < 12) return;
      if (slow > 6 && ratio > .4) { ratio = Math.max(.4,ratio*.65); apply(); }
      slow = frames = 0;
    }};
}

function writeLine(pen, line, area) {
  const text = line.firstChild, style = getComputedStyle(line);
  const marker = document.createElement("i");
  marker.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
  line.append(marker);
  const baseline = marker.getBoundingClientRect().top - area.top;
  marker.remove();
  pen.font = [style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(" ");
  pen.fillStyle = style.color;
  // Follow the browser's own kerning and tracking so nothing shifts at the end.
  const range = document.createRange();
  let offset = 0;
  for (const glyph of text.data) {
    range.setStart(text,offset); offset += glyph.length; range.setEnd(text,offset);
    pen.fillText(glyph,range.getBoundingClientRect().left-area.left,baseline);
  }
}

function forgeIntro() {
  if (still.matches || !root.classList.contains("awaiting-portrait")) { reveal(); return; }
  let gl, textures, frame = 0, ended = false;
  function finish() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    removeEventListener("resize",resized);
    canvas.removeEventListener("webglcontextlost",finish);
    textures?.forEach(texture => gl.deleteTexture(texture));
    reveal();
  }
  const area = canvas.getBoundingClientRect(), width = area.width, height = area.height;
  // Phone toolbars change only the height. A real layout change ends the intro.
  function resized() { if (Math.abs(canvas.clientWidth-width) > 1) finish(); }
  try {
    gl = canvas.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:false});
    if (!gl) { reveal(); return; }
    layers.forEach(el => { el.style.opacity = "0"; });
    root.classList.remove("awaiting-portrait");
    const pace = pacer(gl,width,height), detail = light ? 1 : Math.min(devicePixelRatio,1.5);

    const art = document.createElement("canvas"), soft = document.createElement("canvas");
    art.width = Math.round(width*detail); art.height = Math.round(height*detail);
    soft.width = Math.ceil(width/14); soft.height = Math.ceil(height/14);
    const box = image.getBoundingClientRect();
    const photo = {x:box.left-area.left,y:box.top-area.top,w:box.width,h:box.height};
    textures = [gl.createTexture(),gl.createTexture(),grainTile(gl)];
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    function upload() {
      [art,soft].forEach((source,i) => {
        gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,textures[i]);
        for (const [key,value] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D,key,value);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      });
    }
    const pen = art.getContext("2d");
    pen.scale(detail,detail);
    lines.forEach(line => writeLine(pen,line,area));
    let photoReady = false;
    image.decode().then(() => {
      if (ended) return;
      pen.imageSmoothingQuality = "high";
      pen.drawImage(image,photo.x,photo.y,photo.w,photo.h);
      soft.getContext("2d").drawImage(art,0,0,soft.width,soft.height);
      upload(); photoReady = true;
    }).catch(() => { photoReady = true; });
    soft.getContext("2d").drawImage(art,0,0,soft.width,soft.height);
    upload();

    const main = build(gl,quad,forge), sparks = build(gl,sparkVertex,sparkFragment);
    const plane = gl.createBuffer(), dust = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,plane);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);

    const places = [photo,...lines.map(line => { const r = line.getBoundingClientRect();
      return {x:r.left-area.left,y:r.top-area.top+r.height*.25,w:r.width,h:r.height*.5}; })];
    const edges = lines.map(line => line.getBoundingClientRect());
    const words = {x:Math.min(...edges.map(r => r.left))-area.left,y:Math.min(...edges.map(r => r.top))-area.top};
    words.w = Math.max(...edges.map(r => r.right))-area.left-words.x;
    words.h = Math.max(...edges.map(r => r.bottom))-area.top-words.y;
    const embers = Array.from({length:width<651?90:190},(_,i) => {
      const place = places[i%places.length];
      return {x:place.x+Math.random()*place.w,y:place.y+Math.random()*place.h,seed:Math.random(),
        vx:(Math.random()-.35)*70,vy:-40-Math.random()*130,life:.7+Math.random()*1.3,r:2.5+Math.random()*5};
    });
    const points = new Float32Array(embers.length*4);
    let origin, reach = 1, waited = 0, time = 0, previous = 0;
    function ignite() {
      // The dragon opens facing left, so its mouth is at that end of its body.
      const d = dragon.getBoundingClientRect();
      const visible = d.width > 0;
      origin = {x:visible ? d.left+d.width*.14-area.left : photo.x+photo.w,
        y:visible ? d.top+d.height*.55-area.top : photo.y};
      for (const p of places) for (const x of [p.x,p.x+p.w]) for (const y of [p.y,p.y+p.h]) {
        reach = Math.max(reach,Math.hypot(x-origin.x,(y-origin.y)*1.15));
      }
    }
    function draw(now) {
      frame = requestAnimationFrame(draw);
      // Keep real time on slow computers, so the intro never runs in slow motion.
      const dt = previous ? Math.min((now-previous)/1000,.25) : 0;
      previous = now;
      if (still.matches) { finish(); return; }
      if (!origin) {
        waited += dt;
        if (!main.ready() || !sparks.ready()) return;
        // Light up with the real breath; never leave the page waiting for it.
        if ((breath?.disabled && photoReady && waited > .3) || waited > 2.4) ignite();
        return;
      }
      time += dt;
      pace.note(dt);
      const ratio = pace.ratio;
      const end = SPREAD*1.21+COOL;
      if (time >= end+FADE) { finish(); return; }
      if (time >= end) layers.forEach(el => { el.style.opacity = ""; });
      gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(main.program);
      gl.bindBuffer(gl.ARRAY_BUFFER,plane); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      gl.uniform1i(main.at("art"),0); gl.uniform1i(main.at("soft"),1); gl.uniform1i(main.at("grain"),2);
      gl.uniform2f(main.at("size"),width,height); gl.uniform2f(main.at("origin"),origin.x,origin.y);
      gl.uniform4f(main.at("photo"),photo.x,photo.y,photo.w,photo.h);
      gl.uniform4f(main.at("words"),words.x,words.y,words.w,words.h);
      gl.uniform1f(main.at("ratio"),ratio); gl.uniform1f(main.at("reach"),reach);
      gl.uniform1f(main.at("time"),time); gl.uniform1f(main.at("spread"),SPREAD);
      gl.uniform1f(main.at("fade"),Math.min(1,(end+FADE-time)/FADE));
      gl.drawArrays(gl.TRIANGLES,0,3);
      embers.forEach((e,i) => {
        const age = time-Math.hypot(e.x-origin.x,(e.y-origin.y)*1.15)/reach*SPREAD-e.seed*.35;
        const k = age/e.life, on = k>0 && k<1;
        points.set(on ? [e.x+e.vx*age+Math.sin(age*7+e.seed*9)*7,e.y+e.vy*age,
          e.r*(1-.5*k),(1-k)*(.65+.35*Math.sin(age*31+e.seed*40))] : [-99,-99,0,0],i*4);
      });
      gl.useProgram(sparks.program);
      gl.bindBuffer(gl.ARRAY_BUFFER,dust); gl.bufferData(gl.ARRAY_BUFFER,points,gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
      gl.uniform2f(sparks.at("size"),width,height); gl.uniform1f(sparks.at("ratio"),ratio);
      gl.drawArrays(gl.POINTS,0,embers.length);
    }
    canvas.addEventListener("webglcontextlost",finish,{once:true});
    addEventListener("resize",resized);
    frame = requestAnimationFrame(draw);
  } catch { finish(); }
}

// Touching the portrait or name sets it alight from that point. Each part then
// joins back together in the order it burned.
const CELL = 10, WAVE = .7, HOLD = .5, RISE = .2, MEND = 1.7;
function hoverFire() {
  if (still.matches) return;
  const gl = canvas.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:false});
  if (!gl || gl.isContextLost()) return;
  const main = build(gl,quad,rekindle), sparks = build(gl,sparkVertex,sparkFragment);
  const art = document.createElement("canvas"), pen = art.getContext("2d");
  const textures = [gl.createTexture(),gl.createTexture()];
  grainTile(gl);
  const plane = gl.createBuffer(), dust = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,plane);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  textures.forEach((texture,i) => {
    gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const [key,value] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D,key,value);
  });
  const targets = [{busy:0,inside:false},{busy:0,inside:false}];
  let pace, width, height, cols, rows, level, fuel, delay, bytes, embers = [], drawn = "";
  let frame = 0, previous = 0, time = 0, active = false, dead = false, lastPoint;

  // Boxes are relative to the landing section: the portrait, then the whole name.
  function boxes() {
    const area = hero.getBoundingClientRect();
    const place = (l,t,r,b) => ({x:l-area.left,y:t-area.top,w:r-l,h:b-t});
    const face = image.getBoundingClientRect(), text = lines.map(line => line.getBoundingClientRect());
    const pad = text[0].height*.15;
    return {area,places:[place(face.left,face.top,face.right,face.bottom),
      place(Math.min(...text.map(r => r.left)),text[0].top+pad,Math.max(...text.map(r => r.right)),text[1].bottom-pad)]};
  }
  function prepare() {
    const {area,places} = boxes();
    width = area.width; height = area.height;
    // The artwork is kept between touches and redrawn only if the layout changed.
    const layout = JSON.stringify([width,height,places,image.currentSrc,devicePixelRatio]);
    if (layout === drawn) return;
    drawn = layout;
    pace = pacer(gl,width,height);
    const ratio = light ? 1 : Math.min(devicePixelRatio,1.5);
    art.width = Math.round(width*ratio); art.height = Math.round(height*ratio);
    pen.setTransform(ratio,0,0,ratio,0,0);
    pen.imageSmoothingQuality = "high";
    const [photo] = places;
    pen.drawImage(image,photo.x,photo.y,photo.w,photo.h);
    lines.forEach(line => writeLine(pen,line,area));
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
    cols = Math.ceil(width/CELL); rows = Math.ceil(height/CELL);
    level = new Float32Array(cols*rows); fuel = new Float32Array(cols*rows);
    delay = new Float32Array(cols*rows).fill(-1); bytes = new Uint8Array(cols*rows);
    embers = [];
  }
  function cells(box,visit) {
    const x0 = Math.max(0,Math.floor(box.x/CELL)-1), x1 = Math.min(cols-1,Math.ceil((box.x+box.w)/CELL)+1);
    const y0 = Math.max(0,Math.floor(box.y/CELL)-1), y1 = Math.min(rows-1,Math.ceil((box.y+box.h)/CELL)+1);
    for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) visit(y*cols+x,(x+.5)*CELL,(y+.5)*CELL);
  }
  function wake() {
    if (active) return true;
    if (!image.complete || !image.naturalWidth || !main.ready() || !sparks.ready()) return false;
    prepare();
    active = true; previous = 0;
    frame = requestAnimationFrame(draw);
    return true;
  }
  function ignite(target,box,x,y) {
    if (!wake()) return false;
    const far = Math.max(...[box.x,box.x+box.w].flatMap(cx => [box.y,box.y+box.h].map(cy => Math.hypot(cx-x,cy-y))));
    cells(box,(i,cx,cy) => { delay[i] = Math.hypot(cx-x,cy-y)/far*WAVE; });
    target.busy = WAVE+HOLD+MEND;
    // Embers leave as their part burns and curl home as it joins up again.
    const count = width < 651 ? 60 : 130;
    for (let i=0;i<count;i++) {
      const ex = box.x+Math.random()*box.w, ey = box.y+Math.random()*box.h, angle = Math.random()*6.28;
      const throwing = 30+Math.random()*110;
      embers.push({x:ex,y:ey,dx:Math.cos(angle)*throwing,dy:Math.sin(angle)*throwing*.6-50-Math.random()*60,
        age:-Math.hypot(ex-x,ey-y)/far*WAVE-Math.random()*.3,life:1.5+Math.random()*.7,seed:Math.random(),r:2.5+Math.random()*4.5});
    }
    return true;
  }
  // Moving around on something already formed leaves a short burning trail.
  function stir(box,x,y) {
    if (!wake()) return;
    const reach = Math.min(72,box.w*.22);
    cells({x:x-reach,y:y-reach,w:2*reach,h:2*reach},(i,cx,cy) => {
      const near = 1-Math.hypot(cx-x,cy-y)/reach;
      if (near > 0) fuel[i] = Math.max(fuel[i],near*.24);
    });
  }
  function touch(event) {
    if (dead || still.matches || (event.type === "pointermove" && (event.pointerType === "touch" || event.buttons))) return;
    if (event.type === "pointerdown" && event.pointerType !== "touch") return;
    if (scrollY > hero.offsetHeight) return;
    const tapped = event.type === "pointerdown";
    // A tap on the dragon or its controls belongs to them.
    if (tapped && event.target.closest("#flight, a, button")) return;
    const {area,places} = boxes();
    const x = event.clientX-area.left, y = event.clientY-area.top;
    const travelled = lastPoint ? Math.hypot(x-lastPoint.x,y-lastPoint.y) : 0;
    lastPoint = {x,y};
    targets.forEach((target,i) => {
      const box = places[i];
      const inside = x>=box.x && x<=box.x+box.w && y>=box.y && y<=box.y+box.h;
      if (inside && target.busy<=0) {
        // Not ready yet: treat the next movement as the first touch.
        if (tapped || !target.inside) { if (!ignite(target,box,x,y)) return; }
        else if (travelled > 2) stir(box,x,y);
      }
      target.inside = inside && !tapped;
    });
  }
  function rest() {
    active = false;
    cancelAnimationFrame(frame);
    targets.forEach(target => { target.busy = 0; });
    layers.forEach(el => { el.style.opacity = ""; });
    hero.classList.remove("rekindling");
    canvas.hidden = true;
  }
  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = previous ? Math.min((now-previous)/1000,.15) : 1/60;
    if (previous) pace.note(dt);
    const ratio = pace.ratio;
    previous = now; time = (time+dt)%600;
    let burning = false;
    for (let i=0;i<level.length;i++) {
      if (delay[i] >= 0) {
        burning = true;
        delay[i] -= dt;
        if (delay[i] < 0) { delay[i] = -1; fuel[i] = HOLD; }
      }
      if (fuel[i] > 0) { fuel[i] -= dt; level[i] = Math.min(1,level[i]+dt/RISE); }
      else if (level[i] > 0) level[i] = Math.max(0,level[i]-dt/MEND);
      if (level[i] > 0) burning = true;
      bytes[i] = level[i]*255;
    }
    targets.forEach(target => { target.busy -= dt; });
    if (!burning || still.matches) { rest(); return; }
    gl.activeTexture(gl.TEXTURE1);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,cols,rows,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,bytes);
    const {area,places:[photo]} = boxes(), d = dragon.getBoundingClientRect();
    gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(main.program);
    gl.bindBuffer(gl.ARRAY_BUFFER,plane); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.uniform1i(main.at("art"),0); gl.uniform1i(main.at("field"),1); gl.uniform1i(main.at("grain"),2);
    gl.uniform2f(main.at("size"),width,height);
    gl.uniform2f(main.at("dragon"),d.left+d.width/2-area.left,d.top+d.height/2-area.top);
    gl.uniform4f(main.at("photo"),photo.x,photo.y,photo.w,photo.h);
    gl.uniform1f(main.at("ratio"),ratio); gl.uniform1f(main.at("time"),time);
    gl.uniform1f(main.at("light"),Math.max(...lines.map(line => parseFloat(line.style.getPropertyValue("--fire-heat")) || 0),
      parseFloat(hero.querySelector(".firelight")?.style.getPropertyValue("--fire-heat")) || 0));
    gl.uniform1f(main.at("throwName"),Math.max(170,Math.min(390,innerWidth*.27)));
    gl.uniform1f(main.at("throwPhoto"),Math.max(150,Math.min(330,innerWidth*.24)));
    gl.drawArrays(gl.TRIANGLES,0,3);
    embers = embers.filter(e => (e.age += dt) < e.life);
    if (embers.length) {
      const points = new Float32Array(embers.length*4);
      embers.forEach((e,i) => {
        const k = e.age/e.life, out = Math.sin(Math.PI*Math.max(0,k)**.75);
        points.set(k > 0 ? [e.x+e.dx*out+Math.sin(e.age*6+e.seed*9)*8*out,e.y+e.dy*out,e.r,
          Math.min(1,k*8)*Math.min(1,(1-k)*5)*(.65+.35*Math.sin(e.age*29+e.seed*40))] : [-99,-99,0,0],i*4);
      });
      gl.useProgram(sparks.program);
      gl.bindBuffer(gl.ARRAY_BUFFER,dust); gl.bufferData(gl.ARRAY_BUFFER,points,gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
      gl.uniform2f(sparks.at("size"),width,height); gl.uniform1f(sparks.at("ratio"),ratio);
      gl.drawArrays(gl.POINTS,0,embers.length);
    }
    if (canvas.hidden) {
      canvas.hidden = false;
      hero.classList.add("rekindling");
      layers.forEach(el => { el.style.opacity = "0"; });
    }
  }
  canvas.addEventListener("webglcontextlost",() => { dead = true; rest(); },{once:true});
  // Phone toolbars change only the height, which does not move the artwork.
  addEventListener("resize",() => { if (active && Math.abs(hero.clientWidth-width) > 1) rest(); });
  // Finish preparing between other work, so the first touch lights straight away.
  (function settle() {
    if (dead || active) return;
    try {
      if (!main.ready() || !sparks.ready() || !image.complete) setTimeout(settle,60);
      else if (image.naturalWidth) (window.requestIdleCallback ?? setTimeout)(() => { if (!dead && !active) prepare(); });
    } catch { dead = true; }
  })();
  addEventListener("pointermove",touch,{passive:true});
  addEventListener("pointerdown",touch,{passive:true});
}

// The passing dragon keeps lighting the finished name and portrait.
function firelight() {
  if (still.matches || !dragon) return;
  const glow = document.createElement("span");
  glow.className = "firelight"; glow.setAttribute("aria-hidden","true");
  image.parentElement.append(glow);
  const targets = [...lines,glow];
  let frame = 0, heat = 0, last = 0;
  const lit = targets.map(() => "");
  function shine(now) {
    frame = requestAnimationFrame(shine);
    if (now-last < 1000/24-1) return;
    last = now;
    heat += ((breath?.disabled ? 1 : .42)-heat)*.12;
    const d = dragon.getBoundingClientRect();
    const boxes = targets.map(el => el.getBoundingClientRect());
    const x = d.left+d.width/2, y = d.top+d.height/2, reach = Math.max(170,Math.min(390,innerWidth*.27));
    targets.forEach((el,i) => {
      const b = boxes[i];
      // Repaint only what the light can touch, and only when it has moved.
      const near = x>b.left-reach && x<b.right+reach && y>b.top-reach && y<b.bottom+reach;
      const state = near ? [(x-b.left)/3,(y-b.top)/3,heat*25].map(Math.round).join() : "";
      if (state === lit[i]) return;
      lit[i] = state;
      el.style.setProperty("--fire-x",near ? (x-b.left).toFixed(1)+"px" : "-999px");
      el.style.setProperty("--fire-y",near ? (y-b.top).toFixed(1)+"px" : "-999px");
      el.style.setProperty("--fire-heat",near ? heat.toFixed(3) : "0");
    });
  }
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting && !still.matches) frame = requestAnimationFrame(shine);
  }).observe(hero);
}

forgeIntro();
