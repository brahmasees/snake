let ctx: AudioContext | undefined;
let muted = false;

export const toggleMute = () => (muted = !muted);

function tone(from: number, to: number, ms: number, type: OscillatorType) {
  if (muted) return;
  ctx ??= new AudioContext();
  const t = ctx.currentTime;
  const end = t + ms / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, end);
  gain.gain.setValueAtTime(0.15, t);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(end);
}

export const playEat = () => tone(520, 880, 90, 'sine');
export const playDie = () => tone(300, 80, 350, 'triangle');
