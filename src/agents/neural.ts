import * as ort from 'onnxruntime-web/wasm';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type { Direction, GameState } from '../core/types';

const CLOCKWISE: Direction[] = ['up', 'right', 'down', 'left'];

ort.env.wasm.wasmPaths = { mjs, wasm };
ort.env.wasm.numThreads = 1; // threads need cross-origin isolation, and the model is tiny

// must match SnakeEnv._obs in agent/snake_env.py
export function encode(state: GameState): Float32Array {
  const { width: w, height: h } = state.settings;
  const n = state.snake.length;
  const obs = new Float32Array(3 * h * w);
  state.snake.forEach((c, i) => {
    if (i > 0) obs[h * w + c.y * w + c.x] = (n - i) / n;
  });
  obs[state.snake[0].y * w + state.snake[0].x] = 1;
  for (const f of state.food) obs[2 * h * w + f.y * w + f.x] = 1;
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
    const { width: w, height: h } = state.settings;
    const input = new ort.Tensor('float32', encode(state), [1, 3, h, w]);
    const logits = [...((await session.run({ obs: input })).logits.data as Float32Array)];
    // sample from the softmax like training does; always taking the top move loops forever
    const weights = logits.map((l) => Math.exp(l - Math.max(...logits)));
    let r = rand() * weights.reduce((a, b) => a + b);
    let action = 0; // 0 left, 1 straight, 2 right
    while (action < 2 && (r -= weights[action]) > 0) action++;
    return CLOCKWISE[(CLOCKWISE.indexOf(state.dir) + action + 3) % 4]; // (action - 1) mod 4
  };
}
