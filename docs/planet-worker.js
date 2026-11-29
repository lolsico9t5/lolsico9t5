import {loadSurfaces} from "./planet-surfaces.js?v=5";

let planets;
self.onmessage = async ({data}) => {
  try {
    if (data.surfaces) {
      planets = await loadSurfaces(data.surfaces, data.compact);
      self.postMessage("ready");
      return;
    }
    planets.forEach((draw,i) => draw(data.seconds,i === 9 ? 0 : (i*40-90)*Math.PI/180 + data.phase));
    self.postMessage("painted");
  } catch { self.postMessage("failed"); }
};
