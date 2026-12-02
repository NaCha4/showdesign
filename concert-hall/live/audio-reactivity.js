// Read the source before distance attenuation, so the whole venue follows the same song.
export function createAudioReactivity(context, input) {
  const analyser=context.createAnalyser();
  analyser.fftSize=512;
  analyser.smoothingTimeConstant=.68;
  analyser.minDecibels=-80;
  analyser.maxDecibels=-15;
  input.connect(analyser);
  const spectrum=new Uint8Array(analyser.frequencyBinCount);
  const waveform=new Float32Array(analyser.fftSize);
  const state={available:false,level:0,bass:0,treble:0,pulse:0};
  const hzPerBin=context.sampleRate/analyser.fftSize;
  let previousTime=0,baseline=0,lastHit=-Infinity;
  function band(low,high) {
    const start=Math.max(1,Math.floor(low/hzPerBin));
    const end=Math.min(spectrum.length,Math.ceil(high/hzPerBin));
    let sum=0;
    for(let i=start;i<end;i++)sum+=spectrum[i]/255;
    return sum/Math.max(1,end-start);
  }
  return {
    sample(playing) {
      const now=context.currentTime;
      const dt=Math.max(0,Math.min(.1,now-previousTime)); previousTime=now;
      state.available=playing&&context.state==='running';
      if(!state.available) { state.level=state.bass=state.treble=state.pulse=0; return state; }
      analyser.getByteFrequencyData(spectrum);
      analyser.getFloatTimeDomainData(waveform);
      let power=0;
      for(const sample of waveform) power+=sample*sample;
      const level=Math.min(1,Math.sqrt(power/waveform.length)*4);
      const bass=band(45,220);
      const blend=1-Math.exp(-dt*9);
      state.level+=(level-state.level)*blend;
      state.bass=bass; state.treble=band(2500,9000);
      baseline+=(bass-baseline)*(1-Math.exp(-dt*2));
      state.pulse*=Math.exp(-dt*7);
      if(level>.025&&bass>baseline+.045&&now-lastHit>.4) {
        state.pulse=Math.min(1,.42+(bass-baseline)*2.2); lastHit=now;
      }
      return state;
    },
  };
}
