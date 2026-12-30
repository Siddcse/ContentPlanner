'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  Search,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CsvImportDialog } from '@/components/common/CsvImportDialog';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useDebounce } from '@/hooks/useDebounce';
import { isManagement } from '@/utils/permissions';
import { formatDurationHMS, formatElapsedMinutes } from '@/utils/timerHelpers';
import { DateRangePickerButton } from '@/components/common/DateRangePickerButton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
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
import type { Client, User } from '@/types';

interface TimesheetLogRow {
  _id: string;
  postId: string;
  externalId?: string;
  rowOrder?: number | null;
  projectCode?: string;
  projectName?: string;
  taskTitle: string;
  client?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;
  employee?: Pick<User, '_id' | 'name' | 'email' | 'avatar' | 'role' | 'profession'>;
  startedAt: string;
  endedAt?: string | null;
  status: 'active' | 'paused' | 'stopped';
  grossSeconds?: number;
  durationSeconds: number;
}

interface TimesheetResponse {
  logs: TimesheetLogRow[];
  summary: {
    totalSessions: number;
    totalSeconds: number;
    totalGrossSeconds?: number;
    activeCount: number;
  };
  clients: Array<Pick<Client, '_id' | 'name' | 'companyName'>>;
  members: Array<Pick<User, '_id' | 'name' | 'role'>>;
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

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd-MM-yyyy hh:mm a');
  } catch {
    return '—';
  }
}

function formatDurationCompact(seconds?: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s === 0) return '0s';
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const remS = s % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (parts.length === 0 && remS > 0) parts.push(`${remS}s`);
  return parts.join(' ') || '0s';
}

export default function WorksTimesheetPage() {
  const currentUser = useAuthStore((s) => s.user);
  const canManage = isManagement(currentUser?.role);
  const isAdmin =
    currentUser?.role === 'super_admin' || currentUser?.role === 'agency_admin';
  const queryClient = useQueryClient();

  const [importOpen, setImportOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [clientId, setClientId] = useState('all');
  const [employeeId, setEmployeeId] = useState('all');
  const [status, setStatus] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filterKey = useMemo(
    () =>
      JSON.stringify({
        search: debouncedSearch.trim(),
        clientId,
        employeeId: isAdmin ? employeeId : 'self',
        status,
        startDate,
        endDate,
      }),
    [debouncedSearch, clientId, isAdmin, employeeId, status, startDate, endDate]
  );

  const cachedSummaryRef = useRef<{
    key: string;
    summary: TimesheetResponse['summary'];
  } | null>(null);

  const canSkipSummary =
    page > 1 && cachedSummaryRef.current?.key === filterKey;

  const queryParams = useMemo(
    () => ({
      page,
      limit,
      skipFilters: 'true',
      ...(canSkipSummary
        ? {
            skipSummary: 'true',
            cachedTotal: cachedSummaryRef.current?.summary.totalSessions ?? 0,
          }
        : {}),
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(clientId !== 'all' ? { clientId } : {}),
      ...(isAdmin && employeeId !== 'all' ? { employeeId } : {}),
      ...(status !== 'all' ? { status } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    }),
    [
      page,
      limit,
      canSkipSummary,
      debouncedSearch,
      clientId,
      isAdmin,
      employeeId,
      status,
      startDate,
      endDate,
    ]
  );

  const filtersQuery = useQuery({
    queryKey: ['work', 'timesheet', 'filters'],
    queryFn: () => workApi.getTimesheetFilters(),
    staleTime: 10 * 60 * 1000,
  });

  const timesheetQuery = useQuery({
    queryKey: ['work', 'timesheet', queryParams],
    queryFn: () => workApi.getTimesheet(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 15000,
    refetchInterval: 30000,
  });

  const payload = timesheetQuery.data?.data as TimesheetResponse | undefined;
  useEffect(() => {
    if (payload?.summary) {
      cachedSummaryRef.current = { key: filterKey, summary: payload.summary };
    }
  }, [payload?.summary, filterKey]);

  const logs = payload?.logs ?? [];
  const summary =
    payload?.summary ??
    (cachedSummaryRef.current?.key === filterKey
      ? cachedSummaryRef.current.summary
      : {
          totalSessions: 0,
          totalSeconds: 0,
          activeCount: 0,
        });
  const filterPayload = filtersQuery.data?.data as
    | Pick<TimesheetResponse, 'clients' | 'members'>
    | undefined;
  const clients = filterPayload?.clients ?? payload?.clients ?? [];
  const members = filterPayload?.members ?? payload?.members ?? [];
  const pagination = payload?.pagination ?? { page: 1, limit, total: 0, pages: 1 };

  const pageNumbers = useMemo(() => {
    const totalPages = Math.max(1, pagination.pages);
    const current = Math.min(Math.max(1, pagination.page), totalPages);
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const items: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [];
    if (current <= 4) {
      items.push(1, 2, 3, 4, 5, 'ellipsis-right', totalPages);
    } else if (current >= totalPages - 3) {
      items.push(
        1,
        'ellipsis-left',
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages
      );
    } else {
      items.push(
        1,
        'ellipsis-left',
        current - 1,
        current,
        current + 1,
        'ellipsis-right',
        totalPages
      );
    }
    return items;
  }, [pagination.page, pagination.pages]);

  const hasFilters =
    Boolean(search.trim()) ||
    clientId !== 'all' ||
    employeeId !== 'all' ||
    status !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate);

  const clearFilters = () => {
    setSearch('');
    setClientId('all');
    setEmployeeId('all');
    setStatus('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const clearMutation = useMutation({
    mutationFn: () => workApi.clearTimesheet(),
    onSuccess: () => {
      toast.success('All timesheet logs cleared');
      queryClient.invalidateQueries({ queryKey: ['work'] });
      setPage(1);
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      toast.error(err?.response?.data?.message || 'Failed to clear timesheet');
    },
  });

  const handleExportCsv = () => {
    if (logs.length === 0) {
      toast.error('No timesheet logs to export');
      return;
    }
    const headers = [
      '#',
      'Id',
      'Code',
      'Tasks',
      'Project',
      'Name',
      'Start Time',
      'End Time',
      'Total Logged',
      'Total Work Hour',
    ];
    const rows = logs.map((row, idx) => [
      String(row.rowOrder ?? (pagination.page - 1) * pagination.limit + idx + 1),
      `"${(row.externalId || '—').replace(/"/g, '""')}"`,
      `"${(row.projectCode || '--').replace(/"/g, '""')}"`,
      `"${(row.taskTitle || '').replace(/"/g, '""')}"`,
      `"${(row.client?.companyName || row.client?.name || row.projectName || '--').replace(/"/g, '""')}"`,
      `"${(row.employee?.name || 'Member').replace(/"/g, '""')}"`,
      `"${formatDateTimeSafe(row.startedAt)}"`,
      row.status === 'active' || !row.endedAt
        ? 'Active'
        : `"${formatDateTimeSafe(row.endedAt)}"`,
      formatDurationCompact(row.grossSeconds ?? row.durationSeconds),
      formatDurationCompact(row.durationSeconds),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timesheet-page-${pagination.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#1d2d22]">
            <Clock className="h-6 w-6 text-[#244530]" />
            Timesheet
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Work session logs, start/end timestamps, and total hours tracked across tasks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={clearMutation.isPending || pagination.total === 0}
                onClick={() => {
                  if (
                    window.confirm(
                      'Remove all existing timesheet logs? This cannot be undone.'
                    )
                  ) {
                    clearMutation.mutate();
                  }
                }}
                className="h-9 border-rose-200 bg-[#fefffb] text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                {clearMutation.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                Clear Timesheet
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setImportOpen(true)}
                className="h-9 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22]"
              >
                <Upload className="mr-1.5 h-3.5 w-3.5 text-[#244530]" />
                Import CSV
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="h-9 border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22]"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Clickable KPI Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => {
            setStatus('stopped');
            setPage(1);
          }}
          className="text-left focus:outline-none"
        >
          <Card
            className={`gap-0 border py-0 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
              status === 'stopped'
                ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                : 'border-[#e1e6dc] bg-[#fefffb]'
            }`}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-[#546359]">Total Time Logged</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#244530]">
                  {formatDurationHMS(summary.totalSeconds)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#546359]">
                  {formatElapsedMinutes(summary.totalSeconds)} in selected view
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530]">
                <Clock className="h-5 w-5" />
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
            className={`gap-0 border py-0 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
              status === 'active'
                ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                : 'border-[#e1e6dc] bg-[#fefffb]'
            }`}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-[#546359]">Active Timers</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {summary.activeCount}
                </p>
                <p className="mt-0.5 text-[11px] text-[#546359]">Currently running</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Timer className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatus('all');
            setPage(1);
          }}
          className="text-left focus:outline-none"
        >
          <Card
            className={`gap-0 border py-0 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
              status === 'all'
                ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                : 'border-[#e1e6dc] bg-[#fefffb]'
            }`}
          >
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-[#546359]">Total Sessions</p>
                <p className="mt-1 text-2xl font-bold text-[#1d2d22]">
                  {summary.totalSessions}
                </p>
                <p className="mt-0.5 text-[11px] text-[#546359]">Recorded work logs</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f7f9f3] text-[#244530]">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </button>
      </div>

      {/* Filters & Table */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold text-[#1d2d22]">
              Time Logs
            </CardTitle>
            {hasFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={clearFilters}
                className="h-7 text-xs text-[#546359]"
              >
                <X className="mr-1 h-3 w-3" />
                Clear
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#546359]" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search task, client, member..."
                className="h-8 border-[#e1e6dc] bg-[#fefffb] pl-8 text-xs"
              />
            </div>

            {isAdmin && (
              <Select
                value={employeeId}
                onValueChange={(val) => {
                  if (val) {
                    setEmployeeId(val);
                    setPage(1);
                  }
                }}
              >
                <SelectTrigger className="h-8 min-w-[155px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                  <SelectValue>
                    {employeeId === 'all'
                      ? 'All Members'
                      : members.find((m) => m._id === employeeId)?.name ||
                        'All Members'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" className="max-h-64 border-[#e1e6dc] bg-[#fefffb]">
                  <SelectItem value="all" className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]">
                    All Members
                  </SelectItem>
                  {members.map((m) => (
                    <SelectItem
                      key={m._id}
                      value={m._id}
                      className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]"
                    >
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select
              value={clientId}
              onValueChange={(val) => {
                if (val) {
                  setClientId(val);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className="h-8 min-w-[155px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                <SelectValue>
                  {clientId === 'all'
                    ? 'All Clients'
                    : clients.find((c) => c._id === clientId)?.companyName ||
                      clients.find((c) => c._id === clientId)?.name ||
                      'All Clients'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="max-h-64 border-[#e1e6dc] bg-[#fefffb]">
                <SelectItem value="all" className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]">
                  All Clients
                </SelectItem>
                {clients.map((cl) => (
                  <SelectItem
                    key={cl._id}
                    value={cl._id}
                    className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]"
                  >
                    {cl.companyName || cl.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={status}
              onValueChange={(val) => {
                if (val) {
                  setStatus(val);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className="h-8 min-w-[135px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                <SelectValue>
                  {SESSION_STATUS_OPTIONS.find((s) => s.value === status)?.label ||
                    'All Sessions'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="border-[#e1e6dc] bg-[#fefffb]">
                {SESSION_STATUS_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                    className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]"
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <DateRangePickerButton
              startDate={startDate}
              endDate={endDate}
              onChange={(s, e) => {
                setStartDate(s);
                setEndDate(e);
                setPage(1);
              }}
              placeholder="Date Range"
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-3 text-xs">
          {timesheetQuery.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : timesheetQuery.isError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm text-rose-700">
              Failed to load timesheet logs.{' '}
              {(timesheetQuery.error as { response?: { data?: { message?: string } } })
                ?.response?.data?.message ||
                'Please check that the backend server is up to date.'}
            </div>
          ) : logs.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#546359]">
              No work session logs found for the selected filters.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-[#e1e6dc]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[10px] font-semibold uppercase tracking-wide text-[#546359]">
                      <th className="px-2 py-2">#</th>
                      <th className="px-2 py-2">Id</th>
                      <th className="px-2 py-2">Code</th>
                      <th className="px-2 py-2">Tasks</th>
                      <th className="px-2 py-2">Project</th>
                      <th className="px-2 py-2">Name</th>
                      <th className="px-2 py-2">Start Time</th>
                      <th className="px-2 py-2">End Time</th>
                      <th className="px-2 py-2">Total Logged</th>
                      <th className="px-2 py-2 text-right">Total Work Hour</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e6dc] bg-[#fefffb] text-[11px]">
                    {logs.map((row, idx) => {
                      const rowNum =
                        row.rowOrder ?? (pagination.page - 1) * pagination.limit + idx + 1;
                      const clientLabel =
                        row.client?.companyName ||
                        row.client?.name ||
                        row.projectName ||
                        '--';
                      const empName = row.employee?.name || 'Team Member';
                      const initials = empName
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <tr
                          key={row._id || `${row.postId}-${idx}`}
                          className="transition-colors hover:bg-[#f7f9f3]/70"
                        >
                          <td className="whitespace-nowrap px-2 py-2 font-mono text-[11px] text-[#546359] tabular-nums">
                            {rowNum}
                          </td>

                          <td className="whitespace-nowrap px-2 py-2 font-mono text-[11px] font-medium text-[#1d2d22] tabular-nums">
                            {row.externalId || '—'}
                          </td>

                          <td className="max-w-[95px] truncate px-2 py-2 font-mono text-[11px] text-[#546359]" title={row.projectCode || '--'}>
                            {row.projectCode || '--'}
                          </td>

                          <td className="max-w-[180px] px-2 py-2 align-middle">
                            <p
                              className="truncate font-semibold text-[#1d2d22]"
                              title={row.taskTitle}
                            >
                              {row.taskTitle}
                            </p>
                          </td>

                          <td className="max-w-[130px] px-2 py-2 align-middle">
                            <p className="truncate text-[#546359]" title={clientLabel}>
                              {clientLabel}
                            </p>
                          </td>

                          <td className="whitespace-nowrap px-2 py-2">
                            <div className="flex items-center gap-1.5">
                              <Avatar className="h-5 w-5">
                                <AvatarImage
                                  src={resolveAvatarUrl(row.employee?.avatar)}
                                  alt={empName}
                                />
                                <AvatarFallback className="bg-[#e7f0e3] text-[9px] font-semibold text-[#244530]">
                                  {initials}
                                </AvatarFallback>
                              </Avatar>
                              <div className="max-w-[130px]">
                                <p className="truncate font-medium text-[#1d2d22]" title={empName}>{empName}</p>
                              </div>
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-2 py-2 text-[11px] text-[#546359] tabular-nums">
                            {formatDateTimeSafe(row.startedAt)}
                          </td>

                          <td className="whitespace-nowrap px-2 py-2 text-[11px] text-[#546359] tabular-nums">
                            {row.status === 'active' || !row.endedAt ? (
                              <Badge
                                variant="outline"
                                className="border-emerald-200 bg-emerald-50 px-1.5 py-0 text-[10px] text-emerald-700"
                              >
                                Active
                              </Badge>
                            ) : (
                              formatDateTimeSafe(row.endedAt)
                            )}
                          </td>

                          <td className="whitespace-nowrap px-2 py-2">
                            <span className="inline-flex items-center rounded bg-[#f7f9f3] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#546359] ring-1 ring-[#e1e6dc]">
                              {formatDurationCompact(
                                row.grossSeconds ?? row.durationSeconds
                              )}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-2 py-2 text-right">
                            <span className="inline-flex items-center rounded bg-[#e7f0e3] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#244530] ring-1 ring-[#c8dec0]">
                              {formatDurationCompact(row.durationSeconds)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2 text-xs text-[#546359]">
                  <span>Show</span>
                  <Select
                    value={String(limit)}
                    onValueChange={(val) => {
                      const nextLimit = Number(val) || 50;
                      setLimit(nextLimit);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="h-8 w-[72px] border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-[#1d2d22]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="25">25</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                  <span>entries</span>
                </div>

                <p className="text-xs text-[#546359]">
                  Showing{' '}
                  <span className="font-semibold text-[#1d2d22]">
                    {pagination.total === 0
                      ? 0
                      : ((pagination.page - 1) * pagination.limit + 1).toLocaleString()}
                  </span>{' '}
                  to{' '}
                  <span className="font-semibold text-[#1d2d22]">
                    {Math.min(
                      pagination.page * pagination.limit,
                      pagination.total
                    ).toLocaleString()}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-[#1d2d22]">
                    {pagination.total.toLocaleString()}
                  </span>{' '}
                  entries
                </p>

                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-8 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#546359]"
                  >
                    Previous
                  </Button>

                  {pageNumbers.map((item) =>
                    typeof item === 'number' ? (
                      <Button
                        key={item}
                        type="button"
                        size="sm"
                        variant={item === pagination.page ? 'default' : 'outline'}
                        onClick={() => setPage(item)}
                        className={
                          item === pagination.page
                            ? 'h-8 min-w-[32px] bg-[#244530] px-2.5 text-xs font-semibold text-white hover:bg-[#1d2d22]'
                            : 'h-8 min-w-[32px] border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#546359] hover:bg-[#f7f9f3]'
                        }
                      >
                        {item}
                      </Button>
                    ) : (
                      <span
                        key={item}
                        className="px-1.5 text-xs text-[#546359] select-none"
                      >
                        ...
                      </span>
                    )
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= pagination.pages}
                    onClick={() =>
                      setPage((p) => Math.min(pagination.pages, p + 1))
                    }
                    className="h-8 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#546359]"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Timelogs from CSV"
        description="Upload a CSV file with work sessions. Sessions are linked to matching tasks/employees and deduplicated automatically."
        sampleFileName="timesheet-sample.csv"
        sampleHeaders={[
          '#',
          'Id',
          'Code',
          'Tasks',
          'Project',
          'Name',
          'Start Time',
          'End Time',
          'Total Logged',
          'Total Work Hour',
        ]}
        sampleRows={[
          [
            '1',
            '9591',
            'HHL_SMM',
            'Fear of Root Canals vs Single-Sitting Reality',
            'Heritage Hospitals',
            'Anil Yadav',
            '29-12-2026 12:06 pm',
            'Active',
            '20m',
            '20m',
          ],
          [
            '2',
            '9590',
            'PCP_SMM',
            'PCP Daily Creatives',
            'Prayag Clay Products',
            'Mani Handa',
            '26-12-2026 01:55 pm',
            '26-12-2026 07:00 pm',
            '5h 4m',
            '1h 04m',
          ],
        ]}
        onImport={async (rows) => {
          const res = await workApi.bulkImportTimesheet(rows);
          return res?.data ?? res;
        }}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['work'] });
        }}
      />
    </div>
  );
}
