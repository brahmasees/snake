import { DELTAS, OPPOSITE, step } from '../core/game';
import type { Direction, GameState, Vec } from '../core/types';

const DIRS = Object.keys(DELTAS) as Direction[];
const key = (c: Vec, width: number) => c.y * width + c.x;

function neighbor(c: Vec, d: Direction, state: GameState): Vec | null {
  const { width, height, wrap } = state.settings;
  let n: Vec | null = { x: c.x + DELTAS[d].x, y: c.y + DELTAS[d].y };
  if (wrap) n = { x: (n.x + width) % width, y: (n.y + height) % height };
  else if (n.x < 0 || n.y < 0 || n.x >= width || n.y >= height) return null;
  // stepping onto a portal lands on its partner, exactly like step() in the engine
  const i = state.portals.findIndex((p) => p.x === n!.x && p.y === n!.y);
  return i >= 0 ? state.portals[1 - i] : n;
}

// time-aware BFS: body segment i frees its cell after (length - i) steps; Map order is BFS order
function explore(state: GameState): Map<number, [number, Direction]> {
  const w = state.settings.width;
  const freeAt = new Map(state.snake.map((c, i) => [key(c, w), state.snake.length - i]));
  // walls never free up, and poison is avoided like a wall
  for (const c of [...state.walls, ...state.poison]) freeAt.set(key(c, w), Infinity);
  const parents = new Map<number, [number, Direction]>();
  const time = new Map([[key(state.snake[0], w), 0]]);
  const queue = [state.snake[0]];
  for (const c of queue)
    for (const d of DIRS) {
      // the engine ignores a U-turn; the neck usually blocks it, but not right after a portal jump
      if (c === state.snake[0] && d === OPPOSITE[state.dir]) continue;
      const n = neighbor(c, d, state);
      if (!n || time.has(key(n, w))) continue;
      const t = time.get(key(c, w))! + 1;
      if ((freeAt.get(key(n, w)) ?? 0) > t) continue;
      time.set(key(n, w), t);
      parents.set(key(n, w), [key(c, w), d]);
      queue.push(n);
    }
  return parents;
}

function pathTo(state: GameState, goals: Vec[]): Direction[] | null {
  const w = state.settings.width;
  const parents = explore(state);
  const goalKeys = new Set(goals.map((g) => key(g, w)));
  const target = [...parents.keys()].find((k) => goalKeys.has(k));
  if (target === undefined) return null;
  const path: Direction[] = [];
  for (let k = target; k !== key(state.snake[0], w);) {
    const [parent, d] = parents.get(k)!;
    path.unshift(d);
    k = parent;
  }
  return path;
}

// a snake that can reach its tail can always follow its own body, so it is not trapped
const canReachTail = (s: GameState) =>
  s.status === 'won' ||
  (s.status === 'playing' && pathTo(s, [s.snake[s.snake.length - 1]]) !== null);

function choose(state: GameState, hungry: boolean): Direction {
  const toFood = pathTo(state, state.food);
  if (toFood) {
    let sim = state;
    for (const d of toFood) sim = step(sim, d);
    // when hungry, take the risk so a safe-but-endless loop cannot run forever
    if (hungry || canReachTail(sim)) return toFood[0];
  }
  // no safe route to food: chase the tail the long way round so the body shifts and frees the food, else keep the most room
  let best: Direction = state.dir;
  let bestScore = -Infinity;
  for (const d of DIRS) {
    if (d === OPPOSITE[state.dir]) continue;
    const next = step(state, d);
    if (next.status === 'dead' || next.score < state.score) continue; // score drops on poison
    const toTail =
      next.status === 'playing' ? pathTo(next, [next.snake[next.snake.length - 1]]) : null;
    const score = toTail ? 10000 + toTail.length : explore(next).size;
    if (score > bestScore) [best, bestScore] = [d, score];
  }
  return best;
}

export function createGreedy() {
  let lastScore = 0;
  let sinceEat = 0;
  return (state: GameState): Direction => {
    sinceEat = state.score === lastScore ? sinceEat + 1 : 0;
    lastScore = state.score;
    const { width, height } = state.settings;
    return choose(state, sinceEat > 2 * width * height);
  };
}
