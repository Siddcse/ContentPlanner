'use client';

import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  parse,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  Radio,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { clientsApi, reportsApi, teamApi, workApi } from '@/services/api';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import {
  type ClientWithPopulatedMembers,
  getInitials,
  resolveAssignedMembers,
} from '@/components/clients/clientHelpers';
import { resolveAvatarUrl } from '@/lib/avatar';
import { PLATFORMS, POST_STATUSES } from '@/utils/constants';
import { getRoleLabel } from '@/utils/permissions';
import type { Client, Post, User } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';

interface CompanyStatRow {
  client: Pick<Client, '_id' | 'publicId' | 'name' | 'companyName' | 'logo'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  overdue: number;
  progressPct: number;
}

type CompanyTask = Omit<Post, 'clientId' | 'assignedTo'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role' | 'avatar'>;
  isOverdue?: boolean;
};

interface MonthlyTrendItem {
  month: string;
  created: number;
  published: number;
}

interface ReportsOverviewData {
  posts?: Record<string, number>;
  totalPosts?: number;
  totalPlannedPosts?: number;
  publishedPosts?: number;
  pendingPosts?: number;
  scheduledPosts?: number;
  draftPosts?: number;
  completionRate?: number;
  approvalsCount?: number;
  failedPublishingCount?: number;
  monthlyTrend?: MonthlyTrendItem[];
}

interface PlatformReportRow {
  platform: string;
  totalPosts: number;
}

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const WORK_STATUS_BADGE: Record<string, string> = {
  pending: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
  in_progress: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
  submitted: 'border-amber-200 bg-amber-50 text-amber-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  changes_requested: 'border-orange-200 bg-orange-50 text-orange-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatDateSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

function formatMonthLabel(ym: string): string {
  try {
    return format(parse(ym, 'yyyy-MM', new Date()), 'MMM yy');
  } catch {
    return ym;
  }
}

export default function ClientProgressDetailPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId: routeClientId } = use(params);
  const router = useRouter();
  const [clientId, setClientId] = useState<string>(() =>
    routeClientId && routeClientId !== 'details' ? routeClientId : ''
  );

  useEffect(() => {
    if (routeClientId && routeClientId !== 'details') {
      window.sessionStorage.setItem('sf_client_progress_id', routeClientId);
      setClientId(routeClientId);
      router.replace('/client-progress/details');
      return;
    }
    const stored = window.sessionStorage.getItem('sf_client_progress_id') || '';
    if (!stored) {
      router.replace('/client-progress');
      return;
    }
    setClientId(stored);
  }, [routeClientId, router]);

  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const [taskPage, setTaskPage] = useState(1);
  const TASKS_PAGE_SIZE = 20;
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [customMonth, setCustomMonth] = useState(() => new Date().getMonth());
  const [customYear, setCustomYear] = useState(() => new Date().getFullYear());
  const [dateRangeFilter, setDateRangeFilter] = useState<{
    startDate?: string;
    endDate?: string;
    period?: string;
  }>({});

  const applySingleDay = (
    dateObj: Date,
    preset: 'today' | 'yesterday' | 'tomorrow' | 'custom'
  ) => {
    const str = format(dateObj, 'yyyy-MM-dd');
    setDateFilter(preset === 'custom' ? str : '');
    setMonthFilter('all');
    setDateRangeFilter({ startDate: str, endDate: str, period: preset });
  };

  const handleSelectToday = () => applySingleDay(new Date(), 'today');
  const handleSelectYesterday = () => applySingleDay(subDays(new Date(), 1), 'yesterday');
  const handleSelectTomorrow = () => applySingleDay(addDays(new Date(), 1), 'tomorrow');

  const handleSelectWeek = () => {
    const now = new Date();
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({
      startDate: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      endDate: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      period: 'week',
    });
  };

  const handleSelectThisMonth = () => {
    const now = new Date();
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({
      startDate: format(startOfMonth(now), 'yyyy-MM-dd'),
      endDate: format(endOfMonth(now), 'yyyy-MM-dd'),
      period: 'month',
    });
  };

  const handleSelectPreset = (preset: 'current_upcoming' | 'all') => {
    setDateFilter('');
    setMonthFilter(preset);
    if (preset === 'current_upcoming') {
      setDateRangeFilter({ startDate: todayStr, endDate: undefined });
    } else {
      setDateRangeFilter({});
    }
  };

  const handleSelectSingleDate = (date: string) => {
    setDateFilter(date);
    setMonthFilter('all');
    setDateRangeFilter({ startDate: date, endDate: date, period: 'custom' });
  };

  const handleSelectCustomMonthYear = (year: number, monthIndex: number) => {
    const target = new Date(year, monthIndex, 1);
    setCustomYear(year);
    setCustomMonth(monthIndex);
    setDateFilter('');
    setMonthFilter(format(target, 'yyyy-MM'));
    setDateRangeFilter({
      startDate: format(startOfMonth(target), 'yyyy-MM-dd'),
      endDate: format(endOfMonth(target), 'yyyy-MM-dd'),
      period: 'custom',
    });
  };

  const handleSelectCustomRange = (startDate?: string, endDate?: string) => {
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({
      startDate,
      endDate: endDate || startDate,
      period: 'custom',
    });
  };

  const dateParams = useMemo<{
    startDate?: string;
    endDate?: string;
    dateField?: string;
  }>(() => {
    if (!dateRangeFilter.startDate && !dateRangeFilter.endDate) return {};
    return {
      ...(dateRangeFilter.startDate ? { startDate: dateRangeFilter.startDate } : {}),
      ...(dateRangeFilter.endDate ? { endDate: dateRangeFilter.endDate } : {}),
      dateField: 'scheduled',
    };
  }, [dateRangeFilter]);

  const dateRangeKey = `${dateRangeFilter.startDate ?? 'all'}-${dateRangeFilter.endDate ?? 'all'}-${monthFilter}`;

  const clientQuery = useQuery({
    queryKey: ['client', clientId],
    queryFn: () => clientsApi.getClient(clientId),
    enabled: Boolean(clientId),
  });

  const teamQuery = useQuery({
    queryKey: ['team'],
    queryFn: () => teamApi.getTeam(),
  });

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'client-detail', clientId],
    queryFn: () => workApi.getMonitoring({ clientId }),
    enabled: Boolean(clientId),
  });

  const reportOverviewQuery = useQuery({
    queryKey: ['reports', 'overview', clientId, dateRangeKey],
    queryFn: () => reportsApi.getOverview({ clientId, ...dateParams }),
    enabled: Boolean(clientId),
  });

  const reportPlatformsQuery = useQuery({
    queryKey: ['reports', 'platforms', clientId, dateRangeKey],
    queryFn: () => reportsApi.getPlatforms({ clientId, ...dateParams }),
    enabled: Boolean(clientId),
  });

  const client = clientQuery.data?.data as ClientWithPopulatedMembers | undefined;
  const allTeam: User[] = useMemo(
    () => teamQuery.data?.data ?? [],
    [teamQuery.data?.data]
  );

  const monitoringData = monitoringQuery.data?.data;
  const companyStat: CompanyStatRow | undefined = useMemo(
    () =>
      (monitoringData?.companyStats ?? []).find(
        (c: CompanyStatRow) =>
          c.client._id === clientId || c.client.publicId === clientId
      ),
    [monitoringData?.companyStats, clientId]
  );

  const resolvedClientObjectId = companyStat?.client._id || client?._id || clientId;

  const companyTasks: CompanyTask[] = useMemo(
    () =>
      (monitoringData?.tasks ?? []).filter(
        (t: CompanyTask) =>
          String(t.clientId?._id || t.clientId) === resolvedClientObjectId
      ),
    [monitoringData?.tasks, resolvedClientObjectId]
  );

  const assignedMembers = useMemo(() => {
    if (!client) return [];
    return resolveAssignedMembers(client.assignedMembers, allTeam);
  }, [client, allTeam]);

  const teamRows = useMemo(() => {
    const taskMap = new Map<
      string,
      { total: number; inProgress: number; approved: number; overdue: number }
    >();

    for (const task of companyTasks) {
      const empId = task.assignedTo?._id;
      if (!empId) continue;
      const prev = taskMap.get(empId) ?? {
        total: 0,
        inProgress: 0,
        approved: 0,
        overdue: 0,
      };
      prev.total += 1;
      if (task.workStatus === 'in_progress') prev.inProgress += 1;
      if (task.workStatus === 'approved') prev.approved += 1;
      if (task.isOverdue) prev.overdue += 1;
      taskMap.set(empId, prev);
    }

    const teamById = new Map(allTeam.map((u) => [u._id, u]));
    const seen = new Set<string>();
    const rows: Array<{
      _id: string;
      name: string;
      email?: string;
      avatar?: string;
      role?: string;
      profession?: string;
      total: number;
      inProgress: number;
      approved: number;
      overdue: number;
    }> = [];

    for (const member of assignedMembers) {
      seen.add(member._id);
      const fullUser = teamById.get(member._id);
      const stats = taskMap.get(member._id) ?? {
        total: 0,
        inProgress: 0,
        approved: 0,
        overdue: 0,
      };
      rows.push({
        _id: member._id,
        name: member.name,
        email: member.email,
        avatar: member.avatar ?? fullUser?.avatar,
        role: member.role ?? fullUser?.role,
        profession: fullUser?.profession,
        ...stats,
      });
    }

    for (const task of companyTasks) {
      const emp = task.assignedTo;
      if (!emp || seen.has(emp._id)) continue;
      seen.add(emp._id);
      const stats = taskMap.get(emp._id) ?? {
        total: 0,
        inProgress: 0,
        approved: 0,
        overdue: 0,
      };
      rows.push({
        _id: emp._id,
        name: emp.name,
        email: emp.email,
        avatar: emp.avatar,
        role: emp.role,
        profession: emp.profession,
        ...stats,
      });
    }

    return rows;
  }, [assignedMembers, companyTasks, allTeam]);

  const overview: ReportsOverviewData = reportOverviewQuery.data?.data ?? {};
  const postStats = overview.posts ?? {};
  const monthlyChartData = useMemo(
    () =>
      (overview.monthlyTrend ?? []).map((item) => ({
        month: formatMonthLabel(item.month),
        created: item.created ?? 0,
        published: item.published ?? 0,
      })),
    [overview.monthlyTrend]
  );

  const platformRows: PlatformReportRow[] = useMemo(() => {
    const apiRows: PlatformReportRow[] = reportPlatformsQuery.data?.data ?? [];
    if (apiRows.length > 0) return apiRows;
    const counts = new Map<string, number>();
    for (const task of companyTasks) {
      const platforms = task.platforms?.length ? task.platforms : ['unassigned'];
      for (const p of platforms) {
        counts.set(p, (counts.get(p) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([platform, totalPosts]) => ({ platform, totalPosts }))
      .sort((a, b) => b.totalPosts - a.totalPosts);
  }, [reportPlatformsQuery.data?.data, companyTasks]);

  const statusBreakdownRows = useMemo(() => {
    return Object.entries(postStats)
      .filter(([, count]) => count > 0)
      .map(([status, count]) => ({
        status,
        label: STATUS_LABELS[status] || status.replace(/_/g, ' '),
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [postStats]);

  const displayName =
    client?.companyName ||
    client?.name ||
    companyStat?.client.companyName ||
    companyStat?.client.name ||
    'Company Report';

  const stats = companyStat ?? {
    total: companyTasks.length,
    pending: companyTasks.filter((t) => (t.workStatus || 'pending') === 'pending').length,
    inProgress: companyTasks.filter((t) => t.workStatus === 'in_progress').length,
    submitted: companyTasks.filter((t) => t.workStatus === 'submitted').length,
    approved: companyTasks.filter((t) => t.workStatus === 'approved').length,
    overdue: companyTasks.filter((t) => t.isOverdue).length,
    progressPct:
      companyTasks.length > 0
        ? Math.round(
            (companyTasks.filter((t) => t.workStatus === 'approved').length /
              companyTasks.length) *
              100
          )
        : 0,
  };

  const clientProjectsQuery = useQuery({
    queryKey: ['client-progress', 'projects', clientId],
    queryFn: async () => {
      const res = await workApi.getProjects({ clientId });
      return (res?.data?.projects || []) as Array<{
        id: string;
        code: string;
        name: string;
        totalTasks: number;
        completedTasks: number;
        inProgressTasks: number;
        progressPct: number;
        projectStatus: 'to_start' | 'in_progress' | 'completed';
      }>;
    },
    enabled: Boolean(clientId),
  });
  const clientProjects = clientProjectsQuery.data ?? [];

  const isLoading = clientQuery.isLoading || monitoringQuery.isLoading;

  return (
    <div className="space-y-6">
      {/* Back + Header */}
      <div className="space-y-3">
        <Link
          href="/client-progress"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#244530] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Client-wise Progress
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <ClientLogo
              logo={client?.logo || companyStat?.client.logo}
              name={displayName}
              sizeClassName="h-14 w-14 rounded-2xl"
              textClassName="text-base"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
                  {displayName}
                </h1>
                <Badge
                  variant="outline"
                  className="border-[#d5ded1] bg-[#e7f0e3] text-xs font-semibold text-[#244530]"
                >
                  {stats.progressPct}% Complete
                </Badge>
                <Badge
                  variant="outline"
                  className="border-[#e1e6dc] bg-[#f7f9f3] text-xs font-semibold text-[#1d2d22]"
                >
                  {clientProjects.length} Projects
                </Badge>
              </div>
              <p className="mt-0.5 text-sm text-[#546359]">
                Company Performance Report, Team Assignment &amp; Work Analysis
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PostsDateFilter
              open={dateFilterOpen}
              onOpenChange={setDateFilterOpen}
              dateFilter={dateFilter}
              monthFilter={monthFilter}
              customMonth={customMonth}
              customYear={customYear}
              dateRangeFilter={dateRangeFilter}
              onSelectToday={handleSelectToday}
              onSelectYesterday={handleSelectYesterday}
              onSelectTomorrow={handleSelectTomorrow}
              onSelectWeek={handleSelectWeek}
              onSelectThisMonth={handleSelectThisMonth}
              onSelectPreset={handleSelectPreset}
              onSelectSingleDate={handleSelectSingleDate}
              onSelectCustomMonthYear={handleSelectCustomMonthYear}
              onSelectCustomRange={handleSelectCustomRange}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                reportOverviewQuery.refetch();
                reportPlatformsQuery.refetch();
                monitoringQuery.refetch();
              }}
              className="h-9 gap-1.5 rounded-xl border-[#d5ded1] bg-[#fefffb] px-3 text-xs font-semibold text-[#1d2d22] shadow-2xs hover:border-[#244530]/35 hover:bg-[#f7f9f3]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  reportOverviewQuery.isFetching ? 'animate-spin' : ''
                }`}
              />
              Refresh
            </Button>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
              Live Sync Active
            </span>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
      ) : (
        <>
          {/* Client Projects Summary */}
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] py-3.5">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
                <FolderKanban className="h-4 w-4 text-[#244530]" />
                Client Projects ({clientProjects.length})
              </CardTitle>
              <Link
                href="/works/projects"
                className="text-xs font-semibold text-[#244530] hover:underline"
              >
                All Projects →
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {clientProjects.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#546359]">
                  No projects found for this client.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Project Name</th>
                        <th className="px-4 py-2.5">Tasks</th>
                        <th className="px-4 py-2.5">Progress</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2ea]">
                      {clientProjects.map((cp) => (
                        <tr key={cp.id} className="hover:bg-[#f7f9f3]/70">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#546359]">
                            {cp.code}
                          </td>
                          <td className="px-4 py-2.5">
                            <Link
                              href={`/works/projects/${encodeURIComponent(cp.id)}`}
                              className="font-semibold text-[#1d2d22] hover:text-[#244530] hover:underline"
                            >
                              {cp.name}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5 text-xs tabular-nums text-[#546359]">
                            {cp.completedTasks}/{cp.totalTasks} done
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex w-28 items-center gap-2">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-rose-100/70">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    cp.progressPct >= 100
                                      ? 'bg-emerald-600'
                                      : cp.progressPct === 0
                                        ? 'bg-rose-500'
                                        : 'bg-amber-500'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, Math.max(cp.progressPct === 0 ? 4 : cp.progressPct, 0))}%`,
                                  }}
                                />
                              </div>
                              <span
                                className={`text-xs font-semibold tabular-nums ${
                                  cp.progressPct >= 100
                                    ? 'text-emerald-700'
                                    : cp.progressPct === 0
                                      ? 'text-rose-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {cp.progressPct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              variant="outline"
                              className={`text-[11px] ${
                                cp.projectStatus === 'completed'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : cp.projectStatus === 'in_progress'
                                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {cp.projectStatus === 'completed'
                                ? 'Completed'
                                : cp.projectStatus === 'in_progress'
                                  ? 'Work in progress'
                                  : 'To start'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Total Tasks', value: stats.total, cls: 'text-[#1d2d22]', bg: 'bg-[#fefffb]' },
              { label: 'Pending', value: stats.pending, cls: 'text-[#546359]', bg: 'bg-[#fefffb]' },
              { label: 'Active', value: stats.inProgress, cls: 'text-[#244530]', bg: 'bg-[#e7f0e3]/60' },
              { label: 'Complete', value: stats.approved, cls: 'text-emerald-700', bg: 'bg-emerald-50/70' },
              { label: 'Overdue', value: stats.overdue, cls: 'text-rose-700', bg: 'bg-rose-50/70' },
            ].map((item) => (
              <Card key={item.label} className={`gap-0 border-[#e1e6dc] py-0 ${item.bg}`}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-[#546359]">{item.label}</p>
                  <p className={`mt-1 text-2xl font-bold ${item.cls}`}>{item.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Assigned Team & Employees Working on This Company */}
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-[#244530]" />
                Assigned Team &amp; Employees ({teamRows.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {teamRows.length === 0 ? (
                <p className="py-4 text-xs text-[#546359]">
                  No employees or managers assigned to this company yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {teamRows.map((member) => {
                    const roleLabel =
                      member.profession ||
                      (member.role ? getRoleLabel(member.role as User['role']) : 'Team Member');
                    return (
                      <div
                        key={member._id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/70 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar className="h-10 w-10 border border-[#d5ded1]">
                            {resolveAvatarUrl(member.avatar) && (
                              <AvatarImage src={resolveAvatarUrl(member.avatar)} alt={member.name} />
                            )}
                            <AvatarFallback className="bg-[#e7f0e3] text-xs font-bold text-[#244530]">
                              {getInitials(member.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1d2d22]">
                              {member.name}
                            </p>
                            <Badge
                              variant="outline"
                              className="mt-0.5 border-[#d5ded1] bg-[#fefffb] text-[10px] font-medium text-[#244530]"
                            >
                              {roleLabel}
                            </Badge>
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-[11px]">
                          <p className="font-semibold text-[#1d2d22]">
                            {member.approved}/{member.total} done
                          </p>
                          {member.inProgress > 0 && (
                            <p className="text-[#244530]">{member.inProgress} active</p>
                          )}
                          {member.overdue > 0 && (
                            <p className="font-medium text-rose-700">{member.overdue} overdue</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Company Monthly Performance Chart + Status Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="border-[#e1e6dc] bg-[#fefffb] lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4 text-[#244530]" />
                  Monthly Content &amp; Publishing Trend
                </CardTitle>
              </CardHeader>
              <CardContent>
                {reportOverviewQuery.isLoading ? (
                  <Skeleton className="h-60 w-full" />
                ) : monthlyChartData.length === 0 ? (
                  <p className="py-16 text-center text-xs text-[#546359]">
                    No monthly content trend data available for the selected period.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e1e6dc" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#546359' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#546359' }} />
                        <Tooltip />
                        <Bar dataKey="created" name="Planned / Created" fill="#244530" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="published" name="Published" fill="#84cc16" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-[#e1e6dc] bg-[#fefffb]">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Plan &amp; Status Analysis
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[#546359]">Task Completion Rate</span>
                    <span className="font-bold text-[#1d2d22]">{stats.progressPct}%</span>
                  </div>
                  <Progress value={stats.progressPct} className="h-2" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[#546359]">Publishing Completion Rate</span>
                    <span className="font-bold text-[#1d2d22]">
                      {overview.completionRate ?? 0}%
                    </span>
                  </div>
                  <Progress value={overview.completionRate ?? 0} className="h-2" />
                </div>

                <div className="space-y-1.5 border-t border-[#e1e6dc] pt-3">
                  <p className="font-semibold text-[#1d2d22]">Posts by Status</p>
                  {statusBreakdownRows.length === 0 ? (
                    <p className="text-[#546359]">No posts in this period.</p>
                  ) : (
                    statusBreakdownRows.map((row) => (
                      <div
                        key={row.status}
                        className="flex items-center justify-between rounded-md bg-[#f7f9f3] px-2.5 py-1.5"
                      >
                        <span className="capitalize text-[#546359]">{row.label}</span>
                        <span className="font-semibold text-[#1d2d22]">{row.count}</span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Platform Breakdown + Failed/Approvals Summary */}
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-4 w-4 text-[#244530]" />
                Platform Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              {platformRows.length === 0 ? (
                <p className="py-4 text-[#546359]">No platform posts recorded yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                  {platformRows.map((item) => (
                    <div
                      key={item.platform}
                      className="flex items-center justify-between rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-3 py-2.5"
                    >
                      <span className="font-medium capitalize text-[#1d2d22]">
                        {PLATFORM_LABELS[item.platform] || item.platform}
                      </span>
                      <Badge variant="outline" className="bg-[#fefffb]">
                        {item.totalPosts}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Company Tasks Table */}
          <Card className="gap-0 overflow-hidden border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
            <CardHeader className="border-b border-[#e1e6dc] py-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-amber-600" />
                Company Tasks &amp; Work Status ({companyTasks.length})
              </CardTitle>
            </CardHeader>
            {companyTasks.length === 0 ? (
              <CardContent className="py-10 text-center text-xs text-[#546359]">
                No tasks recorded for this company yet.
              </CardContent>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[#546359]">
                      <tr>
                        <th className="px-4 py-3 font-semibold uppercase tracking-wider">Task</th>
                        <th className="px-3 py-3 font-semibold uppercase tracking-wider">Assigned Employee</th>
                        <th className="px-3 py-3 font-semibold uppercase tracking-wider">Due Date</th>
                        <th className="px-3 py-3 font-semibold uppercase tracking-wider">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e1e6dc]">
                      {(() => {
                        const totalPages = Math.max(1, Math.ceil(companyTasks.length / TASKS_PAGE_SIZE));
                        const currentPage = Math.min(taskPage, totalPages);
                        const startIdx = (currentPage - 1) * TASKS_PAGE_SIZE;
                        return companyTasks.slice(startIdx, startIdx + TASKS_PAGE_SIZE).map((task) => {
                          const ws = task.workStatus || 'pending';
                          return (
                            <tr key={task._id} className="hover:bg-[#f7f9f3]/60">
                              <td className="px-4 py-3 font-semibold text-[#1d2d22]">
                                {task.title}
                              </td>
                              <td className="px-3 py-3 text-[#546359]">
                                {task.assignedTo?.name || 'Unassigned'}
                              </td>
                              <td className="px-3 py-3 text-[#546359]">
                                {formatDateSafe(task.deadline || task.scheduledDate)}
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className={WORK_STATUS_BADGE[ws] || ''}
                                  >
                                    {ws.replace('_', ' ')}
                                  </Badge>
                                  {task.isOverdue && (
                                    <Badge className="bg-rose-100 text-rose-700">
                                      Overdue
                                    </Badge>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>

                {(() => {
                  const totalPages = Math.max(1, Math.ceil(companyTasks.length / TASKS_PAGE_SIZE));
                  const currentPage = Math.min(taskPage, totalPages);
                  const startNum = (currentPage - 1) * TASKS_PAGE_SIZE + 1;
                  const endNum = Math.min(currentPage * TASKS_PAGE_SIZE, companyTasks.length);
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e1e6dc] bg-[#f7f9f3]/60 px-4 py-3">
                      <span className="text-xs text-[#546359]">
                        Showing{' '}
                        <span className="font-semibold text-[#1d2d22]">{startNum}</span>
                        {' – '}
                        <span className="font-semibold text-[#1d2d22]">{endNum}</span> of{' '}
                        <span className="font-semibold text-[#1d2d22]">{companyTasks.length}</span> tasks
                      </span>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#546359]">
                          Page <span className="font-semibold text-[#1d2d22]">{currentPage}</span> of{' '}
                          <span className="font-semibold text-[#1d2d22]">{totalPages}</span>
                        </span>
                        {totalPages > 1 && (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={currentPage <= 1}
                              onClick={() => setTaskPage((p) => Math.max(1, p - 1))}
                              className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs"
                            >
                              <ChevronLeft className="mr-0.5 h-3.5 w-3.5" />
                              Prev
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={currentPage >= totalPages}
                              onClick={() => setTaskPage((p) => Math.min(totalPages, p + 1))}
                              className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs"
                            >
                              Next
                              <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
