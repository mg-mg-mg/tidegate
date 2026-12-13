const cues = {
  move: ['sine', 180, 105, 0.08, 0.035],
  hit: ['triangle', 210, 72, 0.12, 0.09, true],
  miss: ['triangle', 260, 152, 0.11, 0.035, true],
  drown: ['sine', 130, 36, 0.24, 0.09, true],
  kill: ['triangle', 310, 69, 0.22, 0.09, true],
  heal: ['sine', 330, 660, 0.19, 0.08],
  mark: ['sine', 480, 930, 0.12, 0.07],
  turn: ['triangle', 260, 390, 0.11, 0.055],
  win: ['triangle', 392, 784, 0.34, 0.10],
  loss: ['sine', 220, 65, 0.38, 0.10],
};

let context;
let noise;
let output;

export function unlock() {
  try {
    if (!context) {
      context = new AudioContext();
      output = context.createDynamicsCompressor();
      const volume = context.createGain();
      volume.gain.value = 0.1;
      output.connect(volume).connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate / 4, context.sampleRate);
      const samples = noise.getChannelData(0);
      let value = 0;
      for (let i = 0; i < samples.length; i += 1) {
        value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
        samples[i] = value / 2147483648 - 1;
      }
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch {
    // Audio may be unavailable in an embedded browser.
  }
}

export function play(cue) {
  if (context?.state !== 'running' || !output || !Object.hasOwn(cues, cue)) return;
  const [type, from, to, duration, peak, noisy] = cues[cue];
  const start = context.currentTime;
  const tone = context.createOscillator();
  tone.type = type;
  tone.frequency.setValueAtTime(from, start);
  tone.frequency.exponentialRampToValueAtTime(to, start + duration);
  const level = context.createGain();
  level.gain.setValueAtTime(0.001, start);
  level.gain.linearRampToValueAtTime(peak * 7, start + 0.012);
  level.gain.exponentialRampToValueAtTime(0.001, start + duration);
  tone.connect(level).connect(output);
  tone.start(start);
  tone.stop(start + duration);
  if (noisy) {
    const burst = context.createBufferSource();
    burst.buffer = noise;
    const texture = context.createGain();
    texture.gain.value = 0.25;
    burst.connect(texture).connect(level);
    burst.start(start);
    burst.stop(start + Math.min(duration, noise.duration));
  }
}
