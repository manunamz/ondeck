/**
 * Settings: the deck (alert, era, theme, graphics, sound), the crew's looks (by name), where
 * new agents run, and which apps the console's toolbar offers. A change saves straight away and goes out on ctx.changes.
 */
import type { Ctx, SettingsChange } from '../../core/context';
import type { Parts } from '../../core/parts';
import type { Alert, Era, Quality, Theme, WispLook } from '../../../shared/types';
import { LOOK_OPTIONS, lookFor, shapeOptions } from '../crew/look';
import { preferGhostCrew, wispsAvailable } from '../crew/wisp';
import { defaults } from '../../settings';
import { DEMO, demoShort } from '../../demo';
import { APP_GROUPS } from '../../../shared/orch';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
type TabId = 'deck' | 'crew' | 'runners' | 'apps';
const TABS: [TabId, string][] = [['deck', 'Deck'], ['crew', 'Crew'], ['runners', 'Runners'], ['apps', 'Apps']];

export function installSettings(ctx: Ctx, parts: Pick<Parts, 'bridge'>) {
  const s = ctx.settings;
  const root = document.querySelector<HTMLElement>('#settings')!;
  let tab: TabId = 'deck';
  let who = '';
  root.innerHTML = `<div class="dialog-backdrop" data-close></div><div class="panel glass" role="dialog" aria-label="Settings"><header><h2>Settings</h2><nav>${TABS.map(([k, n]) => `<button data-tab="${k}">${n}</button>`).join('')}</nav><button class="x" data-close aria-label="Close">✕</button></header><div class="body"></div><footer><span class="saved">Changes save as you make them.</span><button class="primary" data-close>Make it so</button></footer></div>`;
  const body = root.querySelector<HTMLElement>('.body')!;
  const isOpen = () => root.classList.contains('open');
  const commit = (kind: SettingsChange) => { ctx.save(); ctx.changes.emit(kind); };

  const chips = <T extends string>(name: string, opts: Record<string, string> | readonly T[], cur: string) => {
    const list = Array.isArray(opts) ? opts.map((o) => [o, o] as const) : Object.entries(opts as Record<string, string>);
    return `<div class="chips" data-chips="${name}">${list.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${v === cur ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  };
  const swatches = (name: string, colors: readonly string[], cur: string) => `<div class="sw" data-chips="${name}">${colors.map((c) => `<button type="button" data-v="${c}" style="background:${c}" class="${c === cur ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>`;

  function render() {
    for (const b of root.querySelectorAll<HTMLElement>('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
    if (tab === 'deck') body.innerHTML = `
      <section><h3>Alert</h3><p class="hint">Auto goes yellow while anyone's working and red when someone errors or needs you.</p>${chips('alert', { auto: 'Auto', green: 'Green', yellow: 'Yellow', red: 'Red' }, s.alert)}</section>
      <section><h3>Uniforms</h3>${chips('era', { tng: 'TNG (red command, gold ops, blue science)', tos: 'TOS (gold command, red ops, blue science)' }, s.era)}</section>
      <section><h3>Theme</h3>${chips('theme', { system: 'System', dark: 'Dark', light: 'Light' }, s.theme)}</section>
      <section><h3>Menu</h3>${chips('menuSide', { right: 'On the right', left: 'On the left' }, s.menuSide)}</section>
      <section><h3>Graphics</h3>${chips('quality', { low: 'Low', medium: 'Medium', high: 'High' }, s.quality)}</section>
      <section><h3>Sound</h3>${(['master', 'sfx', 'ambience', 'music'] as const).map((k) => `<label class="range"><span>${k}</span><input type="range" min="0" max="1" step="0.05" data-audio="${k}" value="${s.audio[k]}"></label>`).join('')}</section>
      <section><h3>Deck</h3><label class="check"><input type="checkbox" data-k="showThoughts" ${s.showThoughts ? 'checked' : ''}> Show the crew's thoughts in the log</label><label class="check"><input type="checkbox" data-k="autoEngage" ${s.autoEngage ? 'checked' : ''}> Skip the title screen next time</label></section>
      <section><button class="ghost" data-reset>Reset everything</button></section>`;
    else if (tab === 'crew') {
      const names = [...new Set([...parts.bridge.agents().map((a) => a.name), ...Object.keys(s.crew)])];
      if (!names.includes(who)) who = names[0] || '';
      const a = parts.bridge.agents().find((x) => x.name === who);
      const look: WispLook | null = who ? lookFor(who, a?.division || 'ops', s.era, s.crew[who]) : null;
      body.innerHTML = `
        ${wispsAvailable() ? `<section><h3>Crew</h3><p class="hint">The wisps are yours; a clone of the deck gets its ghosts. See them here.</p>${chips('crewBody', { auto: 'Wisps', ghost: 'Ghosts' }, s.crewBody)}</section>` : ''}
        <section><h3>Who</h3>${names.length ? chips('who', Object.fromEntries(names.map((n) => [n, n])), who) : '<p class="hint">Engage someone first; their look is theirs to keep, by name.</p>'}</section>
        ${look ? `
        <section><h3>Body</h3>${chips('look:shape', LOOK_OPTIONS.shape, look.shape)}${swatches('look:body', LOOK_OPTIONS.colors, look.body)}</section>
        <section><h3>Division</h3>${chips('look:division', { command: 'Command', ops: 'Ops', science: 'Science' }, look.division || 'ops')}</section>
        <section><h3>Eyes</h3>${chips('look:eyes', LOOK_OPTIONS.eyes, look.eyes)}<label class="check"><input type="checkbox" data-look="glasses" ${look.glasses ? 'checked' : ''}> Glasses</label></section>
        <section><h3>Head</h3>${chips('look:hat', LOOK_OPTIONS.hat, look.hat)}</section>
        <section><h3>Light</h3>${chips('look:light', LOOK_OPTIONS.light, look.light)}</section>
        <section><h3>Neck</h3>${chips('look:neck', LOOK_OPTIONS.neck, look.neck)}</section>
        <section><h3>Carry</h3>${chips('look:carry', LOOK_OPTIONS.carry, look.carry)}</section>
        <section><h3>Stand</h3>${chips('look:feet', LOOK_OPTIONS.feet, look.feet)}</section>
        <section><label class="range"><span>height</span><input type="range" min="0.85" max="1.15" step="0.01" data-look="height" value="${look.height}"></label><label class="range"><span>build</span><input type="range" min="0.85" max="1.2" step="0.01" data-look="build" value="${look.build}"></label></section>
        <section><button class="ghost" data-forget>Back to the dice for ${esc(who)}</button></section>` : ''}`;
    } else if (tab === 'runners') body.innerHTML = `
      <section><h3>Where the crew runs</h3><p class="hint">${parts.bridge.remote ? 'The local server is up: runners found on this computer are listed.' : DEMO ? demoShort('there is no server, so only the scripted crew is here.').replace('data-live', 'data-live="A runner on this computer"') : 'No local server, so only the scripted crew is here. Run <code>yarn dev</code> for real runners.'}</p>
      <ul class="runners">${parts.bridge.backends().map((b) => `<li class="${b.available ? 'ok' : ''}"><b>${esc(b.name)}</b> <span>${b.available ? 'ready' : 'not found'}</span><small>${esc(b.note || b.blurb || '')}</small><small>can: ${b.can.join(', ')}</small></li>`).join('')}</ul></section>
      <section><h3>Scripted crew speed</h3><label class="range"><span>×${s.mockSpeed}</span><input type="range" min="1" max="8" step="1" data-k="mockSpeed" value="${s.mockSpeed}"></label><p class="hint">Takes effect for the next scripted agent.</p></section>`;
    else body.innerHTML = `
      <section><h3>Apps</h3><p class="hint">${DEMO ? demoShort('the apps (the terminal, the folder, herdr’s panes, GitButler) need the local server, so none are here.').replace('data-live', 'data-live="Handing a session to the terminal, the folder, herdr or GitButler"') : `Where a crew member's session or folder can be handed from their console, by kind. Untick one to keep it off the toolbar.`}</p>
      ${APP_GROUPS.map((g) => { const list = parts.bridge.apps().filter((a) => a.group === g.id).sort((x, y) => Number(y.available) - Number(x.available)); return list.length ? `<h4 class="app-group">${esc(g.label)}</h4><ul class="runners apps">${list.map((a) => `<li class="${a.available ? 'ok' : ''}"><label class="check"><input type="checkbox" data-app="${esc(a.id)}" ${s.hiddenApps.includes(a.id) ? '' : 'checked'}> <b>${esc(a.name)}</b></label> <span>${a.available ? 'ready' : 'not found'}</span><small>${esc(a.note || a.blurb || '')}</small></li>`).join('')}</ul>` : ''; }).join('')}${parts.bridge.apps().length ? '' : '<ul class="runners apps"><li><small>No apps: the local server lists them.</small></li></ul>'}</section>
      <section><h3>GitButler</h3><p class="hint">${parts.bridge.apps().find((a) => a.id === 'gitbutler')?.available ? 'GitButler’s CLI is here.' : 'Needs GitButler’s CLI (<code>but</code>) on PATH.'} With this on, engaging someone in a git repository puts them in a GitButler worktree on a branch of their own (<code>but worktree new</code>), so their work stays apart until you merge it.</p><label class="check"><input type="checkbox" data-k="gitbutler" ${s.gitbutler ? 'checked' : ''} ${parts.bridge.apps().find((a) => a.id === 'gitbutler')?.available ? '' : 'disabled'}> A branch and worktree of their own for each new crew member</label></section>`;
  }

  root.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('button, [data-close]');
    if (!t) return;
    if (t.hasAttribute('data-close')) { close(); return; }
    if (t.dataset.tab) { tab = t.dataset.tab as TabId; render(); return; }
    if (t.hasAttribute('data-reset')) { Object.assign(s, defaults()); commit('reset'); location.reload(); return; }
    if (t.hasAttribute('data-forget')) { delete s.crew[who]; commit('crew'); render(); return; }
    const group = t.closest<HTMLElement>('[data-chips]');
    if (group && t.dataset.v !== undefined) {
      const name = group.dataset.chips!, v = t.dataset.v;
      if (name === 'who') who = v;
      else if (name.startsWith('look:')) { const k = name.slice(5) as keyof WispLook; (s.crew[who] ||= {} as Partial<WispLook>); (s.crew[who] as Record<string, unknown>)[k] = v; commit('crew'); }
      else if (name === 'alert') { s.alert = v as Alert; commit('alert'); if (v === 'auto') ctx.rooms.setCondition('green'); }
      else if (name === 'era') { s.era = v as Era; commit('era'); }
      else if (name === 'theme') { s.theme = v as Theme; applyTheme(); commit('theme'); }
      else if (name === 'menuSide') { s.menuSide = v as 'right' | 'left'; applyTheme(); commit('display'); }
      else if (name === 'crewBody') { s.crewBody = v as 'auto' | 'ghost'; preferGhostCrew(s.crewBody === 'ghost'); shapeOptions(); commit('crew'); }
      else if (name === 'quality') { s.quality = v as Quality; commit('quality'); }
      render();
    }
  });
  root.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.audio) { s.audio[t.dataset.audio as keyof typeof s.audio] = +t.value as never; commit('audio'); }
    else if (t.dataset.app) { s.hiddenApps = t.checked ? s.hiddenApps.filter((x) => x !== t.dataset.app) : [...s.hiddenApps, t.dataset.app]; ctx.save(); ctx.events.emit('apps', parts.bridge.apps()); }   // an open console redraws its toolbar
    else if (t.dataset.k === 'mockSpeed') { s.mockSpeed = +t.value; ctx.save(); t.previousElementSibling!.textContent = `×${s.mockSpeed}`; }
    else if (t.dataset.k) { (s as unknown as Record<string, unknown>)[t.dataset.k] = t.checked; commit('display'); }
    else if (t.dataset.look) { (s.crew[who] ||= {}); (s.crew[who] as Record<string, unknown>)[t.dataset.look] = t.type === 'checkbox' ? t.checked : +t.value; commit('crew'); }
  });

  const applyTheme = () => { document.documentElement.dataset.theme = s.theme === 'system' ? '' : s.theme; document.documentElement.dataset.menu = s.menuSide; };
  applyTheme();
  function open(t?: TabId) { if (t) tab = t; root.classList.add('open'); render(); }
  function close() { if (!isOpen()) return; root.classList.remove('open'); ctx.changes.emit('close'); }
  ctx.keys.add('window', (e) => { if (isOpen() && e.key === 'Escape') { close(); return true; } return false; });
  ctx.keys.add('guard', () => isOpen());
  return { open, close, isOpen };
}
