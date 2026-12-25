// One small GPU surface draws every planet. The same textures and geometry are
// used for the first frame and every rotation, including reduced-motion views.
const vertex = `
attribute vec2 position;
varying vec2 point;
void main() { point=position; gl_Position=vec4(position,0.0,1.0); }
`;
const fragment = `
precision highp float;
varying vec2 point;
uniform sampler2D atlas;
uniform float atlasHeight;
uniform float bodyIndex;
uniform float seconds;
uniform float dayLength;
uniform float tilt;
uniform float extent;
uniform float orbitAngle;
uniform float resolution;
uniform vec3 atmosphere;
const float PI=3.14159265359;
vec4 sampleMap(float row,float u,float v) {
  return texture2D(atlas,vec2((0.5+fract(u)*511.0)/512.0,(row+0.5+clamp(v,0.0,1.0)*255.0)/atlasHeight));
}
void main() {
  vec2 p=point*extent;
  float radius=length(p);
  float z=sqrt(max(0.0,1.0-dot(p,p)));
  float s=sin(tilt),c=cos(tilt);
  vec3 light=normalize(vec3(-cos(orbitAngle)*0.65,sin(orbitAngle)*0.36,0.85));
  vec4 color=vec4(0.0);
  if(radius<1.0) {
    vec3 n=vec3(p,z);
    float axis=clamp(p.y*c+p.x*s,-1.0,1.0);
    float u=0.53+atan(p.x*c-p.y*s,z)/(2.0*PI)-seconds/dayLength;
    float v=0.5-asin(axis)/PI;
    vec3 albedo=sampleMap(bodyIndex*256.0,u,v).rgb;
    float sunlight=max(0.0,dot(n,light));
    if(bodyIndex<0.5) {
      float clouds=sampleMap(2564.0,u+0.014+seconds*0.0007,v).r*0.85;
      albedo=mix(albedo,vec3(0.97),clouds);
    }
    float shade=bodyIndex>8.5 ? 0.82+0.3*z : 0.24+0.86*sqrt(sunlight);
    vec3 rgb=albedo*shade+atmosphere*pow(1.0-z,2.6)*(0.1+0.65*sunlight);
    float alpha=clamp((1.0-radius)*resolution/(2.0*extent),0.0,1.0);
    color=vec4(rgb,alpha);
  }
  if(bodyIndex>2.5 && bodyIndex<3.5) {
    vec2 ring=vec2(p.x*c-p.y*s,(p.x*s+p.y*c)/0.34);
    float r=length(ring);
    float depth=-ring.y*0.94;
    if(r>1.22 && r<2.16 && (radius>=1.0 || depth>z)) {
      vec4 band=texture2D(atlas,vec2((0.5+(r-1.22)/0.94*511.0)/512.0,2562.5/atlasHeight));
      vec3 hit=vec3(p,depth);
      float along=dot(hit,light);
      float shadow=along<0.0 && dot(hit,hit)-along*along<1.0 ? 0.42 : 0.95;
      float opacity=band.a;
      float alpha=opacity+color.a*(1.0-opacity);
      color=vec4((band.rgb*shadow*opacity+color.rgb*color.a*(1.0-opacity))/max(alpha,0.001),alpha);
    }
  }
  if(color.a<0.001) discard;
  gl_FragColor=color;
}
`;

export async function createPlanetRenderer(map) {
  const canvas=document.createElement("canvas");
  canvas.className="planet-canvas";
  canvas.setAttribute("aria-hidden","true");
  const gl=canvas.getContext("webgl",{alpha:true,antialias:false,premultipliedAlpha:false,powerPreference:"low-power"});
  if(!gl) throw new Error("Planet WebGL unavailable");
  function compile(type,source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source); gl.compileShader(shader);
    return shader;
  }
  const program=gl.createProgram();
  const vs=compile(gl.VERTEX_SHADER,vertex), fs=compile(gl.FRAGMENT_SHADER,fragment);
  gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
  // Let the driver finish in the background instead of freezing the scroll.
  const background=gl.getExtension("KHR_parallel_shader_compile");
  while(background && !gl.isContextLost() && !gl.getProgramParameter(program,background.COMPLETION_STATUS_KHR)) {
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  gl.deleteShader(vs); gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,"position");
  gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const uniforms=Object.fromEntries(["atlas","atlasHeight","bodyIndex","seconds","dayLength","tilt","extent","orbitAngle","resolution","atmosphere"].map(key=>[key,gl.getUniformLocation(program,key)]));
  const image=new Image();
  image.src=new URL("surfaces.webp?v=2",import.meta.url).href;
  await image.decode();
  const picture=typeof createImageBitmap==="function"
    ? await createImageBitmap(image,{premultiplyAlpha:"none"}).catch(()=>image) : image;
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture);
  picture.close?.();
  gl.uniform1i(uniforms.atlas,0);
  gl.uniform1f(uniforms.atlasHeight,image.height);
  map.prepend(canvas);
  let ratio=1,height=1;
  const days=[18,22,14,17,30,-24,-32,20,17,50];
  const tilts=[23.4,25.2,3.1,26.7,.03,97.8,177.4,28.3,4,7.3];
  const atmospheres=[[.2,.45,.92],[.47,.23,.09],[.27,.2,.12],[.29,.24,.15],
    [0,0,0],[.15,.42,.47],[.49,.34,.16],[.14,.27,.58],[0,0,0],[0,0,0]];
  function resize(width,h) {
    ratio=Math.min(1.5,devicePixelRatio);
    height=h;
    canvas.width=Math.round(width*ratio); canvas.height=Math.round(h*ratio);
  }
  function draw(seconds,bodies) {
    gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniforms.seconds,seconds);
    bodies.forEach(body=>{
      const i=body.surface;
      const extent=i===3 ? 2.25 : 1;
      const size=body.size*extent;
      const pixels=Math.round(size*ratio);
      gl.viewport(Math.round((body.x-size/2)*ratio),Math.round((height-body.y-size/2)*ratio),pixels,pixels);
      gl.uniform1f(uniforms.bodyIndex,i);
      gl.uniform1f(uniforms.dayLength,days[i]);
      gl.uniform1f(uniforms.tilt,tilts[i]*Math.PI/180);
      gl.uniform1f(uniforms.extent,extent);
      gl.uniform1f(uniforms.orbitAngle,body.angle);
      gl.uniform1f(uniforms.resolution,pixels);
      gl.uniform3fv(uniforms.atmosphere,atmospheres[i]);
      gl.drawArrays(gl.TRIANGLES,0,6);
    });
  }
  let disposed=false;
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();
    if(disposed) return;
    map.dispatchEvent(new Event("planet-renderer-lost"));
  });
  function dispose() {
    if(disposed) return;
    disposed=true;
    gl.deleteTexture(texture); gl.deleteBuffer(buffer); gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  }
  return {resize,draw,dispose};
}
