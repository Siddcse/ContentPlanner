'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  parse,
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
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  RefreshCw,
  Send,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { StatCard } from '@/components/dashboard/StatCard';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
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
import { clientsApi, reportsApi } from '@/services/api';
import type { Client } from '@/types';
import { cn } from '@/utils/cn';
import { PLATFORMS, POST_STATUSES } from '@/utils/constants';

type PerformanceView = 'monthly' | 'status';
type MonthlyChartStyle = 'bar' | 'area';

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
  clientsCount?: number;
  approvalsCount?: number;
  failedPublishingCount?: number;
  monthlyTrend?: MonthlyTrendItem[];
}

interface ClientReportRow {
  clientId: string;
  clientName: string;
  companyName?: string;
  totalPosts: number;
  approvedPosts?: number;
  scheduledPosts?: number;
  publishedPosts?: number;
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

const PLATFORM_BAR_COLORS: Record<string, string> = {
  instagram: '#E1306C',
  facebook: '#1877F2',
  linkedin: '#0A66C2',
  twitter: '#0F172A',
  pinterest: '#E60023',
  youtube: '#FF0000',
};

const FALLBACK_BAR_PALETTE = [
  '#2563EB',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#F43F5E',
  '#6366F1',
];

const STATUS_CHART_ORDER: { key: string; label: string; color: string }[] = [
  { key: 'idea', label: 'Idea', color: '#8B5CF6' },
  { key: 'planned', label: 'Planned', color: '#6366F1' },
  { key: 'draft', label: 'Draft', color: '#94A3B8' },
  { key: 'scheduled', label: 'Scheduled', color: '#0EA5E9' },
  { key: 'published', label: 'Published', color: '#10B981' },
  { key: 'cancelled', label: 'Cancelled', color: '#F43F5E' },
];

function formatMonthLabel(monthKey: string): string {
  try {
    const parsed = parse(monthKey, 'yyyy-MM', new Date());
    return format(parsed, 'MMM yyyy');
  } catch {
    return monthKey;
  }
}

function getClientInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

interface TooltipEntry {
  name?: string;
  value?: number;
  color?: string;
  payload?: {
    color?: string;
  };
}

interface DarkTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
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
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: swatch }}
                />
                <span className="text-slate-300">{entry.name ?? 'Posts'}</span>
              </div>
              <span className="font-bold tabular-nums text-white">
                {entry.value ?? 0}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ReportsPage() {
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
  const [performanceView, setPerformanceView] = useState<PerformanceView>('monthly');
  const [monthlyChartStyle, setMonthlyChartStyle] = useState<MonthlyChartStyle>('bar');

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
    const start = format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const end = format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({ startDate: start, endDate: end, period: 'week' });
  };

  const handleSelectThisMonth = () => {
    const now = new Date();
    const start = format(startOfMonth(now), 'yyyy-MM-dd');
    const end = format(endOfMonth(now), 'yyyy-MM-dd');
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({ startDate: start, endDate: end, period: 'month' });
  };

  const handleSelectPreset = (preset: 'current_upcoming' | 'all') => {
    setDateFilter('');
    setMonthFilter(preset);
    if (preset === 'current_upcoming') {
      setDateRangeFilter({ startDate: todayStr, endDate: undefined, period: undefined });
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
    const start = format(startOfMonth(target), 'yyyy-MM-dd');
    const end = format(endOfMonth(target), 'yyyy-MM-dd');
    const ym = format(target, 'yyyy-MM');
    setCustomYear(year);
    setCustomMonth(monthIndex);
    setDateFilter('');
    setMonthFilter(ym);
    setDateRangeFilter({ startDate: start, endDate: end, period: 'custom' });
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
  const isFiltered = Boolean(dateParams.startDate || dateParams.endDate);

  const reportParams = useMemo(
    () => ({
      ...dateParams,
      ...(clientFilter !== 'all' ? { clientId: clientFilter } : {}),
    }),
    [dateParams, clientFilter]
  );

  const clientListQuery = useQuery({
    queryKey: ['clients', 'reports-filter'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
  });

  const clientOptions: Client[] = useMemo(() => {
    const raw = clientListQuery.data?.data ?? clientListQuery.data ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [clientListQuery.data]);

  const selectedClientLabel = useMemo(() => {
    if (clientFilter === 'all') return 'All Clients';
    const match = clientOptions.find((c) => c._id === clientFilter);
    return match ? match.companyName || match.name : 'Selected Client';
  }, [clientFilter, clientOptions]);

  const overviewQuery = useQuery({
    queryKey: ['reports', 'overview', dateRangeKey, clientFilter],
    queryFn: () => reportsApi.getOverview(reportParams),
  });

  const clientsQuery = useQuery({
    queryKey: ['reports', 'clients', dateRangeKey, clientFilter],
    queryFn: () => reportsApi.getClients(reportParams),
  });

  const platformsQuery = useQuery({
    queryKey: ['reports', 'platforms', dateRangeKey, clientFilter],
    queryFn: () => reportsApi.getPlatforms(reportParams),
  });

  const overview: ReportsOverviewData = overviewQuery.data?.data ?? {};
  const postStats = overview.posts ?? {};
  const monthlyTrend: MonthlyTrendItem[] = overview.monthlyTrend ?? [];
  const clientRows: ClientReportRow[] = clientsQuery.data?.data ?? [];
  const platformRows: PlatformReportRow[] = platformsQuery.data?.data ?? [];

  const isAllError =
    overviewQuery.isError && clientsQuery.isError && platformsQuery.isError;
  const isFetchingAny =
    overviewQuery.isFetching || clientsQuery.isFetching || platformsQuery.isFetching;

  const handleRefresh = () => {
    overviewQuery.refetch();
    clientsQuery.refetch();
    platformsQuery.refetch();
  };

  const monthlyChartData = useMemo(
    () =>
      monthlyTrend.map((item) => ({
        month: formatMonthLabel(item.month),
        created: item.created ?? 0,
        published: item.published ?? 0,
      })),
    [monthlyTrend]
  );

  const statusChartData = useMemo(
    () =>
      STATUS_CHART_ORDER.map((item) => ({
        name: item.label,
        fullLabel: STATUS_LABELS[item.key] ?? item.label,
        posts: postStats[item.key] ?? 0,
        color: item.color,
      })),
    [postStats]
  );

  const statusTotalCount = useMemo(
    () => statusChartData.reduce((sum, item) => sum + item.posts, 0),
    [statusChartData]
  );

  const platformChartData = useMemo(
    () =>
      platformRows.map((item, idx) => ({
        platform: item.platform,
        name: PLATFORM_LABELS[item.platform] ?? item.platform,
        posts: item.totalPosts ?? 0,
        color:
          PLATFORM_BAR_COLORS[item.platform] ??
          FALLBACK_BAR_PALETTE[idx % FALLBACK_BAR_PALETTE.length],
      })),
    [platformRows]
  );

  const totalPlatformPosts = useMemo(
    () => platformChartData.reduce((sum, item) => sum + item.posts, 0),
    [platformChartData]
  );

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

  if (isAllError) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load reports
        </h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          There was a problem retrieving operational analytics from the server. Please check
          your connection and try again.
        </p>
        <Button onClick={handleRefresh} className="mt-4 gap-2" variant="outline">
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  const effectivePerformanceView: PerformanceView =
    performanceView === 'monthly' && monthlyChartData.length === 0 && statusTotalCount > 0
      ? 'status'
      : performanceView;

  return (
    <div className="space-y-6">
      {/* Header + Date Range Selector */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Reports &amp; Analytics
            </h1>
            <Badge
              variant="secondary"
              className="rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-medium text-[#546359]"
            >
              <CalendarDays className="mr-1 h-3 w-3 text-[#244530]" />
              {dateParams.startDate && dateParams.endDate
                ? `${dateParams.startDate} – ${dateParams.endDate}`
                : 'All time'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Track total content planned, published vs. pending content, platform distribution, and completion rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ClientFilterSelect
            clients={clientOptions}
            value={clientFilter}
            onValueChange={setClientFilter}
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
            onClick={handleRefresh}
            disabled={isFetchingAny}
            className="h-9 gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', isFetchingAny && 'animate-spin')}
            />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Clear MVP Scope Banner */}
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] px-4 py-3.5 text-sm text-[#1d2d22]"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#244530]" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#1d2d22]">
            Operational Analytics (MVP Scope):
          </span>{' '}
          These analytics track <span className="font-medium">content-management operations</span>{' '}
          (posts created, approvals, rejections, and publishing logs) for{' '}
          <span className="font-medium lowercase">{activeRangeLabel}</span>. External social
          engagement metrics such as reach, impressions, and likes require official platform
          API integrations.
        </p>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Total Content Planned"
          value={overview.totalPlannedPosts ?? overview.totalPosts ?? 0}
          icon={FileText}
          colorClass="indigo"
          description={`Content plans (${activeRangeLabel.toLowerCase()})`}
          loading={overviewQuery.isLoading}
        />
        <StatCard
          title="Published Content"
          value={overview.publishedPosts ?? postStats.published ?? 0}
          icon={Send}
          colorClass="green"
          description="Completed and published"
          loading={overviewQuery.isLoading}
        />
        <StatCard
          title="Pending Content"
          value={overview.pendingPosts ?? 0}
          icon={Clock}
          colorClass="amber"
          description="Idea, planned & draft items"
          loading={overviewQuery.isLoading}
        />
        <StatCard
          title="Scheduled Content"
          value={overview.scheduledPosts ?? postStats.scheduled ?? 0}
          icon={CalendarDays}
          colorClass="sky"
          description="Queued on content calendar"
          loading={overviewQuery.isLoading}
        />
        <StatCard
          title="Content Completion"
          value={`${overview.completionRate ?? 0}%`}
          icon={CheckCircle2}
          colorClass="emerald"
          description="Published out of active plans"
          loading={overviewQuery.isLoading}
        />
        <StatCard
          title="Draft Content"
          value={overview.draftPosts ?? postStats.draft ?? 0}
          icon={BarChart3}
          colorClass="slate"
          description="Currently in draft stage"
          loading={overviewQuery.isLoading}
        />
      </div>

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Monthly Content Performance */}
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="flex flex-col gap-3 border-b border-[#e1e6dc] px-6 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
                <TrendingUp className="h-4 w-4 text-[#244530]" />
                <span>Monthly Content Performance</span>
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                {effectivePerformanceView === 'monthly'
                  ? 'Posts created vs. published across the last 6 months'
                  : `Post status breakdown for ${activeRangeLabel.toLowerCase()}`}
              </CardDescription>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <div className="inline-flex rounded-md border border-[#e1e6dc] bg-[#f7f9f3] p-0.5">
                <button
                  type="button"
                  onClick={() => setPerformanceView('monthly')}
                  className={cn(
                    'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                    effectivePerformanceView === 'monthly'
                      ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                      : 'text-[#546359] hover:text-slate-800'
                  )}
                >
                  6M Trend
                </button>
                <button
                  type="button"
                  onClick={() => setPerformanceView('status')}
                  className={cn(
                    'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                    effectivePerformanceView === 'status'
                      ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                      : 'text-[#546359] hover:text-slate-800'
                  )}
                >
                  By Status
                </button>
              </div>

              {effectivePerformanceView === 'monthly' && (
                <div className="inline-flex rounded-md border border-[#e1e6dc] bg-[#f7f9f3] p-0.5">
                  <button
                    type="button"
                    onClick={() => setMonthlyChartStyle('bar')}
                    className={cn(
                      'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                      monthlyChartStyle === 'bar'
                        ? 'bg-[#ddf78c] font-semibold text-[#1d2d22] shadow-2xs'
                        : 'text-[#546359] hover:text-[#1d2d22]'
                    )}
                  >
                    Bar
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonthlyChartStyle('area')}
                    className={cn(
                      'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                      monthlyChartStyle === 'area'
                        ? 'bg-[#ddf78c] font-semibold text-[#1d2d22] shadow-2xs'
                        : 'text-[#546359] hover:text-[#1d2d22]'
                    )}
                  >
                    Area
                  </button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-6">
            {overviewQuery.isLoading ? (
              <Skeleton className="h-72 w-full rounded-lg" />
            ) : effectivePerformanceView === 'monthly' ? (
              monthlyChartData.length === 0 ? (
                <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    No monthly performance data yet
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[#546359]">
                    Create and publish posts to see 6-month production and publishing trends.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-end gap-4 text-xs text-[#546359]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#4c6b53]" />
                      Created
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#7ea86e]" />
                      Published
                    </span>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      {monthlyChartStyle === 'bar' ? (
                        <BarChart
                          data={monthlyChartData}
                          margin={{ top: 8, right: 8, left: -18, bottom: 2 }}
                        >
                          <CartesianGrid
                            stroke="#E2E8F0"
                            strokeDasharray="3 3"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="month"
                            tick={{ fill: '#64748B', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                            dy={6}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#64748B', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: '#F8FAFC' }}
                            content={<DarkReportTooltip />}
                          />
                          <Bar
                            dataKey="created"
                            name="Created"
                            fill="#4c6b53"
                            radius={[5, 5, 0, 0]}
                            maxBarSize={32}
                          />
                          <Bar
                            dataKey="published"
                            name="Published"
                            fill="#7ea86e"
                            radius={[5, 5, 0, 0]}
                            maxBarSize={32}
                          />
                        </BarChart>
                      ) : (
                        <AreaChart
                          data={monthlyChartData}
                          margin={{ top: 8, right: 8, left: -18, bottom: 2 }}
                        >
                          <defs>
                            <linearGradient id="createdFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#4c6b53" stopOpacity={0.28} />
                              <stop offset="95%" stopColor="#4c6b53" stopOpacity={0.02} />
                            </linearGradient>
                            <linearGradient id="publishedFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#7ea86e" stopOpacity={0.28} />
                              <stop offset="95%" stopColor="#7ea86e" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid
                            stroke="#E1E6DC"
                            strokeDasharray="3 3"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="month"
                            tick={{ fill: '#546359', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                            dy={6}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#546359', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip content={<DarkReportTooltip />} />
                          <Area
                            type="monotone"
                            dataKey="created"
                            name="Created"
                            stroke="#4c6b53"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#createdFill)"
                          />
                          <Area
                            type="monotone"
                            dataKey="published"
                            name="Published"
                            stroke="#7ea86e"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#publishedFill)"
                          />
                        </AreaChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </div>
              )
            ) : statusTotalCount === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  No posts found for this period
                </p>
                <p className="mt-1 max-w-xs text-xs text-[#546359]">
                  Try widening your date range to inspect status distribution.
                </p>
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={statusChartData}
                    margin={{ top: 10, right: 8, left: -18, bottom: 2 }}
                  >
                    <CartesianGrid
                      stroke="#E2E8F0"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F8FAFC' }}
                      content={<DarkReportTooltip />}
                    />
                    <Bar
                      dataKey="posts"
                      name="Posts"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={40}
                    >
                      {statusChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 2. Platform Content Distribution */}
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-[#e1e6dc] px-6 py-4">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
                <BarChart3 className="h-4 w-4 text-[#244530]" />
                <span>Platform Content Distribution</span>
              </CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#546359]">
                Post volume across social channels for {activeRangeLabel.toLowerCase()}
              </CardDescription>
            </div>
            <Badge
              variant="secondary"
              className="shrink-0 rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
            >
              {totalPlatformPosts} {totalPlatformPosts === 1 ? 'assignment' : 'assignments'}
            </Badge>
          </CardHeader>

          <CardContent className="p-6">
            {platformsQuery.isLoading ? (
              <Skeleton className="h-72 w-full rounded-lg" />
            ) : platformChartData.length === 0 || totalPlatformPosts === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  No platform activity in this date range
                </p>
                <p className="mt-1 max-w-xs text-xs text-[#546359]">
                  {isFiltered
                    ? 'No posts matched the selected date range. Switch to All time or create new channel posts.'
                    : 'Assign posts to social channels to visualize platform distribution.'}
                </p>
                {isFiltered && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleSelectPreset('all')}
                    className="mt-4 h-8 text-xs"
                  >
                    Show all time
                  </Button>
                )}
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={platformChartData}
                    margin={{ top: 10, right: 8, left: -18, bottom: 2 }}
                  >
                    <CartesianGrid
                      stroke="#E2E8F0"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F8FAFC' }}
                      content={<DarkReportTooltip />}
                    />
                    <Bar
                      dataKey="posts"
                      name="Posts"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                    >
                      {platformChartData.map((entry) => (
                        <Cell key={entry.platform} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Client-wise Content Activity Table */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="flex flex-col gap-2 border-b border-[#e1e6dc] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight text-[#1d2d22]">
              <Users className="h-4 w-4 text-[#244530]" />
              <span>Client-wise Content Activity</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Per-client content volume, pipeline stage counts, and approval rate ({activeRangeLabel.toLowerCase()})
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className="w-fit shrink-0 rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
          >
            {clientRows.length} {clientRows.length === 1 ? 'client' : 'clients'}
          </Badge>
        </CardHeader>

        <CardContent className="p-0">
          {clientsQuery.isLoading ? (
            <div className="divide-y divide-[#e1e6dc] px-6 py-3">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-8 w-8 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <Skeleton className="h-4 w-10" />
                    <Skeleton className="h-4 w-10" />
                    <Skeleton className="h-4 w-10" />
                    <Skeleton className="h-4 w-10" />
                    <Skeleton className="h-2.5 w-28 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : clientRows.length === 0 ? (
            <div className="p-6">
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                  <Users className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  No client content activity in this date range
                </p>
                <p className="mt-1 max-w-sm text-xs text-[#546359]">
                  {isFiltered
                    ? 'No client posts matched the selected window. Try switching to All time.'
                    : 'Create posts for your active client workspaces to view per-client activity.'}
                </p>
                {isFiltered && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleSelectPreset('all')}
                    className="mt-4 h-8 text-xs"
                  >
                    View all time
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f7f9f3] hover:bg-[#f7f9f3]">
                  <TableHead className="px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Client Name
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Total Posts
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Approved
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Scheduled
                  </TableHead>
                  <TableHead className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Published
                  </TableHead>
                  <TableHead className="min-w-[190px] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Approval Rate
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {clientRows.map((client) => {
                  const total = client.totalPosts ?? 0;
                  const approved = client.approvedPosts ?? 0;
                  const scheduled = client.scheduledPosts ?? 0;
                  const published = client.publishedPosts ?? 0;
                  const clearedCount = approved + scheduled + published;
                  const approvalRate =
                    total > 0 ? Math.min(100, Math.round((clearedCount / total) * 100)) : 0;

                  const indicatorTone =
                    approvalRate >= 75
                      ? '[&_[data-slot=progress-indicator]]:bg-emerald-500'
                      : approvalRate >= 40
                        ? '[&_[data-slot=progress-indicator]]:bg-[#244530]'
                        : '[&_[data-slot=progress-indicator]]:bg-amber-500';

                  return (
                    <TableRow key={client.clientId} className="border-[#e1e6dc]">
                      <TableCell className="px-6 py-3.5">
                        <Link
                          href={`/clients/${client.clientId}`}
                          className="group flex items-center gap-3"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e7f0e3] text-xs font-semibold text-[#244530] ring-1 ring-[#d5ded1]">
                            {getClientInitials(client.clientName)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#1d2d22] group-hover:text-[#244530]">
                              {client.clientName}
                            </p>
                            {client.companyName &&
                              client.companyName !== client.clientName && (
                                <p className="truncate text-xs text-[#546359]">
                                  {client.companyName}
                                </p>
                              )}
                          </div>
                        </Link>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right font-semibold text-[#1d2d22] tabular-nums">
                        {total}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right font-medium text-emerald-700 tabular-nums">
                        {approved}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right font-medium text-sky-700 tabular-nums">
                        {scheduled}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right font-medium text-[#244530] tabular-nums">
                        {published}
                      </TableCell>
                      <TableCell className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <Progress
                            value={approvalRate}
                            aria-label={`${client.clientName} approval rate ${approvalRate}%`}
                            className={cn(
                              'flex-1 [&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:bg-slate-100',
                              indicatorTone
                            )}
                          />
                          <span className="w-10 text-right text-xs font-semibold text-slate-700 tabular-nums">
                            {approvalRate}%
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
