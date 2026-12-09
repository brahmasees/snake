export type Vec = { x: number; y: number };

export type Direction = 'up' | 'down' | 'left' | 'right';

export type ModeSettings = {
  width: number;
  height: number;
  wrap: boolean;
  foodCount: number;
  speedRamp: boolean;
  walls: boolean;
  poison: boolean;
  portals: boolean;
  dark: boolean; // drawing only: the rules do not change
};

export type GameState = {
  settings: ModeSettings;
  snake: Vec[]; // head first
  dir: Direction;
  food: Vec[];
  walls: Vec[];
  poison: Vec[];
  portals: Vec[]; // empty or a linked pair
  score: number;
  status: 'playing' | 'dead' | 'won';
  rng: number;
};
