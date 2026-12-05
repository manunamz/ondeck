import './style.css';
import type { Ctx } from './core/context';
import { createCtx } from './core/ctx';
import { installLoop } from './core/loop';
import type { Parts } from './core/parts';
import { installRooms } from './core/rooms';
import { createStage } from './core/scene';
import { installView } from './core/view';
import { installAsks } from './features/asks';
import { installBridge } from './features/bridge';
import { installConsole } from './features/console';
import { installCrew } from './features/crew';
import { loadBodies, preferGhostCrew } from './features/crew/wisp';
import { shapeOptions } from './features/crew/look';
import { installHolo } from './features/holo';
import { installHud } from './features/hud';
import { installScreens } from './features/screens';
import { installPet } from './features/pet';
import { installSettings } from './features/settings';
import { installStrip } from './features/strip';
import { installTitle } from './features/title';
import { installKeyboard } from './input/keyboard';
import { installPointer } from './input/pointer';
import { connect } from './net';
import { loadSettings, saveSettings } from './settings';

declare global {
  interface Window {
    /** Handy from the devtools console, and what scripts/check.ts drives. */
    __ondeck?: { ctx: Ctx; parts: Parts; names: () => string[] };
  }
}

const settings = loadSettings();
saveSettings(settings);

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
if (!webglOk()) {
  document.querySelector('#title')!.innerHTML = '<div class="title-card glass"><h1>On Deck</h1><p>This browser can’t run WebGL, which the deck needs. Try a recent Chrome, Firefox, Safari or Edge.</p></div>';
  throw new Error('no webgl');
}

// ---- The context every part plugs into (see core/context.ts) --------------------------------------
const { orch, remote } = await connect(settings.mockSpeed);
await loadBodies();   // the wisps if the author's file is here, else the deck's own ghosts
preferGhostCrew(settings.crewBody === 'ghost');
shapeOptions();
const parts = {} as Parts;
const { ctx, core } = createCtx(settings, parts, orch);
parts.stage = createStage(document.querySelector<HTMLCanvasElement>('#scene')!);

// ---- The deck's own parts ------------------------------------------------------------------------
installLoop(ctx, core, parts.stage);
parts.view = installView(ctx, parts.stage);
installPointer(ctx, parts.view);
installKeyboard(ctx);
parts.rooms = installRooms(ctx, parts.stage);

// ---- The install list ------------------------------------------------------------------------------
// The order is the order everything registers in (ticks, keys, what you can click, listeners).
parts.bridge = installBridge(ctx, { remote });
parts.crew = installCrew(ctx, parts);
parts.holo = installHolo(ctx, parts);
ctx.rooms.enter();
parts.screens = installScreens(ctx, parts);
parts.hud = installHud(ctx, parts);
parts.console = installConsole(ctx, parts);
parts.asks = installAsks(ctx, parts);
parts.strip = installStrip(ctx, parts);
parts.pet = installPet(ctx, parts);
parts.settings = installSettings(ctx, parts);
parts.title = installTitle(ctx, parts);

if (remote) (orch as { onLink?: (up: boolean) => void }).onLink = (up) => parts.bridge.setLinked(up);
window.__ondeck = { ctx, parts, names: () => parts.bridge.agents().map((a) => a.name) };
