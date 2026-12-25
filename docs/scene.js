import { mouthFrames } from "./flight-mouth.js";
import { planEdgeTurn, advanceEdgeTurn } from "./flight-turn.js";
import { createBreath } from "./fire.js?v=4";
import { light } from "./quality.js?v=1";

export function startFlight(root, heroElement, assetURL = name => name) {
  const lifecycle = new AbortController();
  const events = { signal:lifecycle.signal };
  const flight = root.querySelector("#flight");
  const dragon = root.querySelector("#creature");
  const rigCanvas = root.querySelector("#rig");
  const body = dragon.querySelector(".dragon-body");
  const preview=dragon.querySelector(".flight-preview");
  let atlasFrames=0, requestedFrames=0, atlasTile=-1;
  let wingCycle=0, steerLead=0, lastCourse=Math.PI;
  const fire = root.querySelector("#fire");
  const land = root.querySelector("#land");
  const help = root.querySelector("#help");
  const guide = root.querySelector("#guide");
  const effects = createBreath(root.querySelector("#effects"));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const phone = matchMedia("(max-width: 650px), (max-width: 950px) and (pointer: coarse)");
  const perch = root.querySelector("#perch");
  const perchedPose = root.querySelector(".perched-pose");
  function preparePerchedPose() {
    if (!phone.matches || perchedPose.hasAttribute("src")) return;
    perchedPose.addEventListener("load", () => dragon.classList.add("pose-ready"), {once:true});
    perchedPose.addEventListener("error", () => { if (!active && !rig) loadAtlas(); }, {once:true});
    perchedPose.src = assetURL("dragon-perched.png");
  }
  const guideLaunch = root.querySelector("#guide-launch");
  const keys = new Set();
  const directions = {ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0],
    ArrowUp:[0,-1],KeyW:[0,-1],ArrowDown:[0,1],KeyS:[0,1]};
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi,value));
  const blend = (rate,dt) => 1-Math.exp(-rate*dt);
  let width=1,height=1,size=180,x,y,vx=0,vy=0,face=-1,heading=Math.PI,headingRate=0,roll=0,pitch=0,phase=0,heat=0;
  let turn=null, lastPreference=reduced.matches;
  let coastTime=0, wingLoad=.85, pitchRate=0, tailLean=0;
  let active=!reduced.matches, drag=null, rig=null, frame=0, previous=0;
  let fireUntil=0;
  let openingBreathPending=active && !location.hash, openingAge=0;
  let lastRender=0,renderDelta=0;
  let orbitAngle=null, orbitDirection=1;
  let lap = phone.matches && active && !location.hash ? 0 : null;
  let landing = null, scale = 1, rest = 0, restHeading = Math.PI, seat, scrollLimit = 0;
  if (phone.matches && location.hash) active = false;

  function seatPosition() {
    x = seat.x; y = seat.y; scale = seat.scale;
  }
  function beginLanding() {
    if (landing) return;
    const introLanding=lap!==null;
    preparePerchedPose();
    openingBreathPending=false;
    lap = null;
    clearInputs();
    turn = null;
    const distance=Math.hypot(seat.x-x,seat.y-y);
    const duration=introLanding ? clamp(distance/185,2.1,3.2) : clamp(distance/160,2.8,4.5);
    restHeading=Math.PI;
    const direction=Math.cos(restHeading);
    landing={x,y,scale,age:0,duration,direction,
      controlX:clamp(x+vx*duration/4,30,width-30),
      controlY:clamp(y+vy*duration/4,30,height-70)};
    flight.dataset.state = "landing";
    showHelp(false);
    if (reduced.matches) setActive(false);
  }
  function approachSeat(dt) {
    const path=landing;
    path.age+=dt;
    const t=Math.min(1,path.age/path.duration), a=1-t;
    const oldX=x,oldY=y;
    // A continuous curved approach preserves the incoming direction and reaches
    // the ledge with zero velocity at the two repeated final control points.
    x=a**4*path.x+4*a**3*t*path.controlX+6*a*a*t*t*clamp(seat.x-path.direction*100,30,width-30)
      +(4*a*t**3+t**4)*seat.x;
    y=a**4*path.y+4*a**3*t*path.controlY+6*a*a*t*t*(seat.y-65)
      +(4*a*t**3+t**4)*seat.y;
    vx=dt ? (x-oldX)/dt : 0;
    vy=dt ? (y-oldY)/dt : 0;
    scale=path.scale+(seat.scale-path.scale)*smooth(.15,1,t);
    rest=smooth(.76,1,t);
    updatePose(dt,false,flightArea());
    const settle=smooth(.66,1,t);
    heading+=Math.atan2(Math.sin(restHeading-heading),Math.cos(restHeading-heading))*settle;
    pitch*=1-settle; roll*=1-settle;
    if(t===1) setActive(false);
  }

  // Fixed screen coordinates keep the dragon within reach at every scroll position.
  // Edge steering advances the document underneath it, including during a continuous touch drag.
  function resize() {
    const oldW=width,oldH=height;
    if(lifecycle.signal.aborted) return;
    width=flight.clientWidth; height=flight.clientHeight;
    size=parseFloat(getComputedStyle(dragon).width);
    if (!Number.isFinite(size)) size=clamp(width*.26,150,360);
    if (x===undefined) {
      const hero=heroElement?.getBoundingClientRect() ?? {right:width*.9,top:0,width:width*.75};
      x=clamp(hero.right-size*.46,size*.43,width-size*.43);
      y=clamp(hero.top+hero.width*.336*.58,60,height*.45);
      // Leave the portrait's face and the incoming name clear at launch.
      const portrait = heroElement?.querySelector(".portrait-frame")?.getBoundingClientRect();
      if (portrait && hero.top >= -1) {
        x = clamp(portrait.right + size * .22, size * .43, width - size * .43);
        y = clamp(portrait.top - size * .18, size * .24, height * .22);
      }
    } else {
      x*=width/oldW; y*=height/oldH;
    }
    const ratio=Math.min(phone.matches?1:1.35,devicePixelRatio);
    const pixelsWide=Math.round(size*1.22*ratio),pixelsHigh=Math.round(size*.5*1.64*ratio);
    if(rigCanvas.width!==pixelsWide) rigCanvas.width=pixelsWide;
    if(rigCanvas.height!==pixelsHigh) rigCanvas.height=pixelsHigh;
    const rock=perch.getBoundingClientRect();
    const seatScale=clamp(rock.width*1.18/size,.68,.95);
    // The feet in the folded pose sit 9.5% of a body width below its centre.
    seat={x:rock.left+rock.width*.53, y:phone.matches
      ? perch.offsetTop + rock.height*.1 - size*seatScale*.095 : rock.top-rock.width*.08,
      scale:seatScale};
    scrollLimit=Math.max(0,document.documentElement.scrollHeight-height);
    if (landing) {
      // Keep progress along the approach when browser chrome or orientation changes.
      landing.x*=width/oldW; landing.controlX*=width/oldW;
      landing.y*=height/oldH; landing.controlY*=height/oldH;
    }
    turn=null; effects.resize(width,height);
    if(drag) positionInHand();
    else if (!active) seatPosition();
    else if (!landing && lap === null) constrain(flightArea());
    paint(0); request();
  }
  function flightArea() {
    const mx=Math.min(size*.43,width*.35), my=Math.min(size*.23,height*.27);
    return {left:mx,right:width-mx,top:my,bottom:Math.max(my,height-my-64)};
  }
  function constrain(box) {
    x=clamp(x,box.left,box.right); y=clamp(y,box.top,box.bottom);
  }
  function placeAt(px,py) {
    // Let the player reach the edges, while keeping a patch large enough to pick up again.
    const margin=Math.min(24,size*.14);
    x=clamp(px,margin,width-margin); y=clamp(py,margin,height-margin);
  }
  function moveBody() {
    dragon.style.transform='translate3d('+(x-size/2)+'px,'+(y-size/4)+'px,0) scale('+scale+')';
  }
  function positionInHand() {
    placeAt(drag.px-drag.ox,drag.py-drag.oy);
  }
  function request() {
    if(!frame && active && !document.hidden && !lifecycle.signal.aborted) frame=requestAnimationFrame(tick);
  }
  function nearEdge(coordinate,margin) {
    if(coordinate<margin) return -clamp((margin-coordinate)/margin,0,1);
    if(coordinate>height-margin) return clamp((coordinate-(height-margin))/margin,0,1);
    return 0;
  }
  function pan(edge,dt) {
    if(!edge) return;
    const max=scrollLimit;
    const next=clamp(scrollY+Math.sign(edge)*Math.pow(Math.abs(edge),1.3)*Math.min(970,height*1.38)*dt,0,Math.max(0,max));
    if (Math.abs(next-scrollY)>.5) window.scrollTo({top:next,behavior:"instant"});
  }
  // Exact critically damped spring keeps tracking consistent at different frame rates.
  function follow(position,velocity,goal,dt,omega=24) {
    const delta=position-goal, spring=velocity+omega*delta, decay=Math.exp(-omega*dt);
    return [goal+(delta+spring*dt)*decay,(velocity-omega*spring*dt)*decay];
  }
  function cruise(box,dt) {
    // Join the nearest part of the orbit, then steer along its tangent.
    const cx=(box.left+box.right)/2, cy=box.top+(box.bottom-box.top)*.44;
    const rx=Math.max(1,(box.right-box.left)*.40), ry=Math.max(1,(box.bottom-box.top)*.28);
    if(orbitAngle===null) {
      orbitAngle=Math.atan2((y-cy)/ry,(x-cx)/rx);
      const forward=Math.hypot(vx,vy)>20 ? vx : face*30;
      orbitDirection=(-rx*Math.sin(orbitAngle)*forward+ry*Math.cos(orbitAngle)*vy)<0 ? -1 : 1;
    }
    // Ease through the climb and carry a little extra speed into the descent.
    const speed=Math.min(148,width*.25)*(1+.14*orbitDirection*Math.cos(orbitAngle));
    const angularSpeed=orbitDirection*Math.min(.63,speed/Math.hypot(rx*Math.sin(orbitAngle),ry*Math.cos(orbitAngle)));
    orbitAngle+=angularSpeed*dt;
    if(lap !== null) lap+=Math.abs(angularSpeed*dt);
    const c=Math.cos(orbitAngle),s=Math.sin(orbitAngle);
    const targetX=-rx*s*angularSpeed+clamp(cx+rx*c-x,-speed,speed);
    const sweep=Math.sin(2*orbitAngle+.6)*.17;
    const slope=c+.34*Math.cos(2*orbitAngle+.6);
    const targetY=ry*slope*angularSpeed+clamp(cy+ry*(s+sweep)-y,-speed*.65,speed*.65);
    vx+=(targetX-vx)*blend(1.85,dt);
    vy+=(targetY-vy)*blend(1.85,dt);
  }
  function steer(dt) {
    let kx=0,ky=0;
    for(const key of keys) {kx+=directions[key][0];ky+=directions[key][1];}
    const box=flightArea();
    // Up/down input is also how the player travels between profile sections.
    const cameraMoving=ky<0 && scrollY>1 || ky>0 && scrollY<scrollLimit-1;
    // A flick released partly over an edge starts there and banks back into the normal flight area.
    box.left=Math.min(box.left,x); box.right=Math.max(box.right,x);
    box.top=Math.min(box.top,y); box.bottom=Math.max(box.bottom,y);
    if(lap === null && !drag && !turn && !cameraMoving && fireUntil===0) turn=planEdgeTurn(x,y,vx,vy,box,size);
    const banking=Boolean(turn);
    if(banking || drag || keys.size || coastTime>0) orbitAngle=null;
    if(turn) {
      const next=advanceEdgeTurn(turn,dt);
      x=next.x; y=next.y; vx=next.vx; vy=next.vy;
      if(next.done) turn=null;
    } else if(drag) {
      // Pointer events own the position. Velocity only steers the pose while held.
      if(performance.now()-drag.lastMove>65) {vx*=Math.exp(-dt*20);vy*=Math.exp(-dt*20);}
      if(drag.moved) {
        positionInHand();
        pan(nearEdge(drag.py,Math.min(96,height*.16)),dt);
      }
    } else if(kx || ky) {
      const norm=Math.hypot(kx,ky), speed=Math.min(570,width*1.13);
      vx+=(kx/norm*speed-vx)*blend(9,dt); vy+=(ky/norm*speed-vy)*blend(9,dt);
      x+=vx*dt;y+=vy*dt;
      if(ky) pan(nearEdge(y,Math.min(height*.35,size*.24+160)),dt);
    } else {
      coastTime=Math.max(0,coastTime-dt);
      if(coastTime===0) {
        cruise(box,dt);
      } else {
        // A flick keeps its momentum briefly before rejoining free flight.
        const airspeed=Math.hypot(vx,vy);
        const sink=clamp(Math.abs(vx)*.14,0,38);
        vx*=Math.exp(-(1.04+airspeed/1750)*dt);
        vy+=(sink-vy)*blend(1.7,dt);
      }
      x+=vx*dt;y+=vy*dt;
    }
    updatePose(dt,banking,box);
    if(!drag) constrain(box);
  }
  function updatePose(dt,banking,box) {
    const speed=Math.hypot(vx,vy);
    if(Math.abs(vx)>18) face=Math.sign(vx);
    let desiredHeading=lastCourse;
    if(speed>24 || (banking && speed>9)) {
      // Down-screen travel brings the chest towards the viewer. Up-screen shows the back.
      lastCourse=desiredHeading=Math.atan2(vy*(banking ? .92 : .62),vx);
    } else if(drag && speed<36) {
      if(x-box.left<7 && face<0) desiredHeading=Math.PI*.67;
      if(box.right-x<7 && face>0) desiredHeading=Math.PI*.33;
    }
    let arc=Math.atan2(Math.sin(desiredHeading-heading),Math.cos(desiredHeading-heading));
    if(Math.abs(arc)>Math.PI-.035 && Math.abs(headingRate)>.22) arc=Math.sign(headingRate)*Math.abs(arc);
    steerLead+=(clamp(arc,-1,1)-steerLead)*blend(9,dt);
    const turnResponse=drag ? 7.2 : 4.8;
    [heading,headingRate]=follow(heading,headingRate,heading+arc,dt,turnResponse);
    const targetPitch=clamp(Math.atan2(vy,Math.max(95,Math.abs(vx)))*.64,-.54,.51);
    [pitch,pitchRate]=follow(pitch,pitchRate,targetPitch,dt,7.4);
    // Begin the bank as the gaze turns. Level out progressively as the turn finishes.
    const bankGoal=fireUntil>0 ? 0 : -clamp(headingRate*.12+steerLead*.18,-.57,.57);
    roll+=(bankGoal-roll)*blend(5.9,dt);
    tailLean+=(clamp(pitchRate*.18+roll*.54,-.7,.7)-tailLean)*blend(3.8,dt);
  }
  function smooth(a,b,v) {
    const t=clamp((v-a)/(b-a),0,1);
    return t*t*(3-2*t);
  }
  function paint(dt) {
    if(!Number.isFinite(x)) return;
    const pace=Math.min(1,Math.hypot(vx,vy)/520);
    const yaw=Math.cos(heading);
    const bank=clamp(Math.sin(pitch)*yaw+roll,-1,1);
    const climb=clamp(-vy/370,0,1);
    const glide=!drag && !keys.size
      ? smooth(.055,.32,pace)*(1-smooth(.06,.52,climb))*(1-smooth(.15,.6,Math.abs(roll))) : 0;
    const targetLoad=.85+.22*climb+.12*Math.abs(bank)-.73*glide;
    wingLoad+=(targetLoad-wingLoad)*blend(2.8,dt);
    if(active) wingCycle=(wingCycle+dt*(.88+.34*wingLoad)/1.39)%1;
    phase=wingCycle*Math.PI;
    const lift=active && !drag && !reduced.matches ? Math.cos(2*phase-.72)*size*.010*wingLoad*(1-rest) : 0;
    const bodyY=y+lift, angle=pitch*yaw+roll*Math.sin(heading);
    moveBody();
    if (!active && phone.matches && dragon.classList.contains("pose-ready")) {
      body.style.transform="";
      return;
    }
    if(rig && !contextLost) {
      renderDelta+=dt;
      const now=performance.now();
      if(active && dt>0 && now-lastRender<(phone.matches?32:1000/60-1)) return;
      lastRender=now;
      dt=renderDelta;renderDelta=0;
      body.style.transform='translateY('+lift+'px)';
      const nozzle=rig.render({dt,heading,pitch,roll,pace,heat,wingLoad,tailLean,size,steerLead,wingCycle,rest});
      effects.draw(dt,{x:x+nozzle.x*scale,y:y+(lift+nozzle.y)*scale,dx:nozzle.dx,dy:nozzle.dy},size,active?heat:0);
      return;
    }
    body.style.transform='translateY('+lift+'px) rotate('+angle+'rad)';
    let mouth=mouthFrames[8][0];
    if(atlasFrames) {
      const row=(Math.round(heading*atlasFrames/(2*Math.PI))%atlasFrames+atlasFrames)%atlasFrames;
      const col=Math.floor(wingCycle*atlasFrames);
      const tile=row*atlasFrames+col;
      if(tile!==atlasTile) {
        preview.style.backgroundPosition=(col*100/(atlasFrames-1))+"% "+(row*100/(atlasFrames-1))+"%";
        atlasTile=tile;
      }
      const stride=16/atlasFrames;
      mouth=mouthFrames[row*stride][col*stride];
    }
    const [mx,my,dx,dy]=mouth;
    const c=Math.cos(angle),s=Math.sin(angle);
    const nozzle={x:x+size*(mx*c-my*s),y:bodyY+size*(mx*s+my*c),dx:dx*c-dy*s,dy:dx*s+dy*c};
    effects.draw(dt,nozzle,size,active ? heat : 0);
  }
  function tick(now) {
    frame=0;
    if(lastPreference!==reduced.matches) applyMotionPreference();
    if(!active || document.hidden) return;
    const dt=previous ? Math.min((now-previous)/1000,.05) : 1/60;
    previous=now;
    if(openingBreathPending) {
      openingAge+=dt;
      if(openingAge>=1.1) breatheFire();
    }
    const remaining=Math.max(0,(fireUntil-now)/1000);
    if(fireUntil && !remaining) stopFire();
    heat=fireUntil ? smooth(0,.15,3-remaining)*smooth(0,.4,remaining) : 0;
    if (landing) approachSeat(dt);
    else {
      scale += (1-scale)*blend(2.6,dt);
      rest += (0-rest)*blend(4,dt);
      steer(dt);
      if(lap !== null && lap>=Math.PI) beginLanding();
    }
    paint(dt);request();
  }
  function showHelp(show) {
    guide.hidden=!show;
    help.setAttribute("aria-expanded",String(show));
  }
  function engage() {
    openingBreathPending=false;
    coastTime=0; lap=null; landing=null;
    if(!active) setActive(true);
    flight.dataset.state="flying";
  }
  function clearInputs() {
    pendingTouch=null;
    if(drag) {
      const id=drag.id;
      drag=null; vx=vy=0; turn=null;
      if(dragon.hasPointerCapture(id)) dragon.releasePointerCapture(id);
    }
    keys.clear();stopFire();
  }
  function setActive(value) {
    active=value;clearInputs();turn=null;coastTime=0;vx=vy=0;heat=0;
    landing=null;
    dragon.hidden=false; fire.hidden=!value;
    land.textContent=value?"Land dragon":"Launch dragon";
    dragon.setAttribute("aria-label",value?"Steer the dragon":"Launch the perched dragon");
    flight.dataset.state=value?(lap === null?"flying":"intro"):"perched";
    help.setAttribute("aria-label",value?"Flight controls":"Dragon help and launch");
    help.textContent=value?"?":"Dragon help";
    effects.clear();previous=0;showHelp(false);
    if(!value) {
      preparePerchedPose();
      lap=null;
      cancelAnimationFrame(frame);frame=0;
      if(document.activeElement===dragon || document.activeElement===guideLaunch) land.focus({preventScroll:true});
      seatPosition(); heading=lastCourse=restHeading; pitch=roll=0;
      headingRate=pitchRate=steerLead=tailLean=0;
      rest=1;paint(0);
    } else {mountRig();request();}
  }
  let pendingTouch=null;
  dragon.addEventListener("pointerdown",e=>{
    if(!e.isPrimary || e.button!==0 || drag) return;
    if (phone.matches && e.pointerType==="touch" && flight.dataset.state!=="flying") {
      pendingTouch={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
      return;
    }
    e.preventDefault();
    startDrag(e.pointerId,e.clientX,e.clientY,e.timeStamp);
  });
  function startDrag(id,px,py,time) {
    const rect=dragon.getBoundingClientRect();
    engage(); turn=null; vx=vy=0;
    // Anchor against the actual displayed position, including a pickup halfway through a glide.
    drag={id,px,py,ox:px-rect.left-rect.width/2,
      oy:py-rect.top-rect.height/2,startX:px,startY:py,
      moved:false,lastMove:time,samples:[{x:px,y:py,t:time}]};
    dragon.dataset.pointerFocus="";
    // The window listeners also finish the gesture on browsers that decline capture.
    try {dragon.setPointerCapture(id);} catch { /* The active pointer is still tracked by ID. */ }
    dragon.focus({preventScroll:true});
  }
  function samplePointer(e) {
    const dx=e.clientX-drag.px,dy=e.clientY-drag.py;
    if(!dx && !dy) return;
    const dt=clamp((e.timeStamp-drag.lastMove)/1000,.004,.12);
    const gain=blend(32,dt);
    vx+=(clamp(dx/dt,-1400,1400)-vx)*gain;
    vy+=(clamp(dy/dt,-1400,1400)-vy)*gain;
    drag.px=e.clientX; drag.py=e.clientY; drag.lastMove=e.timeStamp;
    drag.moved ||= Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>(e.pointerType==="touch"?6:4);
    const samples=drag.samples;
    samples.push({x:e.clientX,y:e.clientY,t:e.timeStamp});
    while(samples.length>1 && (samples[0].t<e.timeStamp-110 || samples.length>64)) samples.shift();
  }
  function recordPointer(e) {
    if (pendingTouch?.id===e.pointerId) {
      const touch=pendingTouch;
      const dx=Math.abs(e.clientX-touch.x),dy=Math.abs(e.clientY-touch.y);
      if (Math.max(dx,dy)<8) return;
      pendingTouch=null;
      if (dy>=dx) return;
      startDrag(touch.id,touch.x,touch.y,touch.time);
    }
    if(!drag || drag.id!==e.pointerId) return;
    for(const sample of e.getCoalescedEvents?.() ?? []) samplePointer(sample);
    samplePointer(e);
  }
  function dropVelocity(e) {
    const samples=drag.samples,first=samples[0],last=samples[samples.length-1];
    const dt=(e.timeStamp-first.t)/1000;
    if(!drag.moved || e.timeStamp-drag.lastMove>64 || dt<=0 || dt>.16) return null;
    const dx=last.x-first.x,dy=last.y-first.y,distance=Math.hypot(dx,dy);
    const speed=distance/dt;
    if(distance<Math.min(38,width*.08) || speed<clamp(width*.62,440,720)) return null;
    let path=0;
    for(let i=1;i<samples.length;i++) path+=Math.hypot(samples[i].x-samples[i-1].x,samples[i].y-samples[i-1].y);
    if(distance<path*.83) return null;
    const gain=Math.min(speed*.72,900)/distance;
    return {x:dx*gain,y:dy*gain};
  }
  function release(e) {
    if (pendingTouch?.id===e.pointerId) {
      const touch=pendingTouch;
      pendingTouch=null;
      if (e.type==="pointerup" && Math.hypot(e.clientX-touch.x,e.clientY-touch.y)<8) {
        engage();breatheFire();
      }
      return;
    }
    if(!drag || drag.id!==e.pointerId) return;
    // Capture loss can report (0,0). Only a real pointerup supplies a final placement.
    if(e.type==="pointerup") { recordPointer(e); if(drag.moved) positionInHand(); }
    const moved=drag.moved, flick=e.type==="pointerup" ? dropVelocity(e) : null;
    const id=drag.id;
    drag=null; coastTime=flick ? .75 : 0;
    if(dragon.hasPointerCapture(id)) dragon.releasePointerCapture(id);
    vx=flick?.x ?? 0; vy=flick?.y ?? 0;
    if(!moved && e.type==="pointerup") breatheFire();

    request();
  }
  // The physical pointer stays captured even when the visible wings turn away from it.
  const pointerEvents={capture:true,signal:lifecycle.signal};
  window.addEventListener("pointermove",recordPointer,pointerEvents);
  dragon.addEventListener("dragstart",e=>e.preventDefault());
  dragon.addEventListener("contextmenu",e=>e.preventDefault());
  dragon.addEventListener("blur",()=>delete dragon.dataset.pointerFocus);
  window.addEventListener("pointerup",release,pointerEvents);
  window.addEventListener("pointercancel",release,pointerEvents);
  dragon.addEventListener("lostpointercapture",release);
  dragon.addEventListener("click",e=>{ if(e.detail===0) {engage();breatheFire();} });
  function stopFire() {
    fireUntil=0;heat=0;
    fire.disabled=false;
    fire.querySelector("span").textContent="Breathe fire";
    effects.clear();
  }
  function breatheFire() {
    openingBreathPending=false;
    if(fireUntil) return;
    fireUntil=performance.now()+3000;
    fire.disabled=true;
    fire.querySelector("span").textContent="Breathing…";
    request();
  }
  fire.addEventListener("click",()=>{engage();breatheFire();},events);
  function launch() {
    engage();
    mountRig();
    dragon.focus({preventScroll:true});
  }
  land.addEventListener("click",()=>{if(active) beginLanding();else launch();});
  guideLaunch.addEventListener("click",launch);
  help.addEventListener("click",()=>{showHelp(guide.hidden);});
  document.addEventListener("keydown",e=>{
    const origin=e.composedPath()[0];
    if(!active || e.ctrlKey || e.metaKey || e.altKey || (origin!==document.body && origin!==dragon)) return;
    if(e.code in directions) {e.preventDefault();engage();delete dragon.dataset.pointerFocus;if(!keys.has(e.code)) turn=null;keys.add(e.code);}
    if(e.code==="Space") {e.preventDefault();if(!e.repeat) {engage();breatheFire();}}
  },events);
  document.addEventListener("keyup",e=>{keys.delete(e.code);},events);
  window.addEventListener("blur",clearInputs,events);
  document.addEventListener("visibilitychange",()=>{previous=0;if(document.hidden) clearInputs();else request();},events);
  function applyMotionPreference() {
    if(lastPreference===reduced.matches) return;
    openingBreathPending=false;
    lastPreference=reduced.matches; lap=null; setActive(!lastPreference && !phone.matches);
  }
  reduced.addEventListener("change",applyMotionPreference,events);
  let contextLost=false, loading=false;
  rigCanvas.addEventListener("webglcontextlost",e=>{
    e.preventDefault();contextLost=true;
    if(!lifecycle.signal.aborted) showFallback();
  },events);
  function showFallback() {
    dragon.classList.remove("rigged");
    loadAtlas();
  }
  function loadAtlas(frames=16) {
    if(requestedFrames>=frames || lifecycle.signal.aborted) return;
    requestedFrames=frames;
    const sheet=new Image();
    sheet.src=assetURL(frames===8 ? "dragon-intro.webp" : "dragon-flight-atlas.webp");
    sheet.decode().then(()=>{
      if(lifecycle.signal.aborted || atlasFrames>frames) return;
      preview.style.backgroundImage='url("'+sheet.src+'")';
      preview.style.backgroundSize=(frames*100)+"% "+(frames*100)+"%";
      atlasFrames=frames;atlasTile=-1;
      dragon.classList.add("atlas-ready");
      if(!rig || contextLost) paint(0);
    }).catch(()=>{if(requestedFrames===frames) requestedFrames=atlasFrames;});
  }
  async function mountRig() {
    if(loading || lifecycle.signal.aborted || !active) return;
    // The drawn sprite follows the same flight when there is no graphics chip.
    if(light) {loadAtlas();return;}
    loading=true;
    try {
      if(!rig) {
        // The lightweight dragon already supports flight and fire while the
        // first view paints. Give the portrait first use of the connection.
        const portrait=heroElement?.querySelector(".portrait");
        if(portrait && !portrait.complete) {
          await Promise.race([portrait.decode().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,1400))]);
        }
        await new Promise(resolve=>requestAnimationFrame(resolve));
        if(lifecycle.signal.aborted || !active) return;
        const {createDragonModel}=await import("./dragon-model.js?v=13");
        if(lifecycle.signal.aborted) return;
        const model=await createDragonModel(rigCanvas, assetURL("flight-dragon-lite.glb"),
          phone.matches, lifecycle.signal, assetURL("flight-dragon.e96fb417.gzip.bin"));
        if(lifecycle.signal.aborted) {model.dispose();return;}
        rig=model;
        renderDelta=0;lastRender=0;
      }
      if(!contextLost) dragon.classList.add("rigged");
    } catch {
      if(!lifecycle.signal.aborted) showFallback();
    } finally { loading=false; }
    if(!lifecycle.signal.aborted) {paint(0);request();}
  }
  rigCanvas.addEventListener("webglcontextrestored",()=>{
    contextLost=false;mountRig();
  },events);
  flight.hidden=false;
  if(active) loadAtlas(8);
  resize();
  setActive(active);
  if(!active && !phone.matches) loadAtlas();
  phone.addEventListener("change",()=>{
    if (phone.matches && active) beginLanding();
    if (phone.matches && !active) preparePerchedPose();
    resize();
  },events);
  const pageSize = new ResizeObserver(()=>{
    scrollLimit=Math.max(0,document.documentElement.scrollHeight-height);
  });
  pageSize.observe(document.body);
  // Mobile toolbar changes can resize the fixed overlay without a window resize.
  const overlaySize = new ResizeObserver(() => {
    if (flight.clientWidth!==width || flight.clientHeight!==height) resize();
  });
  overlaySize.observe(flight);
  window.addEventListener("resize",resize,events);
  window.addEventListener("pagehide",event=>{
    cancelAnimationFrame(frame);frame=0;previous=0;clearInputs();
    if(!event.persisted) dispose();
  },events);
  window.addEventListener("pageshow",event=>{
    if(event.persisted) {previous=0;renderDelta=0;request();}
  },events);

  function dispose() {
    if(lifecycle.signal.aborted) return;
    pageSize.disconnect();overlaySize.disconnect();lifecycle.abort();
    active=false; clearInputs(); cancelAnimationFrame(frame); effects.clear();
    // Release GPU resources when the host navigates away and removes the overlay.
    rig?.dispose();
  }
  return dispose;
}
