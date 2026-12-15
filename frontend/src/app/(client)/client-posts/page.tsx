'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Clock,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Search,
  Sparkles,
  Type,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { postsApi } from '@/services/api';
import type { Post, PostStatus, PostType } from '@/types';
import {
  PLATFORMS,
  POST_STATUSES,
  POST_TYPES,
  STATUS_COLORS,
} from '@/utils/constants';
import { cn } from '@/utils/cn';

const CLIENT_STATUS_FILTERS: Array<{ value: 'all' | PostStatus; label: string }> = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending_approval', label: 'Pending Approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'revision_requested', label: 'Revision Requested' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
];

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const POST_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  POST_TYPES.map((t) => [t.value, t.label])
);

const STATUS_DOT_COLORS: Record<string, string> = {
  draft: 'bg-slate-400',
  pending_approval: 'bg-amber-500',
  approved: 'bg-emerald-500',
  rejected: 'bg-red-500',
  revision_requested: 'bg-orange-500',
  scheduled: 'bg-blue-500',
  publishing: 'bg-blue-500',
  published: 'bg-green-500',
  failed: 'bg-rose-600',
};

function getPostTypeIcon(type: PostType) {
  switch (type) {
    case 'video':
    case 'reel':
      return Film;
    case 'carousel':
      return Layers;
    case 'story':
      return Sparkles;
    case 'text':
      return Type;
    case 'image':
    default:
      return ImageIcon;
  }
}

function formatScheduledDate(dateStr?: string): string {
  if (!dateStr) return 'Unscheduled';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

function getCaptionPreview(captions?: Record<string, string>): string {
  if (!captions) return '';
  const firstNonEmpty = Object.values(captions).find((val) => Boolean(val?.trim()));
  return firstNonEmpty?.trim() ?? '';
}

export default function ClientPostsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const postsQuery = useQuery({
    queryKey: ['client-posts', statusFilter],
    queryFn: () =>
      postsApi.getPosts({
        limit: 20,
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      }),
  });

  const posts: Post[] = useMemo(() => {
    const raw = postsQuery.data?.data ?? postsQuery.data?.posts ?? postsQuery.data;
    return Array.isArray(raw) ? raw : [];
  }, [postsQuery.data]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (statusFilter !== 'all' && post.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const titleMatch = post.title?.toLowerCase().includes(q);
      const captionMatch = getCaptionPreview(post.captions).toLowerCase().includes(q);
      const platformMatch = post.platforms?.some((p) =>
        (PLATFORM_LABELS[p] ?? p).toLowerCase().includes(q)
      );
      return Boolean(titleMatch || captionMatch || platformMatch);
    });
  }, [posts, searchQuery, statusFilter]);

  if (postsQuery.isError) {
    return (
      <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load your posts
        </h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          We couldn&apos;t fetch your posts right now. Please try again.
        </p>
        <Button
          onClick={() => postsQuery.refetch()}
          className="mt-4 gap-2"
          variant="outline"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              My Posts
            </h1>
            <Badge
              variant="outline"
              className="border-teal-200 bg-teal-50 text-teal-700"
            >
              {postsQuery.isLoading ? '...' : `${filteredPosts.length} posts`}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Browse all content created for your brand, review captions, and track publishing status.
          </p>
        </div>

        <Link
          href="/client-approvals"
          className={cn(
            buttonVariants({ variant: 'default' }),
            'h-9 gap-2 rounded-lg bg-teal-600 px-4 text-sm font-medium text-white shadow-xs hover:bg-teal-700'
          )}
        >
          <span>Approvals Queue</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Filters */}
      <Card className="border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by post title, caption, or platform..."
              className="h-9 border-[#e1e6dc] bg-[#f7f9f3] pl-9 text-sm focus-visible:border-teal-500 focus-visible:ring-teal-500/20"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-[#546359]">Status:</span>
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value ?? 'all')}
            >
              <SelectTrigger className="h-9 w-full min-w-[190px] border-[#e1e6dc] bg-[#fefffb] text-sm text-slate-700 sm:w-[200px]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                {CLIENT_STATUS_FILTERS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Posts List */}
      {postsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card
              key={idx}
              className="border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0"
            >
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-5 w-28 rounded-full" />
                  <Skeleton className="h-5 w-24 rounded-full" />
                </div>
                <Skeleton className="h-6 w-3/4 rounded-md" />
                <Skeleton className="h-12 w-full rounded-md" />
                <div className="flex items-center justify-between pt-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-8 w-28 rounded-lg" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredPosts.length === 0 ? (
        <Card className="border border-dashed border-[#e1e6dc] bg-[#fefffb] py-0 shadow-none ring-0">
          <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-600 ring-1 ring-teal-100">
              <FileText className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[#1d2d22]">
              {searchQuery || statusFilter !== 'all'
                ? 'No matching posts found'
                : 'No posts yet'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[#546359]">
              {searchQuery || statusFilter !== 'all'
                ? 'Try adjusting your search query or clearing the status filter.'
                : 'Posts shared by your agency team for review and scheduling will appear here.'}
            </p>
            {(searchQuery || statusFilter !== 'all') && (
              <Button
                variant="outline"
                size="sm"
                className="mt-4 border-[#e1e6dc] text-slate-700 hover:bg-[#f7f9f3]"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Clear filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredPosts.map((post) => {
            const TypeIcon = getPostTypeIcon(post.postType);
            const captionPreview = getCaptionPreview(post.captions);
            const dotClass = STATUS_DOT_COLORS[post.status] ?? 'bg-slate-400';
            const thumbnail = post.media?.[0]?.thumbnail || post.media?.[0]?.url;

            return (
              <Card
                key={post._id}
                className="group flex flex-col justify-between border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0 transition-all hover:border-teal-300/80 hover:shadow-md"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    {/* Top row: Platforms + Status */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {post.platforms?.map((platform) => (
                          <span
                            key={platform}
                            className="inline-flex items-center rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {PLATFORM_LABELS[platform] ?? platform}
                          </span>
                        ))}
                        <span className="inline-flex items-center gap-1 rounded-md border border-teal-200/70 bg-teal-50/70 px-2 py-0.5 text-[11px] font-medium text-teal-700">
                          <TypeIcon className="h-3 w-3" />
                          {POST_TYPE_LABELS[post.postType] ?? post.postType}
                        </span>
                      </div>

                      <Badge
                        variant="outline"
                        className={cn(
                          'gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                          STATUS_COLORS[post.status] ??
                            'border-[#e1e6dc] bg-slate-100 text-slate-700'
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', dotClass)} />
                        {STATUS_LABELS[post.status] ?? post.status}
                      </Badge>
                    </div>

                    {/* Title + optional thumbnail */}
                    <div className="flex items-start gap-3">
                      {thumbnail && (
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[#e1e6dc] bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumbnail}
                            alt={post.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-base font-semibold text-[#1d2d22] group-hover:text-teal-700">
                          {post.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-sm text-[#546359]">
                          {captionPreview || 'No caption provided yet.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Footer: Scheduled Date/Time + Review Post Link */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e1e6dc] pt-3">
                    <div className="flex items-center gap-3 text-xs text-[#546359] tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {formatScheduledDate(post.scheduledDate)}
                      </span>
                      {post.scheduledTime && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {post.scheduledTime}
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/client-posts/${post._id}`}
                      className={cn(
                        buttonVariants({ variant: 'outline', size: 'sm' }),
                        'h-8 gap-1.5 rounded-lg border-teal-200 bg-teal-50/50 text-xs font-medium text-teal-700 hover:border-teal-300 hover:bg-teal-100/70 hover:text-teal-800'
                      )}
                    >
                      <span>Review Post</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
