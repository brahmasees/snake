export type Screen = 'title' | 'players' | 'modes' | 'sizes' | 'play' | 'paused' | 'over';
export type Action =
  'play' | 'modes' | 'sizes' | 'start' | 'esc' | 'resume' | 'menu' | 'over' | 'again';

// every screen change in one table; actions a screen does not list leave it unchanged
const FLOW: Record<Screen, Partial<Record<Action, Screen>>> = {
  title: { play: 'players', modes: 'modes' },
  players: { start: 'play', esc: 'title' },
  modes: { esc: 'title', sizes: 'sizes' },
  sizes: { esc: 'modes' },
  play: { esc: 'paused', over: 'over' },
  paused: { resume: 'play', esc: 'play', menu: 'title' },
  over: { again: 'play', menu: 'title' },
};

export const next = (screen: Screen, action: Action): Screen => FLOW[screen][action] ?? screen;
