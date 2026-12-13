import { GROUPS } from '@studio/themis';
import type { GroupName } from '@studio/themis';

export { GROUPS };
export type { GroupName };

export const SEED_GROUPS: ReadonlyArray<{ name: GroupName; description: string }> = [
  { name: GROUPS.superAdmin, description: 'Full access, including group management' },
  { name: GROUPS.staff, description: 'Any internal staff member (required for admin tools)' },
  { name: GROUPS.usersAdmin, description: 'Manage user accounts and group membership' },
  { name: GROUPS.usersViewer, description: 'View user accounts, no changes' },
  { name: GROUPS.moderationAdmin, description: 'Review reports and take tools down' },
  { name: GROUPS.moderationViewer, description: 'View reports, no decisions' },
  { name: GROUPS.infrasettingAdmin, description: 'Edit infra settings (models, limits, flags)' },
  { name: GROUPS.infrasettingViewer, description: 'View infra settings, no changes' },
  { name: GROUPS.usageViewer, description: 'View usage and quotas' },
  { name: GROUPS.generationViewer, description: 'View generation traces and errors' },
];
