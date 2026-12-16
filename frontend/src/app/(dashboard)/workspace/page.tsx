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
  CalendarClock,
  CalendarDays,
  Clock,
  FileText,
  Search,
} from 'lucide-react';
import { AggregateLiveTimer, LiveTimer } from '@/components/timeline/LiveTimer';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useAgencyFeatures } from '@/hooks/useAgencyFeatures';
import { useDebounce } from '@/hooks/useDebounce';
import { isManager } from '@/utils/permissions';
import { ManagerWorkspaceView } from '@/components/workspace/ManagerWorkspaceView';
import {
  WorkspaceTaskCard,
  type WorkspaceTaskItem,
} from '@/components/workspace/WorkspaceTaskCard';
import { TaskSubmitModal } from '@/components/workspace/TaskSubmitModal';
import { TaskApprovalHistoryModal } from '@/components/workspace/TaskApprovalHistoryModal';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import type { Client, ContentImportBatch, ExecutionStatus } from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/utils/cn';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

type WorkspaceTask = WorkspaceTaskItem;

export default function WorkspacePage() {
  const user = useAuthStore((state) => state.user);

  if (isManager(user?.role)) {
    return <ManagerWorkspaceView />;
  }

  return <EmployeeWorkspaceView />;
}

function EmployeeWorkspaceView() {
  const queryClient = useQueryClient();
  const { taskApprovalEnabled } = useAgencyFeatures();
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const tomorrowStr = useMemo(() => format(addDays(new Date(), 1), 'yyyy-MM-dd'), []);
  const threeDaysAheadStr = useMemo(() => format(addDays(new Date(), 3), 'yyyy-MM-dd'), []);

  const [workMode, setWorkMode] = useState<'my_work' | 'upcoming'>('my_work');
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
  const [submitTask, setSubmitTask] = useState<WorkspaceTaskItem | null>(null);
  const [historyTask, setHistoryTask] = useState<WorkspaceTaskItem | null>(null);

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
        search: debouncedSearch,
      },
    ],
    queryFn: () =>
      workApi.getMyTasks({
        startDate: dateRangeFilter.startDate,
        endDate: dateRangeFilter.endDate,
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        workStatus: statusFilter !== 'all' ? statusFilter : undefined,
        search: debouncedSearch.trim() || undefined,
      }),
    refetchInterval: 30000,
  });

  const upcomingQuery = useQuery({
    queryKey: [
      'work',
      'my-tasks',
      'upcoming-3d',
      {
        startDate: tomorrowStr,
        endDate: threeDaysAheadStr,
        clientFilter,
        statusFilter,
        search: debouncedSearch,
      },
    ],
    queryFn: () =>
      workApi.getMyTasks({
        startDate: tomorrowStr,
        endDate: threeDaysAheadStr,
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        workStatus: statusFilter !== 'all' ? statusFilter : undefined,
        search: debouncedSearch.trim() || undefined,
      }),
    refetchInterval: 30000,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      postId,
      executionStatus,
      comment,
    }: {
      postId: string;
      executionStatus: ExecutionStatus;
      comment: string;
    }) => workApi.updateTaskStatus(postId, { executionStatus, comment }),
    onSuccess: (_res, vars) => {
      const label = vars.executionStatus.replace('_', ' ');
      toast.success(`Execution status updated to ${label}`);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Failed to update status')),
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
  const assignedClients: Client[] = data?.assignedClients ?? [];
  const assignedPlans: ContentImportBatch[] = data?.assignedPlans ?? [];
  const tasks: WorkspaceTask[] = data?.tasks ?? [];
  const stats = data?.stats ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    executionCompleted: 0,
    submitted: 0,
    underReview: 0,
    revisionRequired: 0,
    approved: 0,
    rejected: 0,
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

  const upcomingTasks: WorkspaceTask[] = upcomingQuery.data?.data?.tasks ?? [];
  const upcomingCount = upcomingQuery.data?.data?.stats?.total ?? upcomingTasks.length;

  const sortedTasks = useMemo(() => {
    const source = workMode === 'upcoming' ? upcomingTasks : tasks;
    return [...source].sort((a, b) => {
      const ta = new Date(a.deadline || a.scheduledDate || 0).getTime();
      const tb = new Date(b.deadline || b.scheduledDate || 0).getTime();
      return ta - tb;
    });
  }, [workMode, tasks, upcomingTasks]);

  const upcomingWindowLabel = useMemo(() => {
    try {
      return `${format(parseISO(tomorrowStr), 'MMM d')} – ${format(
        parseISO(threeDaysAheadStr),
        'MMM d, yyyy'
      )}`;
    } catch {
      return `${tomorrowStr} – ${threeDaysAheadStr}`;
    }
  }, [tomorrowStr, threeDaysAheadStr]);

  const toggleExpandCard = (id: string) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeTimerTask = useMemo(
    () =>
      tasks.find((t) => Boolean(t.activeSessionStart)) ||
      upcomingTasks.find((t) => Boolean(t.activeSessionStart)),
    [tasks, upcomingTasks]
  );
  const totalBaseSeconds = useMemo(
    () => tasks.reduce((sum, t) => sum + (t.totalWorkSeconds || 0), 0),
    [tasks]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-semibold text-[#244530]">
            <Briefcase className="h-3.5 w-3.5" />
            Employee Workspace
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            My Works — Day-Wise Work Planner
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[#546359]">
            <CalendarDays className="h-4 w-4 text-[#244530]" />
            {workMode === 'upcoming' ? (
              <>
                Showing upcoming work for next 3 days:{' '}
                <strong className="text-[#1d2d22]">{upcomingWindowLabel}</strong>
              </>
            ) : (
              <>
                Showing scheduled work for{' '}
                <strong className="text-[#1d2d22]">{selectedDateDisplay}</strong>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTimerTask && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs">
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
              <div className="min-w-0">
                <p className="max-w-[180px] truncate font-semibold text-emerald-900">
                  {activeTimerTask.title}
                </p>
                <p className="text-[10px] text-emerald-700">Active Timer</p>
              </div>
              <LiveTimer
                baseSeconds={activeTimerTask.totalWorkSeconds || 0}
                activeSessionStart={activeTimerTask.activeSessionStart}
              />
            </div>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-[#e1e6dc] bg-[#fefffb] px-3 py-2 text-xs">
            <Clock className="h-4 w-4 text-[#244530]" />
            <div>
              <p className="text-[10px] font-medium text-[#546359]">Tracked</p>
              <p className="text-sm font-bold text-[#1d2d22]">
                <AggregateLiveTimer
                  totalBaseSeconds={totalBaseSeconds}
                  activeSessionStarts={
                    activeTimerTask?.activeSessionStart
                      ? [activeTimerTask.activeSessionStart]
                      : []
                  }
                />
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Card KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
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
            activeClass: 'ring-2 ring-[#244530]',
            labelClass: 'text-[#244530]',
            valueClass: 'text-[#244530]',
          },
          {
            key: 'execution_completed',
            label: 'Completed',
            value: stats.executionCompleted ?? stats.approved,
            cardClass: 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300',
            activeClass: 'ring-2 ring-emerald-500',
            labelClass: 'text-emerald-700',
            valueClass: 'text-emerald-700',
          },
          {
            key: 'revision_required',
            label: 'Change Required',
            value: stats.revisionRequired ?? 0,
            cardClass: 'border-orange-200 bg-orange-50/40 hover:border-orange-300',
            activeClass: 'ring-2 ring-orange-500',
            labelClass: 'text-orange-700',
            valueClass: 'text-orange-700',
          },
          {
            key: 'rejected',
            label: 'Rejected',
            value: stats.rejected ?? 0,
            cardClass: 'border-red-200 bg-red-50/50 hover:border-red-300',
            activeClass: 'ring-2 ring-red-500',
            labelClass: 'text-red-700',
            valueClass: 'text-red-700',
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

      {/* Compact Workspace Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] px-4 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1d2d22]">
            <Building2 className="h-3.5 w-3.5 text-[#244530]" />
            Assigned Companies: {assignedClients.length}
          </span>
          {clientFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setClientFilter('all')}
              className="inline-flex items-center gap-1 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-medium text-[#244530] hover:bg-[#dce8d6]"
            >
              <span>
                {assignedClients.find((c) => c._id === clientFilter)?.companyName ||
                  assignedClients.find((c) => c._id === clientFilter)?.name ||
                  'Filtered'}
              </span>
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1d2d22]">
            <FileText className="h-3.5 w-3.5 text-[#244530]" />
            Content Plans ({assignedPlans.length})
          </span>
          {assignedPlans.length === 0 ? (
            <span className="text-xs text-[#546359]">None for this period</span>
          ) : (
            assignedPlans.map((plan) => (
              <Badge
                key={plan._id}
                variant="outline"
                className="rounded-full border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-xs font-medium text-[#1d2d22]"
              >
                {plan.campaignName || plan.fileName} ({plan.totalPosts})
              </Badge>
            ))
          )}
        </div>
      </div>

      {/* Workspace Mode Tabs (My Work vs Upcoming 3-Day Advance) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e1e6dc] pb-3">
        <div className="inline-flex items-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-1">
          <button
            type="button"
            onClick={() => setWorkMode('my_work')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-xs font-medium transition-all',
              workMode === 'my_work'
                ? 'bg-[#fefffb] font-semibold text-[#1d2d22] shadow-2xs ring-1 ring-[#e1e6dc]'
                : 'text-[#546359] hover:text-[#1d2d22]'
            )}
          >
            <Briefcase className="h-3.5 w-3.5" />
            My Work
          </button>
          <button
            type="button"
            onClick={() => setWorkMode('upcoming')}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-xs font-medium transition-all',
              workMode === 'upcoming'
                ? 'bg-[#ddf78c] font-semibold text-[#1d2d22] shadow-2xs'
                : 'text-[#546359] hover:text-[#1d2d22]'
            )}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Upcoming Work
            <span
              className={cn(
                'rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums',
                workMode === 'upcoming'
                  ? 'bg-[#1d2d22]/10 text-[#1d2d22]'
                  : 'bg-[#e7f0e3] text-[#244530]'
              )}
            >
              {upcomingCount}
            </span>
          </button>
        </div>

        {workMode === 'upcoming' && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-3 py-1 text-xs font-semibold text-[#244530]">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>3-Day Advance Window: {upcomingWindowLabel}</span>
          </div>
        )}
      </div>

      {/* Balanced 12-Column Search & Filters Bar */}
      <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <CardContent className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-12 md:items-center">
          <div className={cn('relative', workMode === 'my_work' ? 'md:col-span-5' : 'md:col-span-6')}>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647367]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, clients, or copy..."
              className="h-9 border-[#d5ded1] bg-[#f7f9f3] pl-9 text-sm focus-visible:border-[#244530] focus-visible:bg-[#fefffb]"
            />
          </div>

          <div className="md:col-span-3">
            <ClientFilterSelect
              clients={assignedClients}
              value={clientFilter}
              onValueChange={setClientFilter}
              allLabel="All Companies"
              searchPlaceholder="Search company..."
              emptyText="No company found."
              className="h-9 w-full"
            />
          </div>

          {workMode === 'my_work' && (
            <div className="md:col-span-2">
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
          )}

          <div className={cn(workMode === 'my_work' ? 'md:col-span-2' : 'md:col-span-3')}>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? 'all')}>
              <SelectTrigger className="h-9 w-full">
                <SelectValue className="capitalize">
                  {statusFilter === 'all'
                    ? 'All Statuses'
                    : statusFilter === 'execution_completed' || statusFilter === 'approved'
                      ? 'Completed'
                      : statusFilter === 'revision_required'
                        ? 'Change Required'
                        : statusFilter === 'rejected'
                          ? 'Rejected'
                          : statusFilter.replace('_', ' ')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="execution_completed">Completed</SelectItem>
                <SelectItem value="revision_required">Change Required</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Flat Content-Planner-Style Task Cards */}
      {(workMode === 'upcoming' ? upcomingQuery.isLoading : workspaceQuery.isLoading) ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[74px] w-full rounded-xl" />
          ))}
        </div>
      ) : sortedTasks.length === 0 ? (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            {workMode === 'upcoming'
              ? `No upcoming tasks scheduled for the next 3 days (${upcomingWindowLabel}).`
              : `No scheduled tasks found for ${selectedDateDisplay}.`}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {sortedTasks.map((task) => (
            <WorkspaceTaskCard
              key={task._id}
              task={task}
              isExpanded={Boolean(expandedCards[task._id])}
              onToggleExpand={() => toggleExpandCard(task._id)}
              showApprovalWorkflow={taskApprovalEnabled}
              isStatusPending={statusMutation.isPending}
              isTimerPending={timerMutation.isPending}
              onTimerAction={(action) =>
                timerMutation.mutate({ postId: task._id, action })
              }
              onExecutionStatusChange={(executionStatus) => {
                const commentMap: Record<ExecutionStatus, string> = {
                  pending: 'Marked Execution Pending by Employee',
                  in_progress: 'Marked Execution In Progress by Employee',
                  completed: 'Marked Execution Completed by Employee',
                };
                statusMutation.mutate({
                  postId: task._id,
                  executionStatus,
                  comment: commentMap[executionStatus],
                });
              }}
              onSubmitWork={taskApprovalEnabled ? () => setSubmitTask(task) : undefined}
              onViewApprovalHistory={taskApprovalEnabled ? () => setHistoryTask(task) : undefined}
            />
          ))}
        </div>
      )}

      <TaskSubmitModal task={submitTask} onClose={() => setSubmitTask(null)} />
      <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
  );
}
