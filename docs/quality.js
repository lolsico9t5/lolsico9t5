// Without a graphics chip every 3D pixel is drawn by the processor. Those visitors
// get the same page and the same flight path with lighter artwork.
function drawnByProcessor() {
  try {
    const gl = document.createElement("canvas").getContext("webgl",{failIfMajorPerformanceCaveat:true});
    if (!gl) return true;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|softpipe|basic render/i.test(name);
  } catch { return true; }
}
export const light = drawnByProcessor();
document.documentElement.classList.toggle("light-graphics",light);
