// The report renderer: markdown-it with the GitHub flavour (tables, strikethrough, autolinks,
// task lists, footnotes, alerts) and KaTeX for math ($…$ and $$…$$). Raw HTML in a report is
// escaped rather than rendered, and links are only ever http(s) or mailto, so what the crew write
// can't put script on the page. The KaTeX stylesheet is loaded by whoever opens the window.
import { alert } from '@mdit/plugin-alert';
import { footnote } from '@mdit/plugin-footnote';
import { katex } from '@mdit/plugin-katex';
import { tasklist } from '@mdit/plugin-tasklist';
import MarkdownIt from 'markdown-it';

let md: MarkdownIt | null = null;
function make() {
  const m = new MarkdownIt({ html: false, linkify: true, typographer: false, breaks: true })
    .use(footnote)
    .use(tasklist, { disabled: true })
    .use(alert)
    .use(katex, { throwOnError: false, output: 'html' });
  // links open elsewhere
  const link = m.renderer.rules.link_open || ((tokens, i, opts, _env, self) => self.renderToken(tokens, i, opts));
  m.renderer.rules.link_open = (tokens, i, opts, env, self) => { tokens[i].attrSet('target', '_blank'); tokens[i].attrSet('rel', 'noopener noreferrer'); return link(tokens, i, opts, env, self); };
  return m;
}

/** The report as HTML. */
export function renderMarkdown(text: string): string {
  md ||= make();
  return md.render(text.replace(/\r\n?/g, '\n'));
}
