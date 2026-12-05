// A request laid out: the tool's input as blocks, and as markdown for a window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blocks, requestMarkdown } from '../src/client/features/asks/blocks.js';

test('a Bash request shows why and the command; an Edit the file and the change; the rest as it comes', () => {
  assert.deepEqual(blocks({ input: { command: 'yarn test', description: 'Check it holds' } }), [{ label: 'why', body: 'Check it holds' }, { label: 'command', body: 'yarn test', kind: 'code' }]);
  const edit = blocks({ input: { file_path: 'a.ts', old_string: 'x = 1', new_string: 'x = 2' } });
  assert.deepEqual(edit.map((b) => `${b.label}:${b.kind || ''}`), ['file:', 'from:old', 'to:new']);
  assert.deepEqual(blocks({ input: { edits: [{ old_string: 'a', new_string: 'b' }], timeout: 5 } }).map((b) => b.label), ['edit 1 from', 'edit 1 to', 'timeout']);
  assert.deepEqual(blocks({ input: undefined }), []); assert.deepEqual(blocks({ input: {} }), []);
});

test('the markdown names who asks, the tool, the text, and fences the code blocks', () => {
  const md = requestMarkdown({ name: 'Riker' }, { text: 'Run it?', tool: 'Bash', input: { command: 'yarn test' } });
  assert.match(md, /^\*\*Riker\*\* asks to use \*\*Bash\*\*:\n\nRun it\?/);
  assert.match(md, /command:\n\n```\nyarn test\n```/);
});
