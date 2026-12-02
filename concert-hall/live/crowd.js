import * as T from '../../vendor/three/three.module.js';
import { inside, edgeDistance } from './navigation.js?v=concert-show';

const palettes = [
  ['#78484f', '#a58a67', '#526374', '#8d9272', '#463f50', '#39575e', '#aeb2b1', '#c4ac8e'],
  ['#e1ab91', '#b77855', '#965838', '#d39b6e', '#f0c3a2', '#693b2e'],
  ['#1b1516', '#382320', '#15171c', '#543427', '#624132'],
  ['#343b42', '#19232d', '#48434a', '#393f54'],
].map((colors) => colors.map((color) => new T.Color(color)));

// Shared by the body and its light stick, so the prop never slips out of the hand.
const motionShader = `
  attribute vec4 motion;
  attribute vec2 rig;
  uniform float showBeat, showEnergy, showPlaying, calmMotion, musicPulse;
  void rotateX(inout vec3 p, inout vec3 n, float angle, vec3 pivot) {
    float c = cos(angle), s = sin(angle);
    mat3 m = mat3(1.,0.,0., 0.,c,s, 0.,-s,c);
    p = pivot + m * (p - pivot); n = m * n;
  }
  void rotateZ(inout vec3 p, inout vec3 n, float angle, vec3 pivot) {
    float c = cos(angle), s = sin(angle);
    mat3 m = mat3(c,s,0., -s,c,0., 0.,0.,1.);
    p = pivot + m * (p - pivot); n = m * n;
  }
  void crowdPose(inout vec3 p, inout vec3 n) {
    float bone = abs(rig.x), side = sign(rig.x);
    float seated = motion.z;
    float performing = showPlaying * motion.w;
    float moving = performing * (1. - calmMotion);
    float rhythm = showBeat * 6.2831853;
    float phase = motion.x;
    if (bone > .5 && bone < 3.5) {
      vec3 shoulder = vec3(side * .175, 1.30, 0.);
      vec3 elbow = vec3(side * .235, 1.04, .018);
      float lift = .62 + .40 * sin(rhythm * .5 + phase);
      if (motion.y > .5) lift = 2.30 + .30 * sin(rhythm * .5 + phase);
      if (motion.y > 1.5) lift = side > 0. ? 2.45 + .28 * sin(rhythm * .5 + phase) : .75;
      if (motion.y > 2.5) lift = 2.80 + .14 * sin(rhythm + phase);
      lift = performing * mix(lift, 1.1, calmMotion);
      if (bone > 1.5) rotateX(p, n, -performing * (.38 + .24 * showEnergy) - moving * .14 * sin(rhythm + phase), elbow);
      rotateZ(p, n, side * lift, shoulder);
      rotateX(p, n, moving * (.10 + .10 * sin(rhythm * .5 + phase)), shoulder);
    }
    if (seated > .5) {
      if (bone > 3.5 && bone < 4.5) rotateX(p, n, -1.42, vec3(side * .097, .90, 0.));
      if (bone > 4.5 && bone < 6.5) { p.z += .36; p.y += .03; }
      if (bone < 4.5 || bone > 6.5) p.y -= .38;
    }
    float upper = smoothstep(.18, 1.3, p.y);
    float sway = sin(rhythm * .5 + phase) * (.035 + .055 * showEnergy) * moving;
    p.x += upper * sway;
    float bounce=.035*pow(.5+.5*sin(rhythm+phase*.25),2.) + .065*musicPulse;
    p.y += smoothstep(.12, .90, p.y) * bounce * showEnergy * moving;
    if (bone > 3.5 && bone < 6.5 && seated < .5) {
      rotateX(p, n, side * .09 * sin(rhythm * .5 + phase) * moving, vec3(side * .097, .90, 0.));
    }
  }
`;

function avatarGeometry(detailed) {
  const sphere = new T.SphereGeometry(1, detailed ? 10 : 5, detailed ? 7 : 3);
  const positions = [], normals = [], rig = [], indices = [];
  const transform = new T.Object3D();
  const point = new T.Vector3(), normal = new T.Vector3(), normalMatrix = new T.Matrix3();
  function part(at, size, color, bone = 0, rotation = null, source = sphere) {
    transform.position.set(...at); transform.scale.set(...size);
    transform.quaternion.copy(rotation ?? new T.Quaternion()); transform.updateMatrix();
    normalMatrix.getNormalMatrix(transform.matrix);
    const start = positions.length / 3;
    const p = source.attributes.position, n = source.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(transform.matrix);
      normal.fromBufferAttribute(n, i).applyNormalMatrix(normalMatrix);
      positions.push(point.x, point.y, point.z); normals.push(normal.x, normal.y, normal.z);
      rig.push(bone, color);
    }
    for (const index of source.index.array) indices.push(start + index);
  }
  function limb(from, to, width, depth, color, bone) {
    const a = new T.Vector3(...from), b = new T.Vector3(...to), length = a.distanceTo(b);
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    part(a.add(b).multiplyScalar(.5).toArray(), [width, length * .58, depth], color, bone, q);
  }
  part([0,1.14,0],[.175,.25,.108],0);
  part([0,1.296,-.01],[.216,.108,.114],0);
  part([0,.905,0],[.165,.115,.10],3);
  part([0,1.406,.002],[.057,.080,.053],1,7);
  part([0,1.55,.018],[.096,.131,.086],1,7);
  part([0,1.626,-.013],[.103,.083,.094],2,7);
  part([0,1.546,.098],[.020,.027,.027],1,7);
  for (const side of [-1,1]) {
    limb([side*.175,1.30,0],[side*.235,1.04,.018],.067,.064,0,side);
    limb([side*.235,1.04,.018],[side*.235,.78,.064],.043,.043,1,side*2);
    part([side*.235,.77,.064],[.037,.059,.036],1,side*3);
    limb([side*.097,.90,0],[side*.106,.49,.024],.083,.083,3,side*4);
    limb([side*.106,.49,.024],[side*.108,.085,.042],.062,.064,3,side*5);
    part([side*.108,.064,.091],[.071,.055,.13],4,side*6);
    if (detailed) {
      part([side*.096,1.548,.009],[.020,.031,.022],1,7);
      part([side*.036,1.571,.098],[.009,.009,.005],2,7);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('rig', new T.Float32BufferAttribute(rig,2));
  geometry.setIndex(indices);
  sphere.dispose();
  return geometry;
}

function stickGeometry() {
  // Geometry is in the same right-hand bind pose as the avatar.
  const tube = new T.CylinderGeometry(.029,.029,.30,7).translate(.235,.575,.064);
  const tip = new T.SphereGeometry(.069,8,6).translate(.235,.398,.064);
  const positions = [], normals = [], rig = [], indices = [];
  for (const [j, form] of [tube, tip].entries()) {
    const start = positions.length / 3;
    positions.push(...form.attributes.position.array); normals.push(...form.attributes.normal.array);
    for (let i=0;i<form.attributes.position.count;i++) rig.push(2,j);
    for (const index of form.index.array) indices.push(start+index);
    form.dispose();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('rig',new T.Float32BufferAttribute(rig,2));
  geometry.setIndex(indices);
  return geometry;
}

export function createCrowd(scene, model) {
  let seed = 8308;
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296);
  const people = [];
  function person(x,y,z,rotation,seated,floor=false) {
    people.push({x,y,z,rotation,seated,floor,scale:.88+random()*.22,width:.88+random()*.26,
      phase:random()*Math.PI*2,style:Math.floor(random()*4),stick:floor&&random()<.76,
      colors:palettes.map((palette)=>palette[Math.floor(random()*palette.length)])});
  }
  for (const [name,slots] of Object.entries(model.standingSlots)) for (const [x,z] of slots) {
    if (random()>.68) continue;
    const px=x+(random()-.5)*.36,pz=z+(random()-.5)*.36;
    const target=name==='rear'?model.rearViewAt(px,pz).target:{x:0,y:model.stage.front};
    person(px,0,pz,Math.atan2(target.x-px,target.y-pz)+(random()-.5)*.22,false,true);
  }
  for (const row of model.rows) for (const seat of row.seats) {
    if(random()<.72) person(seat.x,seat.height,seat.y,seat.angle+Math.PI,true);
  }
  for (const [i,table] of model.tables.entries()) {
    if ([0,1,3,4,9,12].includes(i)) continue;
    for (let place=0;place<3;place++) {
      const seated=place<table.stools.length;
      const [x,z]=seated?table.stools[place]:[table.x,table.y+table.diameter/2+.31];
      if (!inside(x,z,model.loungeOutline)||edgeDistance(x,z,model.partyRoute)<model.lounge.partyAisle/2+.24||
        edgeDistance(x,z,model.partyCrossRoute,false)<model.lounge.crossAisle/2+.24) continue;
      person(x,model.lounge.level+(seated?.12:0),z,Math.atan2(table.x-x,table.y-z),seated);
    }
  }
  const group = new T.Group(); group.name='Audience · dancing and light sticks'; scene.add(group);
  const uniforms = {showBeat:{value:0},showEnergy:{value:0},showPlaying:{value:0},calmMotion:{value:0},musicPulse:{value:0},
    glowA:{value:new T.Color()},glowB:{value:new T.Color()},glowPulse:{value:0}};
  const material=new T.MeshStandardMaterial({color:0xffffff,roughness:.78});
  material.onBeforeCompile=(shader)=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>\n${motionShader}
      attribute vec3 outfit, skin, hair, trousers;
      varying vec3 crowdColor;`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        vec3 posedPosition=position; crowdPose(posedPosition,objectNormal);`)
      .replace('#include <begin_vertex>','vec3 transformed=posedPosition;')
      .replace('#include <color_vertex>',`#include <color_vertex>
        crowdColor=rig.y<.5?outfit:rig.y<1.5?skin:rig.y<2.5?hair:rig.y<3.5?trousers:vec3(.025,.022,.030);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 crowdColor;')
      .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=crowdColor;');
  };
  material.customProgramCacheKey=()=> 'curve-dancing-crowd-v1';
  function population(geometry, capacity, appearance) {
    geometry.setAttribute('motion',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    if(appearance) for(const name of ['outfit','skin','hair','trousers'])
      geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(capacity*3),3));
    const mesh=new T.InstancedMesh(geometry,appearance?material:stickMaterial,capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.frustumCulled=false; mesh.count=0;
    group.add(mesh); return mesh;
  }
  const stickMaterial=new T.ShaderMaterial({
    uniforms, toneMapped:false,
    vertexShader:`${motionShader}
      varying vec3 stickColor; varying float bulb;
      uniform vec3 glowA, glowB; uniform float glowPulse;
      void main(){
        vec3 p=position,n=normal; crowdPose(p,n);
        bulb=rig.y;
        float wave=.5+.5*sin(motion.x+showBeat*.18);
        stickColor=mix(glowA,glowB,wave)*(.76+glowPulse*.24);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 stickColor; varying float bulb;
      void main(){
        gl_FragColor=vec4(mix(stickColor*.60,mix(stickColor,vec3(1.),.38),bulb),1.);
        #include <colorspace_fragment>
      }`,
  });
  const detailed=population(avatarGeometry(true),people.length,true);
  const distant=population(avatarGeometry(false),people.length,true);
  const lightSticks=population(stickGeometry(),people.filter((p)=>p.stick).length,false);
  lightSticks.name='Synchronized audience light sticks';
  const transform=new T.Object3D(), previousEye=new T.Vector3(Infinity,Infinity,Infinity);
  const color=new T.Color(); let lastLayout=-Infinity;
  function write(mesh,person,appearance) {
    const i=mesh.count++;
    transform.position.set(person.x,person.y,person.z); transform.rotation.set(0,person.rotation,0);
    transform.scale.set(person.scale*person.width,person.scale,person.scale); transform.updateMatrix();
    mesh.setMatrixAt(i,transform.matrix);
    mesh.geometry.attributes.motion.setXYZW(i,person.phase,person.style,Number(person.seated),Number(person.floor));
    if(appearance) ['outfit','skin','hair','trousers'].forEach((name,j)=>{
      const c=person.colors[j]; mesh.geometry.attributes[name].setXYZ(i,c.r,c.g,c.b);
    });
  }
  function upload(mesh) {
    mesh.instanceMatrix.needsUpdate=true;
    for (const name of ['motion','outfit','skin','hair','trousers'])
      if(mesh.geometry.attributes[name]) mesh.geometry.attributes[name].needsUpdate=true;
  }
  function animate(now,eye,score) {
    uniforms.showBeat.value=score.beat; uniforms.showEnergy.value=score.energy;
    uniforms.showPlaying.value=Number(score.playing); uniforms.calmMotion.value=1-score.motion;
    uniforms.musicPulse.value=score.pulse;
    uniforms.glowA.value.set(score.previousA).lerp(color.set(score.colorA),score.mix);
    uniforms.glowB.value.set(score.previousB).lerp(color.set(score.colorB),score.mix);
    uniforms.glowPulse.value=score.pulse;
    if(now-lastLayout<.3 || eye&&previousEye.distanceToSquared(eye)<2.25&&lastLayout!==-Infinity) return;
    lastLayout=now; if(eye) previousEye.copy(eye);
    detailed.count=distant.count=lightSticks.count=0;
    for(const person of people) {
      const radius=person.detail?17:15;
      person.detail=!!eye&&(eye.x-person.x)**2+(eye.y-person.y-1.2)**2+(eye.z-person.z)**2<radius**2;
      write(person.detail?detailed:distant,person,true);
      if(person.stick) write(lightSticks,person,false);
    }
    for(const mesh of [detailed,distant,lightSticks]) upload(mesh);
  }
  group.visible=false;
  return {group,animate,total:people.length,standing:people.filter((p)=>p.floor).length};
}
