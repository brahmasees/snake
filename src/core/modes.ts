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
};

export function settingsFor(modes: ModeToggles): ModeSettings {
  return {
    width: 17,
    height: 15,
    wrap: modes.wrap,
    foodCount: modes.multiFood ? 5 : 1,
    speedRamp: modes.speed,
    walls: modes.walls ?? false,
    poison: modes.poison ?? false,
    portals: modes.portals ?? false,
    dark: modes.dark ?? false,
  };
}
