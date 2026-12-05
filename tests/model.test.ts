// The model runner, on a stand-in model: it reads with a tool, asks before an edit, honors the
// answer, and reports; its folder is a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Hub } from '../src/shared/hub.js';
import { modelRunner } from '../src/server/plugins/model.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (fn: () => Promise<boolean> | boolean, ms = 4000) => { const t0 = Date.now(); while (!(await fn()) && Date.now() - t0 < ms) await wait(20); return fn(); };

test('with no local server and no keys, the runner says so', async () => {
  const save = { ...process.env };
  delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.MODEL_ENGINE;
  process.env.MODEL_BASE_URL = 'http://127.0.0.1:1/v1';
  try {
    const info = await modelRunner().info();
    assert.equal(info.available, false);
    assert.match(info.note || '', /No model found/);
  } finally { process.env = save; }
});

test('a stand-in model reads with a tool, asks before editing, and ends with the report', async () => {
  // a fake OpenAI-compatible server: step 1 calls read_file, step 2 edit_file, step 3 done
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ondeck-model-'));
  writeFileSync(path.join(dir, 'a.txt'), 'hello deck\n');
  let step = 0;
  const { createServer } = await import('node:http');
  const server = createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      if (req.url?.endsWith('/models')) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ data: [{ id: 'fake-1' }] })); return; }
      step++;
      const call = (name: string, args: Record<string, unknown>) => ({ choices: [{ index: 0, finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: `c${step}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
      const out = step === 1 ? call('read_file', { path: 'a.txt' }) : step === 2 ? call('edit_file', { path: 'a.txt', old_string: 'deck', new_string: 'bridge' }) : step === 3 ? call('done', { report: 'Renamed it.' }) : { choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'Done.' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ id: 'x', object: 'chat.completion', created: 0, model: 'fake-1', ...out }));
      void body;
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const save = { ...process.env };
  process.env.MODEL_ENGINE = 'local'; process.env.MODEL_BASE_URL = `http://127.0.0.1:${port}/v1`;
  try {
    const hub = new Hub().use('model', modelRunner());
    await hub.backends();
    const a = await hub.start({ name: 'Fake', task: 'Rename deck to bridge in a.txt', backend: 'model', model: 'fake-1', cwd: dir, division: 'ops', authorization: 'ask' });
    const me = async () => (await hub.list()).find((x) => x.id === a.id)!;
    assert.ok(await until(async () => !!(await me()).ask), 'it asks before the edit');
    const ask = (await me()).ask!;
    assert.equal(ask.tool, 'Edit'); assert.match(ask.text, /a\.txt/);
    assert.ok((await hub.log(a.id)).some((e) => e.kind === 'tool' && /a\.txt/.test(e.text)), 'the read was logged');
    await hub.answer(a.id, ask.id, 'Allow');
    assert.ok(await until(async () => (await me()).status === 'done'), 'it finishes');
    assert.equal(readFileSync(path.join(dir, 'a.txt'), 'utf8'), 'hello bridge\n');
    assert.equal((await me()).report, 'Renamed it.');
    assert.ok((await me()).usage.input > 0, 'usage counted');
  } finally { process.env = save; server.close(); }
});
