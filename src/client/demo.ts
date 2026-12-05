// The hosted demo (built with VITE_DEMO=1, deployed to Netlify): no server, so the hub runs in the
// page with the scripted crew only. The note points people to the project for hooking up real
// runners.
export const DEMO = import.meta.env?.VITE_DEMO === '1';
export const REPO_URL = import.meta.env?.VITE_REPO_URL || '';

/** A link to the project, as HTML, with the given text. */
export function repoLink(text = 'GitHub') {
  return REPO_URL ? `<a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${text}</a>` : text;
}

export function demoNote() {
  return `This is the online demo: the crew runs on scripted lines, with no server behind it. The full deck, with real agents (Claude Code, Codex, Gemini CLI…), the apps and herdr, is on ${repoLink()}.`;
}

/** The short form, for the settings and the engage form, with the way to the live deck. */
export function demoShort(what: string) {
  return `Online demo: ${what} <button type="button" class="live-link" data-live>⚡ Works in the live deck</button>`;
}

/** The badge in the top strip: this is the demo, say so everywhere. */
export function demoBadge() {
  return DEMO ? '<button type="button" class="demo-badge" data-live title="This is the online demo. Click for the live deck.">demo</button>' : '';
}

/** The modal behind every ⚡: what the live deck does that this demo can't, and how to run it. */
export function liveDeckModal(action = 'That') {
  document.getElementById('live-deck')?.remove();
  const el = document.createElement('div');
  el.id = 'live-deck'; el.className = 'dialog-wrap';
  const clone = REPO_URL ? `git clone ${REPO_URL}.git\ncd ${REPO_URL.split('/').pop()} && yarn && yarn dev` : 'yarn && yarn dev';
  el.innerHTML = `<div class="dialog-backdrop"></div><div class="dialog glass" role="dialog" aria-label="The live deck">
    <h2>⚡ That works in the live deck</h2>
    <p>${action} needs a runner on your computer, so it only works in the real On Deck: a local app that puts Claude Code, Codex, Gemini CLI, any ACP agent or herdr on the bridge, with the terminal, folder, herdr and GitButler apps. This online demo has the scripted crew and nothing behind it. Clone it and this exact thing works for real:</p>
    <pre class="report">${clone}</pre>
    <div class="acts"><button type="button" class="ghost" data-close>Got it</button>${REPO_URL ? `<a class="primary button" href="${REPO_URL}" target="_blank" rel="noopener noreferrer">On Deck on GitHub →</a>` : ''}</div></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.querySelector('.dialog-backdrop')!.addEventListener('click', close);
  el.querySelector('[data-close]')!.addEventListener('click', close);
}

/** Any ⚡ anywhere opens the modal; wired once. */
export function installDemoLinks() {
  if (!DEMO) return;
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-live]');
    if (!b) return;
    e.preventDefault();
    liveDeckModal(b.dataset.live || (b.classList.contains('demo-badge') ? 'Putting real agents on deck' : 'That'));
  });
}
