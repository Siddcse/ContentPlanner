'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderKanban,
  Layers,
  ListChecks,
  RefreshCw,
  Send,
  Timer,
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
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/dashboard/StatCard';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { clientsApi, importsApi, postsApi, workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { Post } from '@/types';
import { PLATFORMS, POST_STATUSES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { formatDurationHMS } from '@/utils/timerHelpers';

interface ImportBatchItem {
  _id: string;
  campaignName?: string;
  fileName?: string;
  dateRange?: string;
  totalPosts?: number;
  createdAt?: string;
}

interface TimesheetLogRow {
  _id: string;
  postId: string;
  taskTitle: string;
  employee?: {
    _id: string;
    name: string;
    role?: string;
  };
  startedAt: string;
  status: 'active' | 'paused' | 'stopped';
  durationSeconds: number;
}

interface ProjectSummary {
  id: string;
  name: string;
  dateRange: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  progressPct: number;
  href: string;
}

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

function formatScheduledDate(dateStr?: string): string {
  if (!dateStr) return 'Date TBD';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

function isTaskCompleted(post: Post): boolean {
  return (
    post.workStatus === 'approved' ||
    post.status === 'published' ||
    post.status === 'scheduled' ||
    post.status === 'approved'
  );
}

export default function ClientDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [selectedProgressProjectId, setSelectedProgressProjectId] = useState<string>('all');

  const clientQuery = useQuery({
    queryKey: ['client', user?.clientId],
    queryFn: async () => {
      if (!user?.clientId) return null;
      const res = await clientsApi.getClient(user.clientId);
      return res?.data?.client || res?.client || res?.data || null;
    },
    enabled: !!user?.clientId,
  });

  const postsQuery = useQuery({
    queryKey: ['client-dashboard-posts'],
    queryFn: () => postsApi.getPosts({ limit: 200, sort: '-scheduledDate' }),
  });

  const batchesQuery = useQuery({
    queryKey: ['client-dashboard-batches'],
    queryFn: async () => {
      const res = await importsApi.getBatches();
      return (res?.data || []) as ImportBatchItem[];
    },
  });

  const timesheetQuery = useQuery({
    queryKey: ['client-dashboard-timesheet'],
    queryFn: async () => {
      const res = await workApi.getTimesheet({ limit: 6, page: 1 });
      return (res?.data || res) as {
        logs?: TimesheetLogRow[];
        summary?: { activeCount?: number; totalSeconds?: number };
      };
    },
    refetchInterval: 30_000,
  });

  const posts: Post[] = useMemo(() => {
    const raw = postsQuery.data?.data ?? postsQuery.data?.posts ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [postsQuery.data]);

  const batches: ImportBatchItem[] = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const projects: ProjectSummary[] = useMemo(() => {
    const list: ProjectSummary[] = [];
    const batchMap = new Map<string, Post[]>();
    const unbatchedPosts: Post[] = [];

    for (const post of posts) {
      const bId =
        post.importBatchId && typeof post.importBatchId === 'object'
          ? (post.importBatchId as { _id?: string })._id
          : post.importBatchId;
      if (bId) {
        const key = String(bId);
        if (!batchMap.has(key)) batchMap.set(key, []);
        batchMap.get(key)!.push(post);
      } else {
        unbatchedPosts.push(post);
      }
    }

    for (const batch of batches) {
      const batchPosts = batchMap.get(String(batch._id)) || [];
      const totalTasks = batchPosts.length || batch.totalPosts || 0;
      const completedTasks = batchPosts.filter(isTaskCompleted).length;
      const inProgressTasks = batchPosts.filter(
        (p) => p.workStatus === 'in_progress'
      ).length;
      const progressPct =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      list.push({
        id: batch._id,
        name:
          batch.campaignName?.trim() ||
          batch.fileName?.replace(/\.(html|htm)$/i, '') ||
          'Monthly Project',
        dateRange:
          batch.dateRange ||
          (batch.createdAt ? format(parseISO(batch.createdAt), 'MMMM yyyy') : 'Monthly Plan'),
        totalTasks,
        completedTasks,
        inProgressTasks,
        progressPct,
        href: `/client-posts?batchId=${batch._id}`,
      });
    }

    const monthBuckets = new Map<string, Post[]>();
    for (const post of unbatchedPosts) {
      const dateRef = post.scheduledDate || post.createdAt;
      let key = 'unscheduled';
      if (dateRef) {
        try {
          key = format(parseISO(dateRef), 'yyyy-MM');
        } catch {
          key = 'unscheduled';
        }
      }
      if (!monthBuckets.has(key)) monthBuckets.set(key, []);
      monthBuckets.get(key)!.push(post);
    }

    const sortedMonths = Array.from(monthBuckets.entries()).sort((a, b) =>
      b[0].localeCompare(a[0])
    );

    for (const [monthKey, monthPosts] of sortedMonths) {
      let label = 'General Tasks';
      if (monthKey !== 'unscheduled') {
        try {
          label = `${format(parseISO(`${monthKey}-01`), 'MMMM yyyy')} Work`;
        } catch {
          label = monthKey;
        }
      }
      const totalTasks = monthPosts.length;
      const completedTasks = monthPosts.filter(isTaskCompleted).length;
      const inProgressTasks = monthPosts.filter(
        (p) => p.workStatus === 'in_progress'
      ).length;
      const progressPct =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      list.push({
        id: `month-${monthKey}`,
        name: label,
        dateRange:
          monthKey !== 'unscheduled'
            ? format(parseISO(`${monthKey}-01`), 'MMM yyyy')
            : 'Ongoing',
        totalTasks,
        completedTasks,
        inProgressTasks,
        progressPct,
        href:
          monthKey !== 'unscheduled'
            ? `/client-posts?month=${monthKey}`
            : '/client-posts',
      });
    }

    return list;
  }, [posts, batches]);

  const totalTasks = posts.length;
  const inProgressCount = posts.filter((p) => p.workStatus === 'in_progress').length;
  const completedCount = posts.filter(isTaskCompleted).length;
  const scheduledOrLiveCount = posts.filter(
    (p) => p.status === 'scheduled' || p.status === 'published'
  ).length;
  const overallProgress =
    totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  const selectedProgressProject = useMemo(
    () =>
      selectedProgressProjectId === 'all'
        ? null
        : projects.find((p) => p.id === selectedProgressProjectId) || null,
    [projects, selectedProgressProjectId]
  );

  const progressCompleted = selectedProgressProject
    ? selectedProgressProject.completedTasks
    : completedCount;
  const progressTotal = selectedProgressProject
    ? selectedProgressProject.totalTasks
    : totalTasks;
  const displayProgressPct = selectedProgressProject
    ? selectedProgressProject.progressPct
    : overallProgress;

  const upcomingAndLive = useMemo(() => {
    return [...posts]
      .filter((p) => p.scheduledDate || p.status === 'published')
      .sort((a, b) => {
        const da = a.scheduledDate ? new Date(a.scheduledDate).getTime() : 0;
        const db = b.scheduledDate ? new Date(b.scheduledDate).getTime() : 0;
        return db - da;
      })
      .slice(0, 6);
  }, [posts]);

  const recentLogs = timesheetQuery.data?.logs ?? [];
  const activeWorkersCount = timesheetQuery.data?.summary?.activeCount ?? 0;
  const client = clientQuery.data;
  const companyName = client?.companyName || client?.name || 'Your Brand';

  if (postsQuery.isError) {
    return (
      <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load your dashboard
        </h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          We couldn&apos;t fetch your project updates right now. Please try again.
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
      {/* Executive Brand Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(29,45,34,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <ClientLogo name={companyName} logo={client?.logo} sizeClassName="h-11 w-11 rounded-xl" />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
                Welcome{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {activeWorkersCount > 0
                  ? `${activeWorkersCount} Active on Project`
                  : 'Live Workspace'}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-[#546359]">
              {companyName} • Monitor your monthly projects, tasks, and live team progress.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/client-timesheet"
            className={cn(
              buttonVariants({ variant: 'default' }),
              'h-9 gap-2 rounded-lg bg-[#ddf78c] px-4 text-sm font-semibold text-[#1d2d22] hover:bg-[#d2f074]'
            )}
          >
            <Clock className="h-4 w-4" />
            <span>View Timesheet</span>
          </Link>
          <Link
            href="/client-calendar"
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'h-9 gap-2 rounded-lg border-[#e1e6dc] bg-[#fefffb] px-3.5 text-sm font-medium text-[#1d2d22] hover:bg-[#f7f9f3]'
            )}
          >
            <CalendarDays className="h-4 w-4 text-[#546359]" />
            <span>Calendar</span>
          </Link>
        </div>
      </div>

      {/* Project-Wise Work Progress Bar */}
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <CardContent className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6f7e73]">
                {selectedProgressProject ? `${selectedProgressProject.name} Progress` : 'Project-Wise Work Progress'}
              </p>
              <p className="text-sm font-medium text-[#1d2d22]">
                {progressCompleted} of {progressTotal} tasks completed or scheduled
              </p>
            </div>
            <div className="flex items-center gap-3">
              {projects.length > 0 && (
                <Select
                  value={selectedProgressProjectId}
                  onValueChange={(val) => val && setSelectedProgressProjectId(val)}
                >
                  <SelectTrigger className="h-8 w-[220px] border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22]">
                    <SelectValue>
                      <span className="truncate">
                        {selectedProgressProject
                          ? selectedProgressProject.name
                          : 'All Projects'}
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    align="end"
                    sideOffset={6}
                    className="w-max min-w-[240px] max-w-[360px] border-[#e1e6dc] bg-[#fefffb]"
                  >
                    <SelectItem value="all" className="text-xs whitespace-nowrap">
                      All Projects ({projects.length})
                    </SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-xs whitespace-nowrap">
                        {p.name} ({p.progressPct}%)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <span className="text-xl font-bold tabular-nums text-[#244530]">
                {displayProgressPct}%
              </span>
            </div>
          </div>
          <Progress value={displayProgressPct} className="h-2.5 bg-[#eef2ea]" />
        </CardContent>
      </Card>

      {/* 5 Clickable KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          title="Total Projects"
          value={projects.length}
          icon={FolderKanban}
          colorClass="slate"
          href="/client-projects"
          loading={postsQuery.isLoading || batchesQuery.isLoading}
        />
        <StatCard
          title="Total Tasks"
          value={totalTasks}
          icon={ListChecks}
          colorClass="blue"
          href="/client-posts"
          loading={postsQuery.isLoading}
        />
        <StatCard
          title="In Progress"
          value={inProgressCount}
          icon={Timer}
          colorClass="amber"
          href="/client-posts?workStatus=in_progress"
          loading={postsQuery.isLoading}
        />
        <StatCard
          title="Completed"
          value={completedCount}
          icon={CheckCircle2}
          colorClass="green"
          href="/client-posts?workStatus=approved"
          loading={postsQuery.isLoading}
        />
        <StatCard
          title="Scheduled / Live"
          value={scheduledOrLiveCount}
          icon={Send}
          colorClass="indigo"
          href="/client-calendar"
          loading={postsQuery.isLoading}
        />
      </div>

      {/* My Projects (Monthly Work) */}
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] py-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
              <Layers className="h-4 w-4 text-[#244530]" />
              My Projects (Monthly Work)
            </CardTitle>
            <CardDescription className="text-xs text-[#546359]">
              Monthly content plans and campaigns delivered for your brand
            </CardDescription>
          </div>
          <Link
            href="/client-posts"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#244530] hover:underline"
          >
            All Tasks
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-5">
          {postsQuery.isLoading || batchesQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-36 w-full rounded-xl" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <FolderKanban className="h-9 w-9 text-[#9ca89f]" />
              <p className="mt-2 text-sm font-medium text-[#1d2d22]">
                No monthly projects yet
              </p>
              <p className="mt-1 text-xs text-[#546359]">
                Once your agency sets up your monthly work plan, each project appears here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex flex-col justify-between rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/60 p-4 transition-colors hover:border-[#c8dec0] hover:bg-[#fefffb]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-1 font-semibold text-[#1d2d22]">
                        {proj.name}
                      </h3>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-[#d5ded1] bg-[#e7f0e3] text-[11px] font-semibold text-[#244530]"
                      >
                        {proj.progressPct}%
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#546359]">{proj.dateRange}</p>
                    <div className="mt-3">
                      <Progress value={proj.progressPct} className="h-2 bg-[#e1e6dc]" />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-xs text-[#546359]">
                      <span>{proj.totalTasks} Total Tasks</span>
                      <span>
                        {proj.completedTasks} Done
                        {proj.inProgressTasks > 0 ? ` • ${proj.inProgressTasks} Active` : ''}
                      </span>
                    </div>
                  </div>
                  <Link
                    href={proj.href}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#244530] hover:underline"
                  >
                    View Project Tasks
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bottom 2 Columns: Live Team Activity & Upcoming Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Live Team Activity (Anonymized) */}
        <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] py-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <Activity className="h-4 w-4 text-[#244530]" />
                Team Activity on Your Project
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Who is working on what right now (role-anonymized)
              </CardDescription>
            </div>
            <Link
              href="/client-timesheet"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#244530] hover:underline"
            >
              Timesheet
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-4">
            {timesheetQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : recentLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Clock className="h-8 w-8 text-[#9ca89f]" />
                <p className="mt-2 text-sm font-medium text-[#1d2d22]">
                  No recent sessions
                </p>
                <p className="mt-1 text-xs text-[#546359]">
                  Work sessions logged on your project will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentLogs.map((log) => (
                  <Link
                    key={log._id}
                    href={`/client-posts/${log.postId}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/50 p-3 transition-colors hover:bg-[#f7f9f3]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#1d2d22]">
                          {log.employee?.name || 'Team Member'}
                        </span>
                        {log.status === 'active' && (
                          <Badge className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-700">
                            Active
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-[#546359]">
                        {log.taskTitle}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#244530]">
                      {formatDurationHMS(log.durationSeconds)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Scheduled & Live Tasks */}
        <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] py-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <CalendarDays className="h-4 w-4 text-[#244530]" />
                Recent & Scheduled Deliverables
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Latest scheduled and published content for your brand
              </CardDescription>
            </div>
            <Link
              href="/client-posts"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#244530] hover:underline"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-4">
            {postsQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : upcomingAndLive.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <CalendarDays className="h-8 w-8 text-[#9ca89f]" />
                <p className="mt-2 text-sm font-medium text-[#1d2d22]">
                  No scheduled tasks yet
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingAndLive.map((post) => {
                  const assigneeName =
                    post.assignedTo && typeof post.assignedTo === 'object'
                      ? (post.assignedTo as { name?: string }).name
                      : undefined;
                  return (
                    <div
                      key={post._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/50 p-3"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/client-posts/${post._id}`}
                          className="block truncate text-sm font-semibold text-[#1d2d22] hover:text-[#244530] hover:underline"
                        >
                          {post.title}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#546359]">
                          <span>{formatScheduledDate(post.scheduledDate)}</span>
                          {assigneeName && <span>• {assigneeName}</span>}
                          {Array.isArray(post.platforms) && post.platforms[0] && (
                            <span>• {PLATFORM_LABELS[post.platforms[0]] || post.platforms[0]}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {post.liveUrl && (
                          <a
                            href={post.liveUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="View Live Post"
                            className="text-[#244530] hover:opacity-80"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <Badge
                          variant="outline"
                          className={cn(
                            'rounded-full text-[11px] font-medium',
                            STATUS_COLORS[post.status] || 'bg-slate-100 text-slate-700'
                          )}
                        >
                          {STATUS_LABELS[post.status] || post.status}
                        </Badge>
                      </div>
                    </div>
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
