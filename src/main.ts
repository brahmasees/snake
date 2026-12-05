import { createGame, step, tickMs } from './core/game';
import { settingsFor } from './core/modes';
import type { Direction } from './core/types';
import { enqueue, keyToDirection } from './input/keyboard';
import { startLoop } from './loop';
import { createRenderer } from './render/renderer';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const scoreEl = document.querySelector('#score')!;
const overlay = document.querySelector<HTMLElement>('#overlay')!;
const draw = createRenderer(canvas);
const settings = settingsFor({ wrap: false, multiFood: false, speed: false });

let state = createGame(settings, Date.now() | 0);
let prev = state;
let queue: Direction[] = [];
let started = false;

function restart() {
  state = prev = createGame(settings, Date.now() | 0);
  queue = [];
  started = false;
  scoreEl.textContent = '0';
  overlay.textContent = 'Press an arrow key to start';
  overlay.hidden = false;
}

addEventListener('keydown', (e) => {
  const dir = keyToDirection(e.key);
  if (dir && state.status === 'playing') {
    e.preventDefault();
    queue = enqueue(queue, state.dir, dir);
    started = true;
    overlay.hidden = true;
  } else if ((e.key === ' ' || e.key === 'Enter') && state.status !== 'playing') {
    restart();
  }
});

function update() {
  prev = state;
  if (!started || state.status !== 'playing') return;
  const [dir = state.dir, ...rest] = queue;
  queue = rest;
  state = step(state, dir);
  scoreEl.textContent = String(state.score);
  if (state.status !== 'playing') {
    overlay.textContent = `${state.status === 'won' ? 'You win!' : 'Game over'}\nScore ${state.score}\n\nPress Space to play again`;
    overlay.hidden = false;
  }
}

startLoop(
  () => tickMs(state),
  update,
  (alpha) => draw(prev, state, alpha),
);
