let ctx: AudioContext | undefined;
let muted = false;

export const toggleMute = () => (muted = !muted);

// create and resume the context on the first input, so the first sound is not late
export function warmUp() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// one short blip whose volume decays to silence, so it ends without a click
function beep(freq: number, secs: number, delay = 0, wave: OscillatorType = 'square') {
  if (muted) return;
  const audio = warmUp();
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = wave;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + secs);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + secs);
}

function jingle(notes: number[], lengths: number[], delay = 0) {
  for (const [i, freq] of notes.entries()) {
    beep(freq, lengths[i], delay);
    delay += lengths[i];
  }
}

export const playMove = () => beep(440, 0.025, 0, 'triangle');
export const playPress = () => beep(880, 0.06);
export const playEat = () => beep(440, 0.06);
export const playHurt = () => beep(110, 0.3);
export const playWin = () => jingle([523, 659, 784, 1047], [0.1, 0.1, 0.1, 0.45], 0.3);
export const playLose = () => jingle([392, 330, 262, 196], [0.18, 0.18, 0.18, 0.6]);
