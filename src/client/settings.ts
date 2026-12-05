import type { Settings } from '../shared/types';

const KEY = 'ondeck.settings.v1';

export function defaults(): Settings {
  return {
    version: 1,
    autoEngage: false,
    alert: 'auto',
    era: 'tng',
    theme: 'system',
    quality: 'high',
    audio: { master: 0.7, sfx: 0.8, ambience: 0.5, music: 0.3 },
    showThoughts: true,
    crew: {},
    backend: 'mock',
    cwd: '',
    model: '',
    authorization: 'ask',
    mockSpeed: 2,
    recentTasks: [],
    recentFolders: [],
    hiddenApps: [],
    gitbutler: false,
    menuSide: 'right',
    crewBody: 'auto',
  };
}

export function loadSettings(): Settings {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<Settings> | null;
    if (!raw) return d;
    return { ...d, ...raw, audio: { ...d.audio, ...raw.audio }, crew: { ...raw.crew }, recentTasks: raw.recentTasks || [], recentFolders: raw.recentFolders || [], hiddenApps: raw.hiddenApps || [] };
  } catch { return d; }
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}
