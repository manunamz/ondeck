/**
 * The apps the local server loads: places a session can be handed to from the console's toolbar.
 * They're the other half of the plugins (src/server/plugins are the runners): a runner starts an
 * agent, an app opens the agent's session somewhere else. Each is a function returning an `App`
 * (src/shared/orch.ts): `info()` says whether it's here, `actions(agent)` what it offers for that
 * agent, `act(agent, action, deck)` does it.
 */
import type { Hub } from '../../shared/hub.js';
import { folderApp } from './folder.js';
import { gitbutlerApp } from './gitbutler.js';
import { herdrApp } from './herdr.js';
import { terminalApp } from './terminal.js';

export function loadApps(hub: Hub) {
  hub.useApp('terminal', terminalApp());
  hub.useApp('folder', folderApp());
  hub.useApp('herdr', herdrApp());
  hub.useApp('gitbutler', gitbutlerApp());
  return hub;
}
