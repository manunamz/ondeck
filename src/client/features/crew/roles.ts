/**
 * A crew member's role: the one picked at engage, else read off what they do, the way multi-agent
 * systems name it: subagents make a manager of them, subagents with subagents an orchestrator,
 * nobody under them a worker. Pure, so it's tested.
 */
import type { AgentState, Role } from '../../../shared/orch';

export function roleFor(a: Pick<AgentState, 'id' | 'role'>, children: (id: string) => readonly Pick<AgentState, 'id'>[]): Role {
  if (a.role) return a.role;
  const kids = children(a.id);
  if (!kids.length) return 'worker';
  return kids.some((k) => children(k.id).length) ? 'orchestrator' : 'manager';
}
