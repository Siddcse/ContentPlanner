'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CheckSquare,
  Search,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useAgencyFeatures } from '@/hooks/useAgencyFeatures';
import { isManager } from '@/utils/permissions';
import {
  ManagerClientBadgeToggle,
  useManagerClientBadge,
} from '@/components/clients/ClientLogo';
import type { Client, User } from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import {
  WorkspaceTaskCard,
  type WorkspaceTaskItem,
} from '@/components/workspace/WorkspaceTaskCard';
import { TaskApprovalHistoryModal } from '@/components/workspace/TaskApprovalHistoryModal';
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

export default function TaskApprovalsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isManagerUser = isManager(user?.role);
  const [showClientBadge, setShowClientBadge] = useManagerClientBadge(isManagerUser);
  const { taskApprovalEnabled, isLoading: isFeaturesLoading } = useAgencyFeatures();
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  const [approvalFilter, setApprovalFilter] = useState('submitted');
  const [clientFilter, setClientFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});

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
  }>({});

  const [historyTask, setHistoryTask] = useState<WorkspaceTaskItem | null>(null);

  const applySingleDay = (
    dateObj: Date,
    preset: 'today' | 'yesterday' | 'tomorrow' | 'custom'
  ) => {
    const str = format(dateObj, 'yyyy-MM-dd');
    setDateFilter(preset === 'custom' ? str : '');
    setMonthFilter('all');
    setDateRangeFilter({ startDate: str, endDate: str, period: preset });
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

  const approvalsQuery = useQuery({
    queryKey: [
      'work',
      'task-approvals',
      {
        approvalFilter,
        clientFilter,
        employeeFilter,
        startDate: dateRangeFilter.startDate ?? 'all',
        endDate: dateRangeFilter.endDate ?? 'all',
        search,
      },
    ],
    queryFn: () =>
      workApi.getTaskApprovals({
        approvalStatus: approvalFilter,
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        assignedTo: employeeFilter !== 'all' ? employeeFilter : undefined,
        startDate: dateRangeFilter.startDate,
        endDate: dateRangeFilter.endDate,
        search: search.trim() || undefined,
      }),
    enabled: taskApprovalEnabled,
    refetchInterval: 30000,
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      postId,
      action,
      feedback,
    }: {
      postId: string;
      action: 'under_review' | 'approve' | 'request_changes' | 'reject';
      feedback?: string;
    }) => workApi.reviewTask(postId, { action, feedback }),
    onSuccess: (_res, vars) => {
      const msgMap = {
        under_review: 'Marked Under Review',
        approve: 'Task approved successfully',
        request_changes: 'Revision requested and employee notified',
        reject: 'Task rejected with reason recorded',
      };
      toast.success(msgMap[vars.action]);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Review action failed')),
  });

  const data = approvalsQuery.data?.data;
  const summary = data?.summary ?? {
    total: 0,
    submitted: 0,
    underReview: 0,
    revisionRequired: 0,
    approved: 0,
    rejected: 0,
  };
  const tasks: WorkspaceTaskItem[] = data?.tasks ?? [];
  const clients: Array<Pick<Client, '_id' | 'name' | 'companyName'>> = data?.clients ?? [];
  const employees: Array<Pick<User, '_id' | 'name' | 'email' | 'profession'>> =
    data?.employees ?? [];

  if (!isFeaturesLoading && !taskApprovalEnabled) {
    return (
      <Card className="mx-auto mt-8 max-w-lg border-slate-200">
        <CardContent className="space-y-3 py-10 text-center">
          <CheckSquare className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="text-lg font-semibold text-slate-900">
            Task Approval Workflow is Turned OFF
          </h2>
          <p className="text-sm text-slate-500">
            Task Approvals are currently disabled by your Super Admin. Enable{' '}
            <strong>Task Approval Workflow</strong> in Settings to use this section.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            {user?.role === 'super_admin' && (
              <Link href="/settings">
                <Button size="sm">Open Super Admin Settings</Button>
              </Link>
            )}
            <Link href="/workspace">
              <Button variant="outline" size="sm">
                Back to My Works
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const kpiCards = [
    {
      key: 'submitted',
      label: 'Pending Submissions',
      value: summary.submitted,
      cardClass: 'border-amber-200 bg-amber-50/40 hover:border-amber-300',
      activeClass: 'ring-2 ring-amber-500',
      labelClass: 'text-amber-700',
      valueClass: 'text-amber-700',
    },
    {
      key: 'under_review',
      label: 'Under Review',
      value: summary.underReview,
      cardClass: 'border-indigo-200 bg-indigo-50/40 hover:border-indigo-300',
      activeClass: 'ring-2 ring-indigo-500',
      labelClass: 'text-indigo-700',
      valueClass: 'text-indigo-700',
    },
    {
      key: 'revision_required',
      label: 'Change Required',
      value: summary.revisionRequired,
      cardClass: 'border-orange-200 bg-orange-50/40 hover:border-orange-300',
      activeClass: 'ring-2 ring-orange-500',
      labelClass: 'text-orange-700',
      valueClass: 'text-orange-700',
    },
    {
      key: 'approved',
      label: 'Approved',
      value: summary.approved,
      cardClass: 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300',
      activeClass: 'ring-2 ring-emerald-500',
      labelClass: 'text-emerald-700',
      valueClass: 'text-emerald-700',
    },
    {
      key: 'rejected',
      label: 'Rejected',
      value: summary.rejected,
      cardClass: 'border-rose-200 bg-rose-50/40 hover:border-rose-300',
      activeClass: 'ring-2 ring-rose-500',
      labelClass: 'text-rose-700',
      valueClass: 'text-rose-700',
    },
    {
      key: 'all',
      label: 'All Submissions',
      value: summary.total,
      cardClass: 'border-slate-200 hover:border-slate-300',
      activeClass: 'ring-2 ring-slate-400',
      labelClass: 'text-slate-500',
      valueClass: 'text-slate-900',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            <CheckSquare className="h-3.5 w-3.5" />
            Manager Approval Queue
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Task Approvals &amp; Reviews
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review employee deliverables, request revisions, or approve tasks for your assigned clients.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManagerUser && (
            <ManagerClientBadgeToggle
              checked={showClientBadge}
              onCheckedChange={setShowClientBadge}
              id="manager-approvals-client-badge-toggle"
            />
          )}
          <Link href="/workspace">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="h-4 w-4" />
              Back to My Works
            </Button>
          </Link>
        </div>
      </div>

      {/* Status Filter KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {kpiCards.map((kpi) => {
          const isActive = approvalFilter === kpi.key;
          return (
            <Card
              key={kpi.key}
              role="button"
              tabIndex={0}
              onClick={() => setApprovalFilter(kpi.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setApprovalFilter(kpi.key);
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

      {/* Filter Bar */}
      <Card className="border-slate-200 shadow-2xs">
        <CardContent className="flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, clients, or employees..."
              className="h-9 pl-9"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <ClientFilterSelect
              clients={clients}
              value={clientFilter}
              onValueChange={setClientFilter}
            />

            <Select
              value={employeeFilter}
              onValueChange={(v) => setEmployeeFilter(v ?? 'all')}
            >
              <SelectTrigger className="h-9 w-full shrink-0 sm:w-[175px]">
                <SelectValue>
                  {employeeFilter === 'all'
                    ? 'All Employees'
                    : employees.find((e) => e._id === employeeFilter)?.name || 'Employee'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Employees</SelectItem>
                {employees.map((emp) => (
                  <SelectItem key={emp._id} value={emp._id}>
                    {emp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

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
          </div>
        </CardContent>
      </Card>

      {/* Task Approval Cards */}
      {approvalsQuery.isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[74px] w-full rounded-xl" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <Card className="border-slate-200">
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No submissions found for the selected filters.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {tasks.map((task) => (
            <WorkspaceTaskCard
              key={task._id}
              task={task}
              isExpanded={Boolean(expandedCards[task._id])}
              onToggleExpand={() =>
                setExpandedCards((prev) => ({ ...prev, [task._id]: !prev[task._id] }))
              }
              showAssignee
              showClientBadgeWithLogo={showClientBadge}
              canReview
              isReviewPending={reviewMutation.isPending}
              onReviewAction={(action, feedback) =>
                reviewMutation.mutate({ postId: task._id, action, feedback })
              }
              onViewApprovalHistory={() => setHistoryTask(task)}
            />
          ))}
        </div>
      )}

      <TaskApprovalHistoryModal task={historyTask} onClose={() => setHistoryTask(null)} />
    </div>
  );
}
