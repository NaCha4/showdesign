export function speakerLayout({ stage, planScale, audience, rows, lounge }) {
  return [-1, 1].flatMap((side) => [
    { role:'main', x:side*10.2, y:11.8, z:-6.72, aim:[-side*.28,-.26,1], delay:0, gain:.69, cutoff:14000 },
    { role:'front-fill', x:side*4.3, y:stage.height+.27, z:-5.72, aim:[-side*.15,.06,1], delay:.009, gain:.18, cutoff:9200 },
    { role:'rear', x:side*10.55, y:8.9, z:-8.1, aim:[-side*.24,-.29,-1], delay:.018, gain:.49, cutoff:8700 },
    { role:'rear-fill', x:side*8.15, y:4.46, z:-12.75, aim:[-side*.24,-.43,-1], delay:.032, gain:.24, cutoff:7600 },
    { role:'delay', x:side*11.5, y:8.4, z:4.65, aim:[-side*.28,-.55,1], delay:.041, gain:.27, cutoff:8100 },
    { role:'balcony', x:side*10.25, y:audience.level+5.9, z:2.1, aim:[-side*.22,.18,1], delay:.037, gain:.32, cutoff:10500 },
    { role:'balcony', x:side*12.6, y:rows.at(-1).height-1.7, z:7, aim:[-side*.18,.09,1], delay:.064, gain:.22, cutoff:9200 },
    { role:'lounge', x:side*10.25, y:lounge.level+2.34, z:15.54, aim:[-side*.38,-.89,.46], delay:.056, gain:.23, cutoff:8400 },
    { role:'sub', x:side*8.65, y:stage.height+.36, z:-6.18, aim:[0,0,1], delay:0, gain:.26, cutoff:145 },
  ]).map((speaker) => ({...speaker,x:speaker.x*planScale,z:speaker.z*planScale,delay:speaker.delay*planScale}));
}

export const performanceBpm = 112;
const beat = 60 / performanceBpm;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function noiseBuffer(context, seconds, seed, decay = 0) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate*seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i]=(seed/4294967296*2-1)*(decay?Math.exp(-i/data.length*decay):1);
  }
  return buffer;
}

async function houseMusic() {
  const bars = 16;
  const duration = bars * beat * 4;
  const rate = 32000;
  const synth = new OfflineAudioContext(1, Math.ceil(duration * rate), rate);
  const output = synth.createDynamicsCompressor();
  output.threshold.value = -17;
  output.ratio.value = 4;
  output.connect(synth.destination);
  const noise = noiseBuffer(synth, .32, 4132);

  function tone(time, frequency, length, strength, type, color, attack = .012) {
    const oscillator=synth.createOscillator(), gain=synth.createGain(), filter=synth.createBiquadFilter();
    oscillator.type=type;
    oscillator.frequency.value=frequency;
    filter.type='lowpass';
    filter.frequency.setValueAtTime(color,time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(147,color*.34),time+length);
    gain.gain.setValueAtTime(.0001,time);
    gain.gain.exponentialRampToValueAtTime(strength,time+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,time+length);
    oscillator.connect(filter).connect(gain).connect(output);
    oscillator.start(time);
    oscillator.stop(time+length+.01);
  }
  function percussion(time, length, strength, low, high) {
    const source=synth.createBufferSource(), lowpass=synth.createBiquadFilter(), highpass=synth.createBiquadFilter(), gain=synth.createGain();
    source.buffer=noise;
    lowpass.type='lowpass';
    lowpass.frequency.value=high;
    highpass.type='highpass';
    highpass.frequency.value=low;
    gain.gain.setValueAtTime(strength,time);
    gain.gain.exponentialRampToValueAtTime(.0001,time+length);
    source.connect(highpass).connect(lowpass).connect(gain).connect(output);
    source.start(time);
    source.stop(time+length);
  }
  function kick(time) {
    const oscillator=synth.createOscillator(), gain=synth.createGain();
    oscillator.frequency.setValueAtTime(148,time);
    oscillator.frequency.exponentialRampToValueAtTime(44,time+.15);
    gain.gain.setValueAtTime(.48,time);
    gain.gain.exponentialRampToValueAtTime(.0001,time+.27);
    oscillator.connect(gain).connect(output);
    oscillator.start(time);
    oscillator.stop(time+.28);
  }
  const progression = [[45,57,60,64,67],[41,57,60,64,65],[48,55,59,60,64],[43,55,59,62,64]];
  for (let bar=0;bar<bars;bar++) {
    const chord=progression[bar%4];
    const start=bar*4*beat;
    for(let tick=0;tick<8;tick++){
      const time=start+tick*beat*.5;
      percussion(time,.069,tick%2?.032:.057,5400,12500);
      if(tick===0||tick===3||tick===4||tick===6&&(bar%2===1)) kick(time);
      if(tick===2||tick===6){
        percussion(time,.18,.16,450,9200);
        tone(time,181,.083,.079,'triangle',1600,.004);
      }
      const bass=chord[0]+([0,0,12,0,7,0,12,7][tick]);
      if(tick!==5) tone(time,hz(bass),beat*.47,.117,'triangle',1100,.009);
      const arp=[1,3,2,4,1,2,4,3][tick];
      if(bar>=2 || tick%2===0){
        tone(time+.013,hz(chord[arp]+12),beat*.95,.050,'sawtooth',4100,.011);
        tone(time+.023,hz(chord[arp]+12)*1.003,beat*.78,.028,'triangle',5600,.017);
      }
    }
    for(const midi of chord.slice(1)) tone(start+.03,hz(midi),beat*3.8,.020,'triangle',2600,.13);
    if(bar%2===1) {
      const motif=[2,3,4,2,1];
      for(const [i,note] of motif.entries()) tone(start+(.52+i*.60)*beat,hz(chord[note]+24),beat*.74,.036,'triangle',6700,.023);
    }
  }
  return synth.startRendering();
}

export function createSound(model, status) {
  const speakers=speakerLayout(model);
  let context, input, master, running, builtin, version=0;
  let enabled=false, muted=false;

  function initialize() {
    if (!context) {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if(!Audio) return false;
      context=new Audio();
      input=context.createGain();
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-17;
      limiter.ratio.value=5;
      master=context.createGain();
      master.gain.value=muted?0:.68;
      limiter.connect(master).connect(context.destination);
      for(const speaker of speakers) {
        const filter=context.createBiquadFilter(), delay=context.createDelay(.25), level=context.createGain(), pan=context.createPanner();
        filter.type='lowpass';
        filter.frequency.value=speaker.cutoff;
        delay.delayTime.value=speaker.delay;
        level.gain.value=speaker.gain;
        pan.panningModel='HRTF';
        pan.distanceModel='inverse';
        pan.refDistance=(speaker.role==='main'?5.2:3.3)*model.planScale;
        pan.rolloffFactor=1.3;
        pan.maxDistance=75;
        pan.coneInnerAngle=speaker.role==='sub'?360:98;
        pan.coneOuterAngle=speaker.role==='sub'?360:225;
        pan.coneOuterGain=speaker.role==='sub'?1:.23;
        pan.positionX.value=speaker.x;
        pan.positionY.value=speaker.y;
        pan.positionZ.value=speaker.z;
        [pan.orientationX.value,pan.orientationY.value,pan.orientationZ.value]=speaker.aim;
        input.connect(filter).connect(delay).connect(level).connect(pan).connect(limiter);
      }
      const reflection=context.createConvolver();
      const impulse=context.createBuffer(2,Math.round(context.sampleRate*1.25),context.sampleRate);
      for (let channel=0;channel<2;channel++) {
        const sample=noiseBuffer(context,1.25,3214+channel*348,7).getChannelData(0);
        impulse.copyToChannel(sample,channel);
      }
      reflection.buffer=impulse;
      const wet=context.createGain();
      wet.gain.value=.095;
      input.connect(reflection).connect(wet).connect(limiter);
    }
    return true;
  }

  async function unlock() {
    if (!initialize()) return false;
    if(context.state!=='running'){
      let timeout;
      try {
        await Promise.race([
          context.resume(),
          new Promise((resolve)=>{timeout=setTimeout(resolve,1200);}),
        ]);
      } finally {
        clearTimeout(timeout);
      }
    }
    return context.state==='running';
  }

  function prepare(){
    builtin ??= houseMusic().catch((error)=>{builtin=null;throw error;});
    return builtin;
  }

  function stopSource(){
    if(!running) return;
    running.stop();
    running.disconnect();
    running=null;
  }

  async function update() {
    const token=++version;
    stopSource();
    if (!enabled) {
      status('', 'idle');
      return;
    }
    status('공연 음원을 준비하는 중입니다.', 'loading');
    try {
      if(!initialize()){
        status('이 브라우저에서 입체음향을 지원하지 않습니다.', 'error');
        return;
      }
      if(!await unlock()){
        if(token===version) status('소리 켜기를 눌러 재생을 허용해주세요.', 'blocked');
        return;
      }
      const buffer=await prepare();
      if(token!==version) return;
      running=context.createBufferSource();
      running.buffer=buffer;
      running.loop=true;
      running.connect(input);
      running.start();
      status('기본 연주곡 재생 중', 'playing');
    } catch (error) {
      if(token===version) status('음원을 재생할 수 없습니다. 소리 켜기를 눌러 다시 시도해주세요.', 'blocked');
      console.error(error);
    }
  }

  return {
    unlock,
    prepare,
    retry() { if(enabled) void update(); },
    setPlaying(active) {
      if(active===enabled) return;
      enabled=active;
      void update();
    },
    mute(value) {
      muted=value;
      if(master) master.gain.setTargetAtTime(value?0:.68,context.currentTime,.045);
    },
    listener(at, forward, up) {
      if(!context) return;
      const ears=context.listener;
      [ears.positionX.value,ears.positionY.value,ears.positionZ.value]=[at.x,at.y,at.z];
      [ears.forwardX.value,ears.forwardY.value,ears.forwardZ.value]=[forward.x,forward.y,forward.z];
      [ears.upX.value,ears.upY.value,ears.upZ.value]=[up.x,up.y,up.z];
    },
  };
}
