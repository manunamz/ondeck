/**
 * A request laid out: the tool's input as labelled blocks, the way each tool's input reads best (the
 * command, the file and the change, the pattern…), and the whole request as markdown for a window.
 * Pure, so it's tested.
 */
import type { AgentState, Ask } from '../../../shared/orch';

const str = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));

export interface Block { label: string; body: string; kind?: 'code' | 'old' | 'new' }

/** The tool's input as blocks: a label and a body. */
export function blocks(ask: Pick<Ask, 'input'>): Block[] {
  const input = ask.input as Record<string, unknown> | undefined;
  if (!input || typeof input !== 'object' || !Object.keys(input).length) return [];
  const out: Block[] = [];
  const { command, description, file_path, old_string, new_string, content, pattern, path, query, url, prompt, edits, ...rest } = input;
  if (description) out.push({ label: 'why', body: str(description) });
  if (command) out.push({ label: 'command', body: str(command), kind: 'code' });
  if (file_path) out.push({ label: 'file', body: str(file_path) });
  if (old_string !== undefined) out.push({ label: 'from', body: str(old_string), kind: 'old' });
  if (new_string !== undefined) out.push({ label: 'to', body: str(new_string), kind: 'new' });
  if (content !== undefined) out.push({ label: 'content', body: str(content), kind: 'code' });
  if (Array.isArray(edits)) for (const [i, e] of (edits as Record<string, unknown>[]).entries()) { out.push({ label: `edit ${i + 1} from`, body: str(e.old_string), kind: 'old' }); out.push({ label: `edit ${i + 1} to`, body: str(e.new_string), kind: 'new' }); }
  for (const [k, v] of [['pattern', pattern], ['path', path], ['query', query], ['url', url], ['prompt', prompt]] as const) if (v !== undefined) out.push({ label: k, body: str(v), kind: k === 'prompt' ? 'code' : undefined });
  for (const [k, v] of Object.entries(rest)) if (v !== undefined && v !== null) out.push({ label: k, body: str(v), kind: typeof v === 'object' ? 'code' : undefined });
  return out;
}

/** The whole request as markdown, for the window. */
export function requestMarkdown(a: Pick<AgentState, 'name'>, ask: Pick<Ask, 'text' | 'tool' | 'input'>) {
  const parts = [`**${a.name}** asks${ask.tool ? ` to use **${ask.tool}**` : ''}:\n\n${ask.text}`];
  for (const b of blocks(ask)) parts.push(b.kind ? `${b.label}:\n\n\`\`\`\n${b.body}\n\`\`\`` : `${b.label}: ${b.body}`);
  return parts.join('\n\n');
}
