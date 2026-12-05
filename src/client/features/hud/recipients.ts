/**
 * Who a line from the command line is for, from the line itself: `@Name` talks to someone, several
 * `@Name`s to each of them, `@all` or `@everyone` to the whole crew. The names come out of the
 * text. Pure, so it's tested; the command line adds the strip's picks and the selection when the
 * line names nobody.
 */
export interface Addressed<A> { to: A[]; rest: string; everyone: boolean; named: boolean }

export function parseRecipients<A extends { name: string }>(text: string, crew: readonly A[]): Addressed<A> {
  const to: A[] = []; let everyone = false;
  const rest = text.replace(/(^|\s)@([\w-]+)/g, (m, sp: string, name: string) => {
    if (/^(all|everyone)$/i.test(name)) { everyone = true; return sp; }
    const a = crew.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!a) return m;
    if (!to.includes(a)) to.push(a); return sp;
  }).replace(/\s+/g, ' ').trim();
  if (everyone) return { to: [...crew], rest, everyone: true, named: true };
  return { to, rest, everyone: false, named: to.length > 0 };
}

/** The slash orders the command line takes, with the words they come back with. */
export const ORDERS: Record<string, string> = { compact: 'Compacting', stop: 'Stopped', dismiss: 'Dismissed', pause: 'Paused', resume: 'Resumed' };
export const orderOf = (text: string) => text.match(/^\/(compact|stop|dismiss|pause|resume)\b/i)?.[1].toLowerCase() ?? null;
