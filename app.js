import * as THREE from './vendor/three/three.module.js';
import { createWorld, stops, walkBounds } from './scene.js';

const canvas = document.querySelector('#world');
const status = document.querySelector('#status');
const enterVR = document.querySelector('#enter-vr');
const explore = document.querySelector('#explore');
const guide = document.querySelector('#guide');
const locationButtons = [...document.querySelectorAll('[data-stop]')];
const position = document.querySelector('#position');
const touchMove = document.querySelector('#touch-move');

document.querySelector('#open-guide').addEventListener('click', () => guide.showModal());

try {
  start();
} catch (error) {
  status.textContent = '3D 공간을 열 수 없습니다. WebGL 2를 지원하는 최신 브라우저에서 다시 열어주세요.';
  console.error(error);
}

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFramebufferScaleFactor(.9);

  const { scene, spin, crystal, markers, hitAreas } = createWorld();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(57, 1, .055, 255);
  camera.rotation.order = 'YXZ';
  rig.add(camera);
  scene.add(rig);
  const eyeHeight = 1.68;
  const wideViewport = matchMedia('(min-width: 681px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set();
  const ray = new THREE.Raycaster();
  const up = new THREE.Vector3(0, 1, 0);
  const eyeOffset = new THREE.Vector3();
  const rotatedOffset = new THREE.Vector3();
  const step = new THREE.Vector3();
  let isExploring = false;
  let activeStop = 0;
  let supportsVR = false;
  let busy = false;
  let xrSession = null;
  let savedView;
  let stickWasCentered = true;
  let drag = null;
  let lastFrame = 0;
  let motionTime = 0;

  function resize() {
    if (renderer.xr.isPresenting) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    camera.aspect = width / Math.max(1, height);
    camera.fov = wideViewport.matches ? 57 : 62;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (!isExploring) frameEntrance();
  }

  function frameEntrance() {
    rig.position.set(-.65, 0, 6.53);
    rig.rotation.y = wideViewport.matches ? .12 : -.29;
    camera.position.set(0, 2.38, 0);
    camera.rotation.set(wideViewport.matches ? -.035 : -.11, 0, 0);
  }

  function setActiveStop(index) {
    activeStop = index;
    for (const [i, button] of locationButtons.entries()) {
      if (i === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    position.textContent = `${String(index + 1).padStart(2, '0')} / ${String(stops.length).padStart(2, '0')}`;
  }

  function setExploring(enabled) {
    isExploring = enabled;
    document.body.classList.toggle('is-exploring', enabled);
    touchMove.hidden = !enabled;
    keys.clear();
  }

  function placeAtStop(index, immersive) {
    const stop = stops[index];
    setActiveStop(index);
    rig.rotation.y = stop.yaw;
    rig.position.set(stop.x, 0, stop.z);
    if (immersive) {
      rotatedOffset.copy(eyeOffset).applyAxisAngle(up, stop.yaw);
      rig.position.sub(rotatedOffset);
    } else {
      camera.position.set(0, eyeHeight, 0);
      camera.rotation.set(stop.pitch, 0, 0);
    }
  }

  explore.addEventListener('click', () => {
    setExploring(true);
    placeAtStop(activeStop, false);
  });
  document.querySelector('#home').addEventListener('click', () => {
    setExploring(false);
    setActiveStop(0);
    frameEntrance();
  });
  for (const button of locationButtons) {
    button.disabled = false;
    button.addEventListener('click', () => {
      setExploring(true);
      placeAtStop(Number(button.dataset.stop), false);
    });
  }
  explore.disabled = false;

  const moveKeys = new Map([
    ['KeyW', 'KeyW'], ['ArrowUp', 'KeyW'], ['KeyS', 'KeyS'], ['ArrowDown', 'KeyS'],
    ['KeyA', 'KeyA'], ['ArrowLeft', 'KeyA'], ['KeyD', 'KeyD'], ['ArrowRight', 'KeyD'],
  ]);
  const controlsActive = () => isExploring && !xrSession && !guide.open;
  window.addEventListener('keydown', (event) => {
    if (!controlsActive() || !moveKeys.has(event.code) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => keys.clear());
  guide.addEventListener('close', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    if (!controlsActive() || drag || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id || !controlsActive()) return;
    rig.rotation.y -= (event.clientX - drag.x) * .004;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - (event.clientY - drag.y) * .004, -1.23, 1.23);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === drag?.id) drag = null;
  });

  for (const button of touchMove.querySelectorAll('button')) {
    button.addEventListener('pointerdown', (event) => {
      if (!controlsActive() || event.button !== 0) return;
      keys.add(button.dataset.key);
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('lostpointercapture', () => keys.delete(button.dataset.key));
  }

  function walk(dt) {
    const directions = new Set([...keys].map((key) => moveKeys.get(key)));
    step.set(Number(directions.has('KeyD')) - Number(directions.has('KeyA')), 0,
      Number(directions.has('KeyS')) - Number(directions.has('KeyW')));
    step.normalize().applyAxisAngle(up, rig.rotation.y).multiplyScalar(2.55 * dt);
    rig.position.x = THREE.MathUtils.clamp(rig.position.x + step.x, walkBounds.minX, walkBounds.maxX);
    rig.position.z = THREE.MathUtils.clamp(rig.position.z + step.z, walkBounds.minZ, walkBounds.maxZ);
  }

  function updateVRButton() {
    enterVR.disabled = busy;
    if (busy) {
      status.textContent = 'VR 연결을 여는 중입니다.';
    } else if (supportsVR) {
      status.textContent = 'VR 헤드셋이 연결되었습니다.';
    } else {
      status.textContent = 'Meta Quest 브라우저에서 VR을 이용할 수 있습니다.';
    }
  }

  async function refreshVRSupport() {
    try {
      supportsVR = window.isSecureContext && !!navigator.xr &&
        await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      supportsVR = false;
    }
    updateVRButton();
  }

  function restoreDesktop() {
    if (!savedView) return;
    rig.position.copy(savedView.position);
    rig.rotation.y = savedView.yaw;
    camera.position.copy(savedView.eye);
    camera.rotation.copy(savedView.rotation);
    camera.scale.set(1, 1, 1);
    setActiveStop(savedView.stop);
    savedView = null;
    markers.visible = false;
    resize();
  }

  function exitImmersive() {
    xrSession = null;
    restoreDesktop();
    busy = false;
    updateVRButton();
  }
  renderer.xr.addEventListener('sessionend', exitImmersive);

  enterVR.addEventListener('click', async () => {
    if (!supportsVR) {
      guide.showModal();
      return;
    }
    if (busy || xrSession) return;
    busy = true;
    updateVRButton();
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
      xrSession = session;
      savedView = {
        position: rig.position.clone(),
        yaw: rig.rotation.y,
        eye: camera.position.clone(),
        rotation: camera.rotation.clone(),
        stop: activeStop,
      };
      eyeOffset.set(0, 0, 0);
      stickWasCentered = true;
      keys.clear();
      placeAtStop(activeStop, true);
      markers.visible = true;
      await renderer.xr.setSession(session);
      renderer.xr.setFoveation(.8);
    } catch (error) {
      if (session) await session.end().catch(() => {});
      exitImmersive();
      status.textContent = 'VR을 시작하지 못했습니다. Quest 브라우저에서 다시 시도해 주세요.';
      console.error(error);
    }
  });
  navigator.xr?.addEventListener('devicechange', refreshVRSupport);

  function findTarget(controller) {
    if (!controller.visible) return undefined;
    rig.updateMatrixWorld(true);
    ray.setFromXRController(controller);
    return ray.intersectObjects(hitAreas, false)[0];
  }

  const controllers = Array.from({ length: 2 }, (_, index) => {
    const controller = renderer.xr.getController(index);
    const cursor = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xa4f5e3, transparent: true, opacity: .52 }),
    );
    cursor.scale.z = 5;
    controller.add(cursor);
    controller.addEventListener('select', () => {
      if (!renderer.xr.isPresenting) return;
      const target = findTarget(controller);
      if (target) placeAtStop(target.object.userData.stop, true);
    });
    rig.add(controller);
    return { controller, cursor };
  });

  function updateImmersive(frame) {
    const reference = renderer.xr.getReferenceSpace();
    const pose = reference && frame.getViewerPose(reference);
    if (pose) eyeOffset.set(pose.transform.position.x, 0, pose.transform.position.z);

    const rightHand = [...xrSession.inputSources].find(({ handedness }) => handedness === 'right');
    const axes = rightHand?.gamepad?.axes;
    const stick = axes?.[2] ?? axes?.[0] ?? 0;
    if (Math.abs(stick) < .28) stickWasCentered = true;
    if (stickWasCentered && Math.abs(stick) > .67) {
      rig.position.add(rotatedOffset.copy(eyeOffset).applyAxisAngle(up, rig.rotation.y));
      rig.rotation.y -= Math.sign(stick) * Math.PI / 6;
      rig.position.sub(rotatedOffset.copy(eyeOffset).applyAxisAngle(up, rig.rotation.y));
      stickWasCentered = false;
    }

    for (const hit of hitAreas) hit.userData.ring.opacity = reducedMotion.matches ? .88 : .75 + .14 * Math.sin(motionTime * 2.2);
    for (const { controller, cursor } of controllers) {
      const target = findTarget(controller);
      cursor.scale.z = target?.distance ?? 5;
      cursor.material.opacity = target ? .94 : .42;
      if (target) target.object.userData.ring.opacity = 1;
    }
  }

  markers.visible = false;
  resize();
  window.addEventListener('resize', resize);
  refreshVRSupport();
  renderer.setAnimationLoop((now, frame) => {
    const dt = lastFrame ? THREE.MathUtils.clamp((now - lastFrame) / 1000, 0, .05) : 0;
    lastFrame = now;
    if (!reducedMotion.matches) motionTime += dt;
    spin.value = motionTime * .018;
    crystal.rotation.y = motionTime * .42;
    if (frame && xrSession) updateImmersive(frame);
    else if (controlsActive() && keys.size) walk(dt);
    renderer.render(scene, camera);
  });
}
