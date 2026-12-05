// The apps: what each offers a crew member, given where they are and what they have.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentState } from '../src/shared/orch.js';
import { folderApp } from '../src/server/apps/folder.js';
import { gitbutlerApp } from '../src/server/apps/gitbutler.js';
import { herdrApp } from '../src/server/apps/herdr.js';
import { terminalApp } from '../src/server/apps/terminal.js';

const agent = (over: Partial<AgentState>): AgentState => ({ id: 'a1', name: 'Riker', backend: 'claude-code', parentId: null, division: 'command', status: 'done', task: 't', startedAt: 0, updatedAt: 0, usage: { input: 0, output: 0 }, progress: null, turns: 0, tool: null, lastSaid: '', ask: null, children: [], open: [], ...over });

test('the terminal offers only ways back into a session, not every command a runner lists', async () => {
  const a = agent({ open: [{ label: 'Resume in terminal', command: 'cd x && claude --resume 1' }, { label: 'Show in herdr', command: 'herdr agent focus w1:p1' }, { label: 'Folder', command: 'cd x' }, { label: 'Web', url: 'https://x' }] });
  const acts = await terminalApp().actions(a);
  assert.equal(acts.length, 1); assert.match(acts[0].label, /^(Resume|Open) in /);
  assert.deepEqual(await terminalApp().actions(agent({})), []);
});

test('the folder offers a reveal only for a folder that exists', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ondeck-folder-'));
  const there = await folderApp().actions(agent({ cwd: dir }));
  assert.ok(there.some((x) => x.id === 'reveal') || !there.length, 'reveal, where the platform has a file manager');
  assert.deepEqual(await folderApp().actions(agent({ cwd: path.join(dir, 'nope') })), []);
  await assert.rejects(async () => folderApp().act(agent({}), 'reveal', { stop: async () => {}, note: () => {} }), /no folder/);
});

test('GitButler offers its GUI only inside a git repository', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ondeck-gb-'));
  assert.deepEqual(await gitbutlerApp().actions(agent({ cwd: dir })), []);
  mkdirSync(path.join(dir, '.git'));
  assert.deepEqual((await gitbutlerApp().actions(agent({ cwd: dir }))).map((x) => x.id), ['gui']);
  await assert.rejects(async () => gitbutlerApp().act(agent({ cwd: os.tmpdir() }), 'gui', { stop: async () => {}, note: () => {} }), /git repository/);
});

test('herdr offers a hand-off for a session with a resume command, a focus for its own agents, and refuses the rest', async () => {
  process.env.HERDR_SOCK = path.join(os.tmpdir(), 'ondeck-no-such.sock');
  const app = herdrApp();
  assert.deepEqual((await app.actions(agent({ open: [{ label: 'Resume', command: 'claude --resume 1' }] }))).map((x) => `${x.id}:${x.label}`), ['open:Open in herdr']);
  assert.deepEqual((await app.actions(agent({ status: 'working', open: [{ label: 'Resume', command: 'claude --resume 1' }] }))).map((x) => x.label), ['Hand to herdr']);
  assert.deepEqual((await app.actions(agent({ backend: 'herdr', sessionId: 'w1:p1' }))).map((x) => x.id), ['focus']);
  assert.deepEqual(await app.actions(agent({})), []);
  await assert.rejects(async () => app.act(agent({}), 'focus', { stop: async () => {}, note: () => {} }), /isn’t running/);
});
