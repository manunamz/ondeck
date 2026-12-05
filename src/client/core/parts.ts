/**
 * Every part of the deck main.ts makes and installs, by name, for the parts that need one another.
 * Each is set as it's made and read when something happens, never while installing. Types only.
 */
import type { installAsks } from '../features/asks';
import type { installBridge } from '../features/bridge';
import type { installConsole } from '../features/console';
import type { installCrew } from '../features/crew';
import type { installHolo } from '../features/holo';
import type { installHud } from '../features/hud';
import type { installScreens } from '../features/screens';
import type { installPet } from '../features/pet';
import type { installSettings } from '../features/settings';
import type { installStrip } from '../features/strip';
import type { installTitle } from '../features/title';
import type { Rooms } from './rooms';
import type { Stage } from './scene';
import type { View } from './view';

type Made<F extends (...args: never[]) => unknown> = ReturnType<F>;

export interface Parts {
  stage: Stage;
  view: View;
  rooms: Rooms;
  bridge: Made<typeof installBridge>;
  crew: Made<typeof installCrew>;
  holo: Made<typeof installHolo>;
  screens: Made<typeof installScreens>;
  hud: Made<typeof installHud>;
  console: Made<typeof installConsole>;
  asks: Made<typeof installAsks>;
  strip: Made<typeof installStrip>;
  pet: Made<typeof installPet>;
  settings: Made<typeof installSettings>;
  title: Made<typeof installTitle>;
}
