import { format, parseISO } from 'date-fns';
import type { User, UserRole, UserStatus } from '@/types';

export interface AssignedClientSummary {
  _id: string;
  name: string;
  companyName?: string;
}

export interface TeamMember extends User {
  assignedClients?: AssignedClientSummary[];
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function formatJoinedDate(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  agency_admin: 'Admin',
  manager: 'Manager (SMM / SME)',
  editor_designer: 'Editor / Designer',
  team_member: 'Editor / Designer',
  client: 'Client',
};

export const STATUS_CONFIG: Record<
  UserStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  active: {
    label: 'Active',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
  invited: {
    label: 'Invited',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
    dotClass: 'bg-amber-500',
  },
  inactive: {
    label: 'Inactive',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
    dotClass: 'bg-slate-400',
  },
};
