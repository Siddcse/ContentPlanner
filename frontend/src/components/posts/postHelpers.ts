import { format, parseISO } from 'date-fns';
import type { Client, Platform, Post, PostStatus, PostType, UserRole } from '@/types';
import { PLATFORMS, POST_STATUSES, POST_TYPES, STATUS_COLORS } from '@/utils/constants';

export const POST_STATUS_DOT_COLORS: Record<PostStatus, string> = {
  idea: 'bg-purple-500',
  planned: 'bg-indigo-500',
  draft: 'bg-slate-400',
  scheduled: 'bg-blue-500',
  published: 'bg-green-500',
  cancelled: 'bg-rose-500',
  pending_approval: 'bg-amber-500',
  approved: 'bg-emerald-500',
  rejected: 'bg-red-500',
  revision_requested: 'bg-orange-500',
  publishing: 'bg-[#244530] animate-pulse',
  failed: 'bg-rose-500',
};

export const PLATFORM_PILL_STYLES: Record<Platform, string> = {
  instagram: 'border-pink-200 bg-pink-50 text-pink-700',
  facebook: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
  linkedin: 'border-sky-200 bg-sky-50 text-sky-700',
  twitter: 'border-[#e1e6dc] bg-slate-100 text-slate-800',
  pinterest: 'border-rose-200 bg-rose-50 text-rose-700',
  youtube: 'border-red-200 bg-red-50 text-red-700',
  other: 'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700',
};

export const ROLE_BADGE_STYLES: Record<UserRole, { label: string; className: string }> = {
  super_admin: {
    label: 'Super Admin',
    className: 'border-purple-200 bg-purple-50 text-purple-700',
  },
  agency_admin: {
    label: 'Admin',
    className: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
  },
  manager: {
    label: 'Manager (SMM / SME)',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  editor_designer: {
    label: 'Editor / Designer',
    className: 'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700',
  },
  team_member: {
    label: 'Editor / Designer',
    className: 'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700',
  },
  client: {
    label: 'Client',
    className: 'border-teal-200 bg-teal-50 text-teal-700',
  },
};

export function getStatusLabel(status: string): string {
  return POST_STATUSES.find((s) => s.value === status)?.label ?? status.replace(/_/g, ' ');
}

export function getStatusBadgeClass(status: string): string {
  return STATUS_COLORS[status] ?? 'bg-slate-100 text-slate-700 border-[#e1e6dc]';
}

export function getStatusDotClass(status: string): string {
  return POST_STATUS_DOT_COLORS[status as PostStatus] ?? 'bg-slate-400';
}

export function getPlatformLabel(platform: string): string {
  return PLATFORMS.find((p) => p.value === platform)?.label ?? platform;
}

export function getPostTypeLabel(postType: PostType | string): string {
  return POST_TYPES.find((t) => t.value === postType)?.label ?? postType;
}

export type PopulatedClientRef =
  | string
  | Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;

export function getClientDisplayName(
  clientRef: PopulatedClientRef | undefined,
  clientsList?: Client[]
): string {
  if (!clientRef) return 'Unassigned';
  if (typeof clientRef === 'object') {
    return clientRef.companyName || clientRef.name || 'Unnamed Client';
  }
  const match = clientsList?.find((c) => c._id === clientRef);
  return match ? match.companyName || match.name : 'Client';
}

export function getClientLogo(
  clientRef: PopulatedClientRef | undefined,
  clientsList?: Client[]
): string | undefined {
  if (!clientRef) return undefined;
  if (typeof clientRef === 'object') {
    if (clientRef.logo !== undefined) return clientRef.logo || undefined;
    const match = clientsList?.find((c) => c._id === clientRef._id);
    return match?.logo || undefined;
  }
  const match = clientsList?.find((c) => c._id === clientRef);
  return match?.logo || undefined;
}

export function getCaptionPreview(post: Pick<Post, 'captions' | 'platforms'>): string {
  if (!post.captions) return '';
  for (const platform of post.platforms ?? []) {
    const text = post.captions[platform]?.trim();
    if (text) return text;
  }
  const firstNonEmpty = Object.values(post.captions).find((val) => val?.trim());
  return firstNonEmpty?.trim() ?? '';
}

export function formatScheduledDateTime(dateStr?: string, timeStr?: string): string {
  if (!dateStr) return 'Unscheduled';
  try {
    const formattedDate = format(parseISO(dateStr), 'MMM d, yyyy');
    return timeStr ? `${formattedDate} · ${timeStr}` : formattedDate;
  } catch {
    return timeStr ? `${dateStr} · ${timeStr}` : dateStr;
  }
}

export function formatDateTimeSafe(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy · h:mm a');
  } catch {
    return '—';
  }
}

export function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function extractErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error && typeof error === 'object') {
    const maybeAxios = error as {
      response?: { data?: { error?: string; message?: string } };
      message?: string;
    };
    return (
      maybeAxios.response?.data?.error ||
      maybeAxios.response?.data?.message ||
      maybeAxios.message ||
      fallback
    );
  }
  return fallback;
}
