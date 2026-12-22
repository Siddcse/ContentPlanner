'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow, parseISO } from 'date-fns';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Radio,
  ShieldCheck,
  Timer,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { importsApi, reportsApi, workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { Client, Post, User, WorkActivity } from '@/types';
import { getRoleLabel } from '@/utils/permissions';
import { resolveAvatarUrl } from '@/lib/avatar';
import { LiveTimer } from '@/components/timeline/LiveTimer';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';

type MonitoringTask = Omit<Post, 'clientId' | 'assignedTo'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession'>;
  isOverdue?: boolean;
};

interface EmployeeStatRow {
  employee: Pick<
    User,
    | '_id'
    | 'name'
    | 'email'
    | 'profession'
    | 'role'
    | 'avatar'
    | 'activeWorkSessionStart'
    | 'totalWorkSeconds'
    | 'currentWork'
  >;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

interface ManagerStatRow {
  manager: Pick<
    User,
    | '_id'
    | 'name'
    | 'email'
    | 'profession'
    | 'role'
    | 'avatar'
    | 'activeWorkSessionStart'
    | 'totalWorkSeconds'
    | 'currentWork'
  >;
  clientsCount: number;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

interface CompanyStatRow {
  client: {
    _id: string;
    publicId?: string;
    name: string;
    companyName?: string;
    logo?: string;
  };
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  overdue: number;
  progressPct: number;
}

function getInitials(name?: string): string {
  if (!name) return 'U';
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

export function AdminDashboardView() {
  const user = useAuthStore((state) => state.user);
  const [teamTab, setTeamTab] = useState<'employees' | 'managers'>('employees');

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'admin-dashboard'],
    queryFn: () => workApi.getMonitoring({}),
    refetchInterval: 20000,
  });

  const liveFeedQuery = useQuery({
    queryKey: ['work', 'live-feed', 'admin-dashboard'],
    queryFn: () => workApi.getLiveFeed({ limit: 8 }),
    refetchInterval: 20000,
  });

  const overviewQuery = useQuery({
    queryKey: ['reports', 'overview', 'admin-dashboard'],
    queryFn: () => reportsApi.getOverview(),
  });

  const batchesQuery = useQuery({
    queryKey: ['admin-dashboard', 'batches'],
    queryFn: async () => {
      const res = await importsApi.getBatches();
      return (res?.data || []) as Array<{ _id: string; totalPosts?: number }>;
    },
    staleTime: 30_000,
  });

  const batches = Array.isArray(batchesQuery.data) ? batchesQuery.data : [];

  const data = monitoringQuery.data?.data;
  const summary = data?.summary ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    submitted: 0,
    approved: 0,
    changesRequested: 0,
    rejected: 0,
    overdue: 0,
  };
  const employeeStats: EmployeeStatRow[] = useMemo(
    () => data?.employeeStats ?? [],
    [data?.employeeStats]
  );
  const managerStats: ManagerStatRow[] = useMemo(
    () => data?.managerStats ?? [],
    [data?.managerStats]
  );
  const companyStats: CompanyStatRow[] = useMemo(
    () => data?.companyStats ?? [],
    [data?.companyStats]
  );
  const tasks: MonitoringTask[] = useMemo(
    () => data?.tasks ?? [],
    [data?.tasks]
  );

  const totalProjects = useMemo(() => {
    const activeProjectKeys = new Set<string>();
    for (const t of tasks) {
      const bId =
        t.importBatchId && typeof t.importBatchId === 'object'
          ? (t.importBatchId as { _id?: string })._id
          : t.importBatchId;
      if (bId) {
        activeProjectKeys.add(`batch:${String(bId)}`);
      } else if (t.scheduledDate || t.createdAt) {
        const ref = String(t.scheduledDate || t.createdAt).slice(0, 7);
        const cId =
          t.clientId && typeof t.clientId === 'object'
            ? t.clientId._id
            : String(t.clientId || '');
        activeProjectKeys.add(`month:${cId}:${ref}`);
      } else {
        const cId =
          t.clientId && typeof t.clientId === 'object'
            ? t.clientId._id
            : String(t.clientId || '');
        activeProjectKeys.add(`client:${cId}`);
      }
    }
    return activeProjectKeys.size;
  }, [tasks]);

  const totalProjectTasks = summary.total;
  const onlineUserIds = useMemo(
    () => new Set<string>(data?.onlineUserIds ?? []),
    [data?.onlineUserIds]
  );
  const liveFeed: WorkActivity[] = liveFeedQuery.data?.data ?? [];
  const overview = overviewQuery.data?.data ?? {};
  const postStats = overview.posts ?? {};

  const {
    designerRows,
    activeTimerCount,
    onlineCount,
    totalTeamCount,
    avgClientProgress,
  } = useMemo(() => {
    const teamMembers = employeeStats.filter(
      (r) =>
        r.employee._id !== user?._id &&
        (r.employee.role === 'manager' ||
          r.employee.role === 'editor_designer' ||
          r.employee.role === 'team_member')
    );

    const designers = teamMembers
      .filter(
        (r) =>
          r.employee.role === 'editor_designer' ||
          r.employee.role === 'team_member'
      )
      .map((row) => {
        const empId = row.employee._id;
        const empTasks = tasks.filter((t) => t.assignedTo?._id === empId);
        const activeTask = empTasks.find((t) => Boolean(t.activeSessionStart));
        const isOnline = onlineUserIds.has(empId) || Boolean(activeTask);
        const progressPct =
          row.total > 0
            ? Math.round(
                ((row.approved + row.submitted + row.inProgress) / row.total) *
                  100
              )
            : 0;
        return {
          row,
          activeTask,
          isOnline,
          progressPct,
        };
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.activeTask)) - Number(Boolean(a.activeTask)) ||
          Number(b.isOnline) - Number(a.isOnline) ||
          b.row.total - a.row.total
      );

    const activeTimers =
      tasks.filter((t) => Boolean(t.activeSessionStart)).length +
      teamMembers.filter((r) => Boolean(r.employee.activeWorkSessionStart))
        .length;
    const online = teamMembers.filter(
      (r) =>
        onlineUserIds.has(r.employee._id) ||
        Boolean(r.employee.activeWorkSessionStart) ||
        tasks.some(
          (t) => t.assignedTo?._id === r.employee._id && Boolean(t.activeSessionStart)
        )
    ).length;

    const avgClient =
      companyStats.length > 0
        ? Math.round(
            companyStats.reduce((sum, c) => sum + c.progressPct, 0) /
              companyStats.length
          )
        : 0;

    return {
      designerRows: designers,
      activeTimerCount: activeTimers,
      onlineCount: online,
      totalTeamCount: teamMembers.length,
      avgClientProgress: avgClient,
    };
  }, [employeeStats, tasks, onlineUserIds, companyStats, user?._id]);

  const sortedClients = useMemo(
    () =>
      [...companyStats].sort(
        (a, b) => b.overdue - a.overdue || b.total - a.total
      ),
    [companyStats]
  );

  return (
    <div className="space-y-6">
      {/* Admin Command Center Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22] sm:text-3xl">
              Welcome back, {user?.name?.split(' ')[0] || 'Admin'}
            </h1>
            <Badge
              variant="outline"
              className="gap-1.5 border-[#d5ded1] bg-[#e7f0e3] text-[#244530]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {getRoleLabel(user?.role || 'agency_admin')}
            </Badge>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <Radio className="h-3 w-3 animate-pulse text-emerald-600" />
              Live Command Center
            </span>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Agency-wide overview of employees, managers, client delivery health, and live running work.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/live-timeline">
            <Button size="sm" className="gap-1.5 bg-[#244530] text-[#fefffb] hover:bg-[#1d3827]">
              <Activity className="h-3.5 w-3.5" />
              Live Timeline
            </Button>
          </Link>
          <Link href="/monitoring">
            <Button size="sm" variant="outline" className="gap-1.5">
              <ClipboardCheck className="h-3.5 w-3.5" />
              Work Monitoring
            </Button>
          </Link>
          <Link href="/clients">
            <Button size="sm" variant="outline" className="gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              Clients
            </Button>
          </Link>
          <Link href="/team">
            <Button size="sm" variant="outline" className="gap-1.5">
              <UserPlus className="h-3.5 w-3.5" />
              Team
            </Button>
          </Link>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/works/projects" className="block">
          <Card className="h-full border-[#e1e6dc] bg-[#fefffb] transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Total Projects
                </p>
                <p className="mt-1.5 text-2xl font-bold text-[#1d2d22]">
                  {totalProjects}
                </p>
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  {totalProjectTasks} active tasks across projects
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <FolderKanban className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/client-progress" className="block">
          <Card className="h-full border-[#e1e6dc] bg-[#fefffb] transition hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Active Clients
                </p>
                <p className="mt-1.5 text-2xl font-bold text-[#1d2d22]">
                  {companyStats.length}
                </p>
                <p className="mt-1 text-xs text-[#546359]">
                  {avgClientProgress}% avg delivery progress
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530]">
                <Building2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/monitoring" className="block">
          <Card className="h-full border-[#e1e6dc] bg-[#fefffb] transition hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Agency Workload
                </p>
                <p className="mt-1.5 text-2xl font-bold text-[#1d2d22]">
                  {summary.total}
                  <span className="text-sm font-normal text-[#546359]">
                    {' '}
                    tasks
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#546359]">
                  {summary.inProgress} in progress ·{' '}
                  <span
                    className={
                      summary.overdue > 0
                        ? 'font-semibold text-rose-600'
                        : 'text-[#546359]'
                    }
                  >
                    {summary.overdue} overdue
                  </span>
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/task-approvals" className="block">
          <Card className="h-full border-[#e1e6dc] bg-[#fefffb] transition hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Completed
                </p>
                <p className="mt-1.5 text-2xl font-bold text-[#1d2d22]">
                  {summary.approved}
                  <span className="text-sm font-normal text-[#546359]">
                    {' '}
                    completed
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#546359]">
                  {summary.submitted} pending review · {summary.changesRequested} revisions
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Main 2-Column Executive Grid: Employees/Managers + Client Portfolio */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Employees & Managers */}
        <Card className="border-[#e1e6dc] bg-[#fefffb] xl:col-span-7">
          <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                <Users className="h-4 w-4 text-[#244530]" />
                People &amp; Execution Overview
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time employee workload, running timers, and manager coverage.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-[#eef2e8] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTeamTab('employees')}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    teamTab === 'employees'
                      ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                      : 'text-[#546359] hover:text-[#1d2d22]'
                  }`}
                >
                  Employees ({designerRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTeamTab('managers')}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    teamTab === 'managers'
                      ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                      : 'text-[#546359] hover:text-[#1d2d22]'
                  }`}
                >
                  Managers ({managerStats.length})
                </button>
              </div>
              <Link href="/employee-progress">
                <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                  Details
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </CardHeader>

          <CardContent className="space-y-2.5">
            {monitoringQuery.isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : teamTab === 'employees' ? (
              designerRows.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#546359]">
                  No employees found in this agency yet.
                </p>
              ) : (
                designerRows.slice(0, 8).map((item) => {
                  const emp = item.row.employee;
                  return (
                    <div
                      key={emp._id}
                      className="flex flex-col gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative">
                          <Avatar className="h-9 w-9 border border-[#d5ded1]">
                            <AvatarImage
                              src={resolveAvatarUrl(emp.avatar) || undefined}
                              alt={emp.name}
                              className="object-cover"
                            />
                            <AvatarFallback className="bg-[#e7f0e3] text-xs font-bold text-[#244530]">
                              {getInitials(emp.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span
                            className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                              item.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-[#1d2d22]">
                              {emp.name}
                            </p>
                            {item.activeTask && (
                              <LiveTimer
                                baseSeconds={item.activeTask.totalWorkSeconds || 0}
                                activeSessionStart={
                                  item.activeTask.activeSessionStart
                                }
                                variant="compact"
                              />
                            )}
                          </div>
                          <p className="truncate text-[11px] text-[#546359]">
                            {item.activeTask
                              ? `Working on: ${item.activeTask.title}`
                              : emp.profession || 'Designer / Editor'}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                            Pend: {item.row.pending}
                          </span>
                          <span className="rounded bg-[#e7f0e3] px-1.5 py-0.5 text-[#244530]">
                            Act: {item.row.inProgress}
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                            Done: {item.row.approved}
                          </span>
                          {item.row.overdue > 0 && (
                            <span className="rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700">
                              Late: {item.row.overdue}
                            </span>
                          )}
                        </div>
                        <div className="w-16 text-right">
                          <span className="text-xs font-bold text-[#1d2d22]">
                            {item.progressPct}%
                          </span>
                          <Progress value={item.progressPct} className="mt-1 h-1.5" />
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : managerStats.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#546359]">
                No managers found in this agency yet.
              </p>
            ) : (
              managerStats.map((mgr) => {
                const mgrId = mgr.manager._id;
                const activeTask = tasks.find(
                  (t) =>
                    Boolean(t.activeSessionStart) &&
                    (t.activeTimerUserId === mgrId || t.assignedTo?._id === mgrId)
                );
                const hasPersonalTimer = Boolean(mgr.manager.activeWorkSessionStart);
                const isOnline =
                  onlineUserIds.has(mgrId) ||
                  Boolean(activeTask) ||
                  hasPersonalTimer;
                const donePct =
                  mgr.total > 0
                    ? Math.round((mgr.approved / mgr.total) * 100)
                    : 0;
                return (
                  <div
                    key={mgr.manager._id}
                    className="flex flex-col gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative">
                        <Avatar className="h-9 w-9 border border-[#d5ded1]">
                          <AvatarImage
                            src={resolveAvatarUrl(mgr.manager.avatar) || undefined}
                            alt={mgr.manager.name}
                            className="object-cover"
                          />
                          <AvatarFallback className="bg-[#e7f0e3] text-xs font-bold text-[#244530]">
                            {getInitials(mgr.manager.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span
                          className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                            isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-[#1d2d22]">
                            {mgr.manager.name}
                          </p>
                          <Badge
                            variant="outline"
                            className="border-[#d5ded1] bg-[#e7f0e3] px-1.5 py-0 text-[10px] text-[#244530]"
                          >
                            Manager
                          </Badge>
                          {activeTask ? (
                            <LiveTimer
                              baseSeconds={activeTask.totalWorkSeconds || 0}
                              activeSessionStart={activeTask.activeSessionStart}
                              variant="compact"
                            />
                          ) : (hasPersonalTimer || (mgr.manager.totalWorkSeconds || 0) > 0) ? (
                            <LiveTimer
                              baseSeconds={mgr.manager.totalWorkSeconds || 0}
                              activeSessionStart={mgr.manager.activeWorkSessionStart}
                              variant="compact"
                            />
                          ) : null}
                        </div>
                        <p className="truncate text-[11px] text-[#546359]">
                          {activeTask
                            ? `Working on: ${activeTask.title}`
                            : hasPersonalTimer
                              ? `Working on: ${
                                  mgr.manager.currentWork ||
                                  'Managing & Reviewing Team Work'
                                }`
                              : `Manages ${mgr.clientsCount} client${
                                  mgr.clientsCount === 1 ? '' : 's'
                                } · ${mgr.total} tasks`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-[11px]">
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-800">
                        Review: {mgr.submitted}
                      </span>
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
                        Approved: {mgr.approved}
                      </span>
                      {mgr.overdue > 0 && (
                        <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                          Overdue: {mgr.overdue}
                        </span>
                      )}
                      <span className="w-10 text-right font-bold text-[#1d2d22]">
                        {donePct}%
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Right: Client Portfolio Delivery */}
        <Card className="border-[#e1e6dc] bg-[#fefffb] xl:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                <TrendingUp className="h-4 w-4 text-[#244530]" />
                Client Portfolio Health
              </CardTitle>
              <CardDescription className="text-xs">
                Delivery progress and overdue alerts across active clients.
              </CardDescription>
            </div>
            <Link href="/client-progress">
              <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                All Clients
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="space-y-2.5">
            {monitoringQuery.isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : sortedClients.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#546359]">
                No active clients found yet.
              </p>
            ) : (
              sortedClients.slice(0, 7).map((cl) => (
                <Link
                  key={cl.client._id}
                  href="/client-progress/details"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      window.sessionStorage.setItem(
                        'sf_client_progress_id',
                        cl.client.publicId || cl.client._id
                      );
                    }
                  }}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/50 p-3 transition hover:border-[#d5ded1] hover:bg-[#f7f9f3]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ClientLogo
                      logo={cl.client.logo}
                      name={cl.client.companyName || cl.client.name}
                      sizeClassName="h-8 w-8 rounded-lg"
                      textClassName="text-xs"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#1d2d22]">
                        {cl.client.companyName || cl.client.name}
                      </p>
                      <p className="text-[11px] text-[#546359]">
                        {cl.approved}/{cl.total} approved · {cl.inProgress} active
                        {cl.overdue > 0 && (
                          <span className="ml-1 font-semibold text-rose-600">
                            · {cl.overdue} overdue
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="w-16 shrink-0 text-right">
                    <span className="text-xs font-bold text-[#1d2d22]">
                      {cl.progressPct}%
                    </span>
                    <Progress value={cl.progressPct} className="mt-1 h-1.5" />
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Content Pipeline + Recent Live Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="border-[#e1e6dc] bg-[#fefffb] lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                <FileText className="h-4 w-4 text-[#244530]" />
                Content Publishing Pipeline
              </CardTitle>
              <CardDescription className="text-xs">
                Overall agency post statuses across all clients.
              </CardDescription>
            </div>
            <Link href="/posts">
              <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                Planner
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/60 p-3">
              <p className="text-[11px] font-medium text-[#546359]">
                Total Planned
              </p>
              <p className="mt-1 text-xl font-bold text-[#1d2d22]">
                {overview.totalPlannedPosts ?? overview.totalPosts ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/60 p-3">
              <p className="text-[11px] font-medium text-[#546359]">Published</p>
              <p className="mt-1 text-xl font-bold text-emerald-700">
                {overview.publishedPosts ?? postStats.published ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/60 p-3">
              <p className="text-[11px] font-medium text-[#546359]">Scheduled</p>
              <p className="mt-1 text-xl font-bold text-[#244530]">
                {overview.scheduledPosts ?? postStats.scheduled ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/60 p-3">
              <p className="text-[11px] font-medium text-[#546359]">
                Draft &amp; Pending
              </p>
              <p className="mt-1 text-xl font-bold text-amber-700">
                {overview.pendingPosts ??
                  (postStats.idea ?? 0) +
                    (postStats.planned ?? 0) +
                    (postStats.draft ?? 0) +
                    (postStats.pending_approval ?? 0)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#e1e6dc] bg-[#fefffb] lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                <Activity className="h-4 w-4 text-emerald-600" />
                Recent Team Activity
              </CardTitle>
              <CardDescription className="text-xs">
                Latest timer, task submission, and review events.
              </CardDescription>
            </div>
            <Link href="/live-timeline">
              <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs">
                Full Timeline
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {liveFeedQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : liveFeed.length === 0 ? (
              <p className="py-6 text-center text-[#546359]">
                No recent activity recorded yet.
              </p>
            ) : (
              liveFeed.slice(0, 5).map((act) => {
                const actorName =
                  typeof act.actorId === 'object'
                    ? act.actorId?.name
                    : 'Team Member';
                const postTitle =
                  typeof act.postId === 'object' ? act.postId?.title : 'Task';
                const clientName =
                  typeof act.clientId === 'object'
                    ? act.clientId?.companyName || act.clientId?.name
                    : '';
                return (
                  <div
                    key={act._id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#e1e6dc] px-3 py-2"
                  >
                    <div className="min-w-0 truncate">
                      <Badge
                        variant="outline"
                        className="mr-2 capitalize text-[10px]"
                      >
                        {act.action.replace(/_/g, ' ')}
                      </Badge>
                      <span className="font-semibold text-[#1d2d22]">
                        {actorName}
                      </span>{' '}
                      <span className="text-[#546359]">on</span>{' '}
                      <span className="font-medium text-[#244530]">
                        {postTitle}
                      </span>
                      {clientName && (
                        <span className="ml-1 text-slate-400">({clientName})</span>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatRelativeTime(act.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
