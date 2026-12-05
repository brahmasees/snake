import '@fontsource-variable/fredoka';
import { playDie, playEat, toggleMute } from './audio';
import { createGame, step, tickMs } from './core/game';
import { settingsFor } from './core/modes';
import type { Direction, GameState } from './core/types';
import { enqueue, keyToDirection } from './input/keyboard';
import { startLoop } from './loop';
import { createRenderer } from './render/renderer';
import * as ui from './ui';

const START = 'Press an arrow key to start';
const draw = createRenderer(ui.canvas);

let modes = ui.readModes();
let best = 0;
let bestAtStart = 0;
let state: GameState;
let prev: GameState;
let queue: Direction[] = [];
let started = false;
let paused = false;

function restart() {
  modes = ui.readModes();
  best = bestAtStart = ui.loadBest(modes);
  state = prev = createGame(settingsFor(modes), Date.now() | 0);
  queue = [];
  started = paused = false;
  ui.setScore(0, best);
  ui.setWrap(modes.wrap);
  ui.showMessage(START);
}

function togglePause() {
  paused = !paused;
  ui.showMessage(paused ? 'Paused' : null);
}

addEventListener('keydown', (e) => {
  const dir = keyToDirection(e.key);
  const over = state.status !== 'playing';
  if (e.key === 'm') toggleMute();
  else if (dir && !over && !paused) {
    e.preventDefault();
    queue = enqueue(queue, state.dir, dir);
    started = true;
    ui.showMessage(null);
  } else if (over && (e.key === ' ' || e.key === 'Enter')) restart();
  else if (started && !over && (e.key === ' ' || e.key === 'Escape')) {
    e.preventDefault();
    togglePause();
  }
});

function update() {
  prev = state;
  const [dir = state.dir, ...rest] = queue;
  queue = rest;
  state = step(state, dir);

  if (state.score > prev.score) {
    playEat();
    if (state.score > best) ui.saveBest(modes, (best = state.score));
    ui.setScore(state.score, best);
  }
  if (state.status !== 'playing') {
    const title = state.status === 'won' ? 'You win!' : 'Game over';
    const record = state.score > bestAtStart ? '\nNew best!' : '';
    if (state.status === 'dead') {
      playDie();
      ui.shake();
    }
    ui.showMessage(`${title}\nScore ${state.score}${record}\n\nPress Space to play again`);
  }
}

restart();
ui.onModesChange(restart);
startLoop(
  () => tickMs(state),
  update,
  (alpha) => draw(prev, state, alpha),
  () => started && !paused && state.status === 'playing',
);
