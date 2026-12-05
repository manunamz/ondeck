// The herdr socket link, against a stand-in that behaves as herdr does: one answer per connection,
// then the hang-up; a subscription that stays open and pushes events.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { HerdrLink } from '../src/server/herdr-sock.js';

function fakeHerdr(sock: string) {
  const subs: net.Socket[] = [];
  const server = net.createServer((c) => {
    let buf = '';
    c.on('data', (d) => {
      buf += d; const lines = buf.split('\n'); buf = lines.pop()!;
      for (const line of lines) {
        const m = JSON.parse(line);
        if (m.method === 'ping') { c.write(`${JSON.stringify({ id: m.id, result: { type: 'pong' } })}\n`); c.end(); }
        else if (m.method === 'events.subscribe') { c.write(`${JSON.stringify({ id: m.id, result: { type: 'ok' } })}\n`); subs.push(c); }
        else { c.write(`${JSON.stringify({ id: m.id, error: { code: 'nope', message: `no method ${m.method}` } })}\n`); c.end(); }
      }
    });
  });
  return { server, listen: () => new Promise<void>((r) => server.listen(sock, r)), push: (e: unknown) => { for (const s of subs) s.write(`${JSON.stringify(e)}\n`); }, close: () => new Promise<void>((r) => server.close(() => r())) };
}

test('calls each get their own connection and answer; errors come back as errors; a subscription stays open and delivers events', async () => {
  const sock = path.join(os.tmpdir(), `ondeck-herdr-${process.pid}.sock`);
  process.env.HERDR_SOCK = sock;
  const h = fakeHerdr(sock); await h.listen();
  try {
    const link = new HerdrLink();
    assert.deepEqual(await link.call('ping'), { type: 'pong' });
    assert.deepEqual(await link.call('ping'), { type: 'pong' }, 'a second call, on a fresh connection');
    await assert.rejects(link.call('agent.nope'), /no method agent\.nope/);
    const got: string[] = [];
    link.onEvent = (kind, data) => got.push(`${kind}:${JSON.stringify(data)}`);
    await link.listen([{ type: 'pane.agent_detected' }]);
    assert.ok(link.listening);
    h.push({ event: 'pane.agent_detected', data: { pane_id: 'w1:p1' } });
    await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(got, ['pane.agent_detected:{"pane_id":"w1:p1"}']);
    assert.deepEqual(await link.call('ping'), { type: 'pong' }, 'calls still work while listening');
    link.stopListening();
    assert.equal(link.listening, false);
  } finally { await h.close(); }
});

test('with nothing listening, a call fails cleanly', async () => {
  process.env.HERDR_SOCK = path.join(os.tmpdir(), `ondeck-herdr-none-${process.pid}.sock`);
  await assert.rejects(new HerdrLink().call('ping'), /ENOENT|ECONNREFUSED|went away/);
});
