// fixed-timestep logic with per-frame rendering; alpha is progress through the current tick
export function startLoop(
  tickMs: () => number,
  update: () => void,
  render: (alpha: number) => void,
) {
  let last = performance.now();
  let acc = 0;
  function frame(now: number) {
    acc += Math.min(now - last, 250); // avoid a burst of ticks after the tab was hidden
    last = now;
    while (acc >= tickMs()) {
      acc -= tickMs();
      update();
    }
    render(acc / tickMs());
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
