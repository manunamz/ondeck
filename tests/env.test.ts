// The .env reader: new keys set, set keys kept, quotes and comments handled, read once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from '../src/server/env.js';

test('reads a .env into process.env without clobbering what is set', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ondeck-env-'));
  const file = path.join(dir, '.env');
  writeFileSync(file, '# a comment\nONDECK_T_NEW=hello\nONDECK_T_KEPT=override\nONDECK_T_Q="with spaces" # trailing\nexport ONDECK_T_EXP=1\nONDECK_T_EMPTY=\nnot a line\n');
  process.env.ONDECK_T_KEPT = 'keep';
  loadEnv(file);
  assert.equal(process.env.ONDECK_T_NEW, 'hello');
  assert.equal(process.env.ONDECK_T_KEPT, 'keep');
  assert.equal(process.env.ONDECK_T_Q, 'with spaces');
  assert.equal(process.env.ONDECK_T_EXP, '1');
  assert.equal(process.env.ONDECK_T_EMPTY, '');
  writeFileSync(file, 'ONDECK_T_LATER=2\n');
  loadEnv(file);
  assert.equal(process.env.ONDECK_T_LATER, undefined, 'read once per process');
});
