'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isWithinInterval,
  parseISO,
  startOfDay,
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
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  ListChecks,
  Radio,
  Search,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { resolveAvatarUrl } from '@/lib/avatar';
import { getInitials } from '@/components/clients/clientHelpers';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import { LiveTimer } from '@/components/timeline/LiveTimer';
import { formatDurationHMS, getCurrentSessionSeconds } from '@/utils/timerHelpers';
import { getRoleLabel } from '@/utils/permissions';
import type { Client, Post, User } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

type EmployeeTask = Omit<Post, 'clientId' | 'assignedTo'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role' | 'avatar'>;
  isOverdue?: boolean;
};

interface EmployeeStatRow {
  employee: Pick<
    User,
    | '_id'
    | 'publicId'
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

function parseDateSafe(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  try {
    const parsed = parseISO(dateStr);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  } catch {
    return null;
  }
}

function formatHoursDecimal(seconds: number): string {
  const hrs = seconds / 3600;
  return `${hrs.toFixed(1)}h`;
}

export default function EmployeeProgressDetailPage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const { employeeId } = use(params);
  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => format(today, 'yyyy-MM-dd'), [today]);

  // Default to "All Dates" so KPIs match the Employees Progression list,
  // while the Daily Work Activity chart defaults to This Week unless a specific range is chosen.
  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [customMonth, setCustomMonth] = useState(() => new Date().getMonth());
  const [customYear, setCustomYear] = useState(() => new Date().getFullYear());
  const [dateRangeFilter, setDateRangeFilter] = useState<{
    startDate?: string;
    endDate?: string;
    period?: string;
  }>({});

  const [taskSearch, setTaskSearch] = useState('');
  const [taskClientFilter, setTaskClientFilter] = useState('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');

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
      setDateRangeFilter({ startDate: todayStr, endDate: undefined, period: undefined });
    } else {
      setDateRangeFilter({ startDate: undefined, endDate: undefined, period: undefined });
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

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'employee-detail', employeeId],
    queryFn: () => workApi.getMonitoring({}),
    refetchInterval: 20000,
  });

  const data = monitoringQuery.data?.data;
  const employeeStats: EmployeeStatRow[] = useMemo(
    () => data?.employeeStats ?? [],
    [data?.employeeStats]
  );
  const allTasks: EmployeeTask[] = useMemo(
    () => data?.tasks ?? [],
    [data?.tasks]
  );
  const onlineUserIds = useMemo(
    () => new Set<string>(data?.onlineUserIds ?? []),
    [data?.onlineUserIds]
  );

  const employeeRow = useMemo(
    () =>
      employeeStats.find(
        (r) => r.employee._id === employeeId || r.employee.publicId === employeeId
      ),
    [employeeStats, employeeId]
  );

  const resolvedEmployeeObjectId = employeeRow?.employee._id || employeeId;

  const employeeTasks = useMemo(
    () =>
      allTasks.filter(
        (t) =>
          t.assignedTo?._id === resolvedEmployeeObjectId ||
          t.activeTimerUserId === resolvedEmployeeObjectId
      ),
    [allTasks, resolvedEmployeeObjectId]
  );

  const rangeBounds = useMemo(() => {
    const start = dateRangeFilter.startDate
      ? startOfDay(parseISO(dateRangeFilter.startDate))
      : null;
    const end = dateRangeFilter.endDate
      ? new Date(startOfDay(parseISO(dateRangeFilter.endDate)).getTime() + 86399999)
      : null;
    return { start, end };
  }, [dateRangeFilter]);

  const isDateInSelectedRange = (dateStr?: string | null) => {
    if (!rangeBounds.start && !rangeBounds.end) return true;
    const d = parseDateSafe(dateStr);
    if (!d) return false;
    if (rangeBounds.start && rangeBounds.end) {
      return isWithinInterval(d, { start: rangeBounds.start, end: rangeBounds.end });
    }
    if (rangeBounds.start) return d >= rangeBounds.start;
    if (rangeBounds.end) return d <= rangeBounds.end;
    return true;
  };

  // Tasks scoped to the selected date range (by deadline/scheduledDate, or worked in range)
  const scopedTasks = useMemo(() => {
    if (!rangeBounds.start && !rangeBounds.end) return employeeTasks;
    return employeeTasks.filter((t) => {
      if (isDateInSelectedRange(t.deadline || t.scheduledDate || t.createdAt)) {
        return true;
      }
      const workedInRange = (t.workSessions || []).some((s) =>
        isDateInSelectedRange(s.startedAt)
      );
      return workedInRange || isDateInSelectedRange(t.lastActivityAt);
    });
  }, [employeeTasks, rangeBounds]);

  // Calculate work seconds in the selected range from workSessions + activeSessionStart
  const {
    periodWorkSeconds,
    dailyHoursChartData,
    isMonthlyGrouped,
    useMinutesScale,
    clientBreakdown,
    periodStats,
  } = useMemo(() => {
    const daySecondsMap = new Map<string, number>();
    const clientMap = new Map<
      string,
      {
        clientId: string;
        name: string;
        logo?: string;
        total: number;
        approved: number;
        inProgress: number;
        pending: number;
        overdue: number;
        seconds: number;
      }
    >();

    let totalSecs = 0;

    // 1. Aggregate work seconds from sessions across ALL employee tasks (filtered by session date!)
    for (const task of employeeTasks) {
      const cid = task.clientId?._id || 'general';
      const cname =
        task.clientId?.companyName || task.clientId?.name || 'General / Internal';
      if (!clientMap.has(cid)) {
        clientMap.set(cid, {
          clientId: cid,
          name: cname,
          logo: task.clientId?.logo,
          total: 0,
          approved: 0,
          inProgress: 0,
          pending: 0,
          overdue: 0,
          seconds: 0,
        });
      }
      const cEntry = clientMap.get(cid)!;

      const sessions = task.workSessions || [];
      let taskSecsInRange = 0;

      if (sessions.length > 0) {
        for (const sess of sessions) {
          if (sess.employeeId && sess.employeeId !== employeeId) continue;
          const sessDate = sess.startedAt || task.lastActivityAt;
          if (!isDateInSelectedRange(sessDate)) continue;
          const dur =
            sess.status === 'active'
              ? getCurrentSessionSeconds(sess.startedAt)
              : sess.durationSeconds || 0;
          taskSecsInRange += dur;
          const dObj = parseDateSafe(sessDate);
          if (dObj) {
            const dayKey = format(dObj, 'yyyy-MM-dd');
            daySecondsMap.set(dayKey, (daySecondsMap.get(dayKey) || 0) + dur);
          }
        }
      } else if (
        (task.totalWorkSeconds || 0) > 0 &&
        isDateInSelectedRange(task.lastActivityAt || task.updatedAt)
      ) {
        taskSecsInRange += task.totalWorkSeconds || 0;
        const dObj = parseDateSafe(task.lastActivityAt || task.updatedAt);
        if (dObj) {
          const dayKey = format(dObj, 'yyyy-MM-dd');
          daySecondsMap.set(
            dayKey,
            (daySecondsMap.get(dayKey) || 0) + (task.totalWorkSeconds || 0)
          );
        }
      }

      totalSecs += taskSecsInRange;
      cEntry.seconds += taskSecsInRange;
    }

    // 2. Count scoped tasks per client & overall KPIs
    for (const task of scopedTasks) {
      const cid = task.clientId?._id || 'general';
      const cname =
        task.clientId?.companyName || task.clientId?.name || 'General / Internal';
      if (!clientMap.has(cid)) {
        clientMap.set(cid, {
          clientId: cid,
          name: cname,
          logo: task.clientId?.logo,
          total: 0,
          approved: 0,
          inProgress: 0,
          pending: 0,
          overdue: 0,
          seconds: 0,
        });
      }
      const cEntry = clientMap.get(cid)!;
      cEntry.total += 1;
      if (task.workStatus === 'approved') cEntry.approved += 1;
      else if (task.workStatus === 'in_progress') cEntry.inProgress += 1;
      else if (task.workStatus === 'pending') cEntry.pending += 1;
      if (task.isOverdue) cEntry.overdue += 1;
    }

    // 3. Build Daily/Weekly Bar Chart data (defaults to This Week when "All Dates" is active)
    let chartDays: Date[] = [];
    if (rangeBounds.start && rangeBounds.end) {
      const diffDays = Math.ceil(
        (rangeBounds.end.getTime() - rangeBounds.start.getTime()) / 86400000
      );
      if (diffDays <= 45) {
        chartDays = eachDayOfInterval({
          start: rangeBounds.start,
          end: rangeBounds.end,
        });
      }
    } else {
      chartDays = eachDayOfInterval({
        start: startOfWeek(new Date(), { weekStartsOn: 1 }),
        end: endOfWeek(new Date(), { weekStartsOn: 1 }),
      });
    }

    const isMonthlyGrouped = chartDays.length > 14;

    let rawBars: Array<{
      day: string;
      fullLabel: string;
      secs: number;
    }> = [];

    if (isMonthlyGrouped) {
      // Group month days into clean weekly buckets: W1, W2, W3, W4, W5
      const buckets: Date[][] = [];
      for (let i = 0; i < chartDays.length; i += 7) {
        buckets.push(chartDays.slice(i, i + 7));
      }
      rawBars = buckets.map((weekDays, idx) => {
        const secs = weekDays.reduce(
          (sum, d) => sum + (daySecondsMap.get(format(d, 'yyyy-MM-dd')) || 0),
          0
        );
        const first = weekDays[0];
        const last = weekDays[weekDays.length - 1];
        const rangeText =
          first && last
            ? `${format(first, 'MMM d')} – ${format(last, 'MMM d')}`
            : '';
        return {
          day: `W${idx + 1}`,
          fullLabel: `Week ${idx + 1} (${rangeText})`,
          secs,
        };
      });
    } else {
      rawBars = chartDays.map((d) => {
        const key = format(d, 'yyyy-MM-dd');
        return {
          day: format(d, chartDays.length <= 7 ? 'EEEEE' : 'MMM d'),
          fullLabel: format(d, 'EEEE, MMM d'),
          secs: daySecondsMap.get(key) || 0,
        };
      });
    }

    const maxBarSecs = rawBars.reduce((max, b) => Math.max(max, b.secs), 0);
    const useMinutesScale = maxBarSecs > 0 && maxBarSecs < 3600;

    const chartData = rawBars.map((b) => ({
      day: b.day,
      fullLabel: b.fullLabel,
      value: useMinutesScale
        ? Number((b.secs / 60).toFixed(1))
        : Number((b.secs / 3600).toFixed(2)),
      hours: Number((b.secs / 3600).toFixed(2)),
      minutes: Math.round(b.secs / 60),
      seconds: b.secs,
      formatted: formatDurationHMS(b.secs),
    }));

    const clientsArr = Array.from(clientMap.values())
      .filter((c) => c.total > 0 || c.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds || b.total - a.total);

    const kpis = {
      total: scopedTasks.length,
      approved: scopedTasks.filter((t) => t.workStatus === 'approved').length,
      inProgress: scopedTasks.filter((t) => t.workStatus === 'in_progress').length,
      submitted: scopedTasks.filter((t) => t.workStatus === 'submitted').length,
      pending: scopedTasks.filter((t) => t.workStatus === 'pending').length,
      overdue: scopedTasks.filter((t) => t.isOverdue).length,
    };

    return {
      periodWorkSeconds: totalSecs,
      dailyHoursChartData: chartData,
      isMonthlyGrouped,
      useMinutesScale,
      clientBreakdown: clientsArr,
      periodStats: kpis,
    };
  }, [employeeTasks, scopedTasks, employeeId, rangeBounds]);

  const filteredTaskRows = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (
        taskClientFilter !== 'all' &&
        (t.clientId?._id || 'general') !== taskClientFilter
      ) {
        return false;
      }
      if (taskStatusFilter !== 'all') {
        if (taskStatusFilter === 'overdue' && !t.isOverdue) return false;
        if (taskStatusFilter !== 'overdue' && t.workStatus !== taskStatusFilter) {
          return false;
        }
      }
      if (q) {
        const title = (t.title || '').toLowerCase();
        const cname = (t.clientId?.companyName || t.clientId?.name || '').toLowerCase();
        if (!title.includes(q) && !cname.includes(q)) return false;
      }
      return true;
    });
  }, [scopedTasks, taskClientFilter, taskStatusFilter, taskSearch]);

  const clientChartData = useMemo(
    () =>
      clientBreakdown.slice(0, 8).map((c) => ({
        name: c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name,
        fullName: c.name,
        value: useMinutesScale
          ? Number((c.seconds / 60).toFixed(1))
          : Number((c.seconds / 3600).toFixed(2)),
        formatted: formatDurationHMS(c.seconds),
        tasks: c.total,
      })),
    [clientBreakdown, useMinutesScale]
  );

  const activeTask = employeeTasks.find(
    (t) =>
      Boolean(t.activeSessionStart) &&
      (!t.activeTimerUserId || t.activeTimerUserId === employeeId)
  );
  const isOnline =
    onlineUserIds.has(employeeId) ||
    Boolean(activeTask) ||
    Boolean(employeeRow?.employee.activeWorkSessionStart);

  const completionPct =
    periodStats.total > 0
      ? Math.round((periodStats.approved / periodStats.total) * 100)
      : 0;

  if (monitoringQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (!employeeRow) {
    return (
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardContent className="space-y-3 py-12 text-center">
          <p className="text-sm text-[#546359]">Employee not found.</p>
          <Link href="/employee-progress">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="h-4 w-4" />
              Back to Employees Progression
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const emp = employeeRow.employee;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <Link href="/employee-progress">
            <Button variant="outline" size="sm" className="mt-1 h-8 w-8 p-0">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="relative">
            <Avatar className="h-12 w-12 border border-[#d5ded1]">
              <AvatarImage
                src={resolveAvatarUrl(emp.avatar) || undefined}
                alt={emp.name}
                className="object-cover"
              />
              <AvatarFallback className="bg-[#e7f0e3] text-sm font-bold text-[#244530]">
                {getInitials(emp.name)}
              </AvatarFallback>
            </Avatar>
            <span
              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${
                isOnline ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
                {emp.name}
              </h1>
              <Badge
                variant="outline"
                className="border-[#d5ded1] bg-[#e7f0e3] text-xs text-[#244530]"
              >
                {getRoleLabel(emp.role)}
              </Badge>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Radio className={`h-3 w-3 ${isOnline ? 'animate-pulse' : ''}`} />
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#546359]">
              {emp.profession || emp.email}
              {activeTask && ` · Currently on: ${activeTask.title}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTask && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              <span className="font-semibold text-emerald-800">Running:</span>
              <LiveTimer
                baseSeconds={activeTask.totalWorkSeconds || 0}
                activeSessionStart={activeTask.activeSessionStart}
                variant="compact"
              />
            </div>
          )}
          <div className="w-[185px]">
            <PostsDateFilter
              open={dateFilterOpen}
              onOpenChange={setDateFilterOpen}
              dateFilter={dateFilter}
              monthFilter={monthFilter}
              dateRangeFilter={dateRangeFilter}
              customMonth={customMonth}
              customYear={customYear}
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
          </div>
        </div>
      </div>

      {/* 5-Card KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#546359]">Total Tasks</p>
            <p className="mt-1 text-2xl font-bold text-[#1d2d22]">
              {periodStats.total}
            </p>
            <p className="mt-0.5 text-[11px] text-[#546359]">
              In selected period
            </p>
          </CardContent>
        </Card>

        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#546359]">Completed</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              {periodStats.approved}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-700">
              {completionPct}% completion rate
            </p>
          </CardContent>
        </Card>

        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#546359]">
              Pending &amp; Active
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-700">
              {periodStats.pending + periodStats.inProgress + periodStats.submitted}
            </p>
            <p className="mt-0.5 text-[11px] text-[#546359]">
              {periodStats.inProgress} active · {periodStats.pending} pending
            </p>
          </CardContent>
        </Card>

        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#546359]">Overdue</p>
            <p className="mt-1 text-2xl font-bold text-rose-600">
              {periodStats.overdue}
            </p>
            <p className="mt-0.5 text-[11px] text-[#546359]">Needs attention</p>
          </CardContent>
        </Card>

        <Card className="col-span-2 gap-0 border-[#d5ded1] bg-[#e7f0e3]/60 py-0 sm:col-span-1">
          <CardContent className="p-4">
            <p className="flex items-center gap-1 text-xs font-medium text-[#244530]">
              <Clock className="h-3.5 w-3.5" />
              Hours Worked
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#1d2d22] tabular-nums">
              {formatDurationHMS(periodWorkSeconds)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#546359]">
              {formatHoursDecimal(periodWorkSeconds)} logged in period
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Bar Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="border-[#e1e6dc] bg-[#fefffb] lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                <BarChart3 className="h-4 w-4 text-[#244530]" />
                {isMonthlyGrouped ? 'Monthly Work Activity' : 'Daily Work Activity'}
              </CardTitle>
              <p className="mt-0.5 text-[11px] text-[#546359]">
                {isMonthlyGrouped
                  ? `Weekly breakdown (${useMinutesScale ? 'minutes' : 'hours'})`
                  : `Time tracked per day (${useMinutesScale ? 'minutes' : 'hours'})`}
              </p>
            </div>
            <span className="rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#244530]">
              {formatDurationHMS(periodWorkSeconds)}
            </span>
          </CardHeader>
          <CardContent>
            {dailyHoursChartData.length === 0 ? (
              <p className="py-16 text-center text-xs text-[#546359]">
                No tracked work sessions found for this date range.
              </p>
            ) : (
              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailyHoursChartData}
                    barCategoryGap="24%"
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="dailyBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4a7c59" />
                        <stop offset="100%" stopColor="#244530" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      strokeDasharray="3 3"
                      stroke="#edf1e8"
                    />
                    <XAxis
                      dataKey="day"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fontWeight: 600, fill: '#546359' }}
                      dy={6}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#647367' }}
                      unit={useMinutesScale ? 'm' : 'h'}
                      allowDecimals={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(36, 69, 48, 0.05)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload;
                        return (
                          <div className="rounded-xl bg-[#1d2d22] px-3 py-2 text-xs text-[#fefffb] shadow-lg">
                            <p className="font-semibold text-[#c5dec0]">
                              {item.fullLabel}
                            </p>
                            <p className="mt-0.5 font-mono text-sm font-bold">
                              {item.formatted}
                            </p>
                            <p className="text-[10px] text-slate-300">
                              {item.minutes} min logged
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="value"
                      fill="url(#dailyBarGrad)"
                      radius={[8, 8, 4, 4]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#e1e6dc] bg-[#fefffb] lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
              <Building2 className="h-4 w-4 text-[#244530]" />
              Client-Wise Time
            </CardTitle>
            <p className="text-[11px] text-[#546359]">
              Distribution across clients ({useMinutesScale ? 'minutes' : 'hours'})
            </p>
          </CardHeader>
          <CardContent>
            {clientChartData.length === 0 ? (
              <p className="py-16 text-center text-xs text-[#546359]">
                No client work recorded for this period.
              </p>
            ) : (
              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={clientChartData}
                    layout="vertical"
                    barCategoryGap="22%"
                    margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="clientBarGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#244530" />
                        <stop offset="100%" stopColor="#4a7c59" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      horizontal={false}
                      strokeDasharray="3 3"
                      stroke="#edf1e8"
                    />
                    <XAxis
                      type="number"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#647367' }}
                      unit={useMinutesScale ? 'm' : 'h'}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fontWeight: 500, fill: '#1d2d22' }}
                    />
                    <Tooltip
                      cursor={{ fill: '#f3f6ef' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload;
                        return (
                          <div className="rounded-xl bg-[#1d2d22] px-3 py-2 text-xs text-[#fefffb] shadow-lg">
                            <p className="font-semibold text-[#c5dec0]">
                              {item.fullName}
                            </p>
                            <p className="mt-0.5 font-mono text-sm font-bold">
                              {item.formatted}
                            </p>
                            <p className="text-[10px] text-slate-300">
                              {item.tasks} task{item.tasks === 1 ? '' : 's'}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="value"
                      fill="url(#clientBarGrad)"
                      radius={[0, 8, 8, 0]}
                      maxBarSize={24}
                      background={{ fill: '#f3f6ef', radius: 8 }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Client-Wise Breakdown */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
            <CheckCircle2 className="h-4 w-4 text-[#244530]" />
            Client-Wise Work Breakdown ({clientBreakdown.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {clientBreakdown.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#546359]">
              No client tasks in this period.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {clientBreakdown.map((cl) => {
                const pct =
                  cl.total > 0 ? Math.round((cl.approved / cl.total) * 100) : 0;
                return (
                  <div
                    key={cl.clientId}
                    onClick={() =>
                      setTaskClientFilter((prev) =>
                        prev === cl.clientId ? 'all' : cl.clientId
                      )
                    }
                    className={`cursor-pointer rounded-xl border p-3.5 transition ${
                      taskClientFilter === cl.clientId
                        ? 'border-[#244530] bg-[#e7f0e3]/50'
                        : 'border-[#e1e6dc] bg-[#f7f9f3]/50 hover:border-[#d5ded1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ClientLogo
                          logo={cl.logo}
                          name={cl.name}
                          sizeClassName="h-8 w-8 rounded-lg"
                          textClassName="text-xs"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#1d2d22]">
                            {cl.name}
                          </p>
                          <p className="font-mono text-[11px] font-semibold text-emerald-700">
                            {formatDurationHMS(cl.seconds)}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#1d2d22]">
                        {pct}%
                      </span>
                    </div>
                    <Progress value={pct} className="mt-2.5 h-1.5" />
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[#546359]">
                      <span>Total: {cl.total}</span>
                      <span className="text-emerald-700">Done: {cl.approved}</span>
                      <span>Pend: {cl.pending}</span>
                      {cl.overdue > 0 && (
                        <span className="font-semibold text-rose-600">
                          Overdue: {cl.overdue}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Task Details Table */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
              <ListChecks className="h-4 w-4 text-[#244530]" />
              Tasks &amp; Deliverables ({filteredTaskRows.length})
            </CardTitle>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Search task or client..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <Select
              value={taskClientFilter}
              onValueChange={(v) => setTaskClientFilter(v ?? 'all')}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue>
                  {taskClientFilter === 'all'
                    ? 'All Clients'
                    : clientBreakdown.find((c) => c.clientId === taskClientFilter)
                        ?.name || 'All Clients'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Clients</SelectItem>
                {clientBreakdown.map((c) => (
                  <SelectItem key={c.clientId} value={c.clientId}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={taskStatusFilter}
              onValueChange={(v) => setTaskStatusFilter(v ?? 'all')}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue className="capitalize">
                  {taskStatusFilter === 'all'
                    ? 'All Statuses'
                    : taskStatusFilter.replace('_', ' ')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                <tr>
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Client</th>
                  <th className="px-4 py-2.5">Due Date</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5 text-right">Time Logged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e6dc]">
                {filteredTaskRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-[#546359]"
                    >
                      No tasks match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredTaskRows.map((task) => {
                    const ws = task.workStatus || 'pending';
                    return (
                      <tr key={task._id} className="hover:bg-[#f7f9f3]/60">
                        <td className="px-4 py-3 font-medium text-[#1d2d22]">
                          <div className="flex items-center gap-1.5">
                            <span className="max-w-[260px] truncate">
                              {task.title}
                            </span>
                            {task.isOverdue && (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#546359]">
                          {task.clientId?.companyName ||
                            task.clientId?.name ||
                            '—'}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[#546359]">
                          {formatDateSafe(task.deadline || task.scheduledDate)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={`capitalize ${WORK_STATUS_BADGE[ws] || ''}`}
                          >
                            {ws.replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-[#546359]">
                          {task.stage || '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <LiveTimer
                            baseSeconds={task.totalWorkSeconds || 0}
                            activeSessionStart={task.activeSessionStart}
                            variant="compact"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
