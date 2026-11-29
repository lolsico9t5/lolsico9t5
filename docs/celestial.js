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
