import * as T from '../../vendor/three/three.module.js';
import { createNavigation } from './navigation.js?v=lounge-show';
import { broadcastLayer, createVenue } from './venue.js?v=lounge-show';
import { createBand, createLoungeGuests } from './people.js?v=lounge-show';
import { createCrowd } from './crowd.js?v=lounge-show';
import { performanceAt } from './performance.js?v=concert-show';
import { createSound, performanceBpm } from './sound.js?v=concert-audio';
import { createXRPanel } from './xr-panel.js?v=concert-show';
import { createLoungeOrders } from './lounge-orders.js?v=concert-show';
import { createLoungeServing } from './market.js?v=concert-show';

const $ = (id) => document.getElementById(id);
const canvas=$('world');
const pageStatus=$('status');
const guide=$('guide');
$('open-guide').addEventListener('click',()=>guide.showModal());

try {
  setup();
} catch (error) {
  pageStatus.textContent='3D 공연장을 열 수 없습니다. 최신 WebGL 2 브라우저에서 다시 열어주세요.';
  console.error(error);
}

function setup(){
  const model=concertModel;
  const nav=createNavigation(model);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.18;
  renderer.xr.enabled=true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFramebufferScaleFactor(1);

  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(60,1,.075,230);
  camera.rotation.order='YXZ';
  const rig=new T.Group();
  rig.add(camera);
  scene.add(rig);
  const serving=createLoungeServing(camera);
  const venue=createVenue(scene,model,nav);
  const band=createBand(scene,model);
  const crowd=createCrowd(scene,model);
  const animateLounge=createLoungeGuests(scene,model);
  const sound=createSound(model,audioStatus);
  const panel=createXRPanel(scene,nav.stops,action);
  const eyeHeight=1.64;
  const up=new T.Vector3(0,1,0);
  const forward=new T.Vector3(), right=new T.Vector3(), earsUp=new T.Vector3();
  const motion=new T.Vector3(), walkForward=new T.Vector3(), walkTarget=new T.Vector3();
  const head=new T.Vector3(), trackedHead=new T.Vector3(), offset=new T.Vector3();
  const face=new T.Quaternion(), xrHeading=new T.Quaternion(), rigHeading=new T.Quaternion();
  const yawAxis=new T.Vector3(0,1,0);
  const ray=new T.Raycaster();
  const controllerRays=[];
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let calmEffects=reducedMotion.matches;
  const score=performanceAt(0,false,calmEffects);
  let displayedSection=-1, previousProgress=-1;
  const mainFeed=new T.WebGLRenderTarget(1024,576,{depthBuffer:true});
  const film=new T.PerspectiveCamera(39,1024/576,.1,100);
  film.layers.set(broadcastLayer);
  let previousFeed=-1;
  let lastFrame=0;
  let exploring=false;
  let playing=false;
  let audienceOn=false;
  let muted=false;
  let audioBlocked=false;
  let xrSupported=false;
  let xrBusy=false;
  let xrSession=null;
  let awaitingMenu=false;
  let justEntered=false;
  let lastSnap=false;
  let drag=null;
  let selectedStop=nav.stops[0];
  const keys=new Set();
  const bindings = { ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD' };
  const loungeOrders=createLoungeOrders(model,(shop) => {
    place({ id:'lounge', label:`${shop.name} 픽업`, y:model.lounge.level, yaw:Math.PI, pitch:-.13, ...shop.pickup });
  },serving);

  function resize(){
    if(renderer.xr.isPresenting) return;
    const { clientWidth:w, clientHeight:h }=canvas;
    if(!w||!h) return;
    camera.aspect=w/h;
    camera.fov=w>660?59:68;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    if(!exploring) entrance();
  }
  function entrance(){
    const wide = canvas.clientWidth > 660;
    const overview = model.rows[13];
    const x = wide ? -15.0 : -2.6;
    const z = model.focus.y + Math.sqrt(overview.radius ** 2 - x ** 2);
    rig.position.set(x, overview.height + 2.65, z);
    camera.position.set(0, 0, 0);
    const target = new T.Vector3(wide ? -4.5 : 0, wide ? 22 : 17, model.screens.high.y);
    rig.rotation.set(0, Math.atan2(rig.position.x - target.x, rig.position.z - target.z), 0);
    const distance = Math.hypot(rig.position.x - target.x, rig.position.z - target.z);
    camera.rotation.set(Math.atan2(target.y - rig.position.y, distance), 0, 0);
  }
  function activeUi(){
    for(const button of $('stops').children) {
      if(button.dataset.stop===selectedStop.id) button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
    $('where').textContent=exploring||xrSession?selectedStop.label:'입장 대기';
    $('show-toggle').textContent=playing?'공연 종료':'공연 시작';
    $('show-status').textContent=playing?'공연 중':'대기 중';
    $('crowd-toggle').textContent=audienceOn?'관객 제거':`관객 추가 · ${crowd.total}명`;
    $('crowd-toggle').setAttribute('aria-pressed',String(audienceOn));
    $('audio-toggle').textContent=muted?'입체음향 음소거 해제':'입체음향 음소거';
    $('audio-toggle').setAttribute('aria-pressed',String(muted));
    $('effects-toggle').setAttribute('aria-pressed',String(calmEffects));
    $('show-sequence').hidden=!playing;
    panel.update({playing,crowd:audienceOn,muted,audioBlocked,calm:calmEffects,where:selectedStop.id});
  }
  function audioStatus(text, state){
    $('audio-status').textContent=text;
    $('audio-status').hidden=!text;
    $('resume-audio').hidden=state!=='blocked';
    audioBlocked=state==='blocked';
    activeUi();
  }
  function desktopExplore(active){
    exploring=active;
    document.body.classList.toggle('is-exploring',active);
    $('hero').hidden=active;
    $('toggle-controls').hidden=!active;
    controls(active);
    $('touch').hidden=!active;
    motion.set(0,0,0);
    keys.clear();
    if(active) void sound.prepare().catch(()=>{});
  }
  function controls(visible){
    $('show-panel').hidden=!visible;
    $('toggle-controls').setAttribute('aria-expanded',String(visible));
  }

  function place(stop){
    selectedStop=stop;
    rig.rotation.y=stop.yaw;
    const relative=offset.set(trackedHead.x,0,trackedHead.z).applyAxisAngle(up,stop.yaw);
    rig.position.set(stop.x-relative.x,stop.y,stop.z-relative.z);
    if(!xrSession){
      camera.position.set(0,stop.eye ?? eyeHeight,0);
      camera.rotation.set(stop.pitch ?? 0,0,0);
    }
    motion.set(0,0,0);
    panel.close();
    loungeOrders.update({ x:rig.position.x, y:rig.position.y, z:rig.position.z },exploring,!!xrSession);
    activeUi();
  }

  function setShow(value){
    playing=value;
    previousFeed=-1;
    displayedSection=-1;
    performanceAt(0,playing,calmEffects,score);
    if(playing) { audienceOn=true; crowd.group.visible=true; }
    if(!playing) band.animate(0);
    if(playing) capture(0);
    venue.setFeed(playing,mainFeed.texture);
    sound.setPlaying(playing);
    activeUi();
  }

  function action(id){
    const stop=nav.stops.find((place)=>place.id===id);
    if(stop){
      if(!xrSession) {
        desktopExplore(true);
        if(stop.id==='lounge') controls(false);
      }
      place(stop);
      return;
    }
    if(id==='show') setShow(!playing);
    if(id==='crowd'){
      audienceOn=!audienceOn;
      crowd.group.visible=audienceOn;
      activeUi();
    }
    if(id==='mute'){
      if(audioBlocked){ sound.retry(); return; }
      muted=!muted;
      sound.mute(muted);
      activeUi();
    }
    if(id==='effects') { calmEffects=!calmEffects; activeUi(); }
    if(id==='close') panel.close();
    if(id==='exit') void xrSession?.end();
  }

  for(const stop of nav.stops){
    const button=document.createElement('button');
    button.className='stop';
    button.type='button';
    button.dataset.stop=stop.id;
    button.textContent=stop.label;
    button.addEventListener('click',()=>action(stop.id));
    $('stops').append(button);
  }
  $('home').addEventListener('click',()=>{
    desktopExplore(false);
    entrance();
    activeUi();
  });
  $('explore').addEventListener('click',()=>action(selectedStop.id));
  $('explore').disabled=false;
  $('toggle-controls').addEventListener('click',()=>controls($('show-panel').hidden));
  $('show-toggle').addEventListener('click',()=>action('show'));
  $('crowd-toggle').addEventListener('click',()=>action('crowd'));
  $('audio-toggle').addEventListener('click',()=>action('mute'));
  $('effects-toggle').addEventListener('click',()=>action('effects'));
  reducedMotion.addEventListener('change',()=>{ calmEffects=reducedMotion.matches; activeUi(); });
  $('resume-audio').addEventListener('click',()=>sound.retry());
  function canWalk(){ return exploring&&!guide.open&&!loungeOrders.dialog.open&&!xrSession; }
  window.addEventListener('keydown',(event)=>{
    if(event.code==='KeyM'&&exploring&&!xrSession){
      controls($('show-panel').hidden);
      return;
    }
    const code=bindings[event.code]??event.code;
    if(!canWalk()||event.altKey||event.metaKey||event.ctrlKey||!['KeyW','KeyA','KeyS','KeyD'].includes(code)) return;
    event.preventDefault();
    keys.add(code);
  });
  window.addEventListener('keyup',(event)=>keys.delete(bindings[event.code]??event.code));
  window.addEventListener('blur',()=>keys.clear());
  $('open-guide').addEventListener('click',()=>keys.clear());
  $('lounge-menu').addEventListener('click',()=>keys.clear());
  document.addEventListener('visibilitychange',()=>keys.clear());

  canvas.addEventListener('pointerdown',(event)=>{
    if(!canWalk()||drag||event.button!==0) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',(event)=>{
    if(!drag||drag.id!==event.pointerId||!canWalk()) return;
    rig.rotation.y-=(event.clientX-drag.x)*.004;
    camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(event.clientY-drag.y)*.004,-1.28,1.28);
    drag.x=event.clientX;
    drag.y=event.clientY;
  });
  canvas.addEventListener('lostpointercapture',(event)=>{if(event.pointerId===drag?.id)drag=null;});
  for(const button of $('touch').querySelectorAll('button')){
    button.addEventListener('pointerdown',(event)=>{
      keys.add(button.dataset.move);
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('lostpointercapture',()=>keys.delete(button.dataset.move));
  }

  async function updateXRSupport(){
    try {
      xrSupported=!!navigator.xr&&window.isSecureContext&&await navigator.xr.isSessionSupported('immersive-vr');
    } catch {xrSupported=false;}
    $('enter-vr').disabled=xrBusy;
    pageStatus.textContent=xrSupported?'Quest 컨트롤러로 공간 이동과 공연을 조작하세요.':'Meta Quest 브라우저에서 VR을 사용할 수 있습니다.';
  }
  $('enter-vr').addEventListener('click',async ()=>{
    if(!xrSupported){guide.showModal();return;}
    if(xrSession||xrBusy) return;
    xrBusy=true;
    $('enter-vr').disabled=true;
    void sound.unlock().catch(()=>{});
    try {
      xrSession=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor']});
      desktopExplore(true);
      awaitingMenu=true;
      justEntered=true;
      lastSnap=false;
      trackedHead.set(0,0,0);
      await renderer.xr.setSession(xrSession);
      renderer.xr.setFoveation(.5);
    } catch(error) {
      if(xrSession) await xrSession.end().catch(()=>{});
      xrSession=null;
      xrBusy=false;
      $('enter-vr').disabled=false;
      pageStatus.textContent='VR 연결을 시작하지 못했습니다.';
      console.error(error);
    }
  });
  renderer.xr.addEventListener('sessionend',()=>{
    xrSession=null;
    xrBusy=false;
    awaitingMenu=false;
    justEntered=false;
    trackedHead.set(0,0,0);
    camera.scale.set(1,1,1);
    place(selectedStop);
    resize();
    void updateXRSupport();
  });
  navigator.xr?.addEventListener('devicechange',updateXRSupport);
  void updateXRSupport();

  function hover(controller){
    if(!panel.node.visible||!controller.visible) return undefined;
    rig.updateMatrixWorld(true);
    panel.node.updateMatrixWorld(true);
    ray.setFromXRController(controller);
    return ray.intersectObjects(panel.hits,false)[0];
  }
  for(let i=0;i<2;i++){
    const controller=renderer.xr.getController(i);
    const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,-1)]),
      new T.LineBasicMaterial({color:'#ffddad',transparent:true,opacity:.62}));
    controller.add(line);
    rig.add(controller);
    controllerRays.push({controller,line});
    controller.addEventListener('select',()=>{
      const hit=hover(controller);
      if(hit) panel.activate(hit.object);
    });
    controller.addEventListener('squeeze',()=>{
      if(panel.node.visible) panel.close();
      else awaitingMenu=true;
    });
    const grip=renderer.xr.getControllerGrip(i);
    const handle=new T.Mesh(new T.CapsuleGeometry(.027,.103,6,12),new T.MeshStandardMaterial({color:'#333b47',roughness:.62}));
    handle.rotation.x=.88;
    const led=new T.Mesh(new T.TorusGeometry(.031,.004,6,14),new T.MeshBasicMaterial({color:'#f7cca7',toneMapped:false}));
    led.rotation.x=Math.PI/2;
    led.position.y=.041;
    grip.add(handle,led);
    rig.add(grip);
  }

  function eyes(inXR){
    if(inXR){
      rigHeading.setFromAxisAngle(yawAxis,rig.rotation.y);
      head.copy(trackedHead).applyQuaternion(rigHeading).add(rig.position);
      face.copy(rigHeading).multiply(xrHeading);
    } else {
      rig.updateMatrixWorld(true);
      camera.getWorldPosition(head);
      camera.getWorldQuaternion(face);
    }
    forward.set(0,0,-1).applyQuaternion(face);
    earsUp.copy(up).applyQuaternion(face);
    sound.listener(head,forward,earsUp);
  }
  function axes(source){
    const values=source?.gamepad?.axes;
    return [values?.[2]??values?.[0]??0,values?.[3]??values?.[1]??0];
  }
  function turn(step){
    const part=offset.set(trackedHead.x,0,trackedHead.z);
    rig.position.add(part.applyAxisAngle(up,rig.rotation.y));
    rig.rotation.y-=step*Math.PI/6;
    rig.position.sub(part.set(trackedHead.x,0,trackedHead.z).applyAxisAngle(up,rig.rotation.y));
  }
  function walk(x,z,dt){
    walkForward.set(forward.x,0,forward.z).normalize();
    right.crossVectors(walkForward,up).normalize();
    const d=Math.hypot(x,z);
    const speed=1.82*(d>.17?Math.min(1,(d-.17)/.83):0);
    walkTarget.set(0,0,0);
    if(d>.17) walkTarget.addScaledVector(right,x*speed/d).addScaledVector(walkForward,-z*speed/d);
    motion.lerp(walkTarget,1-Math.exp(-dt*12));
    if(motion.lengthSq()<.00003) return;
    const body=offset.set(trackedHead.x,0,trackedHead.z).applyAxisAngle(up,rig.rotation.y);
    const next=nav.step({x:rig.position.x+body.x,y:rig.position.y,z:rig.position.z+body.z},motion.x*dt,motion.z*dt);
    rig.position.set(next.x-body.x,next.y,next.z-body.z);
  }

  function capture(time){
    const phrase = 8 * 60 / performanceBpm;
    const shot=Math.floor(time/phrase)%4;
    const t=(time%phrase)/phrase;
    const move=calmEffects ? .5 : t;
    const shots=[
      {pos:[-1.6+move*3.0,4.35,1.5-move*.65],at:[.1,2.91,-8.11],fov:38},
      {pos:[-3.7+move*1.05,3.26,-4.87-move*.58],at:[-1.7,2.91,-7.78],fov:21},
      {pos:[5.3-move*1.05,3.36,-4.56-move*.68],at:[3.65,2.84,-7.9],fov:22},
      {pos:[.1-move*.64,4.19,-5.7-move*.64],at:[-.45,2.93,-9.16],fov:21},
    ];
    const view=shots[score.section.mode==='intro'||score.section.mode==='finale'?0:shot];
    film.position.set(view.pos[0]*model.planScale,view.pos[1],view.pos[2]*model.planScale);
    film.fov=view.fov;
    film.updateProjectionMatrix();
    film.lookAt(view.at[0]*model.planScale,view.at[1],view.at[2]*model.planScale);
    const target=renderer.getRenderTarget();
    const prior=renderer.xr.enabled;
    renderer.xr.enabled=false;
    try {
      renderer.setRenderTarget(mainFeed);
      renderer.render(scene,film);
    } finally {
      renderer.setRenderTarget(target);
      renderer.xr.enabled=prior;
    }
  }

  const count = new Intl.NumberFormat('ko-KR');
  $('hall-size').textContent=`${model.hall.width} × ${model.hall.back-model.hall.front} m · 가상 ${count.format(model.capacity.total)}명 · 2층 ${count.format(model.capacity.seats)}석`;
  resize();
  window.addEventListener('resize',resize);
  activeUi();
  renderer.setAnimationLoop((stamp,frame)=>{
    const now=stamp/1000, dt=lastFrame?T.MathUtils.clamp(now-lastFrame,0,.05):0;
    lastFrame=now;
    let tracking=false;
    if(frame&&xrSession){
      const reference=renderer.xr.getReferenceSpace();
      const pose=reference&&frame.getViewerPose(reference);
      if(pose){
        tracking=true;
        const transform=pose.transform;
        trackedHead.set(transform.position.x,transform.position.y,transform.position.z);
        xrHeading.set(transform.orientation.x,transform.orientation.y,transform.orientation.z,transform.orientation.w);
        if(justEntered){place(selectedStop);justEntered=false;}
        eyes(true);
        if(awaitingMenu){panel.open(head,forward);awaitingMenu=false;motion.set(0,0,0);}
        const inputs=[...xrSession.inputSources];
        const left=inputs.find((source)=>source.handedness==='left');
        const rightInput=inputs.find((source)=>source.handedness==='right');
        const [sx,sz]=axes(left??rightInput);
        const [turnX]=axes(left?rightInput:null);
        if(!panel.node.visible&&xrSession.visibilityState==='visible'){
          if(Math.abs(turnX)<.27) lastSnap=false;
          if(!lastSnap&&Math.abs(turnX)>.70){ turn(Math.sign(turnX));lastSnap=true;eyes(true); }
          walk(sx,sz,dt);
          eyes(true);
        }
        let hovered;
        for(const {controller,line} of controllerRays){
          line.visible=panel.node.visible;
          const hit=hover(controller);
          line.scale.z=hit?.distance??2.65;
          line.material.opacity=hit ? .92 : .52;
          hovered??=hit?.object;
        }
        panel.hover(hovered);
      }
    }
    if(!tracking&&!xrSession){
      eyes(false);
      if(canWalk()){
        walk(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),Number(keys.has('KeyS'))-Number(keys.has('KeyW')),dt);
        eyes(false);
      }
    }
    const elapsed=playing?sound.elapsed():0;
    performanceAt(elapsed,playing,calmEffects,score,sound.analysis());
    if(audienceOn) crowd.animate(now,head,score);
    const onLounge = rig.position.y > model.lounge.level - 1;
    venue.showMarket(onLounge);
    animateLounge(now,onLounge,calmEffects,head);
    serving.update(now,onLounge&&exploring&&!xrSession,calmEffects);
    loungeOrders.update(rig.position,exploring,!!xrSession);
    venue.animate(score);
    if(playing && displayedSection!==score.index) {
      displayedSection=score.index;
      $('show-section').textContent=score.section.name;
    }
    if(playing && now-previousProgress>.16) {
      previousProgress=now;
      $('cue-progress').style.width=`${(score.progress*100).toFixed(1)}%`;
    }
    if(playing){
      band.animate(calmEffects?0:elapsed);
      const every=xrSession?1/18:1/25;
      if(now-previousFeed>every){
        previousFeed=now;
        capture(elapsed);
      }
    }
    renderer.render(scene,camera);
  });
}
