'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  ExternalLink,
  FolderKanban,
  RefreshCw,
  Timer,
  Users,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { formatDurationHMS } from '@/utils/timerHelpers';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Client, Post, User } from '@/types';

interface MemberStatRow {
  employee: Pick<User, '_id' | 'name' | 'email' | 'avatar' | 'role' | 'profession'>;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  totalSeconds: number;
  progressPct: number;
}

interface TimesheetRow {
  _id: string;
  postId: string;
  taskTitle: string;
  employee?: Pick<User, '_id' | 'name' | 'avatar' | 'role' | 'profession'>;
  startedAt: string;
  endedAt?: string | null;
  status: 'active' | 'paused' | 'stopped';
  durationSeconds: number;
}

interface ProjectSummary {
  id: string;
  code: string;
  name: string;
  client?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo' | 'email'>;
  members: Array<Pick<User, '_id' | 'name' | 'avatar' | 'role' | 'profession'>>;
  startDate?: string | null;
  deadline?: string | null;
  isOverdue: boolean;
  totalTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  overdueTasks: number;
  progressPct: number;
  projectStatus: 'to_start' | 'in_progress' | 'completed';
  tasksHref: string;
  totalSeconds?: number;
}

interface ProjectReportResponse {
  project: ProjectSummary;
  memberStats: MemberStatRow[];
  tasks: Array<
    Omit<Post, 'assignedTo'> & {
      assignedTo?: Pick<User, '_id' | 'name' | 'avatar' | 'role' | 'profession'>;
    }
  >;
  timesheetLogs: TimesheetRow[];
  clientProjects: ProjectSummary[];
}

const STATUS_META: Record<
  ProjectSummary['projectStatus'],
  { label: string; badge: string }
> = {
  to_start: {
    label: 'To start',
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  in_progress: {
    label: 'Work in progress',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  completed: {
    label: 'Completed',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
};

function getProgressBarColor(pct: number, isOverdue = false): string {
  if (pct >= 100) return 'bg-emerald-600';
  if (isOverdue || pct === 0) return 'bg-rose-500';
  return 'bg-amber-500';
}

const WORK_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'border-slate-200 bg-slate-50 text-slate-700' },
  in_progress: { label: 'In Progress', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  submitted: { label: 'Submitted', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  approved: { label: 'Completed', className: 'border-[#c8dec0] bg-[#e7f0e3] text-[#244530]' },
  changes_requested: { label: 'Changes Requested', className: 'border-orange-200 bg-orange-50 text-orange-800' },
  rejected: { label: 'Rejected', className: 'border-rose-200 bg-rose-50 text-rose-700' },
};

function formatDateDash(dateStr?: string | null) {
  if (!dateStr) return '--';
  try {
    return format(parseISO(dateStr), 'dd-MM-yyyy');
  } catch {
    return '--';
  }
}

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy, h:mm a');
  } catch {
    return '—';
  }
}

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProjectReportDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const decodedId = decodeURIComponent(projectId);
  const [activeTab, setActiveTab] = useState('overview');

  const reportQuery = useQuery({
    queryKey: ['work', 'project-report', decodedId],
    queryFn: async () => {
      const res = await workApi.getProjectReport(decodedId);
      return (res?.data || res) as ProjectReportResponse;
    },
    enabled: Boolean(decodedId),
  });

  if (reportQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (reportQuery.isError || !reportQuery.data?.project) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load project report
        </h2>
        <p className="mt-1 text-sm text-[#546359]">
          This project may have been deleted or you don&apos;t have permission to view it.
        </p>
        <div className="mt-4 flex items-center gap-2">
          <Link href="/works/projects" className={buttonVariants({ variant: 'outline' })}>
            Back to Projects
          </Link>
          <Button variant="outline" onClick={() => reportQuery.refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const { project, memberStats, tasks, timesheetLogs, clientProjects } = reportQuery.data;
  const statusMeta = STATUS_META[project.projectStatus];
  const clientName = project.client?.companyName || project.client?.name || 'Client';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <Link
          href="/works/projects"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#244530] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Projects
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <ClientLogo
              name={clientName}
              logo={project.client?.logo}
              sizeClassName="h-12 w-12 rounded-xl"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="border-[#d5ded1] bg-[#f7f9f3] font-mono text-[11px] font-semibold text-[#244530]"
                >
                  {project.code}
                </Badge>
                <h1 className="text-xl font-bold tracking-tight text-[#1d2d22] sm:text-2xl">
                  {project.name}
                </h1>
                <Badge variant="outline" className={statusMeta.badge}>
                  {statusMeta.label}
                </Badge>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#546359]">
                <span className="font-medium text-[#1d2d22]">{clientName}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Start: {formatDateDash(project.startDate)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    project.isOverdue ? 'font-semibold text-rose-600' : ''
                  }`}
                >
                  Deadline: {formatDateDash(project.deadline)}
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-28 overflow-hidden rounded-full bg-rose-100/70">
                    <span
                      className={`block h-full rounded-full transition-all ${getProgressBarColor(
                        project.progressPct,
                        project.isOverdue
                      )}`}
                      style={{
                        width: `${Math.min(100, Math.max(project.progressPct === 0 ? 4 : project.progressPct, 0))}%`,
                      }}
                    />
                  </span>
                  <span
                    className={`font-semibold ${
                      project.progressPct >= 100
                        ? 'text-emerald-700'
                        : project.isOverdue || project.progressPct === 0
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {project.progressPct}% ({project.completedTasks}/{project.totalTasks})
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={project.tasksHref}
              className={buttonVariants({ variant: 'default', size: 'sm' })}
              style={{ backgroundColor: '#ddf78c', color: '#1d2d22' }}
            >
              <CheckSquare className="mr-1.5 h-3.5 w-3.5" />
              Open in Tasks
            </Link>
            {project.client?._id && (
              <Link
                href={`/client-progress/${project.client._id}`}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Client Report
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 5 Clickable KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          {
            label: 'Total Tasks',
            value: project.totalTasks,
            tab: 'tasks',
            tone: 'text-[#1d2d22]',
          },
          {
            label: 'Completed',
            value: project.completedTasks,
            tab: 'tasks',
            tone: 'text-[#244530]',
          },
          {
            label: 'In Progress',
            value: project.inProgressTasks,
            tab: 'tasks',
            tone: 'text-sky-700',
          },
          {
            label: 'Time Logged',
            value: formatDurationHMS(project.totalSeconds || 0),
            tab: 'timesheet',
            tone: 'text-[#244530]',
          },
          {
            label: 'Client Projects',
            value: clientProjects.length,
            tab: 'client-projects',
            tone: 'text-[#1d2d22]',
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => setActiveTab(kpi.tab)}
            className="text-left focus:outline-none"
          >
            <Card
              className={`gap-0 border py-0 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                activeTab === kpi.tab
                  ? 'border-[#244530] bg-[#f7f9f3]'
                  : 'border-[#e1e6dc] bg-[#fefffb]'
              }`}
            >
              <CardContent className="p-4">
                <p className="text-xs font-medium text-[#546359]">{kpi.label}</p>
                <p className={`mt-1 text-2xl font-bold tabular-nums ${kpi.tone}`}>
                  {kpi.value}
                </p>
              </CardContent>
            </Card>
          </button>
        ))}
      </div>

      {/* Tabbed Report */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="border border-[#e1e6dc] bg-[#fefffb]">
          <TabsTrigger value="overview" className="gap-1.5">
            <Users className="h-4 w-4" />
            Members &amp; Progress ({memberStats.length})
          </TabsTrigger>
          <TabsTrigger value="tasks" className="gap-1.5">
            <CheckSquare className="h-4 w-4" />
            Tasks ({tasks.length})
          </TabsTrigger>
          <TabsTrigger value="timesheet" className="gap-1.5">
            <Timer className="h-4 w-4" />
            Timesheet ({timesheetLogs.length})
          </TabsTrigger>
          <TabsTrigger value="client-projects" className="gap-1.5">
            <FolderKanban className="h-4 w-4" />
            Client Projects ({clientProjects.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Overview & Members */}
        <TabsContent value="overview" className="space-y-4">
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardHeader className="border-b border-[#e1e6dc] py-3.5">
              <CardTitle className="text-base font-semibold text-[#1d2d22]">
                Team Members &amp; Work Contribution
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                See who is working on this project, tasks completed, and time logged.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                    <tr>
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Assigned</th>
                      <th className="px-4 py-3">In Progress</th>
                      <th className="px-4 py-3">Completed</th>
                      <th className="px-4 py-3">Time Logged</th>
                      <th className="px-4 py-3">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2ea]">
                    {memberStats.map((m) => (
                      <tr key={m.employee._id} className="hover:bg-[#f7f9f3]/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="h-8 w-8">
                              {m.employee.avatar && (
                                <AvatarImage
                                  src={resolveAvatarUrl(m.employee.avatar)}
                                  alt={m.employee.name}
                                />
                              )}
                              <AvatarFallback className="bg-[#e7f0e3] text-xs font-semibold text-[#244530]">
                                {getInitials(m.employee.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium text-[#1d2d22]">{m.employee.name}</p>
                              <p className="text-[11px] text-[#546359]">
                                {m.employee.profession || m.employee.role || 'Team'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-[#1d2d22]">
                          {m.totalTasks}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-sky-700">
                          {m.inProgressTasks}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[#244530]">
                          {m.completedTasks}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-[#1d2d22]">
                          {formatDurationHMS(m.totalSeconds)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex w-28 items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-rose-100/70">
                              <div
                                className={`h-full rounded-full transition-all ${getProgressBarColor(
                                  m.progressPct
                                )}`}
                                style={{
                                  width: `${Math.min(100, Math.max(m.progressPct === 0 ? 4 : m.progressPct, 0))}%`,
                                }}
                              />
                            </div>
                            <span
                              className={`text-xs font-semibold tabular-nums ${
                                m.progressPct >= 100
                                  ? 'text-emerald-700'
                                  : m.progressPct === 0
                                    ? 'text-rose-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {m.progressPct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Tasks */}
        <TabsContent value="tasks">
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                    <tr>
                      <th className="px-4 py-3">Task</th>
                      <th className="px-4 py-3">Assigned To</th>
                      <th className="px-4 py-3">Scheduled Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Time Logged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2ea]">
                    {tasks.map((t) => {
                      const ws = t.workStatus || 'pending';
                      const badgeMeta = WORK_STATUS_BADGE[ws] || WORK_STATUS_BADGE.pending;
                      return (
                        <tr key={t._id} className="hover:bg-[#f7f9f3]/70">
                          <td className="px-4 py-3">
                            <Link
                              href={`/posts/${t._id}`}
                              className="font-medium text-[#1d2d22] hover:text-[#244530] hover:underline"
                            >
                              {t.title}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#546359]">
                            {t.assignedTo?.name || 'Unassigned'}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-[#546359]">
                            {formatDateDash(t.scheduledDate)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className={`rounded-full text-[11px] ${badgeMeta.className}`}>
                              {badgeMeta.label}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#1d2d22]">
                            {formatDurationHMS(t.totalWorkSeconds || 0)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Timesheet */}
        <TabsContent value="timesheet">
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardContent className="p-0">
              {timesheetLogs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Clock className="h-8 w-8 text-[#9ca89f]" />
                  <p className="mt-2 text-sm font-medium text-[#1d2d22]">
                    No work sessions logged yet
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                      <tr>
                        <th className="px-4 py-3">Member</th>
                        <th className="px-4 py-3">Task</th>
                        <th className="px-4 py-3">Started</th>
                        <th className="px-4 py-3">Ended</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Duration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2ea]">
                      {timesheetLogs.map((row) => (
                        <tr key={row._id} className="hover:bg-[#f7f9f3]/70">
                          <td className="px-4 py-3 font-medium text-[#1d2d22]">
                            {row.employee?.name || 'Team Member'}
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              href={`/posts/${row.postId}`}
                              className="text-[#244530] hover:underline"
                            >
                              {row.taskTitle}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#546359]">
                            {formatDateTimeSafe(row.startedAt)}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#546359]">
                            {row.status === 'active'
                              ? 'Running...'
                              : formatDateTimeSafe(row.endedAt)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className="text-[11px]">
                              {row.status === 'active'
                                ? 'Active'
                                : row.status === 'paused'
                                  ? 'Paused'
                                  : 'Completed'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#1d2d22]">
                            {formatDurationHMS(row.durationSeconds)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: All Projects for This Client */}
        <TabsContent value="client-projects">
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardHeader className="border-b border-[#e1e6dc] py-3.5">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <Activity className="h-4 w-4 text-[#244530]" />
                All Projects for {clientName} ({clientProjects.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Project Name</th>
                      <th className="px-4 py-3">Start Date</th>
                      <th className="px-4 py-3">Deadline</th>
                      <th className="px-4 py-3">Tasks</th>
                      <th className="px-4 py-3">Progress</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef2ea]">
                    {clientProjects.map((cp) => {
                      const sm = STATUS_META[cp.projectStatus];
                      const isCurrent = cp.id === project.id;
                      return (
                        <tr
                          key={cp.id}
                          className={isCurrent ? 'bg-[#f7f9f3]' : 'hover:bg-[#f7f9f3]/70'}
                        >
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#546359]">
                            {cp.code}
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              href={`/works/projects/${encodeURIComponent(cp.id)}`}
                              className="inline-flex items-center gap-1.5 font-semibold text-[#1d2d22] hover:text-[#244530] hover:underline"
                            >
                              {cp.name}
                              {isCurrent && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#244530]" />
                              )}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-[#546359]">
                            {formatDateDash(cp.startDate)}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-[#546359]">
                            {formatDateDash(cp.deadline)}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-[#1d2d22]">
                            {cp.completedTasks}/{cp.totalTasks}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex w-28 items-center gap-2">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-rose-100/70">
                                <div
                                  className={`h-full rounded-full transition-all ${getProgressBarColor(
                                    cp.progressPct,
                                    cp.isOverdue
                                  )}`}
                                  style={{
                                    width: `${Math.min(100, Math.max(cp.progressPct === 0 ? 4 : cp.progressPct, 0))}%`,
                                  }}
                                />
                              </div>
                              <span
                                className={`text-xs font-semibold tabular-nums ${
                                  cp.progressPct >= 100
                                    ? 'text-emerald-700'
                                    : cp.isOverdue || cp.progressPct === 0
                                      ? 'text-rose-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {cp.progressPct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className={`rounded-full text-[11px] ${sm.badge}`}>
                              {sm.label}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
