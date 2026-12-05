// The hub and the scripted crew: an agent engages, works, spawns a subagent, asks, is answered,
// reports and finishes, and every step comes out on the event stream in the common API's shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../src/shared/hub.js';
import { mockBackend } from '../src/shared/mock.js';
import type { AgentState, App, OrchEvent } from '../src/shared/orch.js';

const until = (fn: () => boolean, ms = 8000) => new Promise<void>((ok, no) => { const t0 = Date.now(); const tick = () => (fn() ? ok() : Date.now() - t0 > ms ? no(new Error('timed out')) : setTimeout(tick, 10)); tick(); });

/** A hub with the scripted crew running fast enough for a test. */
const fastHub = (seed = 1, depth = 1) => new Hub().use('mock', mockBackend({ speed: 400, depth, seed }));

test('backends() lists the mock with what it can do', async () => {
  const bs = await fastHub().backends();
  assert.equal(bs[0].id, 'mock');
  assert.ok(bs[0].available);
  for (const c of ['send', 'stop', 'pause', 'answer', 'subagents', 'usage']) assert.ok(bs[0].can.includes(c as never), c);
});

test('a scripted agent runs to done, asking on the way, with its subagent on the stream', async () => {
  const hub = fastHub(7);
  const events: OrchEvent[] = [];
  hub.subscribe((e) => events.push(e));
  const a = await hub.start({ name: 'Riker', task: 'Fix the thing', backend: 'mock', division: 'command' });
  assert.equal(a.status, 'thinking');
  assert.equal(a.division, 'command');
  // answer every ask as it comes
  const answered: string[] = [];
  const loop = async () => {
    while (true) {
      const all = await hub.list();
      const done = all.every((x) => x.status === 'done' || x.status === 'error');
      for (const x of all) if (x.ask && !answered.includes(x.ask.id)) { answered.push(x.ask.id); await hub.answer(x.id, x.ask.id, answered.length === 1 ? 'Deny' : 'Allow'); }
      if (done) return;
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  await loop();
  const me = (await hub.list()).find((x) => x.id === a.id)!;
  assert.ok(me.status === 'done' || me.status === 'error', me.status);
  assert.ok(me.turns > 3, 'turns were counted');
  assert.ok(me.usage.input > 0 && me.usage.cost! > 0, 'usage was reported');
  assert.ok(answered.length >= 1, 'it asked at least once');
  const kinds = new Set(events.filter((e): e is Extract<OrchEvent, { type: 'log' }> => e.type === 'log').map((e) => e.entry.kind));
  for (const k of ['think', 'tool', 'result', 'ask', 'answer', 'system']) assert.ok(kinds.has(k as never), `log has ${k}`);
  const log = await hub.log(a.id);
  assert.ok(log.length > 8, 'the agent has a log');
  // the first ask may have been a subagent's: the deny is in somebody's log
  assert.ok(hub.entries.some((l) => l.kind === 'answer' && l.text === 'Deny'), 'the deny was logged');
});

test('subagents hang off their parent and go when it is dismissed', async () => {
  const hub = fastHub(3, 2);
  const a = await hub.start({ name: 'Data', task: 'Scan', backend: 'mock' });
  await until(() => (hub.agents.get(a.id)?.children.length ?? 0) > 0);
  const kid = hub.agents.get(hub.agents.get(a.id)!.children[0])!;
  assert.equal(kid.parentId, a.id);
  assert.ok(kid.division === 'ops' || kid.division === 'science', kid.division);
  await hub.dismiss(a.id);
  assert.equal(hub.agents.size, 0, 'everyone left the deck');
});

test('pause holds a run, resume lets it go, stop ends it', async () => {
  const hub = fastHub(5, 0);
  const a = await hub.start({ name: 'Worf', task: 'Guard', backend: 'mock' });
  await until(() => (hub.agents.get(a.id)?.turns ?? 0) > 0);
  await hub.pause(a.id);
  assert.equal(hub.agents.get(a.id)!.status, 'paused');
  const turns = hub.agents.get(a.id)!.turns;
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(hub.agents.get(a.id)!.turns, turns, 'nothing moved while paused');
  await hub.resume(a.id);
  await until(() => hub.agents.get(a.id)!.turns > turns);
  await hub.stop(a.id);
  const s = hub.agents.get(a.id)!;
  assert.equal(s.status, 'done');
  assert.equal(s.outcome, 'Stopped');
});

test('send goes into the log and the agent heeds it', async () => {
  const hub = fastHub(9, 0);
  const a = await hub.start({ name: 'Troi', task: 'Sense', backend: 'mock' });
  await hub.send(a.id, 'Hurry up');
  const log = await hub.log(a.id);
  assert.ok(log.some((l) => l.kind === 'you' && l.text === 'Hurry up'));
  await until(() => (hub.entries.some((l) => l.agentId === a.id && l.kind === 'think' && l.text.includes('Hurry up'))));
  await hub.stop(a.id);
});

test('an unknown backend or agent is an error, not a crash', async () => {
  const hub = fastHub();
  await assert.rejects(hub.start({ name: 'x', task: 'y', backend: 'nope' }), /No such backend/);
  await assert.rejects(hub.send('nobody', 'hi'), /No agent/);
  const snap = await hub.snapshot();
  assert.equal(snap.type, 'snapshot');
  assert.equal((snap as { agents: AgentState[] }).agents.length, 0);
});

test('apps offer actions for an agent and act on it, with the deck in hand', async () => {
  const hub = fastHub(3);
  const seen: string[] = [];
  const app: App = {
    info: () => ({ id: 'probe', name: 'Probe', group: 'files', available: true }),
    actions: (a) => (a.cwd ? [{ app: 'probe', id: 'show', label: `Show ${a.name}` }] : []),
    act: async (a, action, deck) => { seen.push(`${a.name}:${action}`); deck.note(a.id, 'Probed'); await deck.stop(a.id); return 'probed'; },
  };
  const off: App = { info: () => ({ id: 'off', name: 'Off', group: 'files', available: false }), actions: () => [{ app: 'off', id: 'x', label: 'x' }], act: () => 'never' };
  hub.useApp('probe', app).useApp('off', off);
  assert.deepEqual((await hub.apps()).map((a) => `${a.id}:${a.available}`), ['probe:true', 'off:false']);
  const a = await hub.start({ name: 'Data', task: 'Look', backend: 'mock', cwd: '/tmp' });
  const b = await hub.start({ name: 'Worf', task: 'Look', backend: 'mock' });
  assert.deepEqual(await hub.actions(a.id), [{ app: 'probe', id: 'show', label: 'Show Data' }], 'only available apps, only what fits the agent');
  assert.deepEqual(await hub.actions(b.id), []);
  assert.equal(await hub.act(a.id, 'probe', 'show'), 'probed');
  assert.deepEqual(seen, ['Data:show']);
  const after = (await hub.list()).find((x) => x.id === a.id)!;
  assert.equal(after.status, 'done', 'the app stopped them through the deck');
  assert.ok((await hub.log(a.id)).some((e) => e.kind === 'system' && e.text === 'Probed'));
  await assert.rejects(hub.act(a.id, 'nope', 'x'), /No such app/);
  await hub.dismiss(b.id);
});
