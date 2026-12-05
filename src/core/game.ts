import { random } from './rng';
import type { Direction, GameState, ModeSettings, Vec } from './types';

export const DELTAS: Record<Direction, Vec> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const OPPOSITE: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const sameCell = (a: Vec, b: Vec) => a.x === b.x && a.y === b.y;

export function createGame(settings: ModeSettings, seed: number): GameState {
  const cx = Math.floor(settings.width / 2);
  const cy = Math.floor(settings.height / 2);
  const snake = [0, 1, 2].map((i) => ({ x: cx - i, y: cy }));
  return spawnFood({
    settings,
    snake,
    dir: 'right',
    food: [],
    score: 0,
    status: 'playing',
    rng: seed,
  });
}

export function step(state: GameState, input: Direction): GameState {
  if (state.status !== 'playing') return state;

  const { width, height, wrap } = state.settings;
  const dir = input === OPPOSITE[state.dir] ? state.dir : input; // a 180 degree turn would bite the neck
  const d = DELTAS[dir];
  let head = { x: state.snake[0].x + d.x, y: state.snake[0].y + d.y };

  if (wrap) {
    head = { x: (head.x + width) % width, y: (head.y + height) % height };
  } else if (head.x < 0 || head.y < 0 || head.x >= width || head.y >= height) {
    return { ...state, dir, status: 'dead' };
  }

  const ate = state.food.some((f) => sameCell(f, head));
  // the tail moves away this tick unless we grow, so its cell is safe to enter
  const body = ate ? state.snake : state.snake.slice(0, -1);
  if (body.some((s) => sameCell(s, head))) return { ...state, dir, status: 'dead' };

  const snake = [head, ...body];
  if (!ate) return { ...state, dir, snake };

  const next = spawnFood({
    ...state,
    dir,
    snake,
    food: state.food.filter((f) => !sameCell(f, head)),
    score: state.score + 1,
  });
  return snake.length === width * height ? { ...next, status: 'won' } : next;
}

// speed mode: 2 ms faster per apple, floored at 95 ms because faster was unplayable in testing
export function tickMs(state: GameState): number {
  return state.settings.speedRamp ? Math.max(95, 170 - state.score * 2) : 170;
}

// shortcut: scans every cell per spawn, fine for small boards, keep a free-cell set if boards grow large
function spawnFood(state: GameState): GameState {
  let { rng } = state;
  const food = [...state.food];
  const taken = (c: Vec) =>
    state.snake.some((s) => sameCell(s, c)) || food.some((f) => sameCell(f, c));
  while (food.length < state.settings.foodCount) {
    const empty: Vec[] = [];
    for (let y = 0; y < state.settings.height; y++)
      for (let x = 0; x < state.settings.width; x++) if (!taken({ x, y })) empty.push({ x, y });
    if (empty.length === 0) break;
    const r = random(rng);
    rng = r.rng;
    food.push(empty[Math.floor(r.value * empty.length)]);
  }
  return { ...state, food, rng };
}
