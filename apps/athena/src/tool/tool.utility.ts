import type { ToolSpec } from '@studio/daedalus';

/** Name stored next to every saved record, frozen at save time (see decision T-005). */
export function authorNameOf(user: {
  id: string;
  displayName: string | null;
  email: string | null;
}): string {
  const display = user.displayName?.trim();
  if (display) return display.slice(0, 120);
  const local = user.email?.split('@')[0]?.trim();
  if (local) return local.slice(0, 120);
  return `Guest-${user.id.replaceAll('-', '').slice(-4)}`;
}

/** Short, human text describing what changed between two specs (shown on version cards). */
export function diffSummary(before: ToolSpec | null, after: ToolSpec): string {
  if (!before) return 'First version';
  const changes: string[] = [];
  if (before.title !== after.title) changes.push(`title "${before.title}" to "${after.title}"`);
  const bKeys = new Set(before.fields.map((f) => f.key));
  const aKeys = new Set(after.fields.map((f) => f.key));
  const added = [...aKeys].filter((k) => !bKeys.has(k));
  const removed = [...bKeys].filter((k) => !aKeys.has(k));
  if (added.length) changes.push(`added ${added.join(', ')}`);
  if (removed.length) changes.push(`removed ${removed.join(', ')}`);
  if (before.compute.length !== after.compute.length) changes.push('changed formulas');
  if (before.store.mode !== after.store.mode)
    changes.push(`saving ${before.store.mode} to ${after.store.mode}`);
  return changes.length ? changes.join('; ').slice(0, 300) : 'Updated settings';
}
