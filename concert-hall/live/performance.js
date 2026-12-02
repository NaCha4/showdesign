export const performanceBpm = 112;
export const beatSeconds = 60 / performanceBpm;

// A timed choreography preset for lights, screens and audience, driven by MP3 playback time.
export const showSections = [
  { name: '오프닝', mode: 'intro', bars: 4, energy: .30, colors: [0x719cff, 0xb392ff] },
  { name: '그루브', mode: 'groove', bars: 8, energy: .58, colors: [0x25dbdc, 0x5685ff] },
  { name: '빌드업', mode: 'build', bars: 4, energy: .72, colors: [0xfdad64, 0xf069a9] },
  { name: '후렴', mode: 'chorus', bars: 8, energy: 1, colors: [0xf576c5, 0x65e8ff] },
  { name: '브레이크', mode: 'break', bars: 4, energy: .24, colors: [0x829bff, 0xe6b986] },
  { name: '피날레', mode: 'finale', bars: 4, energy: .94, colors: [0xffc47a, 0xb4a1ff] },
];
export const showBars = showSections.reduce((sum, section) => sum + section.bars, 0);
export const showDuration = showBars * 4 * beatSeconds;
const ease = (value) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };

export function performanceAt(seconds, playing = true, calm = false, target = {}, audio) {
  const time = playing ? Math.max(0, seconds) : 0;
  const beat = time / beatSeconds;
  const loopBeat = beat % (showBars * 4);
  let start = 0, index = 0;
  while (index < showSections.length - 1 && loopBeat >= start + showSections[index].bars * 4) {
    start += showSections[index++].bars * 4;
  }
  const section = showSections[index];
  const previous = showSections[(index + showSections.length - 1) % showSections.length];
  const sectionBeat = loopBeat - start;
  const progress = sectionBeat / (section.bars * 4);
  const mix = time < 2 * beatSeconds && index === 0 ? 1 : ease(sectionBeat / 2);
  const level = section.mode === 'build' ? .52 + progress * .40 : section.energy;
  const previousLevel = previous.mode === 'build' ? .92 : previous.energy;
  const scoreEnergy = previousLevel + (level - previousLevel) * mix;
  const pulse = audio?.available ? audio.pulse : Math.pow(.5 + .5 * Math.cos(beat * Math.PI * 2), 5);
  return Object.assign(target, {
    time, beat, bar: Math.floor(loopBeat / 4), section, index, progress, mix, playing,
    energy: playing ? scoreEnergy * (audio?.available ? .38 + .62 * audio.level : 1) : 0,
    pulse: playing && !calm ? pulse : 0,
    accent: playing && !calm ? Math.exp(-(loopBeat % 8) * 2.8) : 0,
    motion: calm ? 0 : 1,
    colorA: section.colors[0], colorB: section.colors[1],
    previousA: previous.colors[0], previousB: previous.colors[1],
  });
}
