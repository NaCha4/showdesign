import { createAudioReactivity } from './audio-reactivity.js?v=concert-show';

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

export { performanceBpm } from './performance.js?v=concert-show';
const trackTitle = 'Mrs. GREEN APPLE · ア・プリオリ';
const trackUrl = new URL('../../music/Mrs. GREEN APPLE – ア・プリオリ【LIVE from “Harmony”】.mp3', import.meta.url).href;

function noiseBuffer(context, seconds, seed, decay = 0) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate*seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i]=(seed/4294967296*2-1)*(decay?Math.exp(-i/data.length*decay):1);
  }
  return buffer;
}

export function createSound(model, status) {
  const speakers=speakerLayout(model);
  // Stream the MP3 instead of decoding the whole song into memory on VR devices.
  const track=new Audio();
  track.preload='none';
  track.loop=true;
  let context, master, reactivity, version=0, prepared=false;
  let enabled=false, muted=false;
  const reportPlaying=()=>{
    if(enabled) status(`${trackTitle} · 거리감·입체음향 재생 중`, 'playing');
  };
  track.addEventListener('playing',reportPlaying);
  track.addEventListener('waiting',()=>{
    if(enabled) status('공연 음원을 불러오는 중입니다.', 'loading');
  });
  track.addEventListener('error',()=>{
    if(enabled) status('MP3를 불러올 수 없습니다. 소리 켜기로 다시 시도해주세요.', 'blocked');
  });

  function initialize() {
    if (!context) {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if(!Audio) return false;
      context=new Audio();
      const input=context.createMediaElementSource(track);
      reactivity=createAudioReactivity(context,input);
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-12;
      limiter.ratio.value=5;
      master=context.createGain();
      master.gain.value=muted?0:.68;
      limiter.connect(master).connect(context.destination);
      const room=context.createGain();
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
        pan.maxDistance=Math.hypot(model.hall.width,model.hall.back-model.hall.front,model.hall.height);
        pan.coneInnerAngle=speaker.role==='sub'?360:98;
        pan.coneOuterAngle=speaker.role==='sub'?360:225;
        pan.coneOuterGain=speaker.role==='sub'?1:.23;
        pan.positionX.value=speaker.x;
        pan.positionY.value=speaker.y;
        pan.positionZ.value=speaker.z;
        [pan.orientationX.value,pan.orientationY.value,pan.orientationZ.value]=speaker.aim;
        input.connect(filter).connect(delay).connect(level).connect(pan).connect(limiter);
        // Reflections inherit the speaker's distance attenuation and direction.
        pan.connect(room);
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
      room.connect(reflection).connect(wet).connect(limiter);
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
    if(!prepared||track.error){
      track.src=trackUrl;
      track.preload='auto';
      track.load();
      prepared=true;
    }
    return Promise.resolve();
  }

  async function update() {
    const token=++version;
    track.pause();
    if(track.readyState>0) track.currentTime=0;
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
      void prepare();
      // Both calls must originate in the click/select gesture (also on Quest/iOS).
      const resumed=unlock();
      const started=track.play();
      const [unlocked]=await Promise.all([resumed,started]);
      if(token!==version) return;
      if(!unlocked){
        track.pause();
        status('소리 켜기를 눌러 재생을 허용해주세요.', 'blocked');
        return;
      }
      reportPlaying();
    } catch {
      if(token===version) {
        track.pause();
        status('음원을 재생할 수 없습니다. 소리 켜기를 눌러 다시 시도해주세요.', 'blocked');
      }
    }
  }

  return {
    unlock,
    prepare,
    elapsed() { return enabled ? track.currentTime : 0; },
    analysis() { return reactivity?.sample(enabled&&!track.paused); },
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
