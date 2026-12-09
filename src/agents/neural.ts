import * as ort from 'onnxruntime-web/wasm';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { step } from '../core/game';
import type { Direction, GameState, ModeSettings } from '../core/types';

const CLOCKWISE: Direction[] = ['up', 'right', 'down', 'left'];
// action 0 left, 1 straight, 2 right; (action - 1) mod 4 steps around the compass
const turn = (dir: Direction, action: number) =>
  CLOCKWISE[(CLOCKWISE.indexOf(dir) + action + 3) % 4];
// big enough to see the whole board from any cell
const viewSize = ({ width, height }: ModeSettings) => 2 * Math.max(width, height) - 1;

ort.env.wasm.wasmPaths = { mjs, wasm };
ort.env.wasm.numThreads = 1; // threads need cross-origin isolation, and the model is tiny

// must match SnakeEnv._obs in agent/snake_env.py: centred on the head, turned so the snake faces up
export function encode(state: GameState): Float32Array {
  const { width: w, height: h, wrap } = state.settings;
  const size = viewSize(state.settings);
  const n = state.snake.length;
  const body = new Map(state.snake.slice(1).map((c, i) => [c.y * w + c.x, (n - i - 1) / n]));
  const food = new Set(state.food.map((c) => c.y * w + c.x));
  const turns = CLOCKWISE.indexOf(state.dir);
  const half = (size - 1) / 2;
  // channels: body (fades toward the tail), food, wall
  const obs = new Float32Array(3 * size * size);
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      let [dx, dy] = [col - half, row - half];
      for (let k = 0; k < turns; k++) [dx, dy] = [-dy, dx];
      let [x, y] = [state.snake[0].x + dx, state.snake[0].y + dy];
      if (wrap) [x, y] = [(x + w) % w, (y + h) % h];
      const i = row * size + col;
      if (x < 0 || y < 0 || x >= w || y >= h) obs[2 * size * size + i] = 1;
      else {
        obs[i] = body.get(y * w + x) ?? 0;
        obs[size * size + i] = food.has(y * w + x) ? 1 : 0;
      }
    }
  return obs;
}

// model is a URL in the app, or the file's bytes in Node (the benchmark)
export async function createNeural(
  model: string | Uint8Array = '/models/snake.onnx',
  rand = Math.random,
) {
  const session = await (typeof model === 'string'
    ? ort.InferenceSession.create(model)
    : ort.InferenceSession.create(model));
  return async (state: GameState): Promise<Direction> => {
    const size = viewSize(state.settings);
    const input = new ort.Tensor('float32', encode(state), [1, 3, size, size]);
    const logits = [...((await session.run({ obs: input })).logits.data as Float32Array)];
    // sample from the softmax like training does; always taking the top move loops forever
    // never pick a move that dies at once, like MaskablePPO in training, unless every move does
    const safe = logits.map((_, a) => step(state, turn(state.dir, a)).status !== 'dead');
    const weights = logits.map((l, a) =>
      safe[a] || !safe.includes(true) ? Math.exp(l - Math.max(...logits)) : 0,
    );
    let r = rand() * weights.reduce((a, b) => a + b);
    let action = 0;
    while (action < 2 && (r -= weights[action]) > 0) action++;
    return turn(state.dir, action);
  };
}
