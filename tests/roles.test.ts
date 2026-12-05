// A crew member's role: picked, or read off their subagents.
import test from 'node:test';
import assert from 'node:assert/strict';
import { roleFor } from '../src/client/features/crew/roles.js';

const tree: Record<string, string[]> = { lead: ['m1', 'w1'], m1: ['w2'], w1: [], w2: [], lone: [] };
const children = (id: string) => (tree[id] || []).map((k) => ({ id: k }));

test('nobody under them makes a worker, subagents a manager, subagents with subagents an orchestrator', () => {
  assert.equal(roleFor({ id: 'lone' }, children), 'worker');
  assert.equal(roleFor({ id: 'm1' }, children), 'manager');
  assert.equal(roleFor({ id: 'lead' }, children), 'orchestrator');
});

test('a picked role wins over what they do', () => {
  assert.equal(roleFor({ id: 'lone', role: 'orchestrator' }, children), 'orchestrator');
  assert.equal(roleFor({ id: 'lead', role: 'worker' }, children), 'worker');
});
