// The size guard: no source file grows past a line budget (docs/code-layout.md). The files are
// the ones git knows about under src/, never a walk of the folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const BUDGET = 600;
/** Files that may stay over the budget, each with the most lines it may have. Empty, and to stay so. */
const CEILINGS: Readonly<Record<string, number>> = {};

function sources(): string[] {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'src'], { cwd: root, encoding: 'utf8' });
  return [...new Set(out.split('\0'))].filter((f) => /\.(ts|css)$/.test(f) && existsSync(path.join(root, f))).sort();
}
function linesOf(file: string): number {
  const text = readFileSync(path.join(root, file), 'utf8');
  return text ? text.split('\n').length - (text.endsWith('\n') ? 1 : 0) : 0;
}

test(`no source file is over ${BUDGET} lines`, () => {
  const files = sources();
  assert.ok(files.length > 30, `found only ${files.length} source files under src/`);
  const over = files.filter((f) => linesOf(f) > (CEILINGS[f] ?? BUDGET)).map((f) => `${f} is ${linesOf(f)} lines`);
  assert.equal(over.length, 0, `\n${over.join('\n')}\nSplit along the seams instead (docs/code-layout.md).`);
});
