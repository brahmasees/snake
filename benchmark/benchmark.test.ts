import { existsSync, readFileSync } from 'node:fs';
import * as ort from 'onnxruntime-web/wasm';
import { it } from 'vitest';
import { createGreedy } from '../src/agents/greedy';
import { createNeural } from '../src/agents/neural';
import { createGame, step } from '../src/core/game';
import { settingsFor, type ModeToggles } from '../src/core/modes';
import { random } from '../src/core/rng';
import type { Direction, GameState } from '../src/core/types';

// usage: npm run bench, or GAMES=20 MODELS=a.onnx,b.onnx npm run bench
const GAMES = Number(process.env.GAMES ?? 100);
const MODELS = (process.env.MODELS ?? 'public/models/snake.onnx').split(',');
const STUCK = 1000; // steps without food before a game counts as an endless loop

// Speed mode only changes tick timing, so it plays exactly like Classic
const MODES: Record<string, ModeToggles> = {
  Classic: { wrap: false, multiFood: false, speed: false },
  Wrap: { wrap: true, multiFood: false, speed: false },
  'Multi-food': { wrap: false, multiFood: true, speed: false },
  Walls: { wrap: false, multiFood: false, speed: false, walls: true },
  Poison: { wrap: false, multiFood: false, speed: false, poison: true },
  Portals: { wrap: false, multiFood: false, speed: false, portals: true },
};

type Agent = (s: GameState) => Direction | Promise<Direction>;
// vitest hides console.log from passing tests, stdout still shows
const print = (...cols: unknown[]) => process.stdout.write(cols.join('\t') + '\n');

// reseeded every game so the neural agent's sampled moves are reproducible
let rng = 0;
function rand() {
  const r = random(rng);
  rng = r.rng;
  return r.value;
}

async function run(name: string, newAgent: (seed: number) => Agent) {
  for (const [mode, toggles] of Object.entries(MODES)) {
    const scores: number[] = [];
    let won = 0;
    let stuck = 0;
    for (let seed = 0; seed < GAMES; seed++) {
      const agent = newAgent(seed);
      let s = createGame(settingsFor(toggles), seed);
      for (let since = 0; s.status === 'playing' && since < STUCK;) {
        const score = s.score;
        s = step(s, await agent(s));
        since = s.score > score ? 0 : since + 1;
      }
      if (s.status === 'won') won++;
      if (s.status === 'playing') stuck++;
      scores.push(s.score);
    }
    scores.sort((a, b) => a - b);
    const mean = scores.reduce((a, b) => a + b) / GAMES;
    const median = scores[Math.floor(GAMES / 2)];
    print(name, mode, mean.toFixed(1), median, scores[0], scores[GAMES - 1], won, stuck);
  }
}

it(
  'benchmark',
  async () => {
    print(`${GAMES} seeded games per row, best possible score 252`);
    print('agent', 'mode', 'mean', 'median', 'min', 'max', 'won', 'stuck');
    await run('greedy', () => createGreedy());
    ort.env.wasm.wasmPaths = `${process.cwd()}/node_modules/onnxruntime-web/dist/`;
    for (const file of MODELS.filter(existsSync)) {
      const play = await createNeural(readFileSync(file), rand);
      await run(file, (seed) => ((rng = seed), play));
    }
  },
  24 * 3600_000,
);
