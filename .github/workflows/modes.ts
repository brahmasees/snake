import type { ModeSettings } from './types';

export type ModeToggles = { wrap: boolean; multiFood: boolean; speed: boolean };

export function settingsFor(modes: ModeToggles): ModeSettings {
  return {
    width: 17,
    height: 15,
    wrap: modes.wrap,
    foodCount: modes.multiFood ? 5 : 1,
    speedRamp: modes.speed,
  };
}
