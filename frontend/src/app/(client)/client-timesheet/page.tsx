'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  Activity,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { useDebounce } from '@/hooks/useDebounce';
import { formatDurationHMS } from '@/utils/timerHelpers';
import { DateRangePickerButton } from '@/components/common/DateRangePickerButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

interface ClientTimesheetRow {
  _id: string;
  postId: string;
  taskTitle: string;
  employee?: {
    _id: string;
    name: string;
    role?: string;
    profession?: string;
  };
  startedAt: string;
  endedAt?: string | null;
  status: 'active' | 'paused' | 'stopped';
  durationSeconds: number;
}

interface ClientTimesheetResponse {
  logs: ClientTimesheetRow[];
  summary: {
    totalSessions: number;
    totalSeconds: number;
    activeCount: number;
  };
  members: Array<{
    _id: string;
    name: string;
    role?: string;
    profession?: string;
  }>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

const SESSION_STATUS_OPTIONS = [
  { value: 'all', label: 'All Sessions' },
  { value: 'active', label: 'Active Now' },
  { value: 'paused', label: 'Paused' },
  { value: 'stopped', label: 'Completed' },
];

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy, h:mm a');
  } catch {
    return '—';
  }
}

function getRoleInitials(label?: string): string {
  if (!label) return 'TM';
  const parts = label.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1]}`.toUpperCase().slice(0, 3);
  }
  return label.slice(0, 2).toUpperCase();
}

export default function ClientTimesheetPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [employeeId, setEmployeeId] = useState('all');
  const [status, setStatus] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(employeeId !== 'all' ? { employeeId } : {}),
      ...(status !== 'all' ? { status } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    }),
    [page, debouncedSearch, employeeId, status, startDate, endDate]
  );

  const timesheetQuery = useQuery({
    queryKey: ['client', 'timesheet', queryParams],
    queryFn: async () => {
      const res = await workApi.getTimesheet(queryParams);
      return (res?.data || res) as ClientTimesheetResponse;
    },
    refetchInterval: 30_000,
  });

  const data = timesheetQuery.data;
  const logs = data?.logs ?? [];
  const summary = data?.summary ?? { totalSessions: 0, totalSeconds: 0, activeCount: 0 };
  const members = data?.members ?? [];
  const pagination = data?.pagination ?? { page: 1, limit: 20, total: 0, pages: 1 };

  const hasFilters =
    Boolean(search.trim()) ||
    employeeId !== 'all' ||
    status !== 'all' ||
    Boolean(startDate || endDate);

  const clearFilters = () => {
    setSearch('');
    setEmployeeId('all');
    setStatus('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  if (timesheetQuery.isError) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load project timesheet
        </h2>
        <p className="mt-1 text-sm text-[#546359]">
          Please try refreshing to see the latest work sessions.
        </p>
        <Button
          variant="outline"
          onClick={() => timesheetQuery.refetch()}
          className="mt-4 gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(29,45,34,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Project Timesheet
            </h1>
            {summary.activeCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                {summary.activeCount} Active Now
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Live and logged work sessions by team roles working on your project.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => timesheetQuery.refetch()}
          disabled={timesheetQuery.isFetching}
          className="h-9 gap-2 border-[#e1e6dc] bg-[#fefffb] text-[#1d2d22] hover:bg-[#f7f9f3]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${timesheetQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Clickable Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => {
            setStatus('all');
            setPage(1);
          }}
          className="text-left focus:outline-none"
        >
          <Card
            className={`border shadow-[0_1px_2px_rgba(29,45,34,0.04)] transition-all hover:-translate-y-0.5 hover:shadow-sm ${
              status === 'all'
                ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                : 'border-[#e1e6dc] bg-[#fefffb]'
            }`}
          >
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#6f7e73]">
                  Total Sessions
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#1d2d22]">
                  {summary.totalSessions}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f7f9f3] text-[#244530]">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatus('stopped');
            setPage(1);
          }}
          className="text-left focus:outline-none"
        >
          <Card
            className={`border shadow-[0_1px_2px_rgba(29,45,34,0.04)] transition-all hover:-translate-y-0.5 hover:shadow-sm ${
              status === 'stopped'
                ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                : 'border-[#e1e6dc] bg-[#fefffb]'
            }`}
          >
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#6f7e73]">
                  Total Time Logged
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#1d2d22]">
                  {formatDurationHMS(summary.totalSeconds)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530]">
                <Timer className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatus('active');
            setPage(1);
          }}
          className="text-left focus:outline-none"
        >
          <Card
            className={`border shadow-[0_1px_2px_rgba(29,45,34,0.04)] transition-all hover:-translate-y-0.5 hover:shadow-sm ${
              status === 'active'
                ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                : 'border-[#e1e6dc] bg-[#fefffb]'
            }`}
          >
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#6f7e73]">
                  Active Team Roles
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#1d2d22]">
                  {members.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Users className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>
      </div>

      {/* Filters */}
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6f7e73]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search task or role (e.g. Designer 1)..."
              className="h-9 border-[#e1e6dc] bg-[#fefffb] pl-9 text-sm"
            />
          </div>

          <Select
            value={employeeId}
            onValueChange={(v) => {
              setEmployeeId(v ?? 'all');
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-[180px] border-[#e1e6dc] bg-[#fefffb] text-sm">
              <SelectValue placeholder="All Team Roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Team Roles</SelectItem>
              {members.map((m) => (
                <SelectItem key={m._id} value={m._id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v ?? 'all');
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 w-[160px] border-[#e1e6dc] bg-[#fefffb] text-sm">
              <SelectValue placeholder="All Sessions" />
            </SelectTrigger>
            <SelectContent>
              {SESSION_STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <DateRangePickerButton
            startDate={startDate}
            endDate={endDate}
            onChange={(nextStart, nextEnd) => {
              setStartDate(nextStart);
              setEndDate(nextEnd);
              setPage(1);
            }}
          />

          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="h-9 gap-1 text-xs text-[#546359]"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Timesheet Table */}
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <CardHeader className="border-b border-[#e1e6dc] py-3.5">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
            <Activity className="h-4 w-4 text-[#244530]" />
            Work Sessions ({pagination.total})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {timesheetQuery.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Clock className="h-9 w-9 text-[#9ca89f]" />
              <p className="mt-3 text-sm font-medium text-[#1d2d22]">
                No work sessions recorded yet
              </p>
              <p className="mt-1 text-xs text-[#546359]">
                When the team starts working on your tasks, live and completed sessions appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                  <tr>
                    <th className="px-4 py-3">Team Role</th>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Started</th>
                    <th className="px-4 py-3">Ended</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ea]">
                  {logs.map((row) => {
                    const roleName = row.employee?.name || 'Team Member';
                    return (
                      <tr
                        key={row._id}
                        className="transition-colors hover:bg-[#f7f9f3]/70"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d5ded1] bg-[#e7f0e3] text-xs font-bold text-[#244530]">
                              {getRoleInitials(roleName)}
                            </div>
                            <span className="font-medium text-[#1d2d22]">
                              {roleName}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/client-posts/${row.postId}`}
                            className="font-medium text-[#244530] hover:underline"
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
                          {row.status === 'active' ? (
                            <Badge className="border-emerald-200 bg-emerald-50 text-[11px] font-medium text-emerald-700">
                              <span className="mr-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                              Active
                            </Badge>
                          ) : row.status === 'paused' ? (
                            <Badge
                              variant="outline"
                              className="border-amber-200 bg-amber-50 text-[11px] font-medium text-amber-800"
                            >
                              Paused
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-medium text-[#546359]"
                            >
                              Completed
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#1d2d22]">
                          {formatDurationHMS(row.durationSeconds)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t border-[#e1e6dc] px-4 py-3 text-xs text-[#546359]">
              <span>
                Page {pagination.page} of {pagination.pages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 border-[#e1e6dc] px-2.5"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.pages}
                  onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                  className="h-8 border-[#e1e6dc] px-2.5"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
