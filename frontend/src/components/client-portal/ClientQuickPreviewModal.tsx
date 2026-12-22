'use client';

import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import {
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  Film,
  Image as ImageIcon,
  User as UserIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Post, PostMediaItem } from '@/types';
import { PLATFORMS, POST_STATUSES, POST_TYPES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { formatDurationHMS } from '@/utils/timerHelpers';

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const POST_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  POST_TYPES.map((t) => [t.value, t.label])
);

const WORK_STATUS_META: Record<string, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'border-slate-200 bg-slate-50 text-slate-700' },
  in_progress: { label: 'In Progress', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  submitted: { label: 'In Review', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  approved: { label: 'Completed', className: 'border-[#c8dec0] bg-[#e7f0e3] text-[#244530]' },
  changes_requested: { label: 'In Revision', className: 'border-orange-200 bg-orange-50 text-orange-800' },
  rejected: { label: 'On Hold', className: 'border-rose-200 bg-rose-50 text-rose-700' },
};

function formatDateSafe(dateStr?: string | null): string {
  if (!dateStr) return 'Unscheduled';
  try {
    return format(parseISO(dateStr), 'EEE, MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

function getCaptionPreview(captions?: Record<string, string>): string {
  if (!captions) return '';
  const first = Object.values(captions).find((v) => Boolean(v?.trim()));
  return first?.trim() ?? '';
}

function isVideoMedia(item: PostMediaItem): boolean {
  if (item.type?.toLowerCase().includes('video')) return true;
  return /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(item.url);
}

export interface ClientQuickPreviewModalProps {
  post: Post | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ClientQuickPreviewModal({
  post,
  open,
  onOpenChange,
}: ClientQuickPreviewModalProps) {
  if (!post) return null;

  const mediaList = Array.isArray(post.media) ? post.media : [];
  const firstMedia = mediaList[0];
  const caption = getCaptionPreview(post.captions) || post.description || '';
  const assignee =
    post.assignedTo && typeof post.assignedTo === 'object'
      ? (post.assignedTo as { name?: string }).name
      : undefined;
  const workMeta = WORK_STATUS_META[post.workStatus || 'pending'] || WORK_STATUS_META.pending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-[#e1e6dc] bg-[#fefffb]">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                'rounded-full text-[11px] font-medium',
                STATUS_COLORS[post.status] || 'bg-slate-100 text-slate-700'
              )}
            >
              {STATUS_LABELS[post.status] || post.status}
            </Badge>
            <Badge variant="outline" className={cn('rounded-full text-[11px] font-medium', workMeta.className)}>
              Work: {workMeta.label}
            </Badge>
            <Badge variant="outline" className="rounded-full border-[#e1e6dc] bg-[#f7f9f3] text-[11px] text-[#546359]">
              {POST_TYPE_LABELS[post.postType] || post.postType}
            </Badge>
          </div>
          <DialogTitle className="pt-1 text-lg font-bold text-[#1d2d22]">
            {post.title || 'Untitled Task'}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#546359]">
            Read-only deliverable preview and work progress
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {firstMedia ? (
            <div className="relative overflow-hidden rounded-xl border border-[#e1e6dc] bg-[#f7f8f4]">
              {isVideoMedia(firstMedia) ? (
                <video
                  src={firstMedia.url}
                  controls
                  className="max-h-64 w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={firstMedia.url}
                  alt={post.title}
                  className="max-h-64 w-full object-contain"
                />
              )}
              {mediaList.length > 1 && (
                <span className="absolute right-2.5 bottom-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  +{mediaList.length - 1} more
                </span>
              )}
            </div>
          ) : (
            <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-[#d5ded1] bg-[#f7f9f3] text-xs text-[#6f7e73]">
              {post.postType === 'video' || post.postType === 'reel' ? (
                <Film className="mr-2 h-4 w-4" />
              ) : (
                <ImageIcon className="mr-2 h-4 w-4" />
              )}
              Media is currently in production
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-3.5 text-xs sm:grid-cols-3">
            <div className="flex items-center gap-2 text-[#546359]">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#244530]" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#6f7e73]">Scheduled</p>
                <p className="font-medium text-[#1d2d22]">
                  {formatDateSafe(post.scheduledDate)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[#546359]">
              <UserIcon className="h-3.5 w-3.5 shrink-0 text-[#244530]" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#6f7e73]">Assigned Role</p>
                <p className="font-medium text-[#1d2d22]">
                  {assignee || 'Team Assigned'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[#546359]">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#244530]" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#6f7e73]">Time Logged</p>
                <p className="font-medium tabular-nums text-[#1d2d22]">
                  {formatDurationHMS(post.totalWorkSeconds || 0)}
                </p>
              </div>
            </div>
          </div>

          {Array.isArray(post.platforms) && post.platforms.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {post.platforms.map((p) => (
                <Badge
                  key={p}
                  variant="outline"
                  className="border-[#e1e6dc] bg-[#fefffb] text-[11px] font-medium text-[#546359]"
                >
                  {PLATFORM_LABELS[p] || p}
                </Badge>
              ))}
            </div>
          )}

          {caption && (
            <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-3">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6f7e73]">
                Caption / Copy
              </p>
              <p className="line-clamp-4 whitespace-pre-line text-sm text-[#1d2d22]">
                {caption}
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 pt-2">
          {post.liveUrl ? (
            <a
              href={post.liveUrl}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'gap-1.5 border-[#e1e6dc] text-xs text-[#244530]'
              )}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Live Post
            </a>
          ) : (
            <span />
          )}
          <Link
            href={`/client-posts/${post._id}`}
            onClick={() => onOpenChange(false)}
            className={cn(
              buttonVariants({ size: 'sm' }),
              'gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]'
            )}
          >
            View Full Details
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
