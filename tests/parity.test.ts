import { expect, it } from 'vitest';
import { createGreedy } from '../src/agents/greedy';
import { encode } from '../src/agents/neural';
import { createGame, DELTAS, step } from '../src/core/game';
import { settingsFor, type ModeToggles } from '../src/core/modes';
import { random } from '../src/core/rng';
import type { Direction, GameState } from '../src/core/types';

const DIRS = Object.keys(DELTAS) as Direction[];

// reference games the Python port in agent/ must reproduce exactly
function record(modes: ModeToggles, seed: number, mover: 'greedy' | 'random') {
  const agent = createGreedy();
  let state = createGame(settingsFor(modes), seed);
  let moveRng = seed;
  const moves: Direction[] = [];
  const states: Omit<GameState, 'settings' | 'walls' | 'poison' | 'portals'>[] = [];
  for (let i = 0; i < 150 && state.status === 'playing'; i++) {
    const r = random(moveRng);
    moveRng = r.rng;
    const dir = mover === 'greedy' ? agent(state) : DIRS[Math.floor(r.value * 4)];
    state = step(state, dir);
    moves.push(dir);
    const { snake, dir: heading, food, score, status, rng } = state;
    states.push({ snake, dir: heading, food, score, status, rng });
  }
  return { settings: state.settings, seed, moves, states };
}

const cases = [
  record({ wrap: false, multiFood: false, speed: false }, 1, 'greedy'),
  record({ wrap: true, multiFood: true, speed: false }, 2, 'greedy'),
  record({ wrap: false, multiFood: false, speed: false }, 3, 'random'),
  record({ wrap: true, multiFood: false, speed: false }, 4, 'random'),
];

it('matches the parity fixture', async () => {
  await expect(JSON.stringify(cases)).toMatchFileSnapshot('fixtures/parity.json');
});

// the neural agent's input must match SnakeEnv._obs; stored sparsely as [index, value] pairs
it('matches the observation fixture', async () => {
  const observations = [0, 1].flatMap((c) =>
    [0, 60, cases[c].states.length - 1].map((i) => {
      const obs = encode({
        ...cases[c].states[i],
        settings: cases[c].settings,
        walls: [],
        poison: [],
        portals: [],
      });
      return { case: c, step: i, nonzero: [...obs.entries()].filter(([, v]) => v !== 0) };
    }),
  );
  await expect(JSON.stringify(observations)).toMatchFileSnapshot('fixtures/observations.json');
});
