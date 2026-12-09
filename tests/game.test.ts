import { describe, expect, it } from 'vitest';
import { createGame, step, tickMs } from '../src/core/game';
import { settingsFor } from '../src/core/modes';
import { random } from '../src/core/rng';
import type { GameState, ModeSettings } from '../src/core/types';

const classic = settingsFor({ wrap: false, multiFood: false, speed: false });

function game(overrides: Partial<GameState>, settings: Partial<ModeSettings> = {}): GameState {
  return {
    ...createGame({ ...classic, ...settings }, 1),
    food: [{ x: 0, y: 0 }],
    ...overrides,
  };
}

const at = (x: number, y: number) => ({ x, y });

describe('rng', () => {
  it('is deterministic and in [0, 1)', () => {
    const a = random(42);
    expect(random(42)).toEqual(a);
    expect(a.value).toBeGreaterThanOrEqual(0);
    expect(a.value).toBeLessThan(1);
  });
});

describe('createGame', () => {
  it('starts a length 3 snake in the centre facing right', () => {
    const g = createGame(classic, 1);
    expect(g.snake).toEqual([at(8, 7), at(7, 7), at(6, 7)]);
    expect(g.dir).toBe('right');
    expect(g.food).toHaveLength(1);
  });

  it('is reproducible from a seed', () => {
    expect(createGame(classic, 7)).toEqual(createGame(classic, 7));
  });

  it('spawns one food per foodCount', () => {
    expect(createGame({ ...classic, foodCount: 5 }, 1).food).toHaveLength(5);
  });
});

describe('step', () => {
  it('moves the snake one cell', () => {
    const g = step(game({}), 'right');
    expect(g.snake).toEqual([at(9, 7), at(8, 7), at(7, 7)]);
  });

  it('ignores a 180 degree reversal', () => {
    const g = step(game({}), 'left');
    expect(g.dir).toBe('right');
    expect(g.snake[0]).toEqual(at(9, 7));
  });

  it('dies on a wall', () => {
    const g = step(game({ snake: [at(16, 7), at(15, 7), at(14, 7)] }), 'right');
    expect(g.status).toBe('dead');
  });

  it('wraps around in wrap mode', () => {
    const g = step(game({ snake: [at(16, 7), at(15, 7), at(14, 7)] }, { wrap: true }), 'right');
    expect(g.status).toBe('playing');
    expect(g.snake[0]).toEqual(at(0, 7));
  });

  it('dies when hitting its body', () => {
    const snake = [at(5, 5), at(6, 5), at(6, 6), at(5, 6), at(4, 6)];
    expect(step(game({ snake, dir: 'up' }), 'down').status).toBe('playing'); // reversal ignored
    expect(step(game({ snake, dir: 'left' }), 'down').status).toBe('dead');
  });

  it('may move into the cell its tail is leaving', () => {
    const snake = [at(5, 5), at(6, 5), at(6, 6), at(5, 6)];
    const g = step(game({ snake, dir: 'left' }), 'down');
    expect(g.status).toBe('playing');
    expect(g.snake[0]).toEqual(at(5, 6));
  });

  it('grows, scores and respawns food off the snake when eating', () => {
    const g = step(game({ food: [at(9, 7)] }), 'right');
    expect(g.snake).toHaveLength(4);
    expect(g.score).toBe(1);
    expect(g.food).toHaveLength(1);
    expect(g.snake.some((s) => s.x === g.food[0].x && s.y === g.food[0].y)).toBe(false);
  });

  it('wins when the board is full', () => {
    const settings = { width: 2, height: 2 };
    const g = step(
      game({ snake: [at(0, 1), at(0, 0), at(1, 0)], dir: 'down', food: [at(1, 1)] }, settings),
      'right',
    );
    expect(g.status).toBe('won');
  });

  it('does nothing once the game is over', () => {
    const dead = game({ status: 'dead' });
    expect(step(dead, 'up')).toBe(dead);
  });
});

describe('tickMs', () => {
  it('speeds up with score only in speed mode', () => {
    expect(tickMs(game({ score: 10 }))).toBe(170);
    expect(tickMs(game({ score: 10 }, { speedRamp: true }))).toBe(150);
    expect(tickMs(game({ score: 100 }, { speedRamp: true }))).toBe(95);
  });
});

describe('walls mode', () => {
  const walled = { walls: true };

  it('dies on a wall', () => {
    const g = game({ walls: [at(9, 7)] }, walled);
    expect(step(g, 'right').status).toBe('dead');
  });

  it('adds one wall per apple, away from the head and off snake and food', () => {
    let g = game({ food: [at(9, 7)] }, walled);
    g = step(g, 'right');
    expect(g.walls).toHaveLength(1);
    const [w] = g.walls;
    expect(Math.abs(w.x - g.snake[0].x) + Math.abs(w.y - g.snake[0].y)).toBeGreaterThan(2);
    expect([...g.snake, ...g.food].some((c) => c.x === w.x && c.y === w.y)).toBe(false);
  });

  it('never walls off part of the board', () => {
    // walls along column 2 except row 0: the last gap must stay open
    const column = Array.from({ length: 14 }, (_, i) => at(2, i + 1));
    let g = game({ food: [at(9, 7)], walls: column }, { ...walled, width: 17, height: 15 });
    for (let seed = 0; seed < 20; seed++) {
      const next = step({ ...g, rng: seed }, 'right');
      expect(next.walls.some((c) => c.x === 2 && c.y === 0)).toBe(false);
    }
    g = step(g, 'right');
    expect(g.walls).toHaveLength(15);
  });

  it('adds no walls when the mode is off', () => {
    expect(step(game({ food: [at(9, 7)] }), 'right').walls).toEqual([]);
  });
});

describe('poison mode', () => {
  const poisoned = { poison: true };
  const long = [at(8, 7), at(7, 7), at(6, 7), at(5, 7), at(4, 7), at(3, 7), at(2, 7)];

  it('costs 3 segments and 3 points', () => {
    const g = step(game({ snake: long, score: 4, poison: [at(9, 7)] }, poisoned), 'right');
    expect(g.status).toBe('playing');
    expect(g.snake).toEqual([at(9, 7), at(8, 7), at(7, 7), at(6, 7)]);
    expect(g.score).toBe(1);
  });

  it('kills a snake too short to pay', () => {
    expect(step(game({ poison: [at(9, 7)] }, poisoned), 'right').status).toBe('dead');
  });

  it('sits next to the apple, off the snake', () => {
    for (let seed = 0; seed < 20; seed++) {
      const g = createGame({ ...classic, poison: true }, seed);
      const [p] = g.poison;
      const [f] = g.food;
      expect(Math.abs(p.x - f.x) + Math.abs(p.y - f.y)).toBe(1);
      expect(g.snake.some((c) => c.x === p.x && c.y === p.y)).toBe(false);
    }
  });

  it('moves with the apple when it is eaten', () => {
    const g = step(game({ food: [at(9, 7)], poison: [at(9, 6)] }, poisoned), 'right');
    const [p] = g.poison;
    expect(Math.abs(p.x - g.food[0].x) + Math.abs(p.y - g.food[0].y)).toBe(1);
  });

  it('places no poison when the mode is off', () => {
    expect(createGame(classic, 1).poison).toEqual([]);
  });
});

describe('portals mode', () => {
  const linked = { portals: true };

  it('comes out of the other portal, still heading the same way', () => {
    const g = step(game({ portals: [at(9, 7), at(3, 2)] }, linked), 'right');
    expect(g.snake[0]).toEqual(at(3, 2));
    expect(g.dir).toBe('right');
    expect(step(g, 'right').snake[0]).toEqual(at(4, 2));
  });

  it('dies if the exit is covered by the body', () => {
    const g = game({ portals: [at(9, 7), at(7, 7)] }, linked);
    expect(step(g, 'right').status).toBe('dead');
  });

  it('places a pair away from the head, off the snake and food, at least 4 apart', () => {
    for (let seed = 0; seed < 20; seed++) {
      const g = createGame({ ...classic, portals: true }, seed);
      const [a, b] = g.portals;
      const head = g.snake[0];
      expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(4);
      for (const p of [a, b]) {
        expect(Math.abs(p.x - head.x) + Math.abs(p.y - head.y)).toBeGreaterThan(2);
        expect([...g.snake, ...g.food].some((c) => c.x === p.x && c.y === p.y)).toBe(false);
      }
    }
  });

  it('moves the pair when an apple is eaten', () => {
    const g = game({ food: [at(9, 7)], portals: [at(0, 0), at(16, 14)] }, linked);
    expect(step(g, 'right').portals).not.toEqual(g.portals);
  });

  it('places no portals when the mode is off', () => {
    expect(createGame(classic, 1).portals).toEqual([]);
  });
});
