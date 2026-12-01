'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ArrowRight, CalendarClock, Clock, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { postsApi } from '@/services/api';
import type { PostWithDetails } from '@/types';
import { PLATFORMS, POST_STATUSES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';

type PopulatedPost = Omit<PostWithDetails, 'clientId'> & {
  clientId: string | { _id: string; name: string; companyName?: string };
};

interface UpcomingPostsProps {
  posts?: PopulatedPost[];
  loading?: boolean;
  viewAllHref?: string;
  emptyActionHref?: string;
  postLinkPrefix?: string;
}

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const STATUS_DOT_COLORS: Record<string, string> = {
  scheduled: 'bg-sky-500',
  approved: 'bg-emerald-500',
  pending_approval: 'bg-amber-500',
  published: 'bg-green-500',
  rejected: 'bg-rose-500',
  draft: 'bg-slate-400',
};

function getClientName(post: PopulatedPost): string {
  if (post.client?.name) return post.client.name;
  if (typeof post.clientId === 'object' && post.clientId !== null) {
    return post.clientId.name;
  }
  return 'Client';
}

function formatScheduledDate(dateStr?: string): string {
  if (!dateStr) return 'Unscheduled';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

export function UpcomingPosts({
  posts: externalPosts,
  loading: externalLoading,
  viewAllHref = '/calendar',
  emptyActionHref = '/posts/new',
  postLinkPrefix = '/posts',
}: UpcomingPostsProps) {
  const shouldFetch = externalPosts === undefined;

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-upcoming-posts'],
    queryFn: () =>
      postsApi.getPosts({ status: 'scheduled', sort: 'scheduledDate', limit: 5 }),
    enabled: shouldFetch,
  });

  const loading = externalLoading ?? (shouldFetch && isLoading);
  const rawPosts: PopulatedPost[] = externalPosts ?? data?.data ?? [];
  const upcomingPosts = rawPosts
    .filter((p) => p.status === 'scheduled' || p.status === 'approved')
    .slice(0, 5);

  return (
    <Card className="gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
        <div className="min-w-0">
          <CardTitle className="text-base font-semibold tracking-tight text-slate-900">
            Upcoming Scheduled Posts
          </CardTitle>
          <CardDescription className="mt-0.5 text-xs text-slate-500">
            Next posts queued for publishing
          </CardDescription>
        </div>
        <Link
          href={viewAllHref}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50/70 hover:text-blue-700"
        >
          <span>View calendar</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="divide-y divide-slate-100 px-6 py-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between py-3.5">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            ))}
          </div>
        ) : upcomingPosts.length === 0 ? (
          <div className="p-6">
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-500 ring-1 ring-blue-100">
                <CalendarClock className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No upcoming scheduled posts
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Schedule approved content to keep your publishing pipeline moving smoothly.
              </p>
              <Link
                href={emptyActionHref}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Schedule a Post</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {upcomingPosts.map((post) => {
              const dotClass = STATUS_DOT_COLORS[post.status] ?? 'bg-slate-400';
              return (
                <Link
                  key={post._id}
                  href={`${postLinkPrefix}/${post._id}`}
                  className="flex items-start justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-slate-50/80"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {post.platforms?.slice(0, 2).map((platform) => (
                        <span
                          key={platform}
                          className="inline-flex items-center rounded-md border border-slate-200/70 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {PLATFORM_LABELS[platform] ?? platform}
                        </span>
                      ))}
                      {post.platforms && post.platforms.length > 2 && (
                        <span className="inline-flex items-center rounded-md border border-slate-200/70 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          +{post.platforms.length - 2}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 truncate text-sm font-medium text-slate-900">
                      {post.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="truncate font-medium text-slate-600">
                        {getClientName(post)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {formatScheduledDate(post.scheduledDate)}
                        {post.scheduledTime ? ` · ${post.scheduledTime}` : ''}
                      </span>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'mt-0.5 shrink-0 gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                      STATUS_COLORS[post.status] ?? 'bg-slate-100 text-slate-700'
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', dotClass)} />
                    {STATUS_LABELS[post.status] ?? post.status}
                  </Badge>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
