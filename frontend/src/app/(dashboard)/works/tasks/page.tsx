'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Pause,
  Play,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CsvImportDialog } from '@/components/common/CsvImportDialog';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useDebounce } from '@/hooks/useDebounce';
import { isManagement } from '@/utils/permissions';
import { formatDurationHMS } from '@/utils/timerHelpers';
import { LiveTimer } from '@/components/timeline/LiveTimer';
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
import type { Client, Post, User } from '@/types';

type DirectoryTask = Omit<Post, 'clientId' | 'assignedTo'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'avatar' | 'role' | 'profession'>;
  contentType?: string;
  scheduledEndDate?: string | null;
  goLiveDate?: string | null;
  firstStartedAt?: string | null;
  lastEndedAt?: string | null;
  isOverdue?: boolean;
};

interface DirectoryResponse {
  tasks: DirectoryTask[];
  summary: {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
    overdue: number;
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

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'changes_requested', label: 'Changes Requested' },
  { value: 'rejected', label: 'Rejected' },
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

function formatDateSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy');
  } catch {
    return '—';
  }
}

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM, h:mm a');
  } catch {
    return '—';
  }
}

export default function WorksTasksPage() {
  const searchParams = useSearchParams();
  const initialBatchId = searchParams.get('importBatchId') || '';
  const initialClientId = searchParams.get('clientId') || 'all';
  const initialStartDate = searchParams.get('startDate') || '';
  const initialEndDate = searchParams.get('endDate') || '';

  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const canManage = isManagement(currentUser?.role);

  const [importOpen, setImportOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [importBatchId, setImportBatchId] = useState(initialBatchId);
  const [clientId, setClientId] = useState(initialClientId);
  const [assigneeId, setAssigneeId] = useState('all');
  const [workStatus, setWorkStatus] = useState('all');
  const [hideCompleted, setHideCompleted] = useState(true);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);

  const queryParams = useMemo(
    () => ({
      page,
      limit: pageSize,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(importBatchId ? { importBatchId } : {}),
      ...(clientId !== 'all' ? { clientId } : {}),
      ...(canManage && assigneeId !== 'all' ? { assigneeId } : {}),
      ...(workStatus !== 'all' ? { workStatus } : {}),
      ...(hideCompleted && workStatus === 'all' ? { hideCompleted: 'true' } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    }),
    [
      page,
      pageSize,
      debouncedSearch,
      importBatchId,
      clientId,
      canManage,
      assigneeId,
      workStatus,
      hideCompleted,
      startDate,
      endDate,
    ]
  );

  const tasksQuery = useQuery({
    queryKey: ['work', 'tasks-directory', queryParams],
    queryFn: () => workApi.getTasksDirectory(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 15000,
    refetchInterval: 30000,
  });

  const timerMutation = useMutation({
    mutationFn: ({
      postId,
      action,
    }: {
      postId: string;
      action: 'start' | 'pause' | 'resume';
    }) => workApi.controlTimer(postId, action),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.action === 'pause' ? 'Timer paused' : 'Timer started'
      );
      queryClient.invalidateQueries({ queryKey: ['work'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Failed to update timer';
      toast.error(msg);
    },
  });

  const payload = tasksQuery.data?.data as DirectoryResponse | undefined;
  const tasks = payload?.tasks ?? [];
  const summary = payload?.summary ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    overdue: 0,
  };
  const clients = payload?.clients ?? [];
  const members = payload?.members ?? [];
  const pagination = payload?.pagination ?? { page: 1, limit: pageSize, total: 0, pages: 1 };
  const startEntry = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endEntry = Math.min(pagination.page * pagination.limit, pagination.total);

  const hasFilters =
    Boolean(search.trim()) ||
    clientId !== 'all' ||
    assigneeId !== 'all' ||
    workStatus !== 'all' ||
    !hideCompleted ||
    Boolean(startDate) ||
    Boolean(endDate);

  const clearFilters = () => {
    setSearch('');
    setClientId('all');
    setAssigneeId('all');
    setWorkStatus('all');
    setHideCompleted(true);
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleExportCsv = () => {
    if (tasks.length === 0) {
      toast.error('No tasks to export');
      return;
    }
    const headers = [
      'Task',
      'Client',
      'Type',
      'Start Date',
      'End Date',
      'Hours Logged',
      'Assigned To',
      'Status',
    ];
    const rows = tasks.map((t) => [
      `"${(t.title || '').replace(/"/g, '""')}"`,
      `"${(t.clientId?.companyName || t.clientId?.name || 'General').replace(/"/g, '""')}"`,
      t.contentFormat || t.contentType || 'post',
      formatDateSafe(t.scheduledDate),
      formatDateSafe(t.scheduledEndDate || t.goLiveDate || t.scheduledDate),
      formatDurationHMS(t.totalWorkSeconds || 0),
      `"${(t.assignedTo?.name || 'Unassigned').replace(/"/g, '""')}"`,
      (t.workStatus || 'pending').replace(/_/g, ' '),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tasks-page-${pagination.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
          {canManage && (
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
          {canManage && (
            <Link
              href="/posts/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#244530] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1d3826]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </Link>
          )}
        </div>
      </div>

      {/* Clickable KPI Summary */}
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

      {/* Filters & Table */}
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
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#546359]" />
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

            {canManage && (
              <Select
                value={assigneeId}
                onValueChange={(val) => {
                  if (val) {
                    setAssigneeId(val);
                    setPage(1);
                  }
                }}
              >
                <SelectTrigger className="h-8 min-w-[155px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                  <SelectValue>
                    {assigneeId === 'all'
                      ? 'All Members'
                      : assigneeId === 'unassigned'
                        ? 'Unassigned'
                        : members.find((m) => m._id === assigneeId)?.name ||
                          'All Members'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="start" className="max-h-64 border-[#e1e6dc] bg-[#fefffb]">
                  <SelectItem value="all" className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]">
                    All Members
                  </SelectItem>
                  <SelectItem value="unassigned" className="text-xs focus:bg-[#e7f0e3] focus:text-[#244530]">
                    Unassigned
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
              value={workStatus}
              onValueChange={(val) => {
                if (val) {
                  setWorkStatus(val);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger className="h-8 min-w-[140px] rounded-lg border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22]">
                <SelectValue>
                  {STATUS_OPTIONS.find((s) => s.value === workStatus)?.label ||
                    'All Statuses'}
                </SelectValue>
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
              placeholder="Date Range"
            />
          </div>
        </CardHeader>

        <CardContent className="space-y-3 text-xs">
          {tasksQuery.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : tasksQuery.isError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-6 text-center text-sm text-rose-700">
              Failed to load tasks.{' '}
              {(tasksQuery.error as { response?: { data?: { message?: string } } })
                ?.response?.data?.message ||
                'Please check that the backend server is up to date.'}
            </div>
          ) : tasks.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#546359]">
              No tasks found matching your current filters.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-[#e1e6dc]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wide text-[#546359]">
                      <th className="px-3 py-2.5">Task</th>
                      <th className="px-3 py-2.5">Start Date</th>
                      <th className="px-3 py-2.5">End Date</th>
                      <th className="px-3 py-2.5">Time Logged</th>
                      <th className="px-3 py-2.5">Assigned To</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e6dc] bg-[#fefffb]">
                    {tasks.map((task) => {
                      const clientLabel =
                        task.clientId?.companyName || task.clientId?.name || 'General';
                      const statusKey = task.workStatus || 'pending';
                      const isRunning = Boolean(task.activeSessionStart);
                      const isAssignedToMe =
                        String(task.assignedTo?._id || '') ===
                        String(currentUser?._id || '');
                      const canToggleTimer = isAssignedToMe || canManage;
                      const initials = (task.assignedTo?.name || 'U')
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <tr
                          key={task._id}
                          className="transition-colors hover:bg-[#f7f9f3]/70"
                        >
                          <td className="max-w-[280px] px-3 py-2.5 align-middle">
                            <p
                              className="truncate font-semibold text-[#1d2d22]"
                              title={task.title}
                            >
                              {task.title}
                            </p>
                            <p className="truncate text-[11px] text-[#546359]">
                              {clientLabel}
                            </p>
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5 text-[#546359]">
                            {formatDateSafe(task.scheduledDate)}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5">
                            <span
                              className={
                                task.isOverdue
                                  ? 'font-semibold text-rose-700'
                                  : 'text-[#546359]'
                              }
                            >
                              {formatDateSafe(
                                task.scheduledEndDate ||
                                  task.goLiveDate ||
                                  task.scheduledDate
                              )}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5">
                            {isRunning ? (
                              <LiveTimer
                                baseSeconds={task.totalWorkSeconds || 0}
                                activeSessionStart={task.activeSessionStart}
                              />
                            ) : (task.totalWorkSeconds || 0) > 0 ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#1d2d22]">
                                <Clock className="h-3 w-3 text-[#546359]" />
                                {formatDurationHMS(task.totalWorkSeconds || 0)}
                              </span>
                            ) : (
                              <span className="text-slate-400">00:00:00</span>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5">
                            {task.assignedTo ? (
                              <div className="flex items-center gap-2">
                                <Avatar className="h-6 w-6">
                                  <AvatarImage
                                    src={resolveAvatarUrl(task.assignedTo.avatar)}
                                    alt={task.assignedTo.name}
                                  />
                                  <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                                    {initials}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="font-medium text-[#1d2d22]">
                                  {task.assignedTo.name}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">Unassigned</span>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5">
                            <Badge
                              variant="outline"
                              className={`capitalize ${
                                STATUS_BADGE_MAP[statusKey] || ''
                              }`}
                            >
                              {statusKey.replace(/_/g, ' ')}
                            </Badge>
                          </td>

                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canToggleTimer && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={timerMutation.isPending}
                                  onClick={() =>
                                    timerMutation.mutate({
                                      postId: task._id,
                                      action: isRunning
                                        ? 'pause'
                                        : (task.totalWorkSeconds || 0) > 0
                                          ? 'resume'
                                          : 'start',
                                    })
                                  }
                                  className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-[11px] text-[#244530]"
                                >
                                  {isRunning ? (
                                    <>
                                      <Pause className="mr-1 h-3 w-3" />
                                      Pause
                                    </>
                                  ) : (
                                    <>
                                      <Play className="mr-1 h-3 w-3" />
                                      Start
                                    </>
                                  )}
                                </Button>
                              )}
                              <Link
                                href={`/posts/${task._id}`}
                                title="Open task details"
                                className="inline-flex h-7 items-center rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 text-[11px] font-medium text-[#1d2d22] hover:bg-[#e7f0e3]"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e1e6dc] pt-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#546359]">
                  <span>
                    Showing{' '}
                    <span className="font-semibold text-[#1d2d22]">
                      {startEntry}–{endEntry}
                    </span>{' '}
                    of{' '}
                    <span className="font-semibold text-[#1d2d22]">
                      {pagination.total}
                    </span>{' '}
                    entries
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span>Show</span>
                    <Select
                      value={String(pageSize)}
                      onValueChange={(v) => {
                        if (!v) return;
                        setPageSize(Number(v));
                        setPage(1);
                      }}
                    >
                      <SelectTrigger className="h-7 w-[68px] rounded-md border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align="start" className="border-[#e1e6dc] bg-[#fefffb]">
                        {[15, 25, 50, 100].map((size) => (
                          <SelectItem key={size} value={String(size)} className="text-xs">
                            {size}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span>entries</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#546359]">
                    Page{' '}
                    <span className="font-semibold text-[#1d2d22]">
                      {pagination.page}
                    </span>{' '}
                    of{' '}
                    <span className="font-semibold text-[#1d2d22]">
                      {pagination.pages}
                    </span>
                  </span>

                  {pagination.pages > 1 && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs"
                      >
                        <ChevronLeft className="mr-0.5 h-3.5 w-3.5" />
                        Prev
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={page >= pagination.pages}
                        onClick={() =>
                          setPage((p) => Math.min(pagination.pages, p + 1))
                        }
                        className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs"
                      >
                        Next
                        <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Tasks from CSV"
        description="Upload a CSV file with tasks. Matching client and assignee names/emails are linked automatically."
        sampleFileName="tasks-sample.csv"
        sampleHeaders={['Title', 'Client', 'Assignee', 'Priority', 'Status', 'Due Date', 'Description']}
        sampleRows={[
          ['Instagram Reel Edit', 'RSB WELLNESS', 'Mridul Vishwakarma', 'high', 'pending', '2026-12-30', 'Edit 30s reel'],
          ['Monthly Carousel Design', 'Heritage Hospital', 'Swarup Paul', 'medium', 'in_progress', '2026-12-31', ''],
        ]}
        onImport={async (rows) => {
          const res = await workApi.bulkImportTasks(rows);
          return res?.data ?? res;
        }}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['work'] });
        }}
      />
    </div>
  );
}
