'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RefreshCw,
  Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/dashboard/StatCard';
import { postsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { PostWithDetails } from '@/types';
import { PLATFORMS, POST_STATUSES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';

type ClientPost = Omit<PostWithDetails, 'clientId'> & {
  clientId: string | { _id: string; name: string; companyName?: string };
};

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const STATUS_DOT_COLORS: Record<string, string> = {
  draft: 'bg-slate-400',
  pending_approval: 'bg-amber-500',
  approved: 'bg-emerald-500',
  rejected: 'bg-rose-500',
  revision_requested: 'bg-orange-500',
  scheduled: 'bg-sky-500',
  publishing: 'bg-blue-500',
  published: 'bg-green-500',
  failed: 'bg-rose-600',
};

function formatScheduledDate(dateStr?: string): string {
  if (!dateStr) return 'Date TBD';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

export default function ClientDashboardPage() {
  const user = useAuthStore((state) => state.user);

  const postsQuery = useQuery({
    queryKey: ['client-dashboard-posts'],
    queryFn: () => postsApi.getPosts({ limit: 50, sort: '-createdAt' }),
  });

  const posts: ClientPost[] = postsQuery.data?.data ?? [];

  const pendingApprovals = posts.filter((p) => p.status === 'pending_approval');
  const approvedPosts = posts.filter((p) => p.status === 'approved');
  const scheduledPosts = posts.filter((p) => p.status === 'scheduled');
  const publishedPosts = posts.filter((p) => p.status === 'published');

  if (postsQuery.isError) {
    return (
      <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load your dashboard
        </h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          We couldn&apos;t fetch your content updates right now. Please try again.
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
      {/* Executive Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Welcome{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Live Workspace
            </span>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Review posts awaiting your approval and track your upcoming content calendar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/client-approvals"
            className={cn(
              buttonVariants({ variant: 'default' }),
              'h-9 gap-2 rounded-lg bg-[#ddf78c] px-4 text-sm font-medium font-semibold text-[#1d2d22] shadow-xs shadow-blue-600/20 hover:bg-[#d2f074]'
            )}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Review Approvals</span>
          </Link>
          <Link
            href="/client-calendar"
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'h-9 gap-2 rounded-lg border-[#e1e6dc] bg-[#fefffb] px-3.5 text-sm font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#e1e6dc] hover:bg-[#f7f9f3] hover:text-[#1d2d22]'
            )}
          >
            <CalendarDays className="h-4 w-4 text-[#546359]" />
            <span>Content Calendar</span>
          </Link>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Pending My Approval"
          value={pendingApprovals.length}
          icon={Clock}
          colorClass="amber"
          description="Needs your review"
          loading={postsQuery.isLoading}
        />
        <StatCard
          title="Approved"
          value={approvedPosts.length}
          icon={CheckCircle2}
          colorClass="emerald"
          description="Ready for scheduling"
          loading={postsQuery.isLoading}
        />
        <StatCard
          title="Scheduled"
          value={scheduledPosts.length}
          icon={CalendarCheck}
          colorClass="sky"
          description="Queued to publish"
          loading={postsQuery.isLoading}
        />
        <StatCard
          title="Published"
          value={publishedPosts.length}
          icon={Send}
          colorClass="green"
          description="Live on social channels"
          loading={postsQuery.isLoading}
        />
      </div>

      {/* Quick Review & Upcoming Calendar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Pending Approvals Quick Review */}
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[#e1e6dc] px-6 py-4">
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold tracking-tight text-[#1d2d22]">
                Pending Approvals
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                Posts waiting for your approval or feedback
              </CardDescription>
            </div>
            <Link
              href="/client-approvals"
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#244530] transition-colors hover:bg-[#e7f0e3] hover:text-[#244530]"
            >
              <span>Open queue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {postsQuery.isLoading ? (
              <div className="divide-y divide-[#e1e6dc] px-6 py-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="py-3.5">
                    <Skeleton className="h-16 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            ) : pendingApprovals.length === 0 ? (
              <div className="p-6">
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 py-8 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    Nothing pending your approval
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[#546359]">
                    You&apos;re all caught up on content reviews. Check your calendar for upcoming posts.
                  </p>
                  <Link
                    href="/client-calendar"
                    className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-3 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-[#f7f9f3] hover:text-[#1d2d22]"
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    <span>View Calendar</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#e1e6dc]">
                {pendingApprovals.slice(0, 4).map((post) => (
                  <div
                    key={post._id}
                    className="flex flex-col justify-between gap-3 px-6 py-4 transition-colors hover:bg-[#f7f9f3] sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {post.platforms?.map((platform) => (
                          <span
                            key={platform}
                            className="inline-flex items-center rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {PLATFORM_LABELS[platform] ?? platform}
                          </span>
                        ))}
                        <Badge
                          variant="outline"
                          className={cn(
                            'gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            STATUS_COLORS.pending_approval
                          )}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                          Pending Review
                        </Badge>
                      </div>
                      <p className="mt-1.5 truncate text-sm font-semibold text-[#1d2d22]">
                        {post.title}
                      </p>
                      {post.scheduledDate && (
                        <p className="mt-0.5 text-xs text-[#546359] tabular-nums">
                          Target date: {formatScheduledDate(post.scheduledDate)}
                          {post.scheduledTime ? ` · ${post.scheduledTime}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/client-posts/${post._id}`}
                        className={cn(
                          buttonVariants({ variant: 'outline', size: 'sm' }),
                          'h-8 rounded-lg border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-slate-700 hover:bg-[#f7f9f3]'
                        )}
                      >
                        Preview
                      </Link>
                      <Link
                        href="/client-approvals"
                        className={cn(
                          buttonVariants({ variant: 'default', size: 'sm' }),
                          'h-8 rounded-lg bg-[#ddf78c] text-xs font-medium font-semibold text-[#1d2d22] hover:bg-[#d2f074]'
                        )}
                      >
                        Review
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Scheduled Posts */}
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[#e1e6dc] px-6 py-4">
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold tracking-tight text-[#1d2d22]">
                Upcoming Scheduled Posts
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                Approved content scheduled on your calendar
              </CardDescription>
            </div>
            <Link
              href="/client-calendar"
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#244530] transition-colors hover:bg-[#e7f0e3] hover:text-[#244530]"
            >
              <span>Full calendar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {postsQuery.isLoading ? (
              <div className="divide-y divide-[#e1e6dc] px-6 py-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="py-3.5">
                    <Skeleton className="h-14 w-full rounded-lg" />
                  </div>
                ))}
              </div>
            ) : scheduledPosts.length === 0 ? (
              <div className="p-6">
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 py-8 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                    <CalendarDays className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    No scheduled posts yet
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[#546359]">
                    Once posts are approved and scheduled, they will appear on your publishing timeline.
                  </p>
                  <Link
                    href="/client-approvals"
                    className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#ddf78c] px-3 text-xs font-medium font-semibold text-[#1d2d22] shadow-xs transition-colors hover:bg-[#d2f074]"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>Review Approvals</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#e1e6dc]">
                {scheduledPosts.slice(0, 5).map((post) => {
                  const dotClass =
                    STATUS_DOT_COLORS[post.status] ?? 'bg-sky-500';
                  return (
                    <Link
                      key={post._id}
                      href={`/client-posts/${post._id}`}
                      className="flex items-center justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-[#f7f9f3]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {post.platforms?.slice(0, 3).map((platform) => (
                            <span
                              key={platform}
                              className="inline-flex items-center rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {PLATFORM_LABELS[platform] ?? platform}
                            </span>
                          ))}
                        </div>
                        <p className="mt-1.5 truncate text-sm font-medium text-[#1d2d22]">
                          {post.title}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#546359] tabular-nums">
                          <Clock className="h-3 w-3 text-slate-400" />
                          <span>
                            {formatScheduledDate(post.scheduledDate)}
                            {post.scheduledTime ? ` · ${post.scheduledTime}` : ''}
                          </span>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'shrink-0 gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                          STATUS_COLORS[post.status] ??
                            'bg-blue-100 text-[#244530]'
                        )}
                      >
                        <span
                          className={cn('h-1.5 w-1.5 rounded-full', dotClass)}
                        />
                        {STATUS_LABELS[post.status] ?? post.status}
                      </Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
