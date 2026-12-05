// The folder browser: a glass dialog over the engage form that walks this computer's folders
// (through the server) when the computer's own picker isn't there. Resolves to a path, or null.
import { listFolders, type FolderList } from '../../folders';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

export function browseFolders(root: HTMLElement, start?: string): Promise<string | null> {
  const el = document.createElement('div');
  el.className = 'dialog-wrap';
  el.innerHTML = `<div class="dialog-backdrop"></div><div class="dialog glass folders" role="dialog">
    <h2>Folder</h2>
    <div class="where"><button type="button" class="ghost up" title="Up one">↑</button><input class="path" spellcheck="false" aria-label="Folder path"></div>
    <div class="chips"></div>
    <div class="list" role="listbox"></div>
    <div class="acts"><button type="button" class="ghost" data-cancel>Belay that</button><button type="button" class="primary" data-pick>Make it so</button></div>
  </div>`;
  root.appendChild(el);
  const pathEl = el.querySelector<HTMLInputElement>('.path')!, list = el.querySelector<HTMLElement>('.list')!, chips = el.querySelector<HTMLElement>('.chips')!, up = el.querySelector<HTMLButtonElement>('.up')!;
  let here: FolderList | null = null;

  async function go(to?: string) {
    list.innerHTML = '<p class="note">Looking…</p>';
    const f = await listFolders(to);
    if (!f) { list.innerHTML = '<p class="note">No server to look with: type the path.</p>'; return; }
    here = f;
    pathEl.value = f.path;
    up.disabled = !f.parent;
    chips.innerHTML = f.suggestions.map((s) => `<button type="button" data-go="${esc(s.path)}" class="${s.path === f.path ? 'on' : ''}">${esc(s.name)}</button>`).join('');
    list.innerHTML = f.dirs.length ? f.dirs.map((d) => `<button type="button" role="option" data-go="${esc(d.path)}">📁 ${esc(d.name)}</button>`).join('') : '<p class="note">No folders in here. Make it so to pick this one.</p>';
  }

  return new Promise((resolve) => {
    const done = (v: string | null) => { el.remove(); resolve(v); };
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-go]');
      if (b) { void go(b.dataset.go); return; }
      if (t.closest('[data-cancel]') || t.classList.contains('dialog-backdrop')) done(null);
      else if (t.closest('[data-pick]')) done(pathEl.value.trim() || here?.path || null);
      else if (t.closest('.up') && here?.parent) void go(here.parent);
    });
    pathEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void go(pathEl.value.trim()); } });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
    void go(start || undefined);
    setTimeout(() => pathEl.focus(), 50);
  });
}
