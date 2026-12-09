import { DELTAS } from '../core/game';
import type { GameState, Vec } from '../core/types';
import { theme } from './theme';

const STAGE = 800; // logical stage size; everything is laid out in these units
const BOARD = { x: 60, y: 120, w: 680, h: 600 }; // the area the grid is fitted into
const LIGHT = 3.5; // dark mode: how far the head lights up, in cells
const INSET = 1 / 16; // the body is 7/8 of a cell wide, inset this much on each side
const HINT = 'ARROWS / WASD MOVE · ESC PAUSE · M MUTE';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ease-out-back: overshoots slightly then settles, gives food a springy pop
const popIn = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

// shift p by whole boards so it sits next to ref, keeping movement continuous across wrap edges
function near(p: Vec, ref: Vec, w: number, h: number): Vec {
  return { x: p.x + w * Math.round((ref.x - p.x) / w), y: p.y + h * Math.round((ref.y - p.y) / h) };
}

// more than one cell apart: the two sides of a portal jump
const apart = (a: Vec, b: Vec) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 1.001;

// mid-tick shape: the head glides out of the neck cell and the tail glides into the next cell,
// while the body cells stay on the grid, so corners stay crisp in every frame
function segments(prev: GameState, curr: GameState, alpha: number): Vec[] {
  const { width: w, height: h, wrap } = curr.settings;
  // only wrap mode has edges to stitch; elsewhere a long jump is a portal and must stay put
  const stitch = (p: Vec, ref: Vec) => (wrap ? near(p, ref, w, h) : p);
  let points = curr.snake;
  if (prev.snake !== curr.snake) {
    const n = prev.snake.length;
    const head = stitch(curr.snake[0], prev.snake[0]);
    const tail = stitch(prev.snake[n - 2], prev.snake[n - 1]);
    const grew = curr.snake.length > n;
    // after a portal jump the head glides out of the exit instead of streaking across the board
    const d = DELTAS[curr.dir];
    const from = apart(head, prev.snake[0]) ? { x: head.x - d.x, y: head.y - d.y } : prev.snake[0];
    points = [
      { x: lerp(from.x, head.x, alpha), y: lerp(from.y, head.y, alpha) },
      ...prev.snake.slice(0, -1),
      grew || apart(tail, prev.snake[n - 1])
        ? prev.snake[n - 1]
        : {
            x: lerp(prev.snake[n - 1].x, tail.x, alpha),
            y: lerp(prev.snake[n - 1].y, tail.y, alpha),
          },
    ];
  }
  // keep neighbours adjacent across wrap edges, so the body never stretches over the whole board
  const path = [points[0]];
  for (const p of points.slice(1)) path.push(stitch(p, path[path.length - 1]));
  return path;
}

// unit vector from the head toward the nearest food, so the pupils follow it
function lookAt(head: Vec, food: Vec[]): Vec | undefined {
  let best: Vec | undefined;
  let bestLen = Infinity;
  for (const f of food) {
    const v = { x: f.x - head.x, y: f.y - head.y };
    const len = Math.hypot(v.x, v.y);
    if (len > 0.01 && len < bestLen) [best, bestLen] = [{ x: v.x / len, y: v.y / len }, len];
  }
  return best;
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const stage = canvas.parentElement!;

  // scale the whole stage to the window; the canvas buffer matches the real pixels so it stays sharp
  function fit() {
    const k = Math.min(innerWidth / STAGE, innerHeight / STAGE);
    const px = Math.round(STAGE * k * devicePixelRatio);
    if (canvas.width !== px) {
      canvas.width = canvas.height = px;
      stage.style.setProperty('--k', String(k));
    }
    ctx.setTransform(px / STAGE, 0, 0, px / STAGE, 0, 0);
  }

  function text(s: string, x: number, y: number, size: number, align: CanvasTextAlign) {
    ctx.font = `${size}px "Press Start 2P"`;
    ctx.textAlign = align;
    ctx.fillStyle = theme.fg;
    ctx.fillText(s, x, y);
  }

  function drawGrid(w: number, h: number, cell: number) {
    const line = 2 / cell;
    ctx.fillStyle = theme.grid;
    for (let x = 1; x < w; x++) ctx.fillRect(x - line / 2, 0, line, h);
    for (let y = 1; y < h; y++) ctx.fillRect(0, y - line / 2, w, line);
  }

  function drawSnake(segs: Vec[], dir: Vec, look: Vec, ox: number, oy: number) {
    // one rectangle spanning each pair of neighbours, so the body is a single solid band,
    // broken only where it passes through a portal
    ctx.fillStyle = theme.fg;
    for (const [i, a] of segs.entries()) {
      const next = segs[i + 1];
      const b = next && !apart(a, next) ? next : a;
      ctx.fillRect(
        Math.min(a.x, b.x) + INSET + ox,
        Math.min(a.y, b.y) + INSET + oy,
        Math.abs(a.x - b.x) + 1 - 2 * INSET,
        Math.abs(a.y - b.y) + 1 - 2 * INSET,
      );
    }
    // pupils: black squares on the white head, nudged toward the food
    ctx.fillStyle = theme.bg;
    for (const side of [-1, 1]) {
      const ex = segs[0].x + 0.5 + ox + dir.x * 0.12 - dir.y * side * 0.2 + look.x * 0.06;
      const ey = segs[0].y + 0.5 + oy + dir.y * 0.12 + dir.x * side * 0.2 + look.y * 0.06;
      ctx.fillRect(ex - 0.08, ey - 0.08, 0.16, 0.16);
    }
  }

  return function draw(
    prev: GameState,
    curr: GameState,
    alpha: number,
    best: number,
    prompt: string | null,
  ) {
    const { width: w, height: h, wrap } = curr.settings;
    const cell = Math.min(BOARD.w / w, BOARD.h / h);
    const x0 = BOARD.x + (BOARD.w - w * cell) / 2;
    const y0 = BOARD.y + (BOARD.h - h * cell) / 2;
    fit();
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, STAGE, STAGE);

    text(String(curr.score), x0, y0 - 32, 48, 'left');
    text(`BEST ${best}`, x0 + w * cell, y0 - 32, 24, 'right');
    // active modes, shown only when on, on their own line above the score
    const { foodCount, walls, poison, portals, dark } = curr.settings;
    const tags = [
      wrap && 'WRAP: ON',
      foodCount > 1 && 'MULTI: ON',
      walls && 'WALLS: ON',
      poison && 'POISON: ON',
      portals && 'PORTALS: ON',
      dark && 'DARK: ON',
    ];
    text(tags.filter(Boolean).join(' \u00b7 '), STAGE / 2, y0 - 96, 12, 'center');
    text(HINT, STAGE / 2, y0 + h * cell + 52, 12, 'center');

    // a bright border is a wall; a dim one is an open edge the snake passes through
    ctx.strokeStyle = wrap ? theme.edge : theme.fg;
    ctx.lineWidth = 4;
    ctx.strokeRect(x0 - 2, y0 - 2, w * cell + 4, h * cell + 4);

    ctx.save();
    ctx.translate(x0, y0);
    ctx.scale(cell, cell); // grid units from here on
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    drawGrid(w, h, cell);
    ctx.fillStyle = theme.wall;
    for (const c of curr.walls) {
      const spawned = !prev.walls.some((p) => p.x === c.x && p.y === c.y);
      const s = (1 - 2 * INSET) * (spawned ? popIn(alpha) : 1);
      ctx.fillRect(c.x + 0.5 - s / 2, c.y + 0.5 - s / 2, s, s);
    }
    // portals: a matching pair of hollow white squares
    ctx.strokeStyle = theme.fg;
    ctx.lineWidth = 0.1;
    for (const p of curr.portals) {
      const spawned = !prev.portals.some((q) => q.x === p.x && q.y === p.y);
      const s = 0.75 * (spawned ? popIn(alpha) : 1) - 0.1;
      ctx.strokeRect(p.x + 0.5 - s / 2, p.y + 0.5 - s / 2, s, s);
    }
    // poison: a hollow apple, so it reads as "not food" at a glance
    ctx.strokeStyle = theme.food;
    ctx.lineWidth = 0.1;
    for (const p of curr.poison) {
      const spawned = !prev.poison.some((q) => q.x === p.x && q.y === p.y);
      const s = 0.5 * (spawned ? popIn(alpha) : 1) - 0.1;
      ctx.strokeRect(p.x + 0.5 - s / 2, p.y + 0.5 - s / 2, s, s);
    }
    const drawFood = () => {
      ctx.fillStyle = theme.food;
      for (const f of curr.food) {
        const spawned = !prev.food.some((p) => p.x === f.x && p.y === f.y);
        const s = 0.5 * (spawned ? popIn(alpha) : 1);
        ctx.fillRect(f.x + 0.5 - s / 2, f.y + 0.5 - s / 2, s, s);
      }
    };
    drawFood();
    const segs = segments(prev, curr, alpha);
    const dir = DELTAS[curr.dir];
    const look = lookAt(segs[0], curr.food) ?? dir;
    const offsets = wrap ? [-1, 0, 1] : [0];
    for (const ox of offsets) for (const oy of offsets) drawSnake(segs, dir, look, ox * w, oy * h);
    // dark mode: black out every cell beyond the light around the head; apples stay visible
    if (dark) {
      ctx.fillStyle = theme.bg;
      ctx.beginPath(); // one path, so neighbouring dark cells leave no seams
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let [dx, dy] = [Math.abs(x - segs[0].x) % w, Math.abs(y - segs[0].y) % h];
          if (wrap) [dx, dy] = [Math.min(dx, w - dx), Math.min(dy, h - dy)];
          if (Math.hypot(dx, dy) > LIGHT) ctx.rect(x, y, 1, 1);
        }
      ctx.fill();
      drawFood();
    }
    ctx.restore();

    // in the lower part of the board, clear of the snake's starting row
    if (prompt) text(prompt, STAGE / 2, y0 + h * cell * 0.75, 16, 'center');
  };
}
