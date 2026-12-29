'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  RefreshCw,
  Search,
  Timer,
  TrendingUp,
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

interface TimelogSummary {
  totalSessions: number;
  totalSeconds: number;
  activeSessions: number;
  uniqueEmployees: number;
  avgSessionSeconds: number;
}

interface DailyTrendItem {
  date: string;
  totalSeconds: number;
  sessionCount: number;
}

interface EmployeeTimeRow {
  employeeId: string;
  name: string;
  email?: string;
  avatar?: string;
  profession?: string;
  sessionCount: number;
  totalSeconds: number;
  activeCount: number;
}

interface ClientTimeRow {
  clientId: string;
  clientName: string;
  companyName?: string;
  sessionCount: number;
  totalSeconds: number;
}

interface TimelogRow {
  _id: string;
  postId: string;
  taskTitle: string;
  client?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'> | null;
  employee?: Pick<User, '_id' | 'name' | 'email' | 'avatar' | 'role' | 'profession'>;
  startedAt: string;
  endedAt?: string | null;
  status: 'active' | 'paused' | 'stopped';
  durationSeconds: number;
  isPersonal?: boolean;
}

interface TimelogReportResponse {
  summary: TimelogSummary;
  dailyTrend: DailyTrendItem[];
  byEmployee: EmployeeTimeRow[];
  byClient: ClientTimeRow[];
  logs: TimelogRow[];
  members: Array<Pick<User, '_id' | 'name' | 'email' | 'role' | 'profession'>>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

const SESSION_STATUS_OPTIONS = [
  { value: 'all', label: 'All Sessions' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'stopped', label: 'Completed' },
];

const SESSION_BADGE_MAP: Record<string, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  paused: 'border-amber-200 bg-amber-50 text-amber-700',
  stopped: 'border-slate-200 bg-slate-50 text-slate-700',
};

const SESSION_LABEL_MAP: Record<string, string> = {
  active: 'Active',
  paused: 'Paused',
  stopped: 'Completed',
};

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy, h:mm a');
  } catch {
    return '—';
  }
}

function formatShortDate(dateStr: string) {
  try {
    return format(parseISO(dateStr), 'dd MMM');
  } catch {
    return dateStr;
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
  unit?: string;
}

function DarkHoursTooltip({ active, payload, label, unit = 'hrs' }: DarkTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border-0 bg-slate-900 px-3 py-2 text-xs text-white shadow-lg">
      {label && <p className="mb-1.5 font-semibold text-slate-200">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const swatch = entry.color ?? entry.payload?.color ?? '#244530';
          return (
            <div key={`${entry.name ?? 'metric'}-${idx}`} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: swatch }} />
                <span className="text-slate-300">{entry.name ?? 'Hours'}</span>
              </div>
              <span className="font-bold tabular-nums text-white">
                {entry.value ?? 0} {unit}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function TimelogReportPage() {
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
    period?: string;
  }>({});
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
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
  }>(() => {
    if (!dateRangeFilter.startDate && !dateRangeFilter.endDate) return {};
    return {
      ...(dateRangeFilter.startDate ? { startDate: dateRangeFilter.startDate } : {}),
      ...(dateRangeFilter.endDate ? { endDate: dateRangeFilter.endDate } : {}),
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
    queryKey: ['clients', 'timelog-report-filter'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
    staleTime: 60000,
  });

  const clientOptions: Client[] = useMemo(() => {
    const raw = clientListQuery.data?.data ?? clientListQuery.data ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [clientListQuery.data]);

  const filterKey = useMemo(
    () =>
      JSON.stringify({
        dateParams,
        clientFilter,
        employeeFilter: canManage ? employeeFilter : 'self',
        statusFilter,
        search: debouncedSearch.trim(),
      }),
    [dateParams, clientFilter, canManage, employeeFilter, statusFilter, debouncedSearch]
  );

  const cachedAnalyticsRef = useRef<{
    key: string;
    summary: TimelogSummary;
    dailyTrend: TimelogReportResponse['dailyTrend'];
    byEmployee: TimelogReportResponse['byEmployee'];
    byClient: TimelogReportResponse['byClient'];
    members: TimelogReportResponse['members'];
  } | null>(null);

  const canSkipAnalytics =
    page > 1 && cachedAnalyticsRef.current?.key === filterKey;

  const queryParams = useMemo(
    () => ({
      ...dateParams,
      page,
      limit: 20,
      ...(canSkipAnalytics
        ? {
            skipSummary: 'true',
            skipFilters: 'true',
            cachedTotal: cachedAnalyticsRef.current?.summary.totalSessions ?? 0,
          }
        : {}),
      ...(clientFilter !== 'all' ? { clientId: clientFilter } : {}),
      ...(canManage && employeeFilter !== 'all' ? { employeeId: employeeFilter } : {}),
      ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    }),
    [
      dateParams,
      page,
      canSkipAnalytics,
      clientFilter,
      canManage,
      employeeFilter,
      statusFilter,
      debouncedSearch,
    ]
  );

  const timelogQuery = useQuery({
    queryKey: ['reports', 'timelogs', queryParams],
    queryFn: () => reportsApi.getTimelogs(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 20000,
  });

  const reportData: TimelogReportResponse | undefined = timelogQuery.data?.data;
  useEffect(() => {
    if (reportData?.summary) {
      cachedAnalyticsRef.current = {
        key: filterKey,
        summary: reportData.summary,
        dailyTrend: reportData.dailyTrend ?? [],
        byEmployee: reportData.byEmployee ?? [],
        byClient: reportData.byClient ?? [],
        members: reportData.members ?? [],
      };
    }
  }, [reportData, filterKey]);

  const cachedForKey =
    cachedAnalyticsRef.current?.key === filterKey ? cachedAnalyticsRef.current : null;
  const summary: TimelogSummary = reportData?.summary ??
    cachedForKey?.summary ?? {
      totalSessions: 0,
      totalSeconds: 0,
      activeSessions: 0,
      uniqueEmployees: 0,
      avgSessionSeconds: 0,
    };
  const dailyTrend = useMemo(
    () => (reportData?.summary ? reportData.dailyTrend : cachedForKey?.dailyTrend) ?? [],
    [reportData?.summary, reportData?.dailyTrend, cachedForKey]
  );
  const byEmployee = useMemo(
    () => (reportData?.summary ? reportData.byEmployee : cachedForKey?.byEmployee) ?? [],
    [reportData?.summary, reportData?.byEmployee, cachedForKey]
  );
  const byClient =
    (reportData?.summary ? reportData.byClient : cachedForKey?.byClient) ?? [];
  const logs = reportData?.logs ?? [];
  const members =
    (reportData?.members && reportData.members.length > 0
      ? reportData.members
      : cachedForKey?.members) ?? [];
  const pagination = reportData?.pagination ?? { page: 1, limit: 20, total: 0, pages: 1 };

  const dailyChartData = useMemo(
    () =>
      dailyTrend.map((d) => ({
        date: formatShortDate(d.date),
        hours: Number((d.totalSeconds / 3600).toFixed(2)),
        sessions: d.sessionCount,
      })),
    [dailyTrend]
  );

  const employeeChartData = useMemo(
    () =>
      byEmployee.slice(0, 10).map((emp) => ({
        name: emp.name.split(' ')[0] || emp.name,
        hours: Number((emp.totalSeconds / 3600).toFixed(2)),
      })),
    [byEmployee]
  );

  const handleExportCsv = () => {
    if (logs.length === 0) {
      toast.error('No timelog sessions to export');
      return;
    }
    const headers = [
      'Task / Work',
      'Client',
      'Employee',
      'Started At',
      'Ended At',
      'Status',
      'Duration',
    ];
    const escapeCell = (val: unknown) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = logs.map((log) => [
      log.taskTitle,
      log.client?.companyName || log.client?.name || (log.isPersonal ? 'Personal' : '—'),
      log.employee?.name || 'Team Member',
      formatDateTimeSafe(log.startedAt),
      formatDateTimeSafe(log.endedAt),
      SESSION_LABEL_MAP[log.status] || log.status,
      formatDurationHMS(log.durationSeconds || 0),
    ]);
    const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `timelog-report-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Timelog report exported');
  };

  const hasActiveFilters =
    clientFilter !== 'all' ||
    employeeFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(search.trim()) ||
    Boolean(dateParams.startDate || dateParams.endDate);

  const resetFilters = () => {
    setClientFilter('all');
    setEmployeeFilter('all');
    setStatusFilter('all');
    setSearch('');
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({});
    setPage(1);
  };

  if (timelogQuery.isError) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">Unable to load timelog report</h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          There was a problem retrieving timelog analytics from the server. Please try again.
        </p>
        <Button onClick={() => timelogQuery.refetch()} className="mt-4 gap-2" variant="outline">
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
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">Timelog Report</h1>
            <Badge
              variant="secondary"
              className="rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-medium text-[#546359]"
            >
              <CalendarDays className="mr-1 h-3 w-3 text-[#244530]" />
              {activeRangeLabel}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Analyze logged hours, daily time trends, employee utilization, and individual work sessions.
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
            disabled={logs.length === 0}
            className="h-9 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => timelogQuery.refetch()}
            disabled={timelogQuery.isFetching}
            className="h-9 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', timelogQuery.isFetching && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Hours Logged"
          value={formatElapsedMinutes(summary.totalSeconds)}
          icon={Clock}
          colorClass="emerald"
          description={formatDurationHMS(summary.totalSeconds)}
          loading={timelogQuery.isLoading}
        />
        <StatCard
          title="Total Sessions"
          value={summary.totalSessions}
          icon={Timer}
          colorClass="indigo"
          description={`Sessions (${activeRangeLabel.toLowerCase()})`}
          loading={timelogQuery.isLoading}
        />
        <StatCard
          title="Active Timers"
          value={summary.activeSessions}
          icon={Activity}
          colorClass="green"
          description="Currently running"
          loading={timelogQuery.isLoading}
        />
        <StatCard
          title="Avg Session Duration"
          value={formatElapsedMinutes(summary.avgSessionSeconds)}
          icon={TrendingUp}
          colorClass="sky"
          description={`Across ${summary.uniqueEmployees} team members`}
          loading={timelogQuery.isLoading}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
            <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
              <TrendingUp className="h-4 w-4 text-[#244530]" />
              <span>Daily Hours Logged</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Total hours logged per day ({activeRangeLabel.toLowerCase()})
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {timelogQuery.isLoading ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : dailyChartData.length === 0 ? (
              <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] text-center">
                <Clock className="h-6 w-6 text-[#546359]" />
                <p className="mt-2 text-sm font-medium text-[#1d2d22]">No timelogs in this range</p>
              </div>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="timelogFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#244530" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#244530" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e1e6dc" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 12, fill: '#546359' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#546359' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<DarkHoursTooltip unit="hrs" />} />
                    <Area
                      type="monotone"
                      dataKey="hours"
                      name="Logged"
                      stroke="#244530"
                      strokeWidth={2}
                      fill="url(#timelogFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
            <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
              <Users className="h-4 w-4 text-[#244530]" />
              <span>Hours by Team Member</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Top contributors by total logged hours
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {timelogQuery.isLoading ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : employeeChartData.length === 0 ? (
              <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] text-center">
                <Users className="h-6 w-6 text-[#546359]" />
                <p className="mt-2 text-sm font-medium text-[#1d2d22]">No employee time data</p>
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
                      tick={{ fontSize: 12, fill: '#546359' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<DarkHoursTooltip unit="hrs" />} cursor={{ fill: '#f7f9f3' }} />
                    <Bar dataKey="hours" name="Logged" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Employee & Client Time Breakdown */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] px-6 py-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
                <Users className="h-4 w-4 text-[#244530]" />
                <span>Employee Time Summary</span>
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                Sessions and total hours per member
              </CardDescription>
            </div>
            <Badge
              variant="secondary"
              className="rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
            >
              {byEmployee.length}
            </Badge>
          </CardHeader>
          <CardContent className="p-0">
            {byEmployee.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#546359]">No employee time logs.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f7f9f3] hover:bg-[#f7f9f3]">
                    <TableHead className="px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Member
                    </TableHead>
                    <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Sessions
                    </TableHead>
                    <TableHead className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Total Time
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byEmployee.map((emp) => (
                    <TableRow key={emp.employeeId} className="border-[#e1e6dc]">
                      <TableCell className="px-6 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7 border border-[#e1e6dc]">
                            <AvatarImage src={resolveAvatarUrl(emp.avatar)} alt={emp.name} />
                            <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                              {getInitials(emp.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#1d2d22]">{emp.name}</p>
                            {emp.profession && (
                              <p className="truncate text-[11px] text-[#546359]">{emp.profession}</p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-xs font-medium text-[#546359] tabular-nums">
                        {emp.sessionCount}
                      </TableCell>
                      <TableCell className="px-6 py-3 text-right font-mono text-xs font-semibold text-[#1d2d22] tabular-nums">
                        {formatDurationHMS(emp.totalSeconds)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#e1e6dc] px-6 py-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
                <Building2 className="h-4 w-4 text-[#244530]" />
                <span>Client Time Summary</span>
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                Hours logged per client workspace
              </CardDescription>
            </div>
            <Badge
              variant="secondary"
              className="rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
            >
              {byClient.length}
            </Badge>
          </CardHeader>
          <CardContent className="p-0">
            {byClient.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#546359]">No client time logs.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f7f9f3] hover:bg-[#f7f9f3]">
                    <TableHead className="px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Client
                    </TableHead>
                    <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Sessions
                    </TableHead>
                    <TableHead className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Total Time
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byClient.map((c) => (
                    <TableRow key={c.clientId} className="border-[#e1e6dc]">
                      <TableCell className="px-6 py-3">
                        <p className="text-sm font-medium text-[#1d2d22]">
                          {c.companyName || c.clientName}
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right text-xs font-medium text-[#546359] tabular-nums">
                        {c.sessionCount}
                      </TableCell>
                      <TableCell className="px-6 py-3 text-right font-mono text-xs font-semibold text-[#1d2d22] tabular-nums">
                        {formatDurationHMS(c.totalSeconds)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Detailed Timelog Sessions Table */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="flex flex-col gap-3 border-b border-[#e1e6dc] px-6 py-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
                <Timer className="h-4 w-4 text-[#244530]" />
                <span>Detailed Timelog Sessions</span>
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                Filter individual work sessions by employee, status, or task name
              </CardDescription>
            </div>
            <Badge
              variant="secondary"
              className="w-fit rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
            >
              {pagination.total} {pagination.total === 1 ? 'session' : 'sessions'}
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
                placeholder="Search task, client, or employee..."
                className="h-9 border-[#e1e6dc] bg-[#fefffb] pl-8 text-xs"
              />
            </div>

            {canManage && (
              <Select
                value={employeeFilter}
                onValueChange={(val) => {
                  setEmployeeFilter(val ?? 'all');
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-[170px] border-[#e1e6dc] bg-[#fefffb] text-xs">
                  <SelectValue>
                    {employeeFilter === 'all'
                      ? 'All Employees'
                      : (members.find((m) => m._id === employeeFilter)?.name ??
                        'All Employees')}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Employees</SelectItem>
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
              <SelectTrigger className="h-9 w-[150px] border-[#e1e6dc] bg-[#fefffb] text-xs">
                <SelectValue>
                  {SESSION_STATUS_OPTIONS.find((opt) => opt.value === statusFilter)?.label ??
                    'All Sessions'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {SESSION_STATUS_OPTIONS.map((opt) => (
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
          {timelogQuery.isLoading ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-[#1d2d22]">No timelog sessions found</p>
              <p className="mt-1 text-xs text-[#546359]">
                Try adjusting your date range, client, employee, or status filter.
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f7f9f3] hover:bg-[#f7f9f3]">
                    <TableHead className="px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Task / Work
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Client
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Employee
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Started At
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Ended At
                    </TableHead>
                    <TableHead className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Status
                    </TableHead>
                    <TableHead className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                      Duration
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log._id} className="border-[#e1e6dc]">
                      <TableCell className="max-w-[240px] px-6 py-3.5">
                        <p className="truncate font-medium text-[#1d2d22]">{log.taskTitle}</p>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-xs text-[#546359]">
                        {log.client?.companyName ||
                          log.client?.name ||
                          (log.isPersonal ? 'Personal' : '—')}
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <Avatar className="h-6 w-6 border border-[#e1e6dc]">
                            <AvatarImage
                              src={resolveAvatarUrl(log.employee?.avatar)}
                              alt={log.employee?.name}
                            />
                            <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                              {getInitials(log.employee?.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-xs font-medium text-[#1d2d22]">
                            {log.employee?.name || 'Team Member'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-xs text-[#546359] tabular-nums">
                        {formatDateTimeSafe(log.startedAt)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-xs text-[#546359] tabular-nums">
                        {formatDateTimeSafe(log.endedAt)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[11px]',
                            SESSION_BADGE_MAP[log.status] || SESSION_BADGE_MAP.stopped
                          )}
                        >
                          {SESSION_LABEL_MAP[log.status] || log.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-6 py-3.5 text-right font-mono text-xs font-medium text-[#1d2d22] tabular-nums">
                        {formatDurationHMS(log.durationSeconds)}
                      </TableCell>
                    </TableRow>
                  ))}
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
