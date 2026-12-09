import { describe, expect, it } from 'vitest';
import { createGreedy } from '../src/agents/greedy';
import { createGame, OPPOSITE, step } from '../src/core/game';
import { settingsFor, type ModeToggles } from '../src/core/modes';

function play(modes: ModeToggles, seed: number, maxSteps: number) {
  const agent = createGreedy();
  let state = createGame(settingsFor(modes), seed);
  for (let i = 0; i < maxSteps && state.status === 'playing'; i++) {
    const dir = agent(state);
    expect(dir).not.toBe(OPPOSITE[state.dir]);
    state = step(state, dir);
  }
  return state;
}

describe('greedy agent', () => {
  it('finishes classic games with a high score', { timeout: 30000 }, () => {
    const games = [0, 1, 2, 3, 4].map((seed) =>
      play({ wrap: false, multiFood: false, speed: false }, seed, 20000),
    );
    expect(games.every((g) => g.status !== 'playing')).toBe(true);
    expect(games.reduce((sum, g) => sum + g.score, 0) / games.length).toBeGreaterThan(80);
  });

  it('handles wrap with multi-food', { timeout: 30000 }, () => {
    for (const seed of [0, 1, 2])
      expect(play({ wrap: true, multiFood: true, speed: false }, seed, 3000).score).toBeGreaterThan(
        20,
      );
  });

  it('avoids walls', { timeout: 30000 }, () => {
    for (const seed of [0, 1, 2]) {
      const g = play({ wrap: false, multiFood: false, speed: false, walls: true }, seed, 5000);
      expect(g.score).toBeGreaterThan(20);
    }
  });

  it('never eats poison', { timeout: 30000 }, () => {
    for (const seed of [0, 1, 2]) {
      const agent = createGreedy();
      let state = createGame(
        settingsFor({ wrap: false, multiFood: false, speed: false, poison: true }),
        seed,
      );
      for (let i = 0; i < 3000 && state.status === 'playing'; i++) {
        const next = step(state, agent(state));
        expect(next.score).toBeGreaterThanOrEqual(state.score);
        state = next;
      }
      expect(state.score).toBeGreaterThan(20);
    }
  });

  it('plays through portals', { timeout: 30000 }, () => {
    for (const seed of [0, 1, 2]) {
      const g = play({ wrap: false, multiFood: false, speed: false, portals: true }, seed, 5000);
      expect(g.score).toBeGreaterThan(20);
    }
  });

  it('plays small and large boards', { timeout: 30000 }, () => {
    for (const size of ['S', 'L'] as const) {
      const g = play({ wrap: false, multiFood: false, speed: false, size }, 0, 5000);
      expect([g.settings.width, g.settings.height]).toEqual(size === 'S' ? [11, 9] : [25, 21]);
      expect(g.score).toBeGreaterThan(20);
    }
  });
});
