/**
 * The wall screens: drawn from what the bridge knows, a few times a second, onto the room's
 * canvases. The forward window shows the status of everything over a view of the die (and moves,
 * so it's drawn more often); the main viewer follows the selected agent; the flow diagram, the
 * lamp board, the manifest and the feed show everyone.
 */
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';
import { drawFeed, drawFlow, drawLamps, drawList, drawMain, drawWindow, PH } from './draw';

export function installScreens(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'console'>) {
  let last = -1, lastWin = -1;
  let dirty = true;
  const mark = () => { dirty = true; };
  for (const ev of ['snapshot', 'agent', 'gone', 'log', 'select'] as const) ctx.events.on(ev, mark);

  const at = (id: string, fn: (g: CanvasRenderingContext2D, w: number, h: number) => void) => { const s = ctx.rooms.current?.screens[id]; if (!s) return; fn(s.canvas.getContext('2d')!, s.canvas.width, s.canvas.height); s.texture.needsUpdate = true; };
  const names = () => new Map(parts.bridge.agents().map((a) => [a.id, a.name]));

  function drawTheWindow(t: number) {
    at('window', (g, w, h) => drawWindow(g, w, h, parts.bridge.agents(), parts.bridge.allLog(), names(), ctx.rooms.condition, t));
  }

  function draw(t: number) {
    const agents = parts.bridge.agents();
    const sel = parts.console.selected();
    at('main', (g, w, h) => drawMain(g, w, h, sel, sel ? parts.bridge.log(sel.id) : [], t));
    at('flow', (g, w, h) => drawFlow(g, w, h, agents, sel?.id || null));
    at('lamps', (g, w, h) => drawLamps(g, w, h, agents, t));
    at('list', (g, w, h) => drawList(g, w, h, agents));
    at('feed', (g, w, h) => drawFeed(g, w, h, parts.bridge.allLog(), names()));
    const live = agents.filter((a) => a.status !== 'done' && a.status !== 'error').length;
    const tokens = agents.reduce((n, a) => n + a.usage.input + a.usage.output, 0);
    const cost = agents.reduce((n, a) => n + (a.usage.cost || 0), 0);
    const asks = agents.filter((a) => a.ask).length;
  }

  ctx.ticks.add('world', ({ t }) => {
    if (!ctx.rooms.current) return;
    // the window's packets run: a dozen frames a second
    if (t - lastWin >= 0.08) { lastWin = t; drawTheWindow(t); }
    // the lamps blink and the clocks tick: redraw every third of a second, sooner when something changed
    if (t - last < (dirty ? 0.08 : 0.34)) return;
    last = t; dirty = false;
    draw(t);
  });
  ctx.events.on('room', () => { last = -1; lastWin = -1; });

  ctx.interactions.targets(() => (ctx.rooms.current ? [ctx.rooms.current.group] : []));
  ctx.interactions.define<string>('screen', {
    match: (o) => (o.userData.screen as string | undefined) ?? null,
    key: (id) => id,
    use: (id) => { if (id === 'main' || id === 'feed') parts.console.toggleLog(); else if (id === 'flow' || id === 'list' || id === 'window') parts.console.toggleRoster(); ctx.audio.blip(); },
  });

  return { redraw: mark };
}
