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
  return spawnPortals(
    spawnPoison(
      spawnFood({
        settings,
        snake,
        dir: 'right',
        food: [],
        walls: [],
        poison: [],
        portals: [],
        score: 0,
        status: 'playing',
        rng: seed,
      }),
    ),
  );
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

  // portals: stepping onto one comes out of the other, still heading the same way
  const portal = state.portals.findIndex((p) => sameCell(p, head));
  if (portal >= 0) head = state.portals[1 - portal];

  if (state.walls.some((c) => sameCell(c, head))) return { ...state, dir, status: 'dead' };

  const ate = state.food.some((f) => sameCell(f, head));
  // the tail moves away this tick unless we grow, so its cell is safe to enter
  const body = ate ? state.snake : state.snake.slice(0, -1);
  if (body.some((s) => sameCell(s, head))) return { ...state, dir, status: 'dead' };

  const snake = [head, ...body];
  if (state.poison.some((p) => sameCell(p, head))) {
    // poison costs 3 segments and 3 points; a snake that short cannot pay, so it dies
    if (snake.length < 6) return { ...state, dir, status: 'dead' };
    const hurt = { ...state, dir, snake: snake.slice(0, -3), score: state.score - 3, poison: [] };
    return spawnPoison(hurt);
  }
  if (!ate) return { ...state, dir, snake };

  const grown = { ...state, dir, snake, score: state.score + 1 };
  const fed = spawnFood({
    ...(state.settings.walls ? spawnWall(grown) : grown),
    food: state.food.filter((f) => !sameCell(f, head)),
  });
  // the poison follows the new apple and the portals move somewhere new
  const next = spawnPortals(spawnPoison({ ...fed, poison: [] }));
  return snake.length + next.walls.length === width * height ? { ...next, status: 'won' } : next;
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
    state.snake.some((s) => sameCell(s, c)) ||
    food.some((f) => sameCell(f, c)) ||
    state.walls.some((w) => sameCell(w, c)) ||
    state.poison.some((p) => sameCell(p, c)) ||
    state.portals.some((p) => sameCell(p, c));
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

// open cells (everything but walls) all reachable from one another, so no apple can be walled off
function connected(width: number, height: number, walls: Vec[]): boolean {
  const blocked = new Set(walls.map((c) => c.y * width + c.x));
  const start = [...Array(width * height).keys()].find((k) => !blocked.has(k));
  if (start === undefined) return true;
  const seen = new Set([start]);
  for (const k of seen) {
    const [x, y] = [k % width, Math.floor(k / width)];
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      const n = ny * width + nx;
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && !blocked.has(n)) seen.add(n);
    }
  }
  return seen.size + blocked.size === width * height;
}

// walls mode: one new wall per apple, up to 1/8 of the board, never within 2 cells of the head
function spawnWall(state: GameState): GameState {
  const { width, height } = state.settings;
  if (state.walls.length >= Math.floor((width * height) / 8)) return state;
  const head = state.snake[0];
  const free: Vec[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const c = { x, y };
      const nearHead = Math.abs(x - head.x) + Math.abs(y - head.y) <= 2;
      const taken = [...state.snake, ...state.food, ...state.walls, ...state.poison].some((t) =>
        sameCell(t, c),
      );
      if (!nearHead && !taken) free.push(c);
    }
  let { rng } = state;
  while (free.length > 0) {
    const r = random(rng);
    rng = r.rng;
    const [wall] = free.splice(Math.floor(r.value * free.length), 1);
    const walls = [...state.walls, wall];
    if (connected(width, height, walls)) return { ...state, walls, rng };
  }
  return { ...state, rng };
}

// poison mode: one poison apple right next to the first apple, so eating safely takes care
function spawnPoison(state: GameState): GameState {
  const { width, height, wrap, poison } = state.settings;
  if (!poison || state.food.length === 0) return state;
  const free = (c: Vec) =>
    c.x >= 0 &&
    c.y >= 0 &&
    c.x < width &&
    c.y < height &&
    ![...state.snake, ...state.food, ...state.walls].some((t) => sameCell(t, c));
  const f = state.food[0];
  const around = Object.values(DELTAS).map((d) => {
    const c = { x: f.x + d.x, y: f.y + d.y };
    return wrap ? { x: (c.x + width) % width, y: (c.y + height) % height } : c;
  });
  let spots = around.filter(free);
  if (spots.length === 0) {
    spots = [];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) if (free({ x, y })) spots.push({ x, y });
  }
  if (spots.length === 0) return state;
  const r = random(state.rng);
  return { ...state, poison: [spots[Math.floor(r.value * spots.length)]], rng: r.rng };
}

// portals mode: a linked pair on free cells, away from the head and at least 4 cells apart
function spawnPortals(state: GameState): GameState {
  const { width, height, wrap, portals } = state.settings;
  if (!portals) return state;
  const gap = (a: Vec, b: Vec) => {
    const [dx, dy] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
    return wrap ? Math.min(dx, width - dx) + Math.min(dy, height - dy) : dx + dy;
  };
  const taken = [...state.snake, ...state.food, ...state.walls, ...state.poison];
  const free: Vec[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const c = { x, y };
      if (gap(c, state.snake[0]) > 2 && !taken.some((t) => sameCell(t, c))) free.push(c);
    }
  let { rng } = state;
  const pick = (cells: Vec[]) => {
    const r = random(rng);
    rng = r.rng;
    return cells[Math.floor(r.value * cells.length)];
  };
  if (free.length === 0) return { ...state, portals: [] };
  const a = pick(free);
  const far = free.filter((c) => gap(a, c) >= 4);
  return { ...state, portals: far.length > 0 ? [a, pick(far)] : [], rng };
}
