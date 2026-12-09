import '@fontsource/press-start-2p/latin-400.css';
import { createGreedy } from './agents/greedy';
import { createNeural } from './agents/neural';
import { playEat, playHurt, playLose, playWin, toggleMute, warmUp } from './audio';
import { createGame, step, tickMs } from './core/game';
import { settingsFor } from './core/modes';
import type { Direction, GameState } from './core/types';
import { enqueue, keyToDirection } from './input/keyboard';
import { startLoop } from './loop';
import { createRenderer } from './render/renderer';
import { next, type Action, type Screen } from './screens';
import * as ui from './ui';

const draw = createRenderer(ui.canvas);
const NAV: Record<string, number> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  KeyA: -1,
  KeyW: -1,
  ArrowRight: 1,
  ArrowDown: 1,
  KeyD: 1,
  KeyS: 1,
};

let screen: Screen = 'title';
let player: ui.Player = 'you';
let modes = ui.readModes();
let best = ui.loadBest(modes);
let bestAtStart = best;
let state = createGame(settingsFor(modes), 0);
let prev = state;
let queue: Direction[] = [];
let started = false;
let ai = false;
let agent: (s: GameState) => Direction | Promise<Direction> = createGreedy();
let aiMove: Direction | undefined;

const neural = createNeural();
neural.catch((e) => console.error('Neural model failed to load', e));

// work out the next AI move between ticks; the neural net is async, so the answer lands before the next tick
function think() {
  const s = state;
  aiMove = undefined;
  Promise.resolve(agent(s)).then((dir) => {
    if (state === s) aiMove = dir;
  });
}

function restart() {
  modes = ui.readModes();
  ai = player !== 'you';
  agent = player === 'neural' ? (s) => neural.then((play) => play(s)) : createGreedy();
  best = bestAtStart = ui.loadBest(modes);
  state = prev = createGame(settingsFor(modes), Date.now() | 0);
  queue = [];
  started = ai;
  if (ai) think();
}

function go(action: Action) {
  const to = next(screen, action);
  if (to === screen) return;
  if (action === 'start' || action === 'again') restart();
  ui.setScreen((screen = to));
}

ui.onButton((b) => {
  if (b.dataset.player) player = b.dataset.player as ui.Player;
  if (b.dataset.player) go('start');
  else if (b.dataset.action) go(b.dataset.action as Action);
});

addEventListener('pointerdown', warmUp, { once: true });
addEventListener('keydown', warmUp, { once: true });
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'Escape') go('esc');
  else if (screen === 'play') {
    const dir = keyToDirection(e.code);
    if (!dir) return;
    e.preventDefault();
    if (ai || state.status !== 'playing') return;
    queue = enqueue(queue, state.dir, dir);
    started = true;
  } else if (NAV[e.code]) {
    e.preventDefault();
    ui.moveFocus(NAV[e.code]);
  }
});

function update() {
  prev = state;
  const [next = state.dir, ...rest] = queue;
  queue = rest;
  state = step(state, ai ? (aiMove ?? state.dir) : next);
  if (ai) think();

  // AI runs never count toward the player's best score
  if (state.score < prev.score) playHurt(); // ate poison
  if (state.score > prev.score) {
    playEat();
    if (!ai && state.score > best) ui.saveBest(modes, (best = state.score));
  }
  if (state.status !== 'playing') {
    const newBest = !ai && state.score > bestAtStart;
    if (state.status === 'won' || newBest) playWin();
    else playLose();
    if (state.status === 'dead') ui.shake();
    ui.showResult(state.status === 'won' ? 'YOU WIN' : 'GAME OVER', newBest);
    go('over');
  }
}

ui.setScreen(screen);
// wait for the arcade font, or the first frames draw in a fallback font
void document.fonts.load('48px "Press Start 2P"').then(() =>
  startLoop(
    () => tickMs(state),
    update,
    (alpha) =>
      draw(prev, state, alpha, best, screen === 'play' && !started ? 'PRESS AN ARROW KEY' : null),
    () => screen === 'play' && started && state.status === 'playing',
  ),
);
