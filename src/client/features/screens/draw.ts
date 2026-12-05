// How each wall screen is drawn: the ops room's panels, in phosphor green and amber on near-black.
// Pure canvas work; the feature (index.ts) decides when.
import type { AgentState, LogEntry } from '../../../shared/orch';
import { STATUS_WORD } from '../../../shared/orch';
import type { Condition } from '../../core/rooms';

export const PH = { bg: '#05090c', dim: '#0f2a1f', green: '#5cff8a', green2: '#1f7a45', amber: '#ffb347', red: '#ff4f4f', blue: '#4fc3ff', white: '#dff5ea', grid: 'rgba(92,255,138,0.08)' };
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const STATUS_COLOR: Record<string, string> = { idle: PH.blue, thinking: PH.amber, working: PH.green, speaking: PH.green, asking: PH.red, paused: '#8d99a6', done: PH.blue, error: PH.red };

function frame(g: CanvasRenderingContext2D, w: number, h: number, title: string) {
  g.fillStyle = PH.bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = PH.grid; g.lineWidth = 1;
  for (let y = 0; y < h; y += 4) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
  g.fillStyle = PH.green2; g.fillRect(0, 0, w, 26);
  g.fillStyle = PH.bg; g.font = `700 15px ${MONO}`; g.textBaseline = 'middle'; g.fillText(title.toUpperCase(), 12, 13);
  g.fillStyle = PH.green; g.font = `600 12px ${MONO}`; g.textAlign = 'right'; g.fillText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), w - 10, 13); g.textAlign = 'left';
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** The main viewscreen: the selected agent's stream, lines scrolling up, the newest brightest. */
export function drawMain(g: CanvasRenderingContext2D, w: number, h: number, agent: AgentState | null, log: LogEntry[], t: number) {
  frame(g, w, h, agent ? `${agent.name} · ${agent.task}` : 'main viewer · standing by');
  g.font = `500 17px ${MONO}`; g.textBaseline = 'top';
  if (!agent) {
    // a quiet lane map: packets drifting across
    g.fillStyle = PH.dim;
    for (let i = 0; i < 12; i++) { const y = 60 + i * 40; g.fillRect(0, y, w, 1); const x = ((t * (40 + i * 13)) % (w + 200)) - 100; g.fillStyle = PH.green2; g.fillRect(x, y - 2, 60, 5); g.fillStyle = PH.dim; }
    g.fillStyle = PH.green; g.font = `600 22px ${MONO}`; g.fillText('SELECT A CREW MEMBER', 24, h / 2 - 30);
    g.fillStyle = PH.green2; g.font = `500 16px ${MONO}`; g.fillText('or press Enter to engage one', 24, h / 2 + 4);
    return;
  }
  const rows = Math.floor((h - 40) / 24);
  const lines = log.slice(-rows);
  lines.forEach((e, i) => {
    const y = 36 + i * 24;
    const age = (Date.now() - e.ts) / 1000;
    const k = Math.max(0.35, 1 - age / 90);
    g.globalAlpha = k;
    g.fillStyle = e.kind === 'you' ? PH.amber : e.kind === 'error' ? PH.red : e.kind === 'ask' ? PH.red : e.kind === 'say' ? PH.white : e.kind === 'tool' ? PH.blue : PH.green;
    const tag = e.kind === 'you' ? 'YOU ' : e.kind === 'tool' ? `${(e.tool || 'tool').toUpperCase()} ` : e.kind === 'think' ? '· ' : e.kind === 'result' ? '  ↳ ' : e.kind === 'spawn' ? '+ ' : '';
    g.fillText(short(`${tag}${e.text}`, Math.floor(w / 10.2)), 16, y);
  });
  g.globalAlpha = 1;
  if (agent.status !== 'done' && agent.status !== 'error' && Math.floor(t * 2) % 2) { g.fillStyle = PH.green; g.fillRect(16, 36 + lines.length * 24 + 4, 10, 16); }
}

/** The flow diagram: the agents as a tree, Cybersyn style, boxes joined by lanes. */
export function drawFlow(g: CanvasRenderingContext2D, w: number, h: number, agents: AgentState[], selected: string | null) {
  frame(g, w, h, 'crew flow');
  const tops = agents.filter((a) => !a.parentId);
  const byId = new Map(agents.map((a) => [a.id, a]));
  g.font = `600 13px ${MONO}`; g.textBaseline = 'middle';
  let y = 56;
  const box = (a: AgentState, x: number, yy: number, depth: number) => {
    const bw = Math.max(90, 170 - depth * 30), bh = 34;
    const col = STATUS_COLOR[a.status] || PH.green;
    g.fillStyle = a.id === selected ? 'rgba(92,255,138,0.18)' : 'rgba(0,0,0,0.3)';
    g.fillRect(x, yy, bw, bh);
    g.strokeStyle = col; g.lineWidth = a.id === selected ? 2.5 : 1.5; g.strokeRect(x + 0.5, yy + 0.5, bw - 1, bh - 1);
    g.fillStyle = col; g.beginPath(); g.arc(x + 12, yy + bh / 2, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = PH.white; g.fillText(short(a.name, 12), x + 22, yy + 11);
    g.fillStyle = col; g.font = `500 10px ${MONO}`; g.fillText(short(a.status === 'working' && a.tool ? a.tool : STATUS_WORD[a.status], 16), x + 22, yy + 25); g.font = `600 13px ${MONO}`;
    return bh;
  };
  const walk = (a: AgentState, x: number, depth: number) => {
    const yy = y;
    const bh = box(a, x, yy, depth);
    y += bh + 10;
    const kids = a.children.map((c) => byId.get(c)).filter((k): k is AgentState => !!k);
    for (const k of kids) {
      if (y > h - 40) break;
      // an elbow lane from the parent's left edge down to the child
      g.strokeStyle = PH.green2; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 12, yy + bh); g.lineTo(x + 12, y + 17); g.lineTo(x + 26, y + 17); g.stroke();
      walk(k, x + 26, depth + 1);
    }
  };
  for (const a of tops) { if (y > h - 40) break; walk(a, 18, 0); }
  if (!tops.length) { g.fillStyle = PH.green2; g.font = `500 14px ${MONO}`; g.fillText('no crew on deck', 18, 60); }
}

/** The status board: a lamp row per agent, blue / amber / green / red by what they're doing. */
export function drawLamps(g: CanvasRenderingContext2D, w: number, h: number, agents: AgentState[], t: number) {
  g.fillStyle = '#d9d3c7'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#b9b2a5'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
  const rows = 8, rh = (h - 40) / rows;
  const list = agents.filter((a) => !a.parentId).slice(-rows);
  for (let i = 0; i < rows; i++) {
    const y = 20 + i * rh, a = list[i];
    g.fillStyle = '#1a1a1a'; g.fillRect(16, y + 4, w - 32, rh - 8);
    const col = a ? (STATUS_COLOR[a.status] || PH.green) : '#2a2a2a';
    const blink = a && (a.status === 'asking' || a.status === 'error') ? (Math.sin(t * 6) > 0 ? 1 : 0.25) : a ? 1 : 1;
    g.globalAlpha = blink; g.fillStyle = col; g.fillRect(22, y + 9, w - 44, rh - 18); g.globalAlpha = 1;
    // the lamp's gloss and lettering
    const gr = g.createLinearGradient(0, y, 0, y + rh); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(22, y + 9, w - 44, rh - 18);
    g.fillStyle = a ? '#111' : '#333'; g.font = `700 ${Math.floor(rh * 0.42)}px ${MONO}`; g.textBaseline = 'middle';
    g.fillText(a ? `${short(a.name, 14).toUpperCase()}  ${(a.status === 'working' && a.tool ? a.tool : STATUS_WORD[a.status]).toUpperCase()}` : '— — —', 36, y + rh / 2);
    if (a) { g.textAlign = 'right'; g.fillText(a.progress ? `${a.progress.done}/${a.progress.total}` : `${a.turns}`, w - 36, y + rh / 2); g.textAlign = 'left'; }
    // the little push button
    g.fillStyle = '#c33'; g.beginPath(); g.arc(w - 10, y + rh / 2, 4, 0, Math.PI * 2); g.fill();
  }
}

/** The list screen: every job, oldest first, with where it stands. */
export function drawList(g: CanvasRenderingContext2D, w: number, h: number, agents: AgentState[]) {
  frame(g, w, h, 'manifest');
  g.font = `500 13px ${MONO}`; g.textBaseline = 'top';
  const rows = Math.floor((h - 50) / 44);
  const list = agents.filter((a) => !a.parentId).slice(-rows);
  list.forEach((a, i) => {
    const y = 40 + i * 44;
    const col = STATUS_COLOR[a.status] || PH.green;
    g.fillStyle = col; g.fillRect(14, y + 4, 4, 32);
    g.fillStyle = PH.white; g.font = `600 14px ${MONO}`; g.fillText(`${short(a.name, 14)}`, 28, y + 2);
    g.fillStyle = col; g.font = `500 11px ${MONO}`; g.textAlign = 'right'; g.fillText(STATUS_WORD[a.status].toUpperCase(), w - 14, y + 4); g.textAlign = 'left';
    g.fillStyle = PH.green2; g.font = `500 12px ${MONO}`; g.fillText(short(a.task, Math.floor((w - 40) / 7.4)), 28, y + 21);
    const kids = a.children.length; if (kids) { g.fillStyle = PH.blue; g.textAlign = 'right'; g.fillText(`${kids} sub`, w - 14, y + 21); g.textAlign = 'left'; }
  });
  if (!list.length) { g.fillStyle = PH.green2; g.fillText('nothing engaged', 18, 44); }
}

/** The feed: the last lines from everyone. */
export function drawFeed(g: CanvasRenderingContext2D, w: number, h: number, log: LogEntry[], names: Map<string, string>) {
  frame(g, w, h, 'all hands');
  g.font = `500 14px ${MONO}`; g.textBaseline = 'top';
  const rows = Math.floor((h - 40) / 22);
  log.slice(-rows).forEach((e, i) => {
    const y = 34 + i * 22;
    g.fillStyle = e.kind === 'you' ? PH.amber : e.kind === 'error' || e.kind === 'ask' ? PH.red : e.kind === 'say' ? PH.white : PH.green2;
    g.fillText(short(`${(names.get(e.agentId) || 'deck').padEnd(10)} ${e.kind === 'tool' ? `${e.tool}: ` : ''}${e.text}`, Math.floor(w / 8.6)), 14, y);
  });
}

/** A small console: one number and a label. */
export function drawMon(g: CanvasRenderingContext2D, w: number, h: number, label: string, value: string, sub: string, color = PH.green) {
  g.fillStyle = PH.bg; g.fillRect(0, 0, w, h);
  g.fillStyle = PH.green2; g.font = `600 13px ${MONO}`; g.textBaseline = 'top'; g.fillText(label.toUpperCase(), 12, 10);
  g.fillStyle = color; g.font = `700 44px ${MONO}`; g.fillText(value, 12, 34);
  g.fillStyle = PH.green2; g.font = `500 13px ${MONO}`; g.fillText(sub, 12, h - 28);
  g.strokeStyle = PH.grid; for (let y = 0; y < h; y += 4) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
}

const DIV_COLOR: Record<string, string> = { command: '#e0485a', ops: PH.amber, science: PH.blue };
const COND_COLOR: Record<Condition, string> = { green: PH.green, yellow: PH.amber, red: PH.red };

/** The forward window: a look out over the rest of the die, with the status of everything on it. */
export function drawWindow(g: CanvasRenderingContext2D, w: number, h: number, agents: AgentState[], feed: LogEntry[], names: Map<string, string>, cond: Condition, t: number) {
  const hz = h * 0.44, cx = w / 2;
  const tint = COND_COLOR[cond];
  // the vista: a glow on the horizon, blocks of logic receding, a far core pulsing
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#02100a'); sky.addColorStop(0.42, cond === 'red' ? '#3a1414' : cond === 'yellow' ? '#3a2a10' : '#0d4a2c'); sky.addColorStop(0.46, '#06160e'); sky.addColorStop(1, '#03100a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const far = g.createRadialGradient(cx, hz, 0, cx, hz, w * 0.4);
  far.addColorStop(0, `${tint}66`); far.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = far; g.fillRect(0, 0, w, h);
  // far blocks on the horizon, lit windows blinking
  for (let i = 0; i < 44; i++) {
    const seed = (i * 9301 + 49297) % 233280 / 233280;
    const bw = 24 + seed * 90, bh = 10 + ((i * 7919) % 97) * 0.9, x = (i / 44) * w + seed * 20 - bw / 2;
    g.fillStyle = '#071a11'; g.fillRect(x, hz - bh, bw, bh);
    g.fillStyle = Math.sin(t * (0.7 + seed) + i) > 0.6 ? `${tint}aa` : `${tint}33`;
    for (let k = 4; k < bw - 4; k += 8) g.fillRect(x + k, hz - bh + 4, 3, 2);
  }
  // the near die: lanes converging on the horizon with packets running out
  g.lineWidth = 1;
  for (let i = -9; i <= 9; i++) {
    const x1 = cx + i * (w / 14) * 3.2;
    g.strokeStyle = 'rgba(92,255,138,0.14)'; g.beginPath(); g.moveTo(cx + i * 22, hz); g.lineTo(x1, h); g.stroke();
    const p = ((t * 0.35 + i * 0.173) % 1 + 1) % 1, q = p * p;
    g.fillStyle = `${tint}cc`; g.fillRect(cx + i * 22 + (x1 - cx - i * 22) * q - 2, hz + (h - hz) * q - 1, 4 + q * 6, 2 + q * 3);
  }
  for (let k = 1; k < 12; k++) { const y = hz + (h - hz) * (k / 12) ** 2.2; g.strokeStyle = 'rgba(92,255,138,0.1)'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  // the glass over it: the status of everything
  const glass = (x: number, y: number, gw: number, gh: number) => { g.fillStyle = 'rgba(3, 12, 8, 0.72)'; g.fillRect(x, y, gw, gh); g.strokeStyle = 'rgba(92,255,138,0.25)'; g.strokeRect(x + 0.5, y + 0.5, gw - 1, gh - 1); };
  g.textBaseline = 'middle';
  glass(0, 0, w, 44);
  g.fillStyle = tint; g.font = `700 20px ${MONO}`; g.fillText(`CONDITION ${cond.toUpperCase()}`, 22, 22);
  g.fillStyle = PH.white; g.font = `600 16px ${MONO}`; g.fillText('ALL HANDS', 260, 22);
  const live = agents.filter((a) => a.status !== 'done' && a.status !== 'error'), asks = agents.filter((a) => a.ask);
  const tokens = agents.reduce((n, a) => n + a.usage.input + a.usage.output, 0), cost = agents.reduce((n, a) => n + (a.usage.cost || 0), 0);
  g.textAlign = 'right'; g.fillStyle = PH.green; g.fillText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), w - 22, 22); g.textAlign = 'left';
  // crew, left
  const top = agents.filter((a) => !a.parentId);
  glass(22, 62, w * 0.52, h - 62 - 72);
  g.fillStyle = PH.green2; g.font = `700 13px ${MONO}`; g.fillText('CREW', 36, 80);
  g.fillText('STATUS', 36 + 190, 80); g.fillText('DOING', 36 + 330, 80); g.fillText('TOKENS', 22 + w * 0.52 - 90, 80);
  if (!top.length) { g.fillStyle = PH.green; g.font = `600 20px ${MONO}`; g.fillText('NO ONE ENGAGED', 36, 130); g.fillStyle = PH.green2; g.font = `500 15px ${MONO}`; g.fillText('press E, or take the empty chair', 36, 158); }
  top.slice(0, 11).forEach((a, i) => {
    const y = 108 + i * 34;
    g.fillStyle = DIV_COLOR[a.division] || PH.green; g.fillRect(36, y - 9, 5, 18);
    g.fillStyle = PH.white; g.font = `600 16px ${MONO}`; g.fillText(short(a.name, 14), 50, y);
    g.fillStyle = STATUS_COLOR[a.status] || PH.green; g.fillText(STATUS_WORD[a.status] || a.status, 36 + 190, y);
    if (a.status === 'asking' && Math.sin(t * 6) > 0) { g.fillStyle = PH.red; g.fillRect(36 + 190 - 10, y - 3, 6, 6); }
    g.fillStyle = PH.green; g.font = `500 14px ${MONO}`;
    const kids = agents.filter((k) => k.parentId === a.id).length;
    g.fillText(short(a.ask ? a.ask.text : a.tool ? `${a.tool} ${kids ? `· ${kids} sub` : ''}` : a.lastSaid || a.task, 34), 36 + 330, y);
    g.textAlign = 'right'; g.fillStyle = PH.green2; const tk = a.usage.input + a.usage.output; g.fillText(tk > 999 ? `${(tk / 1e3).toFixed(0)}k` : `${tk}`, 22 + w * 0.52 - 14, y); g.textAlign = 'left';
  });
  // totals, right
  const rx = 22 + w * 0.52 + 18, rw = w - rx - 22;
  glass(rx, 62, rw, h - 62 - 72);
  const stat = (i: number, label: string, value: string, color = PH.green) => { const y = 92 + i * 86; g.fillStyle = PH.green2; g.font = `700 13px ${MONO}`; g.fillText(label, rx + 18, y); g.fillStyle = color; g.font = `700 40px ${MONO}`; g.fillText(value, rx + 18, y + 34); };
  stat(0, 'ENGAGED', `${top.length}`); stat(1, 'LIVE', `${live.length}`, live.length ? PH.green : PH.blue);
  stat(2, 'WAITING ON YOU', `${asks.length}`, asks.length ? PH.red : PH.green);
  stat(3, 'TOKENS', tokens > 999999 ? `${(tokens / 1e6).toFixed(1)}M` : tokens > 999 ? `${(tokens / 1e3).toFixed(0)}k` : `${tokens}`);
  stat(4, 'COST', cost ? `$${cost.toFixed(2)}` : '—');
  // the feed, along the bottom
  glass(22, h - 62, w - 44, 50);
  g.font = `500 14px ${MONO}`;
  feed.slice(-2).forEach((e, i) => { const who = names.get(e.agentId) || 'deck'; g.fillStyle = e.kind === 'error' || e.kind === 'ask' ? PH.red : PH.green2; g.fillText(`${who}`, 36, h - 48 + i * 22); g.fillStyle = e.kind === 'say' ? PH.white : PH.green; g.fillText(short(e.text, Math.floor((w - 200) / 8.4)), 150, h - 48 + i * 22); });
}
