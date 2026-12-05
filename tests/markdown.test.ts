// The report renderer: GitHub-flavoured markdown with math, and nothing a report says can put
// script or a bad link on the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../src/client/features/console/markdown.js';

const flat = (s: string) => renderMarkdown(s).replace(/\n/g, '');

test('the GitHub flavour renders: tables, task lists, strikethrough, footnotes, alerts, autolinks', () => {
  const html = flat('| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n- [ ] not yet\n\n~~old~~ new, see https://example.com and a note[^1].\n\n> [!NOTE]\n> Mind the gap.\n\n[^1]: The note.');
  assert.match(html, /<table><thead><tr><th>a<\/th><th>b<\/th><\/tr><\/thead><tbody><tr><td>1<\/td><td>2<\/td><\/tr><\/tbody><\/table>/);
  assert.match(html, /<input[^>]*checked[^>]*>[^<]*done/);
  assert.match(html, /<s>old<\/s> new/);
  assert.match(html, /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">https:\/\/example\.com<\/a>/);
  assert.match(html, /footnote-ref/); assert.match(html, /class="footnotes"/); assert.match(html, /The note\./);
  assert.match(html, /markdown-alert-note/); assert.match(html, /Mind the gap\./);
});

test('headings, lists, code and emphasis', () => {
  const html = flat('# Done\n\n- Read `a.ts` and **fixed** it\n  - all *green*\n\n1. first\n2. second\n\n```ts\nconst x = 1 < 2;\n```\n\n> a note');
  assert.match(html, /<h1>Done<\/h1>/);
  assert.match(html, /<ul><li>Read <code>a\.ts<\/code> and <strong>fixed<\/strong> it<ul><li>all <em>green<\/em><\/li><\/ul><\/li><\/ul>/);
  assert.match(html, /<ol><li>first<\/li><li>second<\/li><\/ol>/);
  assert.match(html, /<pre><code class="language-ts">const x = 1 &lt; 2;<\/code><\/pre>/);
  assert.match(html, /<blockquote><p>a note<\/p><\/blockquote>/);
});

test('math renders through KaTeX, inline and display', () => {
  const html = flat('Euler: $e^{i\\pi} + 1 = 0$\n\n$$\\int_0^1 x^2\\,dx = \\tfrac13$$');
  assert.match(html, /class="katex"/);
  assert.match(html, /katex-display/);
  assert.doesNotMatch(html, /e\^\{i\\pi\}/, 'the TeX source is rendered, not shown');
});

test('nothing a report says reaches the page as markup', () => {
  const html = renderMarkdown('<script>alert(1)</script> [x](javascript:alert(1)) <img src=x onerror=alert(1)> `<b>`');
  assert.doesNotMatch(html, /<script|<img|href="javascript/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<code>&lt;b&gt;<\/code>/);
});
