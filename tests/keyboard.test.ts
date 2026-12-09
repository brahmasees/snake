import { describe, expect, it } from 'vitest';
import { enqueue, keyToDirection } from '../src/input/keyboard';

describe('keyboard', () => {
  it('maps arrows and WASD', () => {
    expect(keyToDirection('ArrowUp')).toBe('up');
    expect(keyToDirection('KeyA')).toBe('left');
    expect(keyToDirection('KeyX')).toBeUndefined();
  });

  it('queues two quick turns', () => {
    expect(enqueue(enqueue([], 'right', 'up'), 'right', 'left')).toEqual(['up', 'left']);
  });

  it('rejects reversals, repeats and a third turn', () => {
    expect(enqueue([], 'right', 'left')).toEqual([]);
    expect(enqueue([], 'right', 'right')).toEqual([]);
    expect(enqueue(['up', 'left'], 'right', 'down')).toEqual(['up', 'left']);
  });
});
