// fixed-timestep logic with per-frame rendering; alpha is progress through the current tick
export function startLoop(
  tickMs: () => number,
  update: () => void,
  render: (alpha: number) => void,
  running: () => boolean,
) {
  let last = performance.now();
  let acc = 0;
  function frame(now: number) {
    // time only accumulates while running, so pausing freezes the animation mid-glide
    if (running()) acc += Math.min(now - last, 250);
    last = now;
    while (running() && acc >= tickMs()) {
      acc -= tickMs();
      update();
    }
    render(Math.min(acc / tickMs(), 1));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
