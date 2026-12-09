import { expect, it } from 'vitest';
import { next } from '../src/screens';

it('follows the menu flow', () => {
  expect(next('title', 'play')).toBe('players');
  expect(next('title', 'modes')).toBe('modes');
  expect(next('players', 'start')).toBe('play');
  expect(next('players', 'esc')).toBe('title');
  expect(next('modes', 'esc')).toBe('title');
  expect(next('modes', 'sizes')).toBe('sizes');
  expect(next('sizes', 'esc')).toBe('modes');
  expect(next('play', 'esc')).toBe('paused');
  expect(next('paused', 'esc')).toBe('play');
  expect(next('paused', 'resume')).toBe('play');
  expect(next('paused', 'menu')).toBe('title');
  expect(next('play', 'over')).toBe('over');
  expect(next('over', 'again')).toBe('play');
  expect(next('over', 'menu')).toBe('title');
});

it('ignores actions a screen does not have', () => {
  expect(next('title', 'esc')).toBe('title');
  expect(next('over', 'esc')).toBe('over');
  expect(next('play', 'menu')).toBe('play');
});
