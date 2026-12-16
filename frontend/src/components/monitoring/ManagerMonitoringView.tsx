'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import {
  Briefcase,
  Building2,
  ClipboardCheck,
  Search,
} from 'lucide-react';
import { workApi } from '@/services/api';
import type { User } from '@/types';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import {
  UploadedClientLogo,
  useFailedMediaUrls,
} from '@/components/clients/ClientLogo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { resolveAvatarUrl } from '@/lib/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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

interface CompanyCardItem {
  client: {
    _id: string;
    name: string;
    companyName?: string;
    industry?: string;
    logo?: string;
    status?: string;
  };
  assignedEmployees: Array<Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role' | 'avatar'>>;
  totalPlans: number;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  submittedTasks: number;
  overdueTasks: number;
  progressPct: number;
  healthStatus: 'On Track' | 'At Risk' | 'Overdue';
}

const ACCENT_THEMES = [
  {
    iconBg: 'bg-teal-50 text-teal-600',
    bar: 'bg-cyan-500',
    pctText: 'text-cyan-600',
  },
  {
    iconBg: 'bg-indigo-50 text-indigo-600',
    bar: 'bg-indigo-500',
    pctText: 'text-indigo-600',
  },
  {
    iconBg: 'bg-sky-50 text-sky-600',
    bar: 'bg-sky-500',
    pctText: 'text-sky-600',
  },
  {
    iconBg: 'bg-violet-50 text-violet-600',
    bar: 'bg-violet-500',
    pctText: 'text-violet-600',
  },
];

const AVATAR_BG = [
  'bg-orange-100 text-orange-800',
  'bg-sky-100 text-sky-800',
  'bg-violet-100 text-violet-800',
];

const HEALTH_BADGE: Record<string, string> = {
  'On Track': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'At Risk': 'border-amber-200 bg-amber-50 text-amber-800',
  Overdue: 'border-rose-200 bg-rose-50 text-rose-700',
};

function getInitials(name?: string) {
  if (!name) return 'U';
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function ManagerMonitoringView() {
  const router = useRouter();
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const { getValidUrl, markFailed } = useFailedMediaUrls();
  const [search, setSearch] = useState('');
  const [healthFilter, setHealthFilter] = useState<string>('all');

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
  }>(() => {
    const now = new Date();
    return {
      startDate: format(startOfMonth(now), 'yyyy-MM-dd'),
      endDate: format(endOfMonth(now), 'yyyy-MM-dd'),
      period: 'month',
    };
  });

  const applySingleDay = (dateObj: Date, period: 'today' | 'yesterday' | 'tomorrow') => {
    const str = format(dateObj, 'yyyy-MM-dd');
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({ startDate: str, endDate: str, period });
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
    queryKey: [
      'work',
      'my-tasks',
      'manager-monitoring',
      dateRangeFilter.startDate ?? 'all',
      dateRangeFilter.endDate ?? 'all',
    ],
    queryFn: () =>
      workApi.getMyTasks({
        startDate: dateRangeFilter.startDate,
        endDate: dateRangeFilter.endDate,
      }),
    refetchInterval: 30000,
  });

  const data = monitoringQuery.data?.data;
  const companyStats: CompanyCardItem[] = data?.companyStats ?? [];

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companyStats.filter((item) => {
      if (healthFilter === 'needs_review' && item.submittedTasks === 0) return false;
      if (
        healthFilter !== 'all' &&
        healthFilter !== 'needs_review' &&
        item.healthStatus !== healthFilter
      ) {
        return false;
      }
      if (!q) return true;
      const clientName = (item.client.companyName || item.client.name || '').toLowerCase();
      const empNames = item.assignedEmployees
        .map((e) => e.name.toLowerCase())
        .join(' ');
      return clientName.includes(q) || empNames.includes(q);
    });
  }, [companyStats, healthFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            <ClipboardCheck className="h-3.5 w-3.5" />
            Manager Work Monitoring
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            Assigned Clients &amp; Employee Activity
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Monitor client-wise progress, assigned employees, and live task updates. Click any client for full details.
          </p>
        </div>

        <Link href="/workspace">
          <Button variant="outline" size="sm" className="gap-1.5">
            <Briefcase className="h-4 w-4 text-emerald-600" />
            My Works (Day Planner)
          </Button>
        </Link>
      </div>

      {/* Client Search & Filter */}
      <Card className="border-[#e1e6dc] shadow-2xs">
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search assigned clients or employees..."
              className="h-9 pl-9"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="w-full shrink-0 sm:w-[175px]">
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

            <Select
              value={healthFilter}
              onValueChange={(v) => setHealthFilter(v ?? 'all')}
            >
              <SelectTrigger className="h-9 w-full shrink-0 sm:w-[160px]">
                <SelectValue>
                  {healthFilter === 'all'
                    ? 'All Clients'
                    : healthFilter === 'needs_review'
                      ? 'Awaiting Review'
                      : healthFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Clients</SelectItem>
                <SelectItem value="needs_review">Awaiting Review</SelectItem>
                <SelectItem value="On Track">On Track</SelectItem>
                <SelectItem value="At Risk">At Risk</SelectItem>
                <SelectItem value="Overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Assigned Clients Overview */}
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
          <Building2 className="h-4 w-4 text-[#244530]" />
          Assigned Clients ({filteredClients.length})
        </h2>

        {monitoringQuery.isLoading ? (
          <Card className="overflow-hidden rounded-2xl border-[#e1e6dc] shadow-2xs">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#f7f9f3]">
                  <TableRow>
                    <TableHead className="w-[32%]">Client</TableHead>
                    <TableHead>Health</TableHead>
                    <TableHead>Team</TableHead>
                    <TableHead>Tasks</TableHead>
                    <TableHead className="w-[220px]">Progress</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                          <div className="space-y-1.5">
                            <Skeleton className="h-3.5 w-40" />
                            <Skeleton className="h-2.5 w-16" />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-16 rounded-full" />
                      </TableCell>
                      <TableCell>
                        <div className="flex -space-x-2">
                          <Skeleton className="h-7 w-7 rounded-full border-2 border-white" />
                          <Skeleton className="h-7 w-7 rounded-full border-2 border-white" />
                          <Skeleton className="h-7 w-7 rounded-full border-2 border-white" />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-3.5 w-24" />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Skeleton className="h-2 flex-1 rounded-full" />
                          <Skeleton className="h-3.5 w-8" />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        ) : filteredClients.length === 0 ? (
          <Card className="border-[#e1e6dc]">
            <CardContent className="py-10 text-center text-sm text-[#546359]">
              {companyStats.length === 0
                ? 'No clients are currently assigned to you.'
                : 'No assigned clients match your current search or filter.'}
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden rounded-2xl border-[#e1e6dc] shadow-2xs">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-[#f7f9f3]">
                  <TableRow>
                    <TableHead className="w-[32%]">Client</TableHead>
                    <TableHead>Health</TableHead>
                    <TableHead>Team</TableHead>
                    <TableHead>Tasks</TableHead>
                    <TableHead className="w-[220px]">Progress</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClients.map((item, idx) => {
                    const clientName = item.client.companyName || item.client.name;
                    const clientLogoUrl = getValidUrl(item.client.logo);
                    const theme = ACCENT_THEMES[idx % ACCENT_THEMES.length];
                    const visibleEmployeesList = item.assignedEmployees.slice(0, 3);
                    const extraCount = Math.max(0, item.assignedEmployees.length - 3);
                    const clientHref = `/workspace/clients/${item.client._id}`;
                    return (
                      <TableRow
                        key={item.client._id}
                        role="button"
                        tabIndex={0}
                        onClick={() => router.push(clientHref)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            router.push(clientHref);
                          }
                        }}
                        className="cursor-pointer transition-colors hover:bg-[#f7f9f3]"
                      >
                        <TableCell>
                          <div className="flex items-center gap-3 font-medium text-[#1d2d22]">
                            {clientLogoUrl ? (
                              <UploadedClientLogo
                                src={clientLogoUrl}
                                name={clientName}
                                sizeClassName="h-9 w-9 rounded-full"
                                onError={() => markFailed(clientLogoUrl)}
                              />
                            ) : (
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${theme.iconBg}`}
                              >
                                <Building2 className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{clientName}</p>
                              <p className="text-[11px] text-[#546359]">
                                {item.totalPlans} plan{item.totalPlans === 1 ? '' : 's'}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-[10px] ${HEALTH_BADGE[item.healthStatus] || ''}`}
                          >
                            {item.healthStatus}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {item.assignedEmployees.length === 0 ? (
                            <span className="text-xs text-slate-400">No team</span>
                          ) : (
                            <div className="flex items-center -space-x-2">
                              {visibleEmployeesList.map((emp, empIdx) => (
                                <Avatar
                                  key={emp._id}
                                  title={emp.name}
                                  className="h-7 w-7 border-2 border-white shadow-2xs"
                                >
                                  <AvatarImage src={resolveAvatarUrl(emp.avatar)} alt={emp.name} />
                                  <AvatarFallback
                                    className={`text-[10px] font-semibold ${
                                      AVATAR_BG[empIdx % AVATAR_BG.length]
                                    }`}
                                  >
                                    {getInitials(emp.name)}
                                  </AvatarFallback>
                                </Avatar>
                              ))}
                              {extraCount > 0 && (
                                <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-700 text-[10px] font-semibold text-white">
                                  +{extraCount}
                                </div>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-[#546359] whitespace-nowrap">
                          {item.totalTasks} total • {item.completedTasks} done
                          {item.overdueTasks > 0 ? (
                            <span className="ml-1 font-semibold text-rose-600">
                              • {item.overdueTasks} overdue
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${theme.bar}`}
                                style={{ width: `${item.progressPct}%` }}
                              />
                            </div>
                            <span className={`text-xs font-semibold ${theme.pctText}`}>
                              {item.progressPct}%
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
