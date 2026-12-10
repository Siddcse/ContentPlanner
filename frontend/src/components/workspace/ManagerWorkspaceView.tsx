'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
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
  Activity,
  AlertCircle,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquareWarning,
  MoreVertical,
  PlayCircle,
  RotateCcw,
  Search,
  User as UserIcon,
  Users,
  XCircle,
} from 'lucide-react';
import { workApi } from '@/services/api';
import type {
  Client,
  ContentImportBatch,
  Post,
  User,
  WorkActivity,
} from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

type PlannerTask = Omit<Post, 'clientId' | 'assignedTo' | 'importBatchId'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role'>;
  importBatchId?: Pick<
    ContentImportBatch,
    '_id' | 'campaignName' | 'dateRange' | 'brandName' | 'fileName' | 'totalPosts'
  >;
  isOverdue?: boolean;
  progressPct?: number;
  latestActivity?: {
    action?: string;
    comment?: string;
    createdAt?: string;
  } | null;
};

interface CompanyStatItem {
  client: {
    _id: string;
    name: string;
    companyName?: string;
    industry?: string;
    status?: string;
  };
  assignedEmployees: Array<Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role'>>;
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

const WORK_STATUS_BADGE: Record<string, string> = {
  pending: 'border-slate-200 bg-slate-100 text-slate-700',
  in_progress: 'border-blue-200 bg-blue-50 text-blue-700',
  submitted: 'border-amber-200 bg-amber-50 text-amber-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  changes_requested: 'border-orange-200 bg-orange-50 text-orange-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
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

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, h:mm a');
  } catch {
    return '—';
  }
}

export function ManagerWorkspaceView() {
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

  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expandedClients, setExpandedClients] = useState<Record<string, boolean>>({});

  const [selectedTask, setSelectedTask] = useState<PlannerTask | null>(null);
  const [reviewActionIntent, setReviewActionIntent] = useState<
    'request_changes' | 'reject' | null
  >(null);
  const [reviewFeedback, setReviewFeedback] = useState('');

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
      'manager-planner',
      {
        startDate: dateRangeFilter.startDate ?? 'all',
        endDate: dateRangeFilter.endDate ?? 'all',
        statusFilter,
        search,
      },
    ],
    queryFn: () =>
      workApi.getMyTasks({
        startDate: dateRangeFilter.startDate,
        endDate: dateRangeFilter.endDate,
        workStatus: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
      }),
    refetchInterval: 30000,
  });

  const taskHistoryQuery = useQuery({
    queryKey: ['work', 'task-history', selectedTask?._id],
    queryFn: () => workApi.getTaskHistory(selectedTask!._id),
    enabled: Boolean(selectedTask?._id),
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
      toast.success(`Status updated to ${vars.workStatus.replace('_', ' ')}`);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      if (selectedTask && selectedTask._id === vars.postId) {
        setSelectedTask((prev) =>
          prev ? { ...prev, workStatus: vars.workStatus as PlannerTask['workStatus'] } : null
        );
      }
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Failed to update status')),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      postId,
      action,
      feedback,
    }: {
      postId: string;
      action: 'approve' | 'reject' | 'request_changes';
      feedback?: string;
    }) => workApi.reviewTask(postId, { action, feedback }),
    onSuccess: (_res, vars) => {
      const msgMap = {
        approve: 'Task approved',
        request_changes: 'Changes requested and employee notified',
        reject: 'Task rejected with reason recorded',
      };
      toast.success(msgMap[vars.action]);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setSelectedTask(null);
      setReviewActionIntent(null);
      setReviewFeedback('');
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Review failed')),
  });

  const data = workspaceQuery.data?.data;
  const companyStats: CompanyStatItem[] = data?.companyStats ?? [];
  const tasks: PlannerTask[] = data?.tasks ?? [];
  const stats = data?.stats ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    approved: 0,
    changesRequested: 0,
    rejected: 0,
    overdue: 0,
  };

  const clientSections = useMemo(() => {
    const tasksByClient = new Map<string, PlannerTask[]>();
    for (const t of tasks) {
      const clId = t.clientId?._id || (typeof t.clientId === 'string' ? t.clientId : '');
      if (!clId) continue;
      const arr = tasksByClient.get(clId) || [];
      arr.push(t);
      tasksByClient.set(clId, arr);
    }

    return companyStats
      .map((cs) => {
        const clientTasks = tasksByClient.get(cs.client._id) || [];
        const planNames = Array.from(
          new Set(
            clientTasks
              .map((t) => t.importBatchId?.campaignName || t.importBatchId?.fileName)
              .filter(Boolean)
          )
        ) as string[];

        return {
          ...cs,
          clientTasks,
          planNames,
        };
      })
      .filter((sec) => sec.clientTasks.length > 0)
      .sort((a, b) => b.clientTasks.length - a.clientTasks.length);
  }, [companyStats, tasks]);

  useEffect(() => {
    if (clientSections.length === 0) return;
    setExpandedClients((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const sec of clientSections) {
        if (next[sec.client._id] === undefined) {
          next[sec.client._id] = sec.clientTasks.length > 0;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [clientSections]);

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

  const openTaskModal = (
    task: PlannerTask,
    intent: 'request_changes' | 'reject' | null = null
  ) => {
    setSelectedTask(task);
    setReviewActionIntent(intent);
    setReviewFeedback(task.reviewFeedback || '');
  };

  const handleReviewSubmit = (action: 'approve' | 'request_changes' | 'reject') => {
    if (!selectedTask || reviewMutation.isPending) return;
    const trimmed = reviewFeedback.trim();
    if (action === 'request_changes' && !trimmed) {
      toast.error('Please enter feedback explaining what needs to be corrected.');
      return;
    }
    if (action === 'reject' && !trimmed) {
      toast.error('Please enter a rejection reason for the assigned employee.');
      return;
    }
    reviewMutation.mutate({
      postId: selectedTask._id,
      action,
      feedback: trimmed,
    });
  };

  const taskHistory: WorkActivity[] = taskHistoryQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            <Briefcase className="h-3.5 w-3.5" />
            Manager Workspace (SMM)
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            My Works — Day-Wise Work Planner
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
            <CalendarDays className="h-4 w-4 text-blue-600" />
            Showing scheduled work for <strong className="text-slate-800">{selectedDateDisplay}</strong>
          </p>
        </div>

        <Link href="/monitoring">
          <Button variant="outline" size="sm" className="gap-1.5">
            <Activity className="h-4 w-4 text-blue-600" />
            Work Monitoring
          </Button>
        </Link>
      </div>

      {/* KPI Strip for Selected Date */}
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

      {/* Date & Search Filter Bar */}
      <Card className="border-slate-200 shadow-2xs">
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, clients, or employees..."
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
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v ?? 'all')}
            >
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

      {/* Client-Wise Daily Work Sections */}
      {workspaceQuery.isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      ) : clientSections.length === 0 ? (
        <Card className="border-slate-200">
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No scheduled tasks found for {selectedDateDisplay}.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {clientSections.map((sec) => {
            const clientName = sec.client.companyName || sec.client.name;
            const isExpanded = expandedClients[sec.client._id] ?? false;
            const empNames = sec.assignedEmployees.map((e) => e.name).filter(Boolean);

            return (
              <Card
                key={sec.client._id}
                className="overflow-hidden rounded-2xl border-slate-200/90 bg-white shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedClients((prev) => ({
                      ...prev,
                      [sec.client._id]: !isExpanded,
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
                          {clientName}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {selectedDateDisplay}
                        </span>
                        {sec.planNames.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                            <FileText className="h-3 w-3" />
                            {sec.planNames.join(', ')}
                          </span>
                        )}
                      </div>
                      <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {empNames.length > 0
                          ? `Assigned: ${empNames.join(', ')}`
                          : 'No employees assigned'}
                      </p>
                    </div>
                  </div>

                  {/* Client Daily Counts + Chevron */}
                  <div className="flex flex-wrap items-center gap-2 pl-13 lg:pl-0">
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                      Total: {sec.totalTasks}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                      Done: {sec.completedTasks}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                      In Progress: {sec.inProgressTasks}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      Pending: {sec.pendingTasks}
                    </span>
                    {sec.overdueTasks > 0 && (
                      <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                        Overdue: {sec.overdueTasks}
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
                    {sec.clientTasks.length === 0 ? (
                      <p className="px-5 py-8 text-center text-xs text-slate-500">
                        No tasks scheduled for {clientName} on {selectedDateDisplay}.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="w-[42%] px-5 py-3">Task</th>
                              <th className="w-[18%] px-4 py-3">Assigned Employee</th>
                              <th className="w-[14%] px-4 py-3">Deadline</th>
                              <th className="w-[12%] px-4 py-3">Status</th>
                              <th className="w-[14%] px-5 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sec.clientTasks.map((task) => {
                              const ws = task.workStatus || 'pending';
                              const empName = task.assignedTo?.name || 'Unassigned';
                              const empInitial = empName.charAt(0).toUpperCase();
                              const statusLabel =
                                ws === 'approved' ? 'Completed' : ws.replace('_', ' ');
                              return (
                                <tr
                                  key={task._id}
                                  onClick={() => openTaskModal(task, null)}
                                  className="cursor-pointer transition-colors hover:bg-slate-50/70"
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
                                      {task.latestActivity?.comment && (
                                        <span className="max-w-[280px] truncate text-[11px] text-slate-500">
                                          • {task.latestActivity.comment}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                                    <span className="inline-flex items-center gap-2">
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                                        {empInitial}
                                      </span>
                                      <span className="truncate">{empName}</span>
                                    </span>
                                  </td>

                                  <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                                    {formatDeadlineSafe(task.deadline || task.scheduledDate)}
                                  </td>

                                  <td className="px-4 py-3.5 whitespace-nowrap">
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

                                  <td
                                    className="px-5 py-3.5 text-right whitespace-nowrap"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="inline-flex flex-nowrap items-center justify-end">
                                      <DropdownMenu>
                                        <DropdownMenuTrigger
                                          disabled={
                                            statusMutation.isPending ||
                                            reviewMutation.isPending
                                          }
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
                                                comment: 'Marked Pending by Manager',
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
                                                comment: 'Marked In Progress by Manager',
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
                                                comment: 'Marked Complete by Manager',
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
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Task Detail, Employee Update & Review Modal */}
      <Dialog
        open={Boolean(selectedTask)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedTask(null);
            setReviewActionIntent(null);
            setReviewFeedback('');
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {selectedTask && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {selectedTask.clientId?.companyName ||
                      selectedTask.clientId?.name ||
                      'Client'}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      WORK_STATUS_BADGE[selectedTask.workStatus || 'pending'] || ''
                    }
                  >
                    {(selectedTask.workStatus || 'pending').replace('_', ' ')}
                  </Badge>
                  {selectedTask.isOverdue && (
                    <Badge className="bg-rose-100 text-rose-700">Overdue</Badge>
                  )}
                </div>
                <DialogTitle className="mt-1">{selectedTask.title}</DialogTitle>
                <DialogDescription>
                  Assigned to: {selectedTask.assignedTo?.name || 'Unassigned'} • Deadline:{' '}
                  {formatDeadlineSafe(
                    selectedTask.deadline || selectedTask.scheduledDate
                  )}
                  {selectedTask.importBatchId?.campaignName
                    ? ` • Plan: ${selectedTask.importBatchId.campaignName}`
                    : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-sm">
                {/* Task Metadata */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500">Content Type</span>
                    <p className="mt-0.5 font-medium capitalize text-slate-900">
                      {selectedTask.contentFormat || selectedTask.postType}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Platforms</span>
                    <p className="mt-0.5 font-medium capitalize text-slate-900">
                      {selectedTask.platforms?.length
                        ? selectedTask.platforms.join(', ')
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Content Plan</span>
                    <p className="mt-0.5 truncate font-medium text-slate-900">
                      {selectedTask.importBatchId?.campaignName || '—'}
                    </p>
                  </div>
                </div>

                {/* Brief */}
                {(selectedTask.description ||
                  selectedTask.shotList ||
                  selectedTask.onScreenText ||
                  selectedTask.cta ||
                  selectedTask.notes) && (
                  <div className="space-y-2 rounded-lg border border-slate-200 p-3.5 text-xs">
                    <p className="font-semibold text-slate-800">Task Brief</p>
                    {selectedTask.description && (
                      <p className="text-slate-600">{selectedTask.description}</p>
                    )}
                    {selectedTask.shotList && (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-800">Shot List: </span>
                        {selectedTask.shotList}
                      </p>
                    )}
                    {selectedTask.onScreenText && (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-800">On-Screen Text: </span>
                        {selectedTask.onScreenText}
                      </p>
                    )}
                    {selectedTask.cta && (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-800">CTA: </span>
                        {selectedTask.cta}
                      </p>
                    )}
                    {selectedTask.notes && (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-800">Notes: </span>
                        {selectedTask.notes}
                      </p>
                    )}
                  </div>
                )}

                {/* Caption / Copy */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    Caption / Copy
                  </Label>
                  <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50/50 p-3 text-xs text-slate-800">
                    {selectedTask.contentCopy ||
                      (selectedTask.captions
                        ? Object.values(selectedTask.captions)[0]
                        : '') ||
                      'No caption provided yet.'}
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSelectedTask(null);
                    setReviewActionIntent(null);
                    setReviewFeedback('');
                  }}
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
