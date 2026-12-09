export type Vec = { x: number; y: number };

export type Direction = 'up' | 'down' | 'left' | 'right';

export type ModeSettings = {
  width: number;
  height: number;
  wrap: boolean;
  foodCount: number;
  speedRamp: boolean;
  walls: boolean;
};

export type GameState = {
  settings: ModeSettings;
  snake: Vec[]; // head first
  dir: Direction;
  food: Vec[];
  walls: Vec[];
  score: number;
  status: 'playing' | 'dead' | 'won';
  rng: number;
};
