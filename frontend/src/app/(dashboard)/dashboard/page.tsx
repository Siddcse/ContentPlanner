'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  endOfMonth,
  endOfWeek,
  format,
  formatDistanceToNow,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  Clock,
  FileEdit,
  FileText,
  PenSquare,
  Plus,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ContentCharts,
  type OverviewReportData,
  type PlatformReportItem,
} from '@/components/dashboard/ContentCharts';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { StatCard } from '@/components/dashboard/StatCard';
import { UpcomingPosts } from '@/components/dashboard/UpcomingPosts';
import { postsApi, reportsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { PostWithDetails } from '@/types';
import { POST_STATUSES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';

type PopulatedPost = Omit<PostWithDetails, 'clientId'> & {
  clientId: string | { _id: string; name: string; companyName?: string };
};

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const STATUS_DOT_COLORS: Record<string, string> = {
  idea: 'bg-purple-500',
  planned: 'bg-indigo-500',
  draft: 'bg-slate-400',
  scheduled: 'bg-sky-500',
  published: 'bg-green-500',
  cancelled: 'bg-rose-500',
  pending_approval: 'bg-amber-500',
  approved: 'bg-emerald-500',
  rejected: 'bg-rose-500',
  revision_requested: 'bg-orange-500',
  publishing: 'bg-blue-500',
  failed: 'bg-rose-600',
};

function getClientName(post: PopulatedPost): string {
  if (post.client?.name) return post.client.name;
  if (typeof post.clientId === 'object' && post.clientId !== null) {
    return post.clientId.name;
  }
  return 'Client';
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return 'Recently';
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true });
  } catch {
    return 'Recently';
  }
}

export default function AgencyDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = useState<'all' | 'today' | 'week' | 'month'>('all');

  const dateParams = useMemo(() => {
    const now = new Date();
    if (period === 'today') {
      const d = format(now, 'yyyy-MM-dd');
      return { startDate: d, endDate: d, dateField: 'scheduled' };
    }
    if (period === 'week') {
      return {
        startDate: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
        endDate: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
        dateField: 'scheduled',
      };
    }
    if (period === 'month') {
      return {
        startDate: format(startOfMonth(now), 'yyyy-MM-dd'),
        endDate: format(endOfMonth(now), 'yyyy-MM-dd'),
        dateField: 'scheduled',
      };
    }
    return undefined;
  }, [period]);

  const overviewQuery = useQuery({
    queryKey: ['reports', 'overview', period],
    queryFn: () => reportsApi.getOverview(dateParams),
  });

  const platformsQuery = useQuery({
    queryKey: ['reports', 'platforms', period],
    queryFn: () => reportsApi.getPlatforms(dateParams),
  });

  const postsQuery = useQuery({
    queryKey: ['posts', 'dashboard-recent'],
    queryFn: () => postsApi.getPosts({ limit: 25, sort: '-updatedAt' }),
  });

  const isError =
    overviewQuery.isError &&
    platformsQuery.isError &&
    postsQuery.isError;

  const overview: OverviewReportData = overviewQuery.data?.data ?? {};
  const postStats = overview.posts ?? {};
  const platformReports: PlatformReportItem[] = platformsQuery.data?.data ?? [];
  const recentPosts: PopulatedPost[] = postsQuery.data?.data ?? [];

  const handleRetry = () => {
    overviewQuery.refetch();
    platformsQuery.refetch();
    postsQuery.refetch();
  };

  if (isError) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">
          Unable to load dashboard data
        </h2>
        <p className="mt-1 max-w-md text-sm text-slate-600">
          There was a problem connecting to the SocialFlow server. Please check your
          connection and try again.
        </p>
        <Button onClick={handleRetry} className="mt-4 gap-2" variant="outline">
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  const upcomingPosts = recentPosts.filter(
    (p) => p.status === 'scheduled' || p.status === 'planned'
  );
  const recentActivities = recentPosts.slice(0, 6);

  const totalPlannedPosts = overview.totalPlannedPosts ?? overview.totalPosts ?? 0;
  const publishedPostsCount = overview.publishedPosts ?? postStats.published ?? 0;
  const pendingPostsCount =
    overview.pendingPosts ??
    (postStats.idea ?? 0) +
      (postStats.planned ?? 0) +
      (postStats.draft ?? 0) +
      (postStats.pending_approval ?? 0);
  const scheduledPostsCount = overview.scheduledPosts ?? postStats.scheduled ?? 0;
  const draftPostsCount = overview.draftPosts ?? postStats.draft ?? 0;
  const monthlyTrend = overview.monthlyTrend ?? [];

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {user?.role === 'agency_admin' ? 'Admin / Manager' : 'Team Member'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Plan, organize, schedule, and track your social media content across all platforms.
            </p>
          </div>
          <Link
            href="/posts/new"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs shadow-blue-600/20 transition-all hover:bg-blue-700 hover:shadow-sm"
          >
            <PenSquare className="h-4 w-4" />
            <span>New Content Plan</span>
          </Link>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <QuickActions />
        </div>
      </div>

      {/* Content Overview: 5 KPI Summary Cards */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Content Overview
          </h2>
          <select
            aria-label="Filter tasks by period"
            value={period}
            onChange={(e) =>
              setPeriod(e.target.value as 'all' | 'today' | 'week' | 'month')
            }
            className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
          </select>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            title="Total Planned Posts"
            value={totalPlannedPosts}
            icon={FileText}
            colorClass="indigo"
            description="All content plans"
            loading={overviewQuery.isLoading}
            href="/posts"
          />
          <StatCard
            title="Published Posts"
            value={publishedPostsCount}
            icon={Send}
            colorClass="green"
            description="Live on platforms"
            loading={overviewQuery.isLoading}
            href="/posts?status=published"
          />
          <StatCard
            title="Pending Posts"
            value={pendingPostsCount}
            icon={Clock}
            colorClass="amber"
            description="Idea, planned & draft"
            loading={overviewQuery.isLoading}
            href="/posts?status=planned"
          />
          <StatCard
            title="Scheduled Posts"
            value={scheduledPostsCount}
            icon={CalendarCheck}
            colorClass="sky"
            description="Queued on calendar"
            loading={overviewQuery.isLoading}
            href="/posts?status=scheduled"
          />
          <StatCard
            title="Draft Posts"
            value={draftPostsCount}
            icon={FileEdit}
            colorClass="slate"
            description="In progress"
            loading={overviewQuery.isLoading}
            href="/posts?status=draft"
          />
        </div>

        {/* Employee Work Breakdown for Selected Period */}
        {(() => {
          const employeeWork =
            (
              overview as OverviewReportData & {
                employeeWork?: Array<{
                  employeeId: string;
                  name: string;
                  profession?: string;
                  total: number;
                  pending: number;
                  inProgress: number;
                  submitted: number;
                  approved: number;
                  changesRequested: number;
                }>;
              }
            ).employeeWork ?? [];

          if (overviewQuery.isLoading) {
            return <Skeleton className="h-24 w-full rounded-xl" />;
          }

          return (
            <Card className="border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-3">
                <div>
                  <CardTitle className="text-sm font-semibold text-slate-900">
                    Employee Work Overview
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    {period === 'today'
                      ? "Today's assigned tasks & progress"
                      : period === 'week'
                      ? "This week's assigned tasks & progress"
                      : period === 'month'
                      ? "This month's assigned tasks & progress"
                      : 'All assigned tasks across team'}
                  </CardDescription>
                </div>
                <Link
                  href={user?.role === 'agency_admin' ? '/monitoring' : '/workspace'}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <span>{user?.role === 'agency_admin' ? 'Open Monitoring' : 'Open Workspace'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="p-4">
                {employeeWork.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No assigned employee tasks found for this period.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {employeeWork.map((emp) => (
                      <Link
                        key={emp.employeeId}
                        href={
                          user?.role === 'agency_admin'
                            ? `/monitoring?employeeId=${emp.employeeId}`
                            : '/workspace'
                        }
                        className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 transition hover:border-blue-300 hover:bg-blue-50/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {emp.name}
                            </p>
                            {emp.profession && (
                              <p className="truncate text-[11px] text-slate-500">
                                {emp.profession}
                              </p>
                            )}
                          </div>
                          <Badge variant="secondary" className="shrink-0 text-xs">
                            {emp.total} tasks
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="rounded bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200/70">
                            Pending: {emp.pending}
                          </span>
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700">
                            Active: {emp.inProgress}
                          </span>
                          <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-700">
                            Review: {emp.submitted}
                          </span>
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
                            Done: {emp.approved}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })()}
      </div>

      {/* Platform-wise Distribution & Content Status Overview */}
      <ContentCharts
        overview={overview}
        platforms={platformReports}
        loading={overviewQuery.isLoading || platformsQuery.isLoading}
      />

      {/* Monthly Content Statistics */}
      <Card className="gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
          <div>
            <CardTitle className="text-base font-semibold tracking-tight text-slate-900">
              Monthly Content Statistics
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-slate-500">
              Planned vs. published content plans over the last 6 months
            </CardDescription>
          </div>
          <Link
            href="/reports"
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50/70 hover:text-blue-700"
          >
            <span>Full Reports</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-6">
          {overviewQuery.isLoading ? (
            <Skeleton className="h-60 w-full rounded-lg" />
          ) : monthlyTrend.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center">
              <p className="text-sm font-medium text-slate-700">No monthly statistics yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Create content plans to track monthly planning and publishing trends.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="plannedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366F1" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="publishedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <RechartsTooltip />
                  <Area type="monotone" dataKey="created" name="Planned" stroke="#6366F1" strokeWidth={2} fill="url(#plannedGrad)" />
                  <Area type="monotone" dataKey="published" name="Published" stroke="#10B981" strokeWidth={2} fill="url(#publishedGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upcoming Scheduled Content & Recent Content Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <UpcomingPosts posts={upcomingPosts} loading={postsQuery.isLoading} />

        {/* Recent Content Activity */}
        <Card className="gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold tracking-tight text-slate-900">
                Recent Content Activity
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-slate-500">
                Latest updates across content plans
              </CardDescription>
            </div>
            <Link
              href="/posts"
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50/70 hover:text-blue-700"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {postsQuery.isLoading ? (
              <div className="divide-y divide-slate-100 px-6 py-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3 py-3.5">
                    <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentActivities.length === 0 ? (
              <div className="p-6">
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-500 ring-1 ring-blue-100">
                    <Activity className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    No recent activity
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-slate-500">
                    Activity will appear here as your team creates and reviews posts.
                  </p>
                  <Link
                    href="/posts/new"
                    className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create New Post</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentActivities.map((post) => {
                  const clientName = getClientName(post);
                  const dotClass =
                    STATUS_DOT_COLORS[post.status] ?? 'bg-slate-400';
                  return (
                    <Link
                      key={post._id}
                      href={`/posts/${post._id}`}
                      className="flex items-center justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-slate-50/80"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar size="sm">
                          <AvatarFallback className="bg-blue-50 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-100">
                            {getInitials(clientName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {post.title}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            <span className="font-medium text-slate-600">
                              {clientName}
                            </span>{' '}
                            · {formatRelativeTime(post.updatedAt || post.createdAt)}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'shrink-0 gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                          STATUS_COLORS[post.status] ??
                            'bg-slate-100 text-slate-700'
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
      </div>
    </div>
  );
}
