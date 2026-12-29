'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  ListTodo,
  RefreshCw,
  Search,
  Timer,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { StatCard } from '@/components/dashboard/StatCard';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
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
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebounce } from '@/hooks/useDebounce';
import { resolveAvatarUrl } from '@/lib/avatar';
import { clientsApi, reportsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { Client, User } from '@/types';
import { cn } from '@/utils/cn';
import { isManagement } from '@/utils/permissions';
import { formatDurationHMS, formatElapsedMinutes } from '@/utils/timerHelpers';

interface TaskReportSummary {
  totalTasks: number;
  pending: number;
  inProgress: number;
  completed: number;
  rejected: number;
  overdue: number;
  totalWorkSeconds: number;
}

interface TaskStatusItem {
  status: string;
  label: string;
  count: number;
}

interface EmployeeTaskSummaryRow {
  employeeId: string;
  name: string;
  email?: string;
  avatar?: string;
  profession?: string;
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  rejected: number;
  overdue: number;
  totalWorkSeconds: number;
}

interface TaskReportRow {
  _id: string;
  title: string;
  priority: string;
  workStatus: string;
  status: string;
  scheduledDate?: string | null;
  deadline?: string | null;
  totalWorkSeconds: number;
  submittedAt?: string | null;
  isOverdue: boolean;
  client?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'> | null;
  assignee?: Pick<User, '_id' | 'name' | 'email' | 'avatar' | 'profession' | 'role'> | null;
}

interface TaskReportResponse {
  summary: TaskReportSummary;
  byStatus: TaskStatusItem[];
  byEmployee: EmployeeTaskSummaryRow[];
  tasks: TaskReportRow[];
  members: Array<Pick<User, '_id' | 'name' | 'email' | 'role' | 'profession'>>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

const TASK_STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Complete' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'overdue', label: 'Overdue' },
];

const STATUS_COLORS: Record<string, string> = {
  pending: '#94A3B8',
  in_progress: '#0EA5E9',
  completed: '#10B981',
  rejected: '#F43F5E',
  overdue: '#F59E0B',
};

const STATUS_BADGE_MAP: Record<string, string> = {
  pending: 'border-slate-200 bg-slate-50 text-slate-700',
  in_progress: 'border-sky-200 bg-sky-50 text-sky-700',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

const STATUS_LABEL_MAP: Record<string, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Complete',
  submitted: 'Complete',
  rejected: 'Rejected',
};

const PRIORITY_BADGE_MAP: Record<string, string> = {
  urgent: 'border-rose-200 bg-rose-50 text-rose-700',
  high: 'border-amber-200 bg-amber-50 text-amber-700',
  medium: 'border-slate-200 bg-slate-50 text-slate-700',
  low: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

function formatDateSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy');
  } catch {
    return '—';
  }
}

function formatMonthLabel(monthKey: string): string {
  try {
    const parsed = parse(monthKey, 'yyyy-MM', new Date());
    return format(parsed, 'MMM yyyy');
  } catch {
    return monthKey;
  }
}

function getInitials(name?: string) {
  if (!name) return 'U';
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

interface DarkTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: { color?: string };
  }>;
  label?: string;
}

function DarkReportTooltip({ active, payload, label }: DarkTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border-0 bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
      {label && <p className="mb-1.5 font-semibold text-slate-200">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const swatch = entry.color ?? entry.payload?.color ?? '#2563EB';
          return (
            <div key={`${entry.name ?? 'metric'}-${idx}`} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: swatch }} />
                <span className="text-slate-300">{entry.name ?? 'Tasks'}</span>
              </div>
              <span className="font-bold tabular-nums text-white">{entry.value ?? 0}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function TaskReportPage() {
  const currentUser = useAuthStore((s) => s.user);
  const canManage = isManagement(currentUser?.role);
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [customMonth, setCustomMonth] = useState(() => new Date().getMonth());
  const [customYear, setCustomYear] = useState(() => new Date().getFullYear());
  const [dateRangeFilter, setDateRangeFilter] = useState<{
    startDate?: string;
    endDate?: string;
    dateField?: string;
    period?: string;
  }>({});
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('completed');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);

  const applySingleDay = (dateObj: Date, preset: 'today' | 'yesterday' | 'tomorrow' | 'custom') => {
    const str = format(dateObj, 'yyyy-MM-dd');
    setDateFilter(preset === 'custom' ? str : '');
    setMonthFilter('all');
    setDateRangeFilter({ startDate: str, endDate: str, period: preset });
    setPage(1);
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
    setPage(1);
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
    setPage(1);
  };

  const handleSelectPreset = (preset: 'current_upcoming' | 'all') => {
    setDateFilter('');
    setMonthFilter(preset);
    if (preset === 'current_upcoming') {
      setDateRangeFilter({ startDate: todayStr, endDate: undefined, period: undefined });
    } else {
      setDateRangeFilter({});
    }
    setPage(1);
  };

  const handleSelectSingleDate = (date: string) => {
    setDateFilter(date);
    setMonthFilter('all');
    setDateRangeFilter({ startDate: date, endDate: date, period: 'custom' });
    setPage(1);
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
    setPage(1);
  };

  const handleSelectCustomRange = (startDate?: string, endDate?: string) => {
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({
      startDate,
      endDate: endDate || startDate,
      period: 'custom',
    });
    setPage(1);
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

  const activeRangeLabel = useMemo(() => {
    if (dateRangeFilter.period === 'today') return 'Today';
    if (dateRangeFilter.period === 'yesterday') return 'Yesterday';
    if (dateRangeFilter.period === 'tomorrow') return 'Tomorrow';
    if (dateRangeFilter.period === 'week') return 'This week';
    if (dateRangeFilter.period === 'month') return 'This month';
    if (monthFilter && monthFilter !== 'all' && monthFilter !== 'current_upcoming') {
      return formatMonthLabel(monthFilter);
    }
    if (dateRangeFilter.startDate && dateRangeFilter.endDate) {
      return dateRangeFilter.startDate === dateRangeFilter.endDate
        ? dateRangeFilter.startDate
        : `${dateRangeFilter.startDate} – ${dateRangeFilter.endDate}`;
    }
    if (monthFilter === 'current_upcoming') return 'Current & upcoming';
    return 'All time';
  }, [dateRangeFilter, monthFilter]);

  const clientListQuery = useQuery({
    queryKey: ['clients', 'task-report-filter'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
    staleTime: 60000,
  });

  const clientOptions: Client[] = useMemo(() => {
    const raw = clientListQuery.data?.data ?? clientListQuery.data ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [clientListQuery.data]);

  const queryParams = useMemo(
    () => ({
      ...dateParams,
      page,
      limit: 20,
      ...(clientFilter !== 'all' ? { clientId: clientFilter } : {}),
      ...(canManage && assigneeFilter !== 'all' ? { assigneeId: assigneeFilter } : {}),
      ...(statusFilter !== 'all' ? { workStatus: statusFilter } : {}),
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    }),
    [dateParams, page, clientFilter, canManage, assigneeFilter, statusFilter, debouncedSearch]
  );

  const taskReportQuery = useQuery({
    queryKey: ['reports', 'tasks', queryParams],
    queryFn: () => reportsApi.getTasks(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 20000,
  });

  const reportData: TaskReportResponse | undefined = taskReportQuery.data?.data;
  const summary: TaskReportSummary = reportData?.summary ?? {
    totalTasks: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    rejected: 0,
    overdue: 0,
    totalWorkSeconds: 0,
  };
  const byStatus = useMemo(
    () =>
      (reportData?.byStatus ?? []).map((item) => ({
        ...item,
        color: STATUS_COLORS[item.status] ?? '#244530',
      })),
    [reportData?.byStatus]
  );
  const byEmployee = useMemo(() => reportData?.byEmployee ?? [], [reportData?.byEmployee]);
  const tasks = reportData?.tasks ?? [];
  const members = reportData?.members ?? [];
  const pagination = reportData?.pagination ?? { page: 1, limit: 20, total: 0, pages: 1 };

  const employeeChartData = useMemo(
    () =>
      byEmployee.slice(0, 10).map((emp) => ({
        name: emp.name.split(' ')[0] || emp.name,
        fullName: emp.name,
        Pending: emp.pending,
        'In Progress': emp.inProgress,
        Complete: emp.completed,
        Overdue: emp.overdue,
      })),
    [byEmployee]
  );

  const handleExportCsv = () => {
    if (tasks.length === 0) {
      toast.error('No tasks to export');
      return;
    }
    const headers = [
      'Task Title',
      'Client',
      'Assignee',
      'Priority',
      'Status',
      'Due Date',
      'Overdue',
      'Time Logged',
    ];
    const escapeCell = (val: unknown) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = tasks.map((t) => [
      t.title,
      t.client?.companyName || t.client?.name || '—',
      t.assignee?.name || 'Unassigned',
      t.priority,
      STATUS_LABEL_MAP[t.workStatus] || t.workStatus,
      formatDateSafe(t.scheduledDate || t.deadline),
      t.isOverdue ? 'Yes' : 'No',
      formatDurationHMS(t.totalWorkSeconds || 0),
    ]);
    const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `task-report-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Task report exported');
  };

  const hasActiveFilters =
    clientFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    statusFilter !== 'completed' ||
    Boolean(search.trim()) ||
    Boolean(dateParams.startDate || dateParams.endDate);

  const resetFilters = () => {
    setClientFilter('all');
    setAssigneeFilter('all');
    setStatusFilter('completed');
    setSearch('');
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({});
    setPage(1);
  };

  if (taskReportQuery.isError) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">Unable to load task report</h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          There was a problem retrieving task report data from the server. Please try again.
        </p>
        <Button onClick={() => taskReportQuery.refetch()} className="mt-4 gap-2" variant="outline">
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Global Filters */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">Task Report</h1>
            <Badge
              variant="secondary"
              className="rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-medium text-[#546359]"
            >
              <CalendarDays className="mr-1 h-3 w-3 text-[#244530]" />
              {activeRangeLabel}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Monitor task distribution, pending &amp; complete tasks, overdue items, and team workload.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ClientFilterSelect
            clients={clientOptions}
            value={clientFilter}
            onValueChange={(val) => {
              setClientFilter(val);
              setPage(1);
            }}
            className="text-xs font-medium sm:w-[190px]"
          />

          <div className="w-[180px] shrink-0">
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

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={tasks.length === 0}
            className="h-9 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => taskReportQuery.refetch()}
            disabled={taskReportQuery.isFetching}
            className="h-9 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', taskReportQuery.isFetching && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Tasks"
          value={summary.totalTasks}
          icon={ListTodo}
          colorClass="indigo"
          description={`Tasks in scope (${activeRangeLabel.toLowerCase()})`}
          loading={taskReportQuery.isLoading}
        />
        <StatCard
          title="Pending"
          value={summary.pending}
          icon={Clock}
          colorClass="slate"
          description="Not yet started"
          loading={taskReportQuery.isLoading}
        />
        <StatCard
          title="In Progress"
          value={summary.inProgress}
          icon={CheckSquare}
          colorClass="sky"
          description="Currently being worked on"
          loading={taskReportQuery.isLoading}
        />
        <StatCard
          title="Complete"
          value={summary.completed}
          icon={CheckCircle2}
          colorClass="green"
          description="Tasks marked complete"
          loading={taskReportQuery.isLoading}
        />
        <StatCard
          title="Overdue Tasks"
          value={summary.overdue}
          icon={AlertTriangle}
          colorClass="amber"
          description="Past scheduled / due date"
          loading={taskReportQuery.isLoading}
        />
        <StatCard
          title="Total Time Logged"
          value={formatElapsedMinutes(summary.totalWorkSeconds)}
          icon={Timer}
          colorClass="emerald"
          description={formatDurationHMS(summary.totalWorkSeconds)}
          loading={taskReportQuery.isLoading}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
            <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
              <CheckSquare className="h-4 w-4 text-[#244530]" />
              <span>Task Status Distribution</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Breakdown across Pending, In Progress, Complete, Rejected, and Overdue
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {taskReportQuery.isLoading ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byStatus} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e1e6dc" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#546359' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#546359' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<DarkReportTooltip />} cursor={{ fill: '#f7f9f3' }} />
                    <Bar dataKey="count" name="Tasks" radius={[6, 6, 0, 0]} maxBarSize={48}>
                      {byStatus.map((entry) => (
                        <Cell key={entry.status} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
            <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
              <Users className="h-4 w-4 text-[#244530]" />
              <span>Team Workload Breakdown</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Top assignees by In Progress, Complete, and Overdue tasks
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {taskReportQuery.isLoading ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : employeeChartData.length === 0 ? (
              <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] text-center">
                <Users className="h-6 w-6 text-[#546359]" />
                <p className="mt-2 text-sm font-medium text-[#1d2d22]">No assigned tasks found</p>
              </div>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={employeeChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e1e6dc" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: '#546359' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#546359' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<DarkReportTooltip />} cursor={{ fill: '#f7f9f3' }} />
                    <Bar dataKey="In Progress" fill="#0EA5E9" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="Complete" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="Overdue" fill="#F59E0B" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Employee Task Summary Table */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="flex flex-col gap-2 border-b border-[#e1e6dc] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
              <Users className="h-4 w-4 text-[#244530]" />
              <span>Employee Task Summary</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Per-member task counts and total time logged ({activeRangeLabel.toLowerCase()})
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className="w-fit rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
          >
            {byEmployee.length} {byEmployee.length === 1 ? 'member' : 'members'}
          </Badge>
        </CardHeader>
        <CardContent className="p-0">
          {taskReportQuery.isLoading ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : byEmployee.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#546359]">
              No employee task activity in this range.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f7f9f3] hover:bg-[#f7f9f3]">
                  <TableHead className="px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Team Member
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Total
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Pending
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    In Progress
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Complete
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Overdue
                  </TableHead>
                  <TableHead className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Time Logged
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {byEmployee.map((emp) => (
                  <TableRow key={emp.employeeId} className="border-[#e1e6dc]">
                    <TableCell className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8 border border-[#e1e6dc]">
                          <AvatarImage src={resolveAvatarUrl(emp.avatar)} alt={emp.name} />
                          <AvatarFallback className="bg-[#e7f0e3] text-xs font-semibold text-[#244530]">
                            {getInitials(emp.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#1d2d22]">{emp.name}</p>
                          {emp.profession && (
                            <p className="truncate text-xs text-[#546359]">{emp.profession}</p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right font-semibold text-[#1d2d22] tabular-nums">
                      {emp.total}
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right text-slate-600 tabular-nums">
                      {emp.pending}
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right font-medium text-sky-700 tabular-nums">
                      {emp.inProgress}
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right font-medium text-emerald-700 tabular-nums">
                      {emp.completed}
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right font-medium text-amber-700 tabular-nums">
                      {emp.overdue}
                    </TableCell>
                    <TableCell className="px-6 py-3.5 text-right font-mono text-xs font-medium text-[#1d2d22] tabular-nums">
                      {formatDurationHMS(emp.totalWorkSeconds)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Detailed Task List Table */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="flex flex-col gap-3 border-b border-[#e1e6dc] px-6 py-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
                <ListTodo className="h-4 w-4 text-[#244530]" />
                <span>Detailed Task Report</span>
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                Filter by assignee, status, or search by task title
              </CardDescription>
            </div>
            <Badge
              variant="secondary"
              className="w-fit rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
            >
              {pagination.total} {pagination.total === 1 ? 'task' : 'tasks'}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#546359]" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search tasks..."
                className="h-9 border-[#e1e6dc] bg-[#fefffb] pl-8 text-xs"
              />
            </div>

            {canManage && (
              <Select
                value={assigneeFilter}
                onValueChange={(val) => {
                  setAssigneeFilter(val ?? 'all');
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-[170px] border-[#e1e6dc] bg-[#fefffb] text-xs">
                  <SelectValue>
                    {assigneeFilter === 'all'
                      ? 'All Employees'
                      : assigneeFilter === 'unassigned'
                        ? 'Unassigned'
                        : (members.find((m) => m._id === assigneeFilter)?.name ??
                          'All Employees')}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Employees</SelectItem>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m._id} value={m._id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val ?? 'all');
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-[160px] border-[#e1e6dc] bg-[#fefffb] text-xs">
                <SelectValue>
                  {TASK_STATUS_OPTIONS.find((opt) => opt.value === statusFilter)?.label ??
                    'All Statuses'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {TASK_STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-9 gap-1 text-xs text-[#546359] hover:text-[#1d2d22]"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {taskReportQuery.isLoading ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-[#1d2d22]">No tasks match your filters</p>
              <p className="mt-1 text-xs text-[#546359]">
                Try adjusting the date range, client, assignee, or status filter.
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f7f9f3] hover:bg-[#f7f9f3]">
                    <TableHead className="px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Task
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Client
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Assignee
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Priority
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Status
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Due Date
                    </TableHead>
                    <TableHead className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Time Logged
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks.map((task) => {
                    const statusLabel = STATUS_LABEL_MAP[task.workStatus] || task.workStatus;
                    const statusBadge =
                      STATUS_BADGE_MAP[task.workStatus] ||
                      'border-slate-200 bg-slate-50 text-slate-700';
                    const priorityBadge =
                      PRIORITY_BADGE_MAP[task.priority] ||
                      'border-slate-200 bg-slate-50 text-slate-700';
                    return (
                      <TableRow key={task._id} className="border-[#e1e6dc]">
                        <TableCell className="w-[260px] max-w-[260px] overflow-hidden px-6 py-3.5">
                          <Link
                            href={`/posts/${task._id}`}
                            title={task.title}
                            className="group flex w-full min-w-0 items-center gap-1.5 font-medium text-[#1d2d22] hover:text-[#244530]"
                          >
                            <span className="min-w-0 flex-1 truncate">{task.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                          </Link>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-xs text-[#546359]">
                          {task.client?.companyName || task.client?.name || '—'}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          {task.assignee ? (
                            <div className="flex items-center gap-2">
                              <Avatar className="h-6 w-6 border border-[#e1e6dc]">
                                <AvatarImage
                                  src={resolveAvatarUrl(task.assignee.avatar)}
                                  alt={task.assignee.name}
                                />
                                <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                                  {getInitials(task.assignee.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="text-xs font-medium text-[#1d2d22]">
                                {task.assignee.name}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Unassigned</span>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <Badge
                            variant="outline"
                            className={cn('capitalize text-[11px]', priorityBadge)}
                          >
                            {task.priority}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className={cn('text-[11px]', statusBadge)}>
                              {statusLabel}
                            </Badge>
                            {task.isOverdue && (
                              <Badge
                                variant="outline"
                                className="border-amber-200 bg-amber-50 text-[10px] text-amber-700"
                              >
                                Overdue
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-xs text-[#546359] tabular-nums">
                          {formatDateSafe(task.scheduledDate || task.deadline)}
                        </TableCell>
                        <TableCell className="px-6 py-3.5 text-right font-mono text-xs font-medium text-[#1d2d22] tabular-nums">
                          {formatDurationHMS(task.totalWorkSeconds)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {pagination.pages > 1 && (
                <div className="flex items-center justify-between border-t border-[#e1e6dc] px-6 py-3">
                  <p className="text-xs text-[#546359]">
                    Page {pagination.page} of {pagination.pages} ({pagination.total} total)
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="h-8 gap-1 border-[#e1e6dc] text-xs"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page >= pagination.pages}
                      onClick={() => setPage((p) => p + 1)}
                      className="h-8 gap-1 border-[#e1e6dc] text-xs"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
