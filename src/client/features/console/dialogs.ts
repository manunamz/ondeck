// The glass dialogs: engage a new crew member, and the yes/no that answers "Make it so".
import type { AgentSpec, BackendInfo, Division, Authorization } from '../../../shared/orch';
import { DIVISIONS, AUTHORIZATION, ROLES, type Role } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import { listFolders, pickFolder } from '../../folders';
import { browseFolders } from './folders';
import { DEMO, demoShort } from '../../demo';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
const NAMES = ['Riker', 'Data', 'Worf', 'Troi', 'LaForge', 'Crusher', 'Yar', 'Wesley', 'Guinan', 'Ro', 'Barclay', 'Ogawa', 'Sulu', 'Uhura', 'Chekov', 'Scotty', 'Bones', 'Chapel', 'Rand', 'Saavik', 'Dax', 'Kira', 'Odo', 'Bashir', 'Nog', 'Seven', 'Torres', 'Paris', 'Tuvok', 'Kim', 'Neelix', 'Kes'];

/** The engage form's one picker: every model, grouped by the runner it runs on; apps are elsewhere. */
const OTHER = '…';
function modelOptions(backends: BackendInfo[], backend: string, model: string) {
  return backends.filter((b) => !b.adoptOnly).map((b) => {
    const models = b.can.includes('models') && b.models?.length ? b.models : [];
    const opts = models.length ? [...models.map((m) => [m, m] as const), ['', 'default model'] as const, [OTHER, 'another model…'] as const] : [['', b.name] as const];
    const sel = (m: string) => (b.id === backend && (m === model || (m === OTHER && model && !models.includes(model))) ? 'selected' : '');
    const items = opts.map(([m, label]) => `<option value="${esc(b.id)}|${esc(m)}" ${sel(m)} ${b.available ? '' : 'disabled'}>${esc(label)}</option>`).join('');
    return `<optgroup label="${esc(b.name)}${b.available ? '' : ' (not here)'}">${items}</optgroup>`;
  }).join('');
}

/** A name nobody on deck has. */
export const freshName = (taken: string[]) => NAMES.find((n) => !taken.includes(n)) || `Ensign ${taken.length + 1}`;

function open(root: HTMLElement, html: string) {
  const el = document.createElement('div');
  el.className = 'dialog-wrap';
  el.innerHTML = `<div class="dialog-backdrop"></div><div class="dialog glass" role="dialog">${html}</div>`;
  root.appendChild(el);
  return el;
}

/** The markdown renderer and KaTeX's stylesheet, loaded the first time a report opens (they're a good part of the bundle). */
const renderer = () => Promise.all([import('./markdown'), import('katex/dist/katex.min.css')]).then(([m]) => m.renderMarkdown);

/** An agent's report in full: rendered as markdown (GitHub flavour, with math), or plain as it came, with a copy button. */
export function showReport(root: HTMLElement, title: string, text: string) {
  const el = open(root, `<h2>${esc(title)}</h2><div class="report md"><pre class="report">${esc(text)}</pre></div><pre class="report" hidden>${esc(text)}</pre><div class="acts"><button type="button" class="ghost" data-plain>Plain</button><button type="button" class="ghost" data-copy>Copy</button><button type="button" class="primary" data-close>Dismiss</button></div>`);
  el.querySelector('.dialog')!.classList.add('wide');
  const close = () => el.remove();
  const md = el.querySelector<HTMLElement>('.report.md')!, pre = el.querySelector<HTMLElement>('.dialog > pre.report')!;
  renderer().then((render) => { if (md.isConnected) md.innerHTML = render(text); }).catch(() => { /* the plain text is already there */ });
  el.querySelector<HTMLButtonElement>('[data-plain]')!.addEventListener('click', (e) => { const plain = !pre.hidden; pre.hidden = plain; md.hidden = !plain; (e.currentTarget as HTMLButtonElement).textContent = plain ? 'Plain' : 'Rendered'; });
  el.querySelector('[data-close]')!.addEventListener('click', close);
  el.querySelector('.dialog-backdrop')!.addEventListener('click', close);
  el.querySelector<HTMLButtonElement>('[data-copy]')!.addEventListener('click', (e) => { void navigator.clipboard?.writeText(text); (e.currentTarget as HTMLButtonElement).textContent = 'Copied'; });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  setTimeout(() => el.querySelector<HTMLButtonElement>('[data-close]')!.focus(), 50);
}

/** The engage form: a task, who takes it, where, on what. Resolves to the spec, or null. */
export function engageForm(root: HTMLElement, { ctx, backends, task = '' }: { ctx: Ctx; backends: BackendInfo[]; task?: string }): Promise<AgentSpec | null> {
  const s = ctx.settings;
  const taken = (window as unknown as { __ondeck?: { names?: () => string[] } }).__ondeck?.names?.() || [];
  const ready = backends.filter((b) => b.available);
  const def = ready.find((b) => b.id === s.backend) || ready[0] || backends[0];
  const el = open(root, `
    <h2>Engage</h2>
    <form class="engage">
      <label><span>Orders</span><textarea name="task" rows="3" placeholder="What should they do?" required>${esc(task)}</textarea></label>
      <div class="row">
        <label><span>Name</span><input name="name" value="${esc(freshName(taken))}" maxlength="24"></label>
        <label><span>Division</span><select name="division">${DIVISIONS.map((d) => `<option value="${d}">${d}</option>`).join('')}</select></label>
        <label><span>Role</span><select name="role" title="Their pips: one for a worker, two for a manager, three for an orchestrator">${ROLES.map((r) => `<option value="${r.id}" ${r.id === 'worker' ? 'selected' : ''}>${r.label}: ${r.hint}</option>`).join('')}</select></label>
      </div>
      <div class="row">
        <label><span>Model</span><select name="pick">${modelOptions(backends, def?.id || '', s.model)}</select></label>
        <label class="model" hidden><span>Which</span><input name="model" value="${esc(s.model)}" placeholder="the model's name"></label>
      </div>
      <label class="cwd"><span>Folder</span><div class="folder"><input name="cwd" list="folders" value="${esc(s.cwd)}" placeholder="the project folder (on this computer)"><button type="button" class="ghost" data-browse title="Pick a folder">Browse…</button></div><datalist id="folders"></datalist></label>
      <label class="authorization"><span>Authorization</span><select name="authorization">${AUTHORIZATION.map((t) => `<option value="${t.id}" ${t.id === s.authorization ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
      <p class="note"></p>
      <div class="acts"><button type="button" class="ghost" data-cancel>Belay that</button><button type="submit" class="primary">Engage</button></div>
    </form>`);
  const form = el.querySelector<HTMLFormElement>('form')!;
  const note = el.querySelector<HTMLElement>('.note')!, cwd = el.querySelector<HTMLElement>('label.cwd')!, model = el.querySelector<HTMLElement>('label.model')!, authorization = el.querySelector<HTMLElement>('label.authorization')!;
  // the pick is "runner|model": the runner it lands on sets what else the form asks
  const picked = () => { const [backend, ...rest] = (form.elements.namedItem('pick') as HTMLSelectElement).value.split('|'); return { backend, model: rest.join('|') }; };
  const showBackend = () => {
    const { backend, model: m } = picked();
    const b = backends.find((x) => x.id === backend);
    if (DEMO) note.innerHTML = demoShort('only the scripted crew can be engaged here.').replace('data-live', 'data-live="Engaging Claude Code, Codex, Gemini CLI or herdr"'); else note.textContent = b?.note || b?.blurb || '';
    cwd.hidden = !b?.can.includes('cwd'); authorization.hidden = !b?.can.includes('authorization');
    model.hidden = m !== OTHER;   // "another model…" asks for its name
  };
  showBackend();
  form.addEventListener('change', (e) => { if ((e.target as HTMLElement).getAttribute('name') === 'pick') showBackend(); });
  // the folder: recent ones and the usual places in the dropdown; Browse opens the computer's picker, or the deck's own
  const cwdInput = form.querySelector<HTMLInputElement>('input[name=cwd]')!, browse = form.querySelector<HTMLButtonElement>('[data-browse]')!;
  const folderList = el.querySelector<HTMLDataListElement>('#folders')!;
  folderList.innerHTML = s.recentFolders.map((f) => `<option value="${esc(f)}">`).join('');
  void listFolders().then((f) => {
    if (!f) { browse.hidden = true; return; }
    const seen = new Set(s.recentFolders);
    folderList.innerHTML += f.suggestions.concat(f.dirs).filter((d) => !seen.has(d.path) && seen.add(d.path)).map((d) => `<option value="${esc(d.path)}">${esc(d.name)}</option>`).join('');
  });
  browse.addEventListener('click', async () => {
    browse.disabled = true;
    const picked = await pickFolder(cwdInput.value);
    browse.disabled = false;
    const v = picked === 'unsupported' ? await browseFolders(root, cwdInput.value) : picked;
    if (v) { cwdInput.value = v; cwdInput.focus(); }
  });
  setTimeout(() => form.querySelector<HTMLTextAreaElement>('textarea')!.focus(), 50);
  return new Promise((resolve) => {
    const done = (v: AgentSpec | null) => { el.remove(); resolve(v); };
    el.querySelector('[data-cancel]')!.addEventListener('click', () => done(null));
    el.querySelector('.dialog-backdrop')!.addEventListener('click', () => done(null));
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) form.requestSubmit(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const { backend, model: m } = picked();
      const cwdV = String(f.get('cwd') || '').trim() || undefined;
      done({ task: String(f.get('task')).trim(), name: String(f.get('name')).trim() || freshName(taken), division: f.get('division') as Division, role: f.get('role') as Role, backend, cwd: cwdV, isolate: s.gitbutler && cwdV && backends.find((b) => b.id === backend)?.can.includes('cwd') ? 'gitbutler' : undefined, model: (m === OTHER ? String(f.get('model') || '').trim() : m) || undefined, authorization: (f.get('authorization') as Authorization) || undefined });
    });
  });
}

/** Yes or no. The yes says "Make it so". */
export function confirm(root: HTMLElement, title: string, body = ''): Promise<boolean> {
  const el = open(root, `<h2>${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ''}<div class="acts"><button type="button" class="ghost" data-no>Belay that</button><button type="button" class="primary" data-yes>Make it so</button></div>`);
  return new Promise((resolve) => {
    const done = (v: boolean) => { el.remove(); resolve(v); };
    el.querySelector('[data-yes]')!.addEventListener('click', () => done(true));
    el.querySelector('[data-no]')!.addEventListener('click', () => done(false));
    el.querySelector('.dialog-backdrop')!.addEventListener('click', () => done(false));
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } if (e.key === 'Enter') done(true); });
    (el.querySelector('[data-yes]') as HTMLElement).focus();
  });
}
