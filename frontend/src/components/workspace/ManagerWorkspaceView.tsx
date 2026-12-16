'use client';

import { useMemo, useState } from 'react';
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
  Briefcase,
  CalendarDays,
  ClipboardCheck,
  Clock,
  Pause,
  Search,
  Square,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { AggregateLiveTimer, LiveTimer } from '@/components/timeline/LiveTimer';
import type {
  Client,
  ContentImportBatch,
  Post,
  User,
  WorkActivity,
} from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { useAgencyFeatures } from '@/hooks/useAgencyFeatures';
import { useDebounce } from '@/hooks/useDebounce';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import { useManagerClientBadge } from '@/components/clients/ClientLogo';
import {
  WorkspaceTaskCard,
  type WorkspaceTaskItem,
  formatWorkspaceDeadline,
} from '@/components/workspace/WorkspaceTaskCard';
import { TaskApprovalHistoryModal } from '@/components/workspace/TaskApprovalHistoryModal';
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

type PlannerTask = Omit<Post, 'clientId' | 'assignedTo' | 'importBatchId'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;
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
  pending: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
  in_progress: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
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
  const currentUser = useAuthStore((state) => state.user);
  const { taskApprovalEnabled } = useAgencyFeatures();
  const [showClientBadge] = useManagerClientBadge(true);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine'>('all');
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
  const debouncedSearch = useDebounce(search, 300);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});

  const [selectedTask, setSelectedTask] = useState<PlannerTask | null>(null);
  const [historyTask, setHistoryTask] = useState<WorkspaceTaskItem | null>(null);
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
        search: debouncedSearch,
      },
    ],
    queryFn: () =>
      workApi.getMyTasks({
        startDate: dateRangeFilter.startDate,
        endDate: dateRangeFilter.endDate,
        workStatus: statusFilter !== 'all' ? statusFilter : undefined,
        search: debouncedSearch.trim() || undefined,
      }),
    refetchInterval: 30000,
  });

  const taskHistoryQuery = useQuery({
    queryKey: ['work', 'task-history', selectedTask?._id],
    queryFn: () => workApi.getTaskHistory(selectedTask!._id),
    enabled: Boolean(selectedTask?._id),
  });

  const stageMutation = useMutation({
    mutationFn: ({ postId, stage }: { postId: string; stage: string }) =>
      workApi.updateTaskStatus(postId, {
        stage,
        comment: `Stage updated to ${stage}`,
      }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.stage.trim().toLowerCase() === 'posted'
          ? 'Task Posted — marked Completed & Published'
          : `Stage updated to ${vars.stage}`
      );
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      // Dashboard "Published Posts" + employee/client overview cards
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Failed to update stage')),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      postId,
      action,
      feedback,
    }: {
      postId: string;
      action: 'under_review' | 'approve' | 'reject' | 'request_changes';
      feedback?: string;
    }) => workApi.reviewTask(postId, { action, feedback }),
    onSuccess: (_res, vars) => {
      const msgMap = {
        under_review: 'Task marked Under Review',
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

  const timerMutation = useMutation({
    mutationFn: ({
      postId,
      action,
    }: {
      postId: string;
      action: 'start' | 'pause' | 'resume' | 'stop';
    }) => workApi.controlTimer(postId, action),
    onSuccess: (_res, vars) => {
      const msgMap: Record<'start' | 'pause' | 'resume' | 'stop', string> = {
        start: 'Work timer started',
        pause: 'Work timer paused',
        resume: 'Work timer resumed',
        stop: 'Work timer stopped',
      };
      toast.success(msgMap[vars.action]);
      queryClient.invalidateQueries({ queryKey: ['work'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Failed to control timer')),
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

  const clientOptions = useMemo(
    () =>
      companyStats.map((cs) => ({
        _id: cs.client._id,
        name: cs.client.name,
        companyName: cs.client.companyName,
      })),
    [companyStats]
  );

  const activeTimerTask = useMemo(
    () =>
      tasks.find(
        (t) =>
          Boolean(t.activeSessionStart) &&
          (t.activeTimerUserId === currentUser?._id ||
            t.assignedTo?._id === currentUser?._id)
      ),
    [tasks, currentUser?._id]
  );

  const totalBaseSeconds = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            t.activeTimerUserId === currentUser?._id ||
            t.assignedTo?._id === currentUser?._id
        )
        .reduce((sum, t) => sum + (t.totalWorkSeconds || 0), 0),
    [tasks, currentUser?._id]
  );

  const filteredTasks = useMemo(() => {
    let list =
      clientFilter === 'all'
        ? tasks
        : tasks.filter((t) => {
            const clId = t.clientId?._id || (typeof t.clientId === 'string' ? t.clientId : '');
            return clId === clientFilter;
          });

    if (scopeFilter === 'mine' && currentUser?._id) {
      list = list.filter((t) => t.assignedTo?._id === currentUser._id);
    }

    return [...list].sort((a, b) => {
      const ta = new Date(a.deadline || a.scheduledDate || 0).getTime();
      const tb = new Date(b.deadline || b.scheduledDate || 0).getTime();
      return ta - tb;
    });
  }, [tasks, clientFilter, scopeFilter, currentUser?._id]);

  const toggleExpandCard = (id: string) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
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
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            My Works — Day-Wise Work Planner
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[#546359]">
            <CalendarDays className="h-4 w-4 text-[#244530]" />
            Showing scheduled work for <strong className="text-slate-800">{selectedDateDisplay}</strong>
          </p>
          <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTimerTask && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-2.5 py-1.5 text-xs">
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
              <div className="min-w-0">
                <p className="max-w-[140px] truncate font-semibold text-emerald-900">
                  {activeTimerTask.title}
                </p>
              </div>
              <LiveTimer
                baseSeconds={activeTimerTask.totalWorkSeconds || 0}
                activeSessionStart={activeTimerTask.activeSessionStart}
                variant="compact"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={timerMutation.isPending}
                onClick={() =>
                  timerMutation.mutate({
                    postId: activeTimerTask._id,
                    action: 'pause',
                  })
                }
                title="Pause my timer"
                className="h-6 px-1.5 text-[11px] text-amber-700 hover:bg-amber-50"
              >
                <Pause className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={timerMutation.isPending}
                onClick={() =>
                  timerMutation.mutate({
                    postId: activeTimerTask._id,
                    action: 'stop',
                  })
                }
                title="Stop my timer"
                className="h-6 px-1.5 text-[11px] text-rose-700 hover:bg-rose-50"
              >
                <Square className="h-3 w-3" />
              </Button>
            </div>
          )}
          <div className="flex items-center gap-1.5 rounded-xl border border-[#e1e6dc] bg-[#fefffb] px-2.5 py-1.5 text-xs">
            <Clock className="h-3.5 w-3.5 text-[#244530]" />
            <span className="text-[11px] text-[#546359]">My Tracked:</span>
            <span className="font-bold text-[#1d2d22]">
              <AggregateLiveTimer
                totalBaseSeconds={totalBaseSeconds}
                activeSessionStarts={
                  activeTimerTask?.activeSessionStart
                    ? [activeTimerTask.activeSessionStart]
                    : []
                }
              />
            </span>
          </div>
          <div className="inline-flex rounded-lg border border-[#e1e6dc] bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                scopeFilter === 'all'
                  ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              }`}
            >
              All Team
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('mine')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                scopeFilter === 'mine'
                  ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              }`}
            >
              My Tasks
            </button>
          </div>
          {taskApprovalEnabled && (
            <Link href="/task-approvals">
              <Button variant="outline" size="sm" className="gap-1.5">
                <ClipboardCheck className="h-4 w-4 text-indigo-600" />
                Task Approvals
              </Button>
            </Link>
          )}
          <Link href="/monitoring">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Activity className="h-4 w-4 text-[#244530]" />
              Work Monitoring
            </Button>
          </Link>
        </div>
        <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>

      {/* KPI Strip for Selected Date */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          {
            key: 'all',
            label: 'Scheduled',
            value: stats.total,
            cardClass: 'border-[#e1e6dc] hover:border-[#e1e6dc]',
            activeClass: 'ring-2 ring-slate-400',
            labelClass: 'text-[#546359]',
            valueClass: 'text-[#1d2d22]',
          },
          {
            key: 'pending',
            label: 'Pending',
            value: stats.pending,
            cardClass: 'border-[#e1e6dc] hover:border-[#e1e6dc]',
            activeClass: 'ring-2 ring-slate-400',
            labelClass: 'text-[#546359]',
            valueClass: 'text-slate-700',
          },
          {
            key: 'in_progress',
            label: 'In Progress',
            value: stats.inProgress,
            cardClass: 'border-[#d5ded1] bg-[#e7f0e3] hover:border-[#d5ded1]',
            activeClass: 'ring-2 ring-blue-500',
            labelClass: 'text-[#244530]',
            valueClass: 'text-[#244530]',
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
        <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>

      {/* Date & Search Filter Bar */}
      <Card className="border-[#e1e6dc] shadow-2xs">
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, clients, or employees..."
              className="h-9 pl-9"
            />
            <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <ClientFilterSelect
              clients={clientOptions}
              value={clientFilter}
              onValueChange={setClientFilter}
            />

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
              <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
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
            <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
        </CardContent>
      </Card>

      {/* Flat Content-Planner-Style Task Cards */}
      {workspaceQuery.isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[74px] w-full rounded-xl" />
          ))}
          <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
      ) : filteredTasks.length === 0 ? (
        <Card className="border-[#e1e6dc]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            No scheduled tasks found for {selectedDateDisplay}.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => (
            <WorkspaceTaskCard
              key={task._id}
              task={task}
              isExpanded={Boolean(expandedCards[task._id])}
              onToggleExpand={() => toggleExpandCard(task._id)}
              showAssignee
              showClientBadgeWithLogo={showClientBadge}
              showApprovalWorkflow={taskApprovalEnabled}
              canReview={taskApprovalEnabled}
              isReviewPending={reviewMutation.isPending}
              isStatusPending={stageMutation.isPending}
              isTimerPending={timerMutation.isPending}
              onTimerAction={(action) =>
                timerMutation.mutate({ postId: task._id, action })
              }
              onStageChange={(stage) =>
                stageMutation.mutate({ postId: task._id, stage })
              }
              onReviewAction={(action, feedback) =>
                reviewMutation.mutate({
                  postId: task._id,
                  action,
                  feedback,
                })
              }
              onViewApprovalHistory={() => setHistoryTask(task)}
            />
          ))}
          <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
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
                  <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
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
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-[#546359]">Content Type</span>
                    <p className="mt-0.5 font-medium capitalize text-[#1d2d22]">
                      {selectedTask.contentFormat || selectedTask.postType}
                    </p>
                    <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
                  <div>
                    <span className="text-[#546359]">Platforms</span>
                    <p className="mt-0.5 font-medium capitalize text-[#1d2d22]">
                      {selectedTask.platforms?.length
                        ? selectedTask.platforms.join(', ')
                        : '—'}
                    </p>
                    <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
                  <div>
                    <span className="text-[#546359]">Content Plan</span>
                    <p className="mt-0.5 truncate font-medium text-[#1d2d22]">
                      {selectedTask.importBatchId?.campaignName || '—'}
                    </p>
                    <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
                  <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>

                {/* Brief */}
                {(selectedTask.description ||
                  selectedTask.shotList ||
                  selectedTask.onScreenText ||
                  selectedTask.cta ||
                  selectedTask.notes) && (
                  <div className="space-y-2 rounded-lg border border-[#e1e6dc] p-3.5 text-xs">
                    <p className="font-semibold text-slate-800">Task Brief</p>
                    {selectedTask.description && (
                      <p className="text-[#546359]">{selectedTask.description}</p>
                    )}
                    {selectedTask.shotList && (
                      <p className="text-[#546359]">
                        <span className="font-medium text-slate-800">Shot List: </span>
                        {selectedTask.shotList}
                      </p>
                    )}
                    {selectedTask.onScreenText && (
                      <p className="text-[#546359]">
                        <span className="font-medium text-slate-800">On-Screen Text: </span>
                        {selectedTask.onScreenText}
                      </p>
                    )}
                    {selectedTask.cta && (
                      <p className="text-[#546359]">
                        <span className="font-medium text-slate-800">CTA: </span>
                        {selectedTask.cta}
                      </p>
                    )}
                    {selectedTask.notes && (
                      <p className="text-[#546359]">
                        <span className="font-medium text-slate-800">Notes: </span>
                        {selectedTask.notes}
                      </p>
                    )}
                    <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
                )}

                {/* Caption / Copy */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    Caption / Copy
                  </Label>
                  <div className="whitespace-pre-wrap rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-xs text-slate-800">
                    {selectedTask.contentCopy ||
                      (selectedTask.captions
                        ? Object.values(selectedTask.captions)[0]
                        : '') ||
                      'No caption provided yet.'}
                    <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
                  <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
                <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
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
      <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
  );
}
