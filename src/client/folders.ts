// The server's folders (src/server/folders.ts), for the engage form: a listing to browse, and the
// computer's own folder picker. Both fail quietly when there's no server (the hosted demo).
export interface FolderEntry { name: string; path: string }
export interface FolderList { path: string; parent: string | null; home: string; dirs: FolderEntry[]; suggestions: FolderEntry[] }

export async function listFolders(at?: string): Promise<FolderList | null> {
  try {
    const r = await fetch(`/api/folders${at ? `?path=${encodeURIComponent(at)}` : ''}`, { signal: AbortSignal.timeout(4000) });
    return r.ok ? ((await r.json()) as FolderList) : null;
  } catch { return null; }
}

/** The computer's folder dialog: a path, null when cancelled, 'unsupported' when there's none here. */
export async function pickFolder(start?: string): Promise<string | null | 'unsupported'> {
  try {
    const r = await fetch('/api/folders/pick', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ start: start || '' }) });
    if (!r.ok) return 'unsupported';
    const b = (await r.json()) as { path: string | null; unsupported?: boolean };
    return b.unsupported ? 'unsupported' : b.path;
  } catch { return 'unsupported'; }
}
