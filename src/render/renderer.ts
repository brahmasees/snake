import { DELTAS } from '../core/game';
import type { GameState, Vec } from '../core/types';
import { theme } from './theme';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ease-out-back: overshoots slightly then settles, gives food a springy pop
const popIn = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

// shift p by whole boards so it sits next to ref, keeping the path continuous across wrap edges
function near(p: Vec, ref: Vec, w: number, h: number): Vec {
  return { x: p.x + w * Math.round((ref.x - p.x) / w), y: p.y + h * Math.round((ref.y - p.y) / h) };
}

function snakePath(prev: GameState, curr: GameState, alpha: number): Vec[] {
  const { width: w, height: h } = curr.settings;
  let points = curr.snake;
  if (prev.snake !== curr.snake) {
    const grew = curr.snake.length > prev.snake.length;
    const n = prev.snake.length;
    const head = near(curr.snake[0], prev.snake[0], w, h);
    const tail = near(prev.snake[n - 2], prev.snake[n - 1], w, h);
    points = [
      { x: lerp(prev.snake[0].x, head.x, alpha), y: lerp(prev.snake[0].y, head.y, alpha) },
      ...prev.snake.slice(0, -1),
      grew
        ? prev.snake[n - 1]
        : {
            x: lerp(prev.snake[n - 1].x, tail.x, alpha),
            y: lerp(prev.snake[n - 1].y, tail.y, alpha),
          },
    ];
  }
  const path = [points[0]];
  for (const p of points.slice(1)) path.push(near(p, path[path.length - 1], w, h));
  return path;
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;

  function fit(w: number, h: number) {
    const cell = Math.floor(Math.min((innerWidth - 48) / w, (innerHeight - 120) / h));
    const dpr = devicePixelRatio;
    if (canvas.width !== w * cell * dpr || canvas.height !== h * cell * dpr) {
      canvas.width = w * cell * dpr;
      canvas.height = h * cell * dpr;
      canvas.style.width = `${w * cell}px`;
      canvas.style.height = `${h * cell}px`;
    }
    ctx.setTransform(cell * dpr, 0, 0, cell * dpr, 0, 0); // draw in grid units from here on
  }

  function drawBoard(w: number, h: number) {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        ctx.fillStyle = (x + y) % 2 ? theme.boardDark : theme.boardLight;
        ctx.fillRect(x, y, 1, 1);
      }
  }

  function drawFood(f: Vec, scale: number) {
    ctx.save();
    ctx.translate(f.x + 0.5, f.y + 0.5);
    ctx.scale(scale, scale);
    ctx.fillStyle = theme.food;
    ctx.beginPath();
    ctx.arc(0, 0.05, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.shine;
    ctx.beginPath();
    ctx.arc(-0.12, -0.06, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.leaf;
    ctx.beginPath();
    ctx.ellipse(0.12, -0.3, 0.12, 0.06, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSnake(path: Vec[], dir: Vec, bulge: number, ox: number, oy: number) {
    ctx.lineCap = 'round';
    for (let i = path.length - 2; i >= 0; i--) {
      const t = i / Math.max(path.length - 2, 1);
      const [r, g, b] = theme.snakeHead.map((c, k) => Math.round(lerp(c, theme.snakeTail[k], t)));
      ctx.strokeStyle = `rgb(${r} ${g} ${b})`;
      ctx.lineWidth = lerp(0.78, 0.5, t) + (i === 0 ? bulge : 0);
      ctx.beginPath();
      ctx.moveTo(path[i].x + 0.5 + ox, path[i].y + 0.5 + oy);
      ctx.lineTo(path[i + 1].x + 0.5 + ox, path[i + 1].y + 0.5 + oy);
      ctx.stroke();
    }
    const hx = path[0].x + 0.5 + ox;
    const hy = path[0].y + 0.5 + oy;
    for (const side of [-1, 1]) {
      const ex = hx + dir.x * 0.12 - dir.y * side * 0.18;
      const ey = hy + dir.y * 0.12 + dir.x * side * 0.18;
      ctx.fillStyle = theme.eye;
      ctx.beginPath();
      ctx.arc(ex, ey, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.pupil;
      ctx.beginPath();
      ctx.arc(ex + dir.x * 0.05, ey + dir.y * 0.05, 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return function draw(prev: GameState, curr: GameState, alpha: number) {
    const { width: w, height: h, wrap } = curr.settings;
    fit(w, h);
    drawBoard(w, h);
    const pulse = 1 + 0.04 * Math.sin(performance.now() / 250);
    for (const f of curr.food) {
      const spawned = !prev.food.some((p) => p.x === f.x && p.y === f.y);
      drawFood(f, spawned ? popIn(alpha) : pulse);
    }
    const path = snakePath(prev, curr, alpha);
    const dir = DELTAS[curr.dir];
    const bulge = curr.score > prev.score ? 0.15 * Math.sin(alpha * Math.PI) : 0;
    const offsets = wrap ? [-1, 0, 1] : [0];
    for (const ox of offsets) for (const oy of offsets) drawSnake(path, dir, bulge, ox * w, oy * h);
  };
}
