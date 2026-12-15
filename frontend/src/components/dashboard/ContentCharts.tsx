'use client';

import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PLATFORMS } from '@/utils/constants';

export interface MonthlyTrendPoint {
  month: string;
  created: number;
  published: number;
}

export interface OverviewReportData {
  posts?: Record<string, number>;
  totalPosts?: number;
  totalPlannedPosts?: number;
  publishedPosts?: number;
  pendingPosts?: number;
  scheduledPosts?: number;
  draftPosts?: number;
  ideaPosts?: number;
  plannedPosts?: number;
  cancelledPosts?: number;
  completionRate?: number;
  clientsCount?: number;
  approvalsCount?: number;
  monthlyTrend?: MonthlyTrendPoint[];
}

export interface PlatformReportItem {
  platform: string;
  totalPosts: number;
}

interface ContentChartsProps {
  overview?: OverviewReportData;
  platforms?: PlatformReportItem[];
  loading?: boolean;
}

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const BAR_PALETTE = [
  '#4c6b53', // Forest Sage
  '#7ea86e', // Lime Sage
  '#244530', // Deep Forest
  '#0EA5E9', // Sky
  '#F59E0B', // Amber
  '#DC2626', // Crimson
];

const STATUS_PIE_CONFIG = [
  { key: 'idea', label: 'Idea', color: '#8B5CF6' }, // Violet
  { key: 'planned', label: 'Planned', color: '#4c6b53' }, // Forest Sage
  { key: 'draft', label: 'Draft', color: '#4b5563' }, // Charcoal Slate
  { key: 'scheduled', label: 'Scheduled', color: '#0EA5E9' }, // Sky
  { key: 'published', label: 'Published', color: '#10B981' }, // Emerald
  { key: 'cancelled', label: 'Cancelled', color: '#EF4444' }, // Rose
];

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: {
    name?: string;
    color?: string;
  };
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}

function DarkChartTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const item = payload[0];
  const title = label ?? item.name ?? item.payload?.name ?? 'Posts';
  const swatchColor = item.color ?? item.payload?.color ?? '#2563eb';

  return (
    <div className="rounded-lg border border-[#527159] bg-[#244530] px-3 py-2 text-xs text-[#fefffb] shadow-lg">
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: swatchColor }}
        />
        <span className="font-medium text-[#dae7d6]">{title}</span>
      </div>
      <div className="mt-1 flex items-baseline gap-1.5 pl-4">
        <span className="text-sm font-bold tabular-nums text-[#fefffb]">
          {item.value ?? 0}
        </span>
        <span className="text-[11px] text-[#dae7d6]">
          {item.value === 1 ? 'post' : 'posts'}
        </span>
      </div>
    </div>
  );
}

export function ContentCharts({
  overview,
  platforms = [],
  loading = false,
}: ContentChartsProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-56" />
          </CardHeader>
          <CardContent className="p-6">
            <Skeleton className="h-64 w-full rounded-lg" />
          </CardContent>
        </Card>
        <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
          <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-56" />
          </CardHeader>
          <CardContent className="p-6">
            <Skeleton className="h-64 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const barData = platforms.map((item, idx) => ({
    name: PLATFORM_LABELS[item.platform] ?? item.platform,
    posts: item.totalPosts,
    color: BAR_PALETTE[idx % BAR_PALETTE.length],
  }));

  const totalBarPosts = barData.reduce((sum, item) => sum + item.posts, 0);

  const postStats = overview?.posts ?? {};
  const pieData = STATUS_PIE_CONFIG.map((item) => ({
    name: item.label,
    value: postStats[item.key] ?? 0,
    color: item.color,
  })).filter((item) => item.value > 0);

  const totalPiePosts = pieData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Platform Distribution BarChart */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-[#e1e6dc] px-6 py-4">
          <div className="min-w-0">
            <CardTitle className="text-base font-semibold tracking-tight text-[#1d2d22]">
              Posts by Platform
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Content volume distributed across connected social channels
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className="shrink-0 rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
          >
            {totalBarPosts} {totalBarPosts === 1 ? 'post' : 'posts'}
          </Badge>
        </CardHeader>
        <CardContent className="p-6">
          {barData.length === 0 || totalBarPosts === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                <BarChart3 className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No platform data yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#546359]">
                Create and assign posts to social channels to see your distribution here.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barData}
                  margin={{ top: 10, right: 8, left: -20, bottom: 2 }}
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
                    content={<DarkChartTooltip />}
                  />
                  <Bar
                    dataKey="posts"
                    name="Posts"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                  >
                    {barData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Approval & Publishing Breakdown Donut Chart */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-[#e1e6dc] px-6 py-4">
          <div className="min-w-0">
            <CardTitle className="text-base font-semibold tracking-tight text-[#1d2d22]">
              Approval & Publishing Breakdown
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-[#546359]">
              Status distribution across approved, pending, scheduled, published, and rejected posts
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className="shrink-0 rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
          >
            {totalPiePosts} total
          </Badge>
        </CardHeader>
        <CardContent className="p-6">
          {totalPiePosts === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                <PieChartIcon className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No post status data yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#546359]">
                Submit posts for approval or schedule content to visualize pipeline stages.
              </p>
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center gap-6 sm:flex-row">
              <div className="relative h-52 w-full sm:h-60 sm:w-3/5">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={86}
                      paddingAngle={3}
                      strokeWidth={0}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<DarkChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-bold tracking-tight text-[#1d2d22] tabular-nums">
                    {totalPiePosts}
                  </span>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Posts
                  </span>
                </div>
              </div>
              <div className="flex w-full flex-col gap-2.5 sm:w-2/5">
                {STATUS_PIE_CONFIG.map((item) => {
                  const count = postStats[item.key] ?? 0;
                  const pct =
                    totalPiePosts > 0 ? Math.round((count / totalPiePosts) * 100) : 0;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between rounded-lg px-2 py-1 text-xs transition-colors hover:bg-[#f7f9f3]"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium text-[#546359]">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="text-[11px] text-slate-400">{pct}%</span>
                        <span className="font-semibold text-[#1d2d22]">{count}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
