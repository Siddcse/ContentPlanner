'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { endOfMonth, format, parseISO, startOfMonth } from 'date-fns';
import {
  AlertCircle,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { importsApi, workApi } from '@/services/api';
import { useDebounce } from '@/hooks/useDebounce';
import { formatDurationHMS } from '@/utils/timerHelpers';
import { LiveTimer } from '@/components/timeline/LiveTimer';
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

interface ClientDirectoryTask {
  _id: string;
  title: string;
  contentType?: string;
  workStatus?: string;
  status: string;
  scheduledDate?: string | null;
  scheduledEndDate?: string | null;
  goLiveDate?: string | null;
  activeSessionStart?: string | null;
  totalWorkSeconds?: number;
  firstStartedAt?: string | null;
  lastEndedAt?: string | null;
  isOverdue?: boolean;
  assignedTo?: {
    _id: string;
    name: string;
    role?: string;
    profession?: string;
  } | null;
}

interface ClientDirectoryResponse {
  tasks: ClientDirectoryTask[];
  summary: {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
    overdue: number;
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

interface ImportBatchItem {
  _id: string;
  campaignName?: string;
  fileName?: string;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'submitted', label: 'In Review' },
  { value: 'approved', label: 'Completed' },
  { value: 'changes_requested', label: 'In Revision' },
  { value: 'overdue', label: 'Overdue' },
];

const STATUS_BADGE_MAP: Record<string, string> = {
  pending: 'border-slate-200 bg-slate-50 text-slate-700',
  in_progress: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  submitted: 'border-amber-200 bg-amber-50 text-amber-700',
  approved: 'border-[#c8dec0] bg-[#e7f0e3] text-[#244530]',
  changes_requested: 'border-orange-200 bg-orange-50 text-orange-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

const STATUS_LABEL_MAP: Record<string, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  submitted: 'In Review',
  approved: 'Completed',
  changes_requested: 'In Revision',
  rejected: 'On Hold',
};

function formatDateSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy');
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

export default function ClientTasksPage() {
  const searchParams = useSearchParams();
  const initialBatch = searchParams.get('batchId') || 'all';
  const initialMonth = searchParams.get('month') || '';
  const initialWorkStatus = searchParams.get('workStatus') || 'all';

  const initialDates = useMemo(() => {
    if (!initialMonth) return { start: '', end: '' };
    try {
      const base = parseISO(`${initialMonth}-01`);
      return {
        start: format(startOfMonth(base), 'yyyy-MM-dd'),
        end: format(endOfMonth(base), 'yyyy-MM-dd'),
      };
    } catch {
      return { start: '', end: '' };
    }
  }, [initialMonth]);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [importBatchId, setImportBatchId] = useState(initialBatch);
  const [assigneeId, setAssigneeId] = useState('all');
  const [workStatus, setWorkStatus] = useState(initialWorkStatus);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [startDate, setStartDate] = useState(initialDates.start);
  const [endDate, setEndDate] = useState(initialDates.end);

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(importBatchId !== 'all' ? { importBatchId } : {}),
      ...(assigneeId !== 'all' ? { assigneeId } : {}),
      ...(workStatus !== 'all' ? { workStatus } : {}),
      ...(hideCompleted ? { hideCompleted: true } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    }),
    [
      page,
      debouncedSearch,
      importBatchId,
      assigneeId,
      workStatus,
      hideCompleted,
      startDate,
      endDate,
    ]
  );

  const directoryQuery = useQuery({
    queryKey: ['client', 'tasks-directory', queryParams],
    queryFn: async () => {
      const res = await workApi.getTasksDirectory(queryParams);
      return (res?.data || res) as ClientDirectoryResponse;
    },
    refetchInterval: 30_000,
  });

  const batchesQuery = useQuery({
    queryKey: ['client-tasks-batches'],
    queryFn: async () => {
      const res = await importsApi.getBatches();
      return (res?.data || []) as ImportBatchItem[];
    },
  });

  const data = directoryQuery.data;
  const tasks = data?.tasks ?? [];
  const summary = data?.summary ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    overdue: 0,
  };
  const members = data?.members ?? [];
  const pagination = data?.pagination ?? { page: 1, limit: 20, total: 0, pages: 1 };
  const batches: ImportBatchItem[] = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const hasFilters =
    Boolean(search.trim()) ||
    importBatchId !== 'all' ||
    assigneeId !== 'all' ||
    workStatus !== 'all' ||
    hideCompleted ||
    Boolean(startDate || endDate);

  const clearFilters = () => {
    setSearch('');
    setImportBatchId('all');
    setAssigneeId('all');
    setWorkStatus('all');
    setHideCompleted(false);
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleExportCsv = () => {
    const headers = [
      'Task Title',
      'Assigned Role',
      'Scheduled Date',
      'Status',
      'Time Logged',
    ];
    const rows = tasks.map((t) => [
      t.title,
      t.assignedTo?.name || 'Team Assigned',
      formatDateSafe(t.scheduledDate),
      STATUS_LABEL_MAP[t.workStatus || 'pending'] || t.workStatus || 'Pending',
      formatDurationHMS(t.totalWorkSeconds || 0),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `client-tasks-page-${pagination.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedProjectLabel =
    importBatchId === 'all'
      ? 'All Projects'
      : batches.find((b) => b._id === importBatchId)?.campaignName ||
        batches.find((b) => b._id === importBatchId)?.fileName ||
        'Selected Project';

  const selectedRoleLabel =
    assigneeId === 'all'
      ? 'All Roles'
      : members.find((m) => m._id === assigneeId)?.name || 'All Roles';

  const selectedStatusLabel =
    STATUS_OPTIONS.find((s) => s.value === workStatus)?.label || 'All Statuses';

  if (directoryQuery.isError) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load tasks
        </h2>
        <p className="mt-1 text-sm text-[#546359]">
          Please try refreshing to see the latest project deliverables.
        </p>
        <Button
          variant="outline"
          onClick={() => directoryQuery.refetch()}
          className="mt-4 gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#1d2d22]">
            <CheckSquare className="h-6 w-6 text-[#244530]" />
            Tasks
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Track deliverables, due dates, logged time, and task statuses in one place.
          </p>
        </div>

        <div className="flex items-center gap-2">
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
          <Link
            href="/client-posts/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#244530] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1d3826]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Task
          </Link>
        </div>
      </div>

      {/* 5 Clickable KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Total Tasks', value: summary.total, statusKey: 'all', tone: 'text-[#1d2d22]' },
          { label: 'Pending', value: summary.pending, statusKey: 'pending', tone: 'text-slate-700' },
          { label: 'In Progress', value: summary.inProgress, statusKey: 'in_progress', tone: 'text-emerald-700' },
          { label: 'Completed', value: summary.completed, statusKey: 'approved', tone: 'text-[#244530]' },
          { label: 'Overdue', value: summary.overdue, statusKey: 'overdue', tone: 'text-rose-700' },
        ].map((kpi) => {
          const isActive = workStatus === kpi.statusKey;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => {
                setWorkStatus(kpi.statusKey);
                setHideCompleted(false);
                setPage(1);
              }}
              className="text-left focus:outline-none"
            >
              <Card
                className={`gap-0 border py-0 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                  isActive
                    ? 'border-[#244530] bg-[#f7f9f3] ring-1 ring-[#244530]/20'
                    : 'border-[#e1e6dc] bg-[#fefffb]'
                }`}
              >
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-[#546359]">{kpi.label}</p>
                  <p className={`mt-1 text-2xl font-bold ${kpi.tone}`}>{kpi.value}</p>
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Task Directory Table */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold text-[#1d2d22]">
              Task Directory
            </CardTitle>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setHideCompleted((v) => !v);
                  setPage(1);
                }}
                className={`h-7 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                  hideCompleted
                    ? 'border-[#244530] bg-[#e7f0e3] text-[#244530]'
                    : 'border-[#e1e6dc] bg-[#f7f9f3] text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                {hideCompleted ? 'Hiding Completed' : 'Hide Completed'}
              </button>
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
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#546359]" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search task title..."
                className="h-8 border-[#e1e6dc] bg-[#fefffb] pl-8 text-xs"
              />
            </div>

            <Select
              value={importBatchId}
              onValueChange={(val) => {
                if (val) {
                  setImportBatchId(val);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className="h-8 w-[190px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                <SelectValue>
                  <span className="truncate">{selectedProjectLabel}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent
                align="start"
                sideOffset={6}
                className="max-h-64 w-max min-w-[220px] max-w-[360px] border-[#e1e6dc] bg-[#fefffb]"
              >
                <SelectItem value="all" className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]">
                  All Projects
                </SelectItem>
                {batches.map((b) => (
                  <SelectItem
                    key={b._id}
                    value={b._id}
                    className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]"
                  >
                    {b.campaignName?.trim() || b.fileName || 'Monthly Project'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={assigneeId}
              onValueChange={(val) => {
                if (val) {
                  setAssigneeId(val);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className="h-8 min-w-[150px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                <SelectValue>{selectedRoleLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="max-h-64 border-[#e1e6dc] bg-[#fefffb]">
                <SelectItem value="all" className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]">
                  All Roles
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

            <Select
              value={workStatus}
              onValueChange={(val) => {
                if (val) {
                  setWorkStatus(val);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className="h-8 min-w-[145px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                <SelectValue>{selectedStatusLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent align="start" className="border-[#e1e6dc] bg-[#fefffb]">
                {STATUS_OPTIONS.map((opt) => (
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
              className="h-8 text-xs"
            />
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {directoryQuery.isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <CheckSquare className="h-9 w-9 text-[#9ca89f]" />
              <p className="mt-3 text-sm font-medium text-[#1d2d22]">
                No tasks match your filters
              </p>
              <p className="mt-1 text-xs text-[#546359]">
                Try clearing filters or selecting a different date range.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-y border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                  <tr>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Assigned Role</th>
                    <th className="px-4 py-3">Scheduled Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Time Logged</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ea]">
                  {tasks.map((task) => {
                    const ws = task.workStatus || 'pending';
                    const roleName = task.assignedTo?.name || 'Team Assigned';
                    const isRunning = Boolean(task.activeSessionStart);
                    return (
                      <tr
                        key={task._id}
                        className="transition-colors hover:bg-[#f7f9f3]/70"
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/client-posts/${task._id}`}
                            className="font-medium text-[#1d2d22] hover:text-[#244530] hover:underline"
                          >
                            {task.title}
                          </Link>
                          {task.contentType && (
                            <p className="text-[11px] text-[#6f7e73]">
                              {task.contentType}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#d5ded1] bg-[#e7f0e3] text-[10px] font-bold text-[#244530]">
                              {getRoleInitials(roleName)}
                            </span>
                            <span className="text-xs font-medium text-[#1d2d22]">
                              {roleName}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#546359]">
                          <span>{formatDateSafe(task.scheduledDate)}</span>
                          {task.isOverdue && (
                            <Badge
                              variant="outline"
                              className="ml-2 border-rose-200 bg-rose-50 text-[10px] text-rose-700"
                            >
                              Overdue
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={`rounded-full text-[11px] font-medium ${
                              STATUS_BADGE_MAP[ws] || STATUS_BADGE_MAP.pending
                            }`}
                          >
                            {STATUS_LABEL_MAP[ws] || ws}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#1d2d22]">
                          {isRunning && task.activeSessionStart ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-700">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                              <LiveTimer
                                activeSessionStart={task.activeSessionStart}
                                baseSeconds={task.totalWorkSeconds || 0}
                                variant="compact"
                              />
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#546359]">
                              <Clock className="h-3 w-3" />
                              {formatDurationHMS(task.totalWorkSeconds || 0)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/client-posts/${task._id}`}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs font-medium text-[#1d2d22] hover:bg-[#f7f9f3]"
                          >
                            Details
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t border-[#e1e6dc] px-4 py-3 text-xs text-[#546359]">
              <span>
                Page {pagination.page} of {pagination.pages} ({pagination.total} tasks)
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
