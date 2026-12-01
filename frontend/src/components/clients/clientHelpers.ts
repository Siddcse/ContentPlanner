import type { Client, Platform, User } from '@/types';
import { PLATFORMS } from '@/utils/constants';

export interface PopulatedMember {
  _id: string;
  name: string;
  email?: string;
  avatar?: string;
  role?: string;
  status?: string;
}

export type ClientWithPopulatedMembers = Omit<Client, 'assignedMembers'> & {
  assignedMembers?: Array<string | PopulatedMember>;
};

export const PLATFORM_LABEL_MAP: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

export const PLATFORM_PILL_STYLES: Record<Platform | string, string> = {
  instagram: 'bg-pink-50 text-pink-700 border-pink-200/80',
  facebook: 'bg-blue-50 text-blue-700 border-blue-200/80',
  linkedin: 'bg-sky-50 text-sky-700 border-sky-200/80',
  twitter: 'bg-slate-100 text-slate-800 border-slate-300/80',
  pinterest: 'bg-rose-50 text-rose-700 border-rose-200/80',
  youtube: 'bg-red-50 text-red-700 border-red-200/80',
};

export const CLIENT_STATUS_STYLES: Record<
  string,
  { badge: string; dot: string; label: string }
> = {
  active: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    dot: 'bg-emerald-500',
    label: 'Active',
  },
  inactive: {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Inactive',
  },
  archived: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200/80',
    dot: 'bg-amber-500',
    label: 'Archived',
  },
};

export const PRESET_BRAND_COLORS = [
  '#2563EB',
  '#4F46E5',
  '#0D9488',
  '#059669',
  '#D97706',
  '#E11D48',
  '#7C3AED',
  '#0F172A',
];

export function getInitials(name?: string | null): string {
  if (!name) return 'CL';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function normalizeMemberIds(
  members?: Array<string | PopulatedMember | User>
): string[] {
  if (!Array.isArray(members)) return [];
  return members
    .map((m) => (typeof m === 'string' ? m : m?._id))
    .filter((id): id is string => Boolean(id));
}

export function resolveAssignedMembers(
  members?: Array<string | PopulatedMember | User>,
  teamList?: User[]
): PopulatedMember[] {
  if (!Array.isArray(members)) return [];
  const teamMap = new Map<string, User>(
    (teamList ?? []).map((u) => [u._id, u])
  );

  return members
    .map((m) => {
      if (typeof m === 'string') {
        const found = teamMap.get(m);
        return found
          ? {
              _id: found._id,
              name: found.name,
              email: found.email,
              avatar: found.avatar,
              role: found.role,
              status: found.status,
            }
          : { _id: m, name: 'Team Member' };
      }
      return m;
    })
    .filter((m): m is PopulatedMember => Boolean(m?._id));
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as {
    response?: { data?: { error?: string; message?: string } };
  };
  return (
    axiosErr?.response?.data?.error ||
    axiosErr?.response?.data?.message ||
    fallback
  );
}
