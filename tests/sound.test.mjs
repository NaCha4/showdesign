import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import vm from 'node:vm';
import { createSound } from '../concert-hall/live/sound.js';

const sandbox = vm.createContext({});
vm.runInContext(`${await readFile(new URL('../concert-hall/model.js', import.meta.url), 'utf8')}; globalThis.model=concertModel;`, sandbox);
const model = sandbox.model;
const flush = () => new Promise((resolve) => setImmediate(resolve));
const param = () => ({ value: 0, setTargetAtTime(value) { this.value=value; } });

function harness() {
  const tracks=[], contexts=[], events=[], statuses=[];
  class Media extends EventTarget {
    constructor() { super(); tracks.push(this); this.currentTime=0; this.readyState=1; this.paused=true; }
    load() { this.error=null; }
    play() {
      events.push('play');
      if(this.failure) return Promise.reject(this.failure);
      this.paused=false;
      if(this.pending) return this.pending;
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    }
    pause() { this.paused=true; }
  }
  class Node {
    constructor(kind) {
      this.kind=kind;
      this.connections=[];
      for(const key of ['gain','threshold','ratio','frequency','delayTime','positionX','positionY','positionZ','orientationX','orientationY','orientationZ']) this[key]=param();
    }
    connect(node) { this.connections.push(node); return node; }
  }
  class Context {
    constructor() {
      contexts.push(this); this.nodes=[]; this.state='suspended'; this.currentTime=0; this.sampleRate=100;
      this.destination=new Node('destination');
      this.listener=Object.fromEntries(['positionX','positionY','positionZ','forwardX','forwardY','forwardZ','upX','upY','upZ'].map((key)=>[key,param()]));
    }
    node(kind) { const node=new Node(kind); this.nodes.push(node); return node; }
    createMediaElementSource(track) { this.sourceTrack=track; return this.node('media'); }
    createGain() { return this.node('gain'); }
    createDynamicsCompressor() { return this.node('compressor'); }
    createBiquadFilter() { return this.node('filter'); }
    createDelay() { return this.node('delay'); }
    createPanner() { return this.node('panner'); }
    createConvolver() { return this.node('convolver'); }
    createAnalyser() {
      const node=this.node('analyser');
      node.frequencyBinCount=256;
      node.getByteFrequencyData=(data)=>data.fill(0);
      node.getFloatTimeDomainData=(data)=>data.fill(0);
      return node;
    }
    createBuffer(channels,length) {
      const data=Array.from({length:channels},()=>new Float32Array(length));
      return {getChannelData:(channel)=>data[channel],copyToChannel:(source,channel)=>data[channel].set(source)};
    }
    resume() { events.push('resume'); this.state='running'; return Promise.resolve(); }
  }
  globalThis.Audio=Media;
  globalThis.window={AudioContext:Context};
  const sound=createSound(model,(text,state)=>statuses.push({text,state}));
  return {sound,track:tracks[0],contexts,events,statuses};
}

test('streams the bundled MP3 and starts media + context inside the gesture', async () => {
  const {sound,track,contexts,events,statuses}=harness();
  await sound.prepare();
  await access(new URL(track.src));
  assert.equal(contexts.length,0,'preloading does not create an audio context');
  sound.setPlaying(true);
  assert.deepEqual(events,['resume','play'],'both starts happen synchronously');
  await flush();
  assert.equal(track.loop,true);
  assert.equal(track.paused,false);
  assert.equal(contexts[0].sourceTrack,track);
  assert.equal(statuses.at(-1).state,'playing');
  assert.match(statuses.at(-1).text,/Mrs\. GREEN APPLE/);
  track.currentTime=35.25;
  assert.equal(sound.elapsed(),35.25);
  sound.mute(true);
  assert.equal(track.currentTime,35.25,'muting preserves playback time');
  sound.setPlaying(false);
  assert.equal(track.paused,true);
  assert.equal(sound.elapsed(),0);
  sound.setPlaying(true);
  await flush();
  assert.equal(track.currentTime,0,'new shows restart the song');
  assert.equal(contexts.length,1,'reuses the media graph on restart');
});

test('spatializes every speaker and routes reflections after distance attenuation', async () => {
  const {sound,contexts}=harness();
  sound.setPlaying(true);
  await flush();
  const context=contexts[0];
  const panners=context.nodes.filter((node)=>node.kind==='panner');
  assert.equal(panners.length,18);
  for(const pan of panners) {
    assert.equal(pan.panningModel,'HRTF');
    assert.equal(pan.distanceModel,'inverse');
    assert.ok(pan.rolloffFactor>0);
    assert.ok(pan.refDistance>0);
    assert.equal(pan.connections[0].kind,'compressor');
    assert.equal(pan.connections[1].connections[0].kind,'convolver');
  }
  const sourceOutputs=context.nodes.find((node)=>node.kind==='media').connections;
  assert.equal(sourceOutputs.filter((node)=>node.kind==='filter').length,18);
  assert.ok(sourceOutputs.every((node)=>node.kind==='filter'||(node.kind==='analyser'&&node.connections.length===0)),'only speakers and a silent analysis tap receive source audio');
  sound.listener({x:4,y:1.6,z:8},{x:1,y:0,z:0},{x:0,y:1,z:0});
  assert.equal(context.listener.positionX.value,4);
  assert.equal(context.listener.forwardX.value,1);
  assert.equal(context.listener.upY.value,1);
  sound.mute(true);
  assert.equal(panners[0].connections[0].connections[0].gain.value,0);
  sound.mute(false);
  assert.equal(panners[0].connections[0].connections[0].gain.value,.68);
});

test('handles blocked playback and retries after a user gesture', async () => {
  const {sound,track,statuses}=harness();
  track.failure=new Error('NotAllowedError');
  sound.setPlaying(true);
  await flush();
  assert.equal(statuses.at(-1).state,'blocked');
  assert.equal(track.paused,true);
  track.failure=null;
  sound.retry();
  await flush();
  assert.equal(statuses.at(-1).state,'playing');
});

test('ignores stale playback promises after the show is stopped', async () => {
  const {sound,track,statuses}=harness();
  let resolve;
  track.pending=new Promise((done)=>{resolve=done;});
  sound.setPlaying(true);
  sound.setPlaying(false);
  resolve();
  await flush();
  assert.equal(statuses.at(-1).state,'idle');
  assert.equal(track.paused,true);
});
