'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import toast from 'react-hot-toast';
import {
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  PlayCircle,
  RotateCcw,
  Search,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { isManager } from '@/utils/permissions';
import { ManagerWorkspaceView } from '@/components/workspace/ManagerWorkspaceView';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import type { Client, ContentImportBatch, Post } from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

type WorkspaceTask = Omit<Post, 'clientId' | 'importBatchId'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  importBatchId?: Pick<ContentImportBatch, '_id' | 'campaignName' | 'dateRange' | 'brandName'>;
  isOverdue?: boolean;
};

const WORK_STATUS_BADGE: Record<string, string> = {
  pending: 'border-slate-200 bg-slate-100 text-slate-700',
  in_progress: 'border-blue-200 bg-blue-50 text-blue-700',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

function formatDeadlineSafe(dateStr?: string | null) {
  if (!dateStr) return 'No deadline';
  try {
    const parsed = parseISO(dateStr);
    const hasTime = dateStr.includes('T') && !dateStr.endsWith('T00:00:00.000Z');
    return format(parsed, hasTime ? 'MMM d, h:mm a' : 'MMM d, yyyy');
  } catch {
    return 'No deadline';
  }
}

export default function WorkspacePage() {
  const user = useAuthStore((state) => state.user);

  if (isManager(user?.role)) {
    return <ManagerWorkspaceView />;
  }

  return <EmployeeWorkspaceView />;
}

function EmployeeWorkspaceView() {
  const queryClient = useQueryClient();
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
  }>(() => ({
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
    period: 'today',
  }));

  const [clientFilter, setClientFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expandedClients, setExpandedClients] = useState<Record<string, boolean>>({});

  const applySingleDay = (
    dateObj: Date,
    preset: 'today' | 'yesterday' | 'tomorrow' | 'custom'
  ) => {
    const str = format(dateObj, 'yyyy-MM-dd');
    setDateFilter(preset === 'custom' ? str : '');
    setMonthFilter('all');
    setDateRangeFilter({
      startDate: str,
      endDate: str,
      period: preset,
    });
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

  const workspaceQuery = useQuery({
    queryKey: [
      'work',
      'my-tasks',
      {
        startDate: dateRangeFilter.startDate ?? 'all',
        endDate: dateRangeFilter.endDate ?? 'all',
        clientFilter,
        statusFilter,
        search,
      },
    ],
    queryFn: () =>
      workApi.getMyTasks({
        startDate: dateRangeFilter.startDate,
        endDate: dateRangeFilter.endDate,
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        workStatus: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
      }),
    refetchInterval: 30000,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      postId,
      workStatus,
      comment,
    }: {
      postId: string;
      workStatus: string;
      comment: string;
    }) => workApi.updateTaskStatus(postId, { workStatus, comment }),
    onSuccess: (_res, vars) => {
      const label =
        vars.workStatus === 'approved'
          ? 'Completed'
          : vars.workStatus.replace('_', ' ');
      toast.success(`Status updated to ${label}`);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Failed to update status')),
  });

  const data = workspaceQuery.data?.data;
  const assignedClients: Client[] = data?.assignedClients ?? [];
  const assignedPlans: ContentImportBatch[] = data?.assignedPlans ?? [];
  const tasks: WorkspaceTask[] = data?.tasks ?? [];
  const stats = data?.stats ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    approved: 0,
    overdue: 0,
  };

  const selectedDateDisplay = useMemo(() => {
    if (dateRangeFilter.startDate && dateRangeFilter.endDate) {
      if (dateRangeFilter.startDate === dateRangeFilter.endDate) {
        try {
          return format(parseISO(dateRangeFilter.startDate), 'MMMM d, yyyy');
        } catch {
          return dateRangeFilter.startDate;
        }
      }
      try {
        return `${format(parseISO(dateRangeFilter.startDate), 'MMM d, yyyy')} – ${format(
          parseISO(dateRangeFilter.endDate),
          'MMM d, yyyy'
        )}`;
      } catch {
        return `${dateRangeFilter.startDate} – ${dateRangeFilter.endDate}`;
      }
    }
    if (monthFilter === 'current_upcoming') return 'Current & Upcoming';
    return 'All Dates';
  }, [dateRangeFilter, monthFilter]);

  const tasksByCompany = useMemo(() => {
    const grouped = new Map<
      string,
      {
        clientId: string;
        clientName: string;
        items: WorkspaceTask[];
        planNames: string[];
      }
    >();
    for (const t of tasks) {
      const clId = t.clientId?._id || 'unassigned';
      const clName = t.clientId?.companyName || t.clientId?.name || 'General';
      const existing = grouped.get(clId) || {
        clientId: clId,
        clientName: clName,
        items: [],
        planNames: [],
      };
      existing.items.push(t);
      const planName = t.importBatchId?.campaignName;
      if (planName && !existing.planNames.includes(planName)) {
        existing.planNames.push(planName);
      }
      grouped.set(clId, existing);
    }
    return Array.from(grouped.values()).sort((a, b) => b.items.length - a.items.length);
  }, [tasks]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            <Briefcase className="h-3.5 w-3.5" />
            Employee Workspace
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            My Works — Day-Wise Work Planner
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
            <CalendarDays className="h-4 w-4 text-blue-600" />
            Showing scheduled work for{' '}
            <strong className="text-slate-800">{selectedDateDisplay}</strong>
          </p>
        </div>
      </div>

      {/* 5-Card KPI Strip (Matching Manager Workspace) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          {
            key: 'all',
            label: 'Scheduled',
            value: stats.total,
            cardClass: 'border-slate-200 hover:border-slate-300',
            activeClass: 'ring-2 ring-slate-400',
            labelClass: 'text-slate-500',
            valueClass: 'text-slate-900',
          },
          {
            key: 'pending',
            label: 'Pending',
            value: stats.pending,
            cardClass: 'border-slate-200 hover:border-slate-300',
            activeClass: 'ring-2 ring-slate-400',
            labelClass: 'text-slate-500',
            valueClass: 'text-slate-700',
          },
          {
            key: 'in_progress',
            label: 'In Progress',
            value: stats.inProgress,
            cardClass: 'border-blue-200 bg-blue-50/40 hover:border-blue-300',
            activeClass: 'ring-2 ring-blue-500',
            labelClass: 'text-blue-700',
            valueClass: 'text-blue-700',
          },
          {
            key: 'approved',
            label: 'Completed',
            value: stats.approved,
            cardClass: 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300',
            activeClass: 'ring-2 ring-emerald-500',
            labelClass: 'text-emerald-700',
            valueClass: 'text-emerald-700',
          },
          {
            key: 'overdue',
            label: 'Overdue',
            value: stats.overdue,
            cardClass: 'border-rose-200 bg-rose-50/40 hover:border-rose-300',
            activeClass: 'ring-2 ring-rose-500',
            labelClass: 'text-rose-700',
            valueClass: 'text-rose-700',
          },
        ].map((kpi) => {
          const isActive = statusFilter === kpi.key;
          return (
            <Card
              key={kpi.key}
              role="button"
              tabIndex={0}
              onClick={() =>
                setStatusFilter((prev) =>
                  kpi.key === 'all' ? 'all' : prev === kpi.key ? 'all' : kpi.key
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatusFilter((prev) =>
                    kpi.key === 'all' ? 'all' : prev === kpi.key ? 'all' : kpi.key
                  );
                }
              }}
              className={`cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md ${kpi.cardClass} ${
                isActive ? kpi.activeClass : ''
              }`}
            >
              <CardContent className="p-3.5">
                <p className={`text-xs font-medium ${kpi.labelClass}`}>{kpi.label}</p>
                <p className={`mt-1 text-2xl font-bold ${kpi.valueClass}`}>{kpi.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Compact Assigned Companies & Plans Strip */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
          <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Building2 className="h-3.5 w-3.5 text-blue-600" />
            Companies ({assignedClients.length})
          </span>
          {assignedClients.length === 0 ? (
            <span className="text-xs text-slate-400">None assigned</span>
          ) : (
            assignedClients.map((c) => {
              const active = clientFilter === c._id;
              return (
                <button
                  key={c._id}
                  type="button"
                  onClick={() =>
                    setClientFilter((prev) => (prev === c._id ? 'all' : c._id))
                  }
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                    active
                      ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500/20'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {c.companyName || c.name}
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs">
          <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <FileText className="h-3.5 w-3.5 text-indigo-600" />
            Content Plans ({assignedPlans.length})
          </span>
          {assignedPlans.length === 0 ? (
            <span className="text-xs text-slate-400">No plans for this period</span>
          ) : (
            assignedPlans.map((plan) => (
              <Badge
                key={plan._id}
                variant="outline"
                className="rounded-full border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700"
              >
                {plan.campaignName || plan.fileName} ({plan.totalPosts})
              </Badge>
            ))
          )}
        </div>
      </div>

      {/* Date & Search Filter Bar */}
      <Card className="border-slate-200 shadow-2xs">
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, clients, or copy..."
              className="h-9 pl-9"
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="w-full shrink-0 sm:w-[190px]">
              <ClientFilterSelect
                clients={assignedClients}
                value={clientFilter}
                onValueChange={setClientFilter}
                allLabel="All Companies"
                searchPlaceholder="Search company..."
                emptyText="No company found."
                className="h-9 sm:w-full"
              />
            </div>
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
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? 'all')}>
              <SelectTrigger className="h-9 w-full shrink-0 sm:w-[160px]">
                <SelectValue className="capitalize">
                  {statusFilter === 'all'
                    ? 'All Statuses'
                    : statusFilter === 'approved'
                      ? 'Completed'
                      : statusFilter.replace('_', ' ')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="approved">Completed</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Client-Wise Daily Work Sections (Matching Manager Workspace) */}
      {workspaceQuery.isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      ) : tasksByCompany.length === 0 ? (
        <Card className="border-slate-200">
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No scheduled tasks found for {selectedDateDisplay}.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {tasksByCompany.map((group) => {
            const isExpanded = expandedClients[group.clientId] ?? true;
            const overdueCount = group.items.filter((t) => t.isOverdue).length;
            const completedCount = group.items.filter(
              (t) => t.workStatus === 'approved'
            ).length;
            const inProgressCount = group.items.filter(
              (t) => t.workStatus === 'in_progress'
            ).length;
            const pendingCount = group.items.filter(
              (t) => !t.workStatus || t.workStatus === 'pending'
            ).length;

            return (
              <Card
                key={group.clientId}
                className="overflow-hidden border-slate-200 shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedClients((prev) => ({
                      ...prev,
                      [group.clientId]: !isExpanded,
                    }))
                  }
                  className="flex w-full flex-col gap-3 border-b border-slate-100 bg-slate-50/50 px-5 py-4 text-left transition hover:bg-slate-50 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[15px] font-semibold text-slate-900">
                          {group.clientName}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {selectedDateDisplay}
                        </span>
                        {group.planNames.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                            <FileText className="h-3 w-3" />
                            {group.planNames.join(', ')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Client Daily Counts + Chevron */}
                  <div className="flex flex-wrap items-center gap-2 pl-13 lg:pl-0">
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                      Total: {group.items.length}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                      Done: {completedCount}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                      In Progress: {inProgressCount}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      Pending: {pendingCount}
                    </span>
                    {overdueCount > 0 && (
                      <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                        Overdue: {overdueCount}
                      </span>
                    )}
                    <span className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>
                  </div>
                </button>

                {isExpanded && (
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="w-[54%] px-5 py-3">Task</th>
                            <th className="w-[16%] px-4 py-3">Deadline</th>
                            <th className="w-[14%] px-4 py-3">Status</th>
                            <th className="w-[16%] px-5 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.items.map((task) => {
                            const ws = task.workStatus || 'pending';
                            const statusLabel =
                              ws === 'approved' ? 'Completed' : ws.replace('_', ' ');

                            return (
                              <tr
                                key={task._id}
                                className="transition-colors hover:bg-slate-50/70"
                              >
                                <td className="px-5 py-3.5">
                                  <p className="text-sm font-semibold text-slate-900">
                                    {task.title}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium capitalize text-indigo-700">
                                      {task.contentFormat || task.postType}
                                    </span>
                                    {task.importBatchId?.campaignName && (
                                      <span className="text-[11px] text-slate-500">
                                        {task.importBatchId.campaignName}
                                      </span>
                                    )}
                                    {task.platforms?.length > 0 && (
                                      <span className="text-[11px] capitalize text-slate-400">
                                        • {task.platforms.join(', ')}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                                  {formatDeadlineSafe(task.deadline || task.scheduledDate)}
                                </td>

                                <td className="whitespace-nowrap px-4 py-3.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge
                                      variant="outline"
                                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                                        WORK_STATUS_BADGE[ws] || ''
                                      }`}
                                    >
                                      {statusLabel}
                                    </Badge>
                                    {task.isOverdue && (
                                      <Badge className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                        Overdue
                                      </Badge>
                                    )}
                                  </div>
                                </td>

                                <td className="whitespace-nowrap px-5 py-3.5 text-right">
                                  <div className="inline-flex flex-nowrap items-center justify-end">
                                    <DropdownMenu>
                                      <DropdownMenuTrigger
                                        disabled={statusMutation.isPending}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50"
                                      >
                                        Status
                                        <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end">
                                        <DropdownMenuItem
                                          disabled={ws === 'pending'}
                                          onClick={() =>
                                            statusMutation.mutate({
                                              postId: task._id,
                                              workStatus: 'pending',
                                              comment: 'Marked Pending by Employee',
                                            })
                                          }
                                        >
                                          <RotateCcw className="mr-2 h-3.5 w-3.5 text-slate-600" />
                                          Pending
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                          disabled={ws === 'in_progress'}
                                          onClick={() =>
                                            statusMutation.mutate({
                                              postId: task._id,
                                              workStatus: 'in_progress',
                                              comment: 'Marked In Progress by Employee',
                                            })
                                          }
                                        >
                                          <PlayCircle className="mr-2 h-3.5 w-3.5 text-blue-600" />
                                          In Progress
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                          disabled={ws === 'approved'}
                                          onClick={() =>
                                            statusMutation.mutate({
                                              postId: task._id,
                                              workStatus: 'approved',
                                              comment: 'Marked Complete by Employee',
                                            })
                                          }
                                        >
                                          <CheckCircle2 className="mr-2 h-3.5 w-3.5 text-emerald-600" />
                                          Complete
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
