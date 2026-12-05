/**
 * The plugins the local server loads: one per runner, each turning that runner's own protocol
 * into the common API (src/shared/orch.ts). The scripted crew is always there.
 */
import type { Hub } from '../../shared/hub.js';
import { mockBackend } from '../../shared/mock.js';
import { ACP_RUNNERS, acp } from './acp.js';
import { claudeCode } from './claude-code.js';
import { codex } from './codex.js';
import { herdr } from './herdr.js';
import { modelRunner } from './model.js';

export function loadPlugins(hub: Hub) {
  // MOCK_SEED makes the scripted crew repeat themselves run to run (the demo recording uses it)
  hub.use('mock', mockBackend({ speed: Number(process.env.MOCK_SPEED || 2), ...(process.env.MOCK_SEED ? { seed: Number(process.env.MOCK_SEED) } : {}) }));
  hub.use('claude-code', claudeCode());
  hub.use('codex', codex());
  for (const r of ACP_RUNNERS) hub.use(r.id, acp(r));
  hub.use('herdr', herdr());
  hub.use('model', modelRunner());
  for (const b of hub.backends_.values()) b.attach?.({ adopt: (spec, session, id) => hub.adopt(spec, session, id), has: (id) => hub.agents.has(id) });
  return hub;
}
