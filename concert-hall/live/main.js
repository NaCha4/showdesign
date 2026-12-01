import * as T from '../../vendor/three/three.module.js';
import { createNavigation } from './navigation.js';
import { broadcastLayer, createVenue } from './venue.js';
import { createBand, createCrowd } from './people.js';
import { createSound } from './sound.js';
import { createXRPanel } from './xr-panel.js';

const $ = (id) => document.getElementById(id);
const canvas=$('world');
const pageStatus=$('status');
const message=(text)=>{
  pageStatus.textContent=text;
  $('audio-status').textContent=text;
  if(document.body.classList.contains('is-exploring')) $('audio-status').hidden=false;
};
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
  const camera=new T.PerspectiveCamera(60,1,.052,160);
  camera.rotation.order='YXZ';
  const rig=new T.Group();
  rig.add(camera);
  scene.add(rig);
  const venue=createVenue(scene,model,nav);
  const band=createBand(scene,model.stage);
  const crowd=createCrowd(scene,model);
  const sound=createSound(model,message);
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
  const mainFeed=new T.WebGLRenderTarget(1024,576,{depthBuffer:true});
  const relayFeed=new T.WebGLRenderTarget(1536,256,{depthBuffer:true});
  const cameras=Array.from({length:4},()=>({
    standard:new T.PerspectiveCamera(39,1024/576,.1,100),
    panorama:new T.PerspectiveCamera(14,1536/256,.1,106),
  }));
  for(const {standard,panorama} of cameras){
    standard.layers.set(broadcastLayer);
    panorama.layers.set(broadcastLayer);
  }
  let previousFeed=-1;
  let lastFrame=0;
  let showStart=0;
  let exploring=false;
  let playing=false;
  let audienceOn=false;
  let muted=false;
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

  function resize(){
    if(renderer.xr.isPresenting) return;
    const { clientWidth:w, clientHeight:h }=canvas;
    if(!w||!h) return;
    camera.aspect=w/h;
    camera.fov=w>660?58:66;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    if(!exploring) entrance();
  }
  function entrance(){
    rig.position.set(window.innerWidth>660?-6.75:-2.1,0,10);
    rig.rotation.set(0,window.innerWidth>660?-.03:-.11,0);
    camera.position.set(0,2.8,0);
    camera.rotation.set(.035,0,0);
  }
  function activeUi(){
    for(const button of $('stops').children) {
      if(button.dataset.stop===selectedStop.id) button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
    $('where').textContent=exploring||xrSession?selectedStop.label:'입장 대기';
    $('show-toggle').textContent=playing?'공연 종료':'공연 시작';
    $('show-status').textContent=playing?'공연 중':'대기 중';
    $('crowd-toggle').textContent=audienceOn?'관객 제거':'관객 추가';
    $('crowd-toggle').setAttribute('aria-pressed',String(audienceOn));
    $('audio-toggle').textContent=muted?'입체음향 음소거 해제':'입체음향 음소거';
    $('audio-toggle').setAttribute('aria-pressed',String(muted));
    panel.update({playing,crowd:audienceOn,muted,where:selectedStop.id});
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
      camera.position.set(0,eyeHeight,0);
      camera.rotation.set(0,0,0);
    }
    motion.set(0,0,0);
    panel.close();
    activeUi();
  }

  const getPlayer=()=>$('youtube-player');
  function syncAudio(){
    sound.setPlaying(playing,!!xrSession||$('music').hidden);
  }
  function openMusic(autoplay=false){
    if(xrSession) return;
    const player=getPlayer(), wrapper=$('music');
    wrapper.hidden=false;
    if(!player.firstElementChild){
      const iframe=document.createElement('iframe');
      iframe.title='Mrs. GREEN APPLE – ア・プリオリ【LIVE from “Harmony”】';
      iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.allowFullscreen=true;
      iframe.referrerPolicy='strict-origin-when-cross-origin';
      player.append(iframe);
      const rect=iframe.getBoundingClientRect();
      const visible=Math.max(0,Math.min(rect.bottom,innerHeight)-Math.max(0,rect.top));
      const auto=autoplay&&!document.hidden&&visible>rect.height*.5?'&autoplay=1':'';
      iframe.src='https://www.youtube-nocookie.com/embed/atJbRXERvH8?playsinline=1'+auto;
    }
    syncAudio();
  }
  function closeMusic(){
    $('music').hidden=true;
    getPlayer().replaceChildren();
    syncAudio();
  }
  function setShow(value){
    playing=value;
    showStart=performance.now()/1000;
    previousFeed=-1;
    if(playing){
      void sound.unlock().catch(()=>{});
      if(!xrSession&&!sound.hasFile()) openMusic(true);
    } else {
      closeMusic();
      band.animate(0);
    }
    venue.setFeed(playing,mainFeed.texture,relayFeed.texture);
    syncAudio();
    activeUi();
  }

  function action(id){
    const stop=nav.stops.find((place)=>place.id===id);
    if(stop){if(!xrSession) desktopExplore(true); place(stop); return;}
    if(id==='show') setShow(!playing);
    if(id==='crowd'){
      audienceOn=!audienceOn;
      crowd.group.visible=audienceOn;
      activeUi();
    }
    if(id==='mute'){
      muted=!muted;
      sound.mute(muted);
      activeUi();
    }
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
    closeMusic();
    entrance();
    activeUi();
  });
  $('explore').addEventListener('click',()=>action(selectedStop.id));
  $('explore').disabled=false;
  $('toggle-controls').addEventListener('click',()=>controls($('show-panel').hidden));
  $('show-toggle').addEventListener('click',()=>action('show'));
  $('crowd-toggle').addEventListener('click',()=>action('crowd'));
  $('audio-toggle').addEventListener('click',()=>action('mute'));
  $('video-toggle').addEventListener('click',()=>openMusic());
  $('close-music').addEventListener('click',closeMusic);
  $('load-audio').addEventListener('click',()=>$('audio-file').click());
  $('audio-file').addEventListener('change',async ()=>{
    const file=$('audio-file').files[0];
    if(!file) return;
    try {
      const title=await sound.load(file);
      closeMusic();
      message('입체음향 준비 완료 · '+title);
    } catch(error){
      message('이 파일은 브라우저에서 열 수 없습니다.');
      console.error(error);
    } finally { $('audio-file').value=''; }
  });
  function canWalk(){ return exploring&&!guide.open&&!xrSession; }
  window.addEventListener('keydown',(event)=>{
    if(event.code==='KeyM'&&exploring&&!xrSession){
      if($('music').hidden) controls($('show-panel').hidden);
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
  document.addEventListener('visibilitychange',()=>{
    keys.clear();
    if(document.hidden&&!xrSession&&!$('music').hidden) closeMusic();
  });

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
      closeMusic();
      awaitingMenu=true;
      justEntered=true;
      lastSnap=false;
      trackedHead.set(0,0,0);
      await renderer.xr.setSession(xrSession);
      renderer.xr.setFoveation(.5);
      syncAudio();
    } catch(error) {
      if(xrSession) await xrSession.end().catch(()=>{});
      xrSession=null;
      xrBusy=false;
      $('enter-vr').disabled=false;
      message('VR 연결을 시작하지 못했습니다.');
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
    syncAudio();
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
    const shot=Math.floor(time/5.7)%4;
    const t=(time%5.7)/5.7;
    const move=reducedMotion.matches ? .5 : t;
    const shots=[
      {pos:[-1.6+move*3.0,3.71,2.22-move*.65],at:[.1,2.50,-8.11],fov:43},
      {pos:[-5.35+move*3.25,3.31,.08-move*.72],at:[-1.7,2.51,-7.78],fov:38},
      {pos:[4.8-move*1.65,3.0,-2.34-move*.68],at:[3.65,2.45,-7.9],fov:36},
      {pos:[.5-move*2.01,3.49,-3.88-move*.52],at:[-.45,2.40,-9.16],fov:33},
    ];
    const panoramas=[
      {pos:[-1.6+move*3.2,3.57,4.73],at:[0,2.47,-7.85],fov:14},
      {pos:[-4.2+move*2.45,3.19,3.16],at:[-1.02,2.42,-7.75],fov:16},
      {pos:[4.1-move*1.75,3.36,3.15],at:[.80,2.44,-7.82],fov:16},
      {pos:[.45-move*1.4,4.74,4.58-move*.86],at:[-.2,2.47,-8.8],fov:15},
    ];
    const view=shots[shot];
    const wide=panoramas[shot];
    const {standard:film,panorama:relayFilm}=cameras[shot];
    film.position.set(...view.pos);
    film.fov=view.fov;
    film.updateProjectionMatrix();
    film.lookAt(...view.at);
    relayFilm.position.set(...wide.pos);
    relayFilm.fov=wide.fov;
    relayFilm.updateProjectionMatrix();
    relayFilm.lookAt(...wide.at);
    const target=renderer.getRenderTarget();
    const prior=renderer.xr.enabled;
    renderer.xr.enabled=false;
    try {
      renderer.setRenderTarget(mainFeed);
      renderer.render(scene,film);
      renderer.setRenderTarget(relayFeed);
      renderer.render(scene,relayFilm);
    } finally {
      renderer.setRenderTarget(target);
      renderer.xr.enabled=prior;
    }
  }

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
    if(audienceOn) crowd.animate(reducedMotion.matches?0:now);
    const elapsed=Math.max(0,now-showStart);
    venue.animate(reducedMotion.matches?0:elapsed,playing);
    if(playing){
      band.animate(elapsed);
      const every=xrSession?1/18:1/25;
      if(now-previousFeed>every){
        previousFeed=now;
        capture(elapsed);
      }
    }
    renderer.render(scene,camera);
  });
}
