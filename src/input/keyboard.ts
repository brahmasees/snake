import { OPPOSITE } from '../core/game';
import type { Direction } from '../core/types';

const KEYS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

export const keyToDirection = (key: string): Direction | undefined => KEYS[key];

// buffer up to 2 turns so quick presses within one tick both count
export function enqueue(queue: Direction[], current: Direction, dir: Direction): Direction[] {
  const last = queue.at(-1) ?? current;
  if (queue.length >= 2 || dir === last || dir === OPPOSITE[last]) return queue;
  return [...queue, dir];
}
