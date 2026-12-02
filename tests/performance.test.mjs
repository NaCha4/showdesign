import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as T from '../vendor/three/three.module.js';
import { performanceAt, showSections, showDuration, beatSeconds } from '../concert-hall/live/performance.js';
import { createCrowd } from '../concert-hall/live/crowd.js';
import { createShowLighting } from '../concert-hall/live/lighting.js';
import { createAudioReactivity } from '../concert-hall/live/audio-reactivity.js';

const model=vm.runInNewContext(readFileSync(new URL('../concert-hall/model.js',import.meta.url),'utf8')+'\nconcertModel');

test('score visits every musical section, loops, and stays bounded',()=>{
  const seen=new Set();
  for(let t=0;t<showDuration*2;t+=.037) {
    const score=performanceAt(t);
    seen.add(score.section.name);
    for(const key of ['energy','pulse','accent','progress','mix'])
      assert.ok(Number.isFinite(score[key])&&score[key]>=0&&score[key]<=1,`${key} at ${t}`);
  }
  assert.equal(seen.size,showSections.length);
  for(let t=beatSeconds*2+.25;t<showDuration;t+=1.3) {
    const first=performanceAt(t),next=performanceAt(t+showDuration);
    assert.equal(first.index,next.index);
    assert.ok(Math.abs(first.energy-next.energy)<1e-10);
  }
});

test('section transitions fade without a sudden intensity jump',()=>{
  let boundary=0;
  for(const section of showSections) {
    boundary+=section.bars*4*beatSeconds;
    const before=performanceAt(boundary-.0001),after=performanceAt(boundary+.0001);
    assert.ok(Math.abs(before.energy-after.energy)<.001);
  }
});

test('calm mode removes movement and pulses while preserving musical progress',()=>{
  const normal=performanceAt(37),calm=performanceAt(37,true,true);
  assert.equal(calm.index,normal.index);
  assert.equal(calm.beat,normal.beat);
  assert.equal(calm.motion,0); assert.equal(calm.pulse,0); assert.equal(calm.accent,0);
  const stopped=performanceAt(37,false);
  assert.equal(stopped.time,0); assert.equal(stopped.energy,0); assert.equal(stopped.playing,false);
});

test('audio energy drives the score without changing its playback position',()=>{
  const loud=performanceAt(35,true,false,{}, {available:true,level:1,pulse:.8});
  const quiet=performanceAt(35,true,false,{}, {available:true,level:0,pulse:0});
  assert.equal(loud.beat,quiet.beat);
  assert.ok(loud.energy>quiet.energy);
  assert.equal(loud.pulse,.8); assert.equal(quiet.pulse,0);
  assert.equal(performanceAt(35,true,true,{}, {available:true,level:1,pulse:1}).pulse,0);
});

test('audio meter follows transients, limits repeat hits, and clears on stop',()=>{
  let bass=200;
  const analyser={frequencyBinCount:256,
    getByteFrequencyData(data){data.fill(0);data[1]=data[2]=bass;},
    getFloatTimeDomainData(data){data.fill(.15);}};
  const context={currentTime:.1,state:'running',sampleRate:48000,createAnalyser:()=>analyser};
  const meter=createAudioReactivity(context,{connect:()=>{}});
  const first={...meter.sample(true)};
  assert.ok(first.pulse>0&&first.level>0&&first.bass>0);
  context.currentTime=.2;
  const repeated={...meter.sample(true)};
  assert.ok(repeated.pulse<first.pulse);
  bass=0;context.currentTime=.3;
  assert.ok(meter.sample(true).bass<first.bass);
  assert.equal(meter.sample(false).available,false);
  assert.equal(meter.sample(false).pulse,0);
});

test('audience props belong to ground-floor people and GPU motion avoids per-frame matrix uploads',()=>{
  const crowd=createCrowd(new T.Scene(),model),eye=new T.Vector3(0,1.6,0);
  crowd.animate(0,eye,performanceAt(0));
  const [near,far,sticks]=crowd.group.children;
  assert.equal(near.count+far.count,crowd.total);
  assert.ok(sticks.count>500&&sticks.count<crowd.standing);
  const matrices=new Set();
  for(const mesh of [near,far]) for(let i=0;i<mesh.count;i++) {
    matrices.add(Array.from(mesh.instanceMatrix.array.slice(i*16,(i+1)*16)).join(','));
  }
  for(let i=0;i<sticks.count;i++) {
    assert.ok(matrices.has(Array.from(sticks.instanceMatrix.array.slice(i*16,(i+1)*16)).join(',')));
    assert.equal(sticks.geometry.attributes.motion.getW(i),1);
  }
  const version=near.instanceMatrix.version;
  crowd.animate(3,eye,performanceAt(3));
  assert.equal(near.instanceMatrix.version,version);
  crowd.animate(4,new T.Vector3(0,30,40),performanceAt(4));
  assert.equal(near.count+far.count,crowd.total);
  assert.ok(near.instanceMatrix.version>version);
});

test('all lighting cues produce finite transforms and restore house lights',()=>{
  const scene=new T.Scene(),lighting=createShowLighting(scene,model,3);
  for(let t=0;t<showDuration;t+=.5) {
    lighting.update(performanceAt(t));
    scene.traverse(object=>{
      assert.ok(object.position.toArray().every(Number.isFinite));
      assert.ok(object.quaternion.toArray().every(Number.isFinite));
      if(object.isLight) assert.ok(Number.isFinite(object.intensity)&&object.intensity>=0);
    });
  }
  assert.equal(scene.children.filter(object=>object.isSpotLight).length,4);
  lighting.update(performanceAt(0,false));
  for(const light of scene.children.filter(object=>object.isSpotLight)) assert.equal(light.intensity,170);
});
