import type { ModeSettings } from './types';

// modes added later are optional, so existing callers and saved best scores keep working
export type ModeToggles = {
  wrap: boolean;
  multiFood: boolean;
  speed: boolean;
  walls?: boolean;
  poison?: boolean;
  portals?: boolean;
  dark?: boolean;
  size?: Size;
};

export type Size = 'S' | 'M' | 'L';
const BOARDS = { S: [11, 9], M: [17, 15], L: [25, 21] };

export function settingsFor(modes: ModeToggles): ModeSettings {
  const [width, height] = BOARDS[modes.size ?? 'M'];
  return {
    width,
    height,
    wrap: modes.wrap,
    foodCount: modes.multiFood ? 5 : 1,
    speedRamp: modes.speed,
    walls: modes.walls ?? false,
    poison: modes.poison ?? false,
    portals: modes.portals ?? false,
    dark: modes.dark ?? false,
  };
}
