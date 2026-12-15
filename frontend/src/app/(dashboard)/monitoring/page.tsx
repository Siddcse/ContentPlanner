'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  Loader2,
  Radio,
  Search,
  XCircle,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { isManager } from '@/utils/permissions';
import { ManagerMonitoringView } from '@/components/monitoring/ManagerMonitoringView';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import type { Client, Post, User, WorkActivity } from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

type MonitoringTask = Omit<Post, 'clientId' | 'assignedTo'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession'>;
  isOverdue?: boolean;
};

interface EmployeeStatRow {
  employee: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

interface CompanyStatRow {
  client: Pick<Client, '_id' | 'name' | 'companyName'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  overdue: number;
  progressPct: number;
}

const WORK_STATUS_BADGE: Record<string, string> = {
  pending: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
  in_progress: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
  submitted: 'border-amber-200 bg-amber-50 text-amber-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  changes_requested: 'border-orange-200 bg-orange-50 text-orange-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatDateSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

function formatTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'h:mm a');
  } catch {
    return '—';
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

export default function MonitoringPage() {
  const currentUser = useAuthStore((state) => state.user);

  if (isManager(currentUser?.role)) {
    return <ManagerMonitoringView />;
  }

  return <AdminMonitoringPage />;
}

function AdminMonitoringPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);

  const [employeeFilter, setEmployeeFilter] = useState('all');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const empParam = params.get('employeeId');
    const statusParam = params.get('status');
    if (empParam) {
      setEmployeeFilter(empParam);
    }
    if (statusParam) {
      setStatusFilter(statusParam);
      setActiveTab('tasks');
    }
  }, []);
  const [clientFilter, setClientFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('tasks');
  const [search, setSearch] = useState('');

  const [reviewTarget, setReviewTarget] = useState<MonitoringTask | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [historyEmployee, setHistoryEmployee] = useState<EmployeeStatRow['employee'] | null>(null);
  const [memberPresenceFilter, setMemberPresenceFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [memberSearch, setMemberSearch] = useState('');

  const openReviewModal = (task: MonitoringTask) => {
    setReviewTarget(task);
    setReviewFeedback('');
  };

  const monitoringQuery = useQuery({
    queryKey: [
      'work',
      'monitoring',
      { employeeFilter, clientFilter, statusFilter, search },
    ],
    queryFn: () =>
      workApi.getMonitoring({
        assignedTo: employeeFilter !== 'all' ? employeeFilter : undefined,
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        workStatus: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
      }),
  });

  const employeeHistoryQuery = useQuery({
    queryKey: ['work', 'employee-history', historyEmployee?._id],
    queryFn: () => workApi.getEmployeeHistory(historyEmployee!._id),
    enabled: Boolean(historyEmployee?._id),
  });

  const taskHistoryQuery = useQuery({
    queryKey: ['work', 'task-history', reviewTarget?._id],
    queryFn: () => workApi.getTaskHistory(reviewTarget!._id),
    enabled: Boolean(reviewTarget?._id),
  });

  const liveFeedQuery = useQuery({
    queryKey: ['work', 'live-feed', { employeeFilter, clientFilter }],
    queryFn: () =>
      workApi.getLiveFeed({
        employeeId: employeeFilter !== 'all' ? employeeFilter : undefined,
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        limit: 80,
      }),
    enabled: activeTab === 'timeline',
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
    onSuccess: () => {
      toast.success('Review saved');
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setReviewTarget(null);
      setReviewFeedback('');
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Review failed')),
  });

  const handleReviewSubmit = (action: 'approve' | 'reject' | 'request_changes') => {
    if (!reviewTarget || reviewMutation.isPending) return;
    reviewMutation.mutate({
      postId: reviewTarget._id,
      action,
      feedback: reviewFeedback,
    });
  };

  const reassignMutation = useMutation({
    mutationFn: ({ postId, assignedTo }: { postId: string; assignedTo: string }) =>
      workApi.reassignTask(postId, assignedTo),
    onSuccess: () => {
      toast.success('Task reassigned');
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Reassign failed')),
  });

  const data = monitoringQuery.data?.data;
  const summary = data?.summary ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    submitted: 0,
    approved: 0,
    changesRequested: 0,
    rejected: 0,
    overdue: 0,
  };
  const employeeStats: EmployeeStatRow[] = data?.employeeStats ?? [];
  const companyStats: CompanyStatRow[] = data?.companyStats ?? [];
  const tasks: MonitoringTask[] = data?.tasks ?? [];
  const onlineUserIds = new Set<string>(data?.onlineUserIds ?? []);
  const empHistory: WorkActivity[] = employeeHistoryQuery.data?.data ?? [];
  const taskHistory: WorkActivity[] = taskHistoryQuery.data?.data ?? [];
  const liveFeed: WorkActivity[] = liveFeedQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            <Activity className="h-3.5 w-3.5" />
            Admin Work Monitoring
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            Employee Work &amp; Submission Review
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Monitor live team timers, track deadlines, review employee submissions, and watch real-time plan changes.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
          Live Sync Active
        </span>
      </div>

      {/* Summary Cards (Click to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {[
          { key: 'all', label: 'Total', value: summary.total, cls: 'text-[#1d2d22]' },
          { key: 'pending', label: 'Pending', value: summary.pending, cls: 'text-[#546359]' },
          { key: 'in_progress', label: 'In Progress', value: summary.inProgress, cls: 'text-[#244530]' },
          { key: 'submitted', label: 'Submitted', value: summary.submitted, cls: 'text-amber-600' },
          { key: 'changes_requested', label: 'Changes Req.', value: summary.changesRequested, cls: 'text-orange-600' },
          { key: 'approved', label: 'Approved', value: summary.approved, cls: 'text-emerald-600' },
          { key: 'overdue', label: 'Overdue', value: summary.overdue, cls: 'text-rose-600' },
        ].map((card) => {
          const isSelected = statusFilter === card.key;
          return (
            <Card
              key={card.label}
              role="button"
              tabIndex={0}
              onClick={() => {
                setStatusFilter(card.key);
                setActiveTab('tasks');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatusFilter(card.key);
                  setActiveTab('tasks');
                }
              }}
              className={`cursor-pointer transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md ${
                isSelected ? 'border-blue-500 ring-1 ring-blue-500/20 shadow-sm' : 'border-[#e1e6dc]'
              }`}
            >
              <CardContent className="p-3.5">
                <p className="text-xs font-medium text-[#546359]">{card.label}</p>
                <p className={`mt-1 text-2xl font-bold ${card.cls}`}>{card.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {summary.submitted > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm font-medium text-amber-900">
            <Clock className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>{summary.submitted}</strong> submission{summary.submitted === 1 ? '' : 's'} waiting for your review
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant={statusFilter === 'submitted' ? 'outline' : 'default'}
            onClick={() => {
              setStatusFilter(statusFilter === 'submitted' ? 'all' : 'submitted');
              setActiveTab('tasks');
            }}
            className={
              statusFilter === 'submitted'
                ? 'h-8 border-amber-300 bg-[#fefffb] text-xs text-amber-800 hover:bg-amber-100'
                : 'h-8 bg-amber-600 text-xs text-white hover:bg-amber-700'
            }
          >
            {statusFilter === 'submitted'
              ? 'Show All Tasks'
              : `Review Now (${summary.submitted})`}
          </Button>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="tasks">Tasks & Reviews ({tasks.length})</TabsTrigger>
          <TabsTrigger value="employees">Employee Progress ({employeeStats.length})</TabsTrigger>
          <TabsTrigger value="companies">Company Progress ({companyStats.length})</TabsTrigger>
          <TabsTrigger value="timeline">Live Timeline</TabsTrigger>
        </TabsList>

        {/* Tasks Tab */}
        <TabsContent value="tasks" className="space-y-4">
          <Card className="border-[#e1e6dc]">
            <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tasks, clients..."
                  className="pl-9"
                />
              </div>
              <Select value={employeeFilter} onValueChange={(v) => setEmployeeFilter(v ?? 'all')}>
                <SelectTrigger>
                  <SelectValue>
                    {employeeFilter === 'all'
                      ? 'All Employees'
                      : employeeStats.find((r) => r.employee._id === employeeFilter)?.employee
                          .name || 'Employee'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Employees</SelectItem>
                  {employeeStats.map((row) => (
                    <SelectItem key={row.employee._id} value={row.employee._id}>
                      {row.employee.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ClientFilterSelect
                clients={companyStats.map((row) => row.client)}
                value={clientFilter}
                onValueChange={setClientFilter}
                allLabel="All Companies"
                searchPlaceholder="Search company..."
                emptyText="No company found."
                className="sm:w-full"
              />
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? 'all')}>
                <SelectTrigger>
                  <SelectValue className="capitalize">
                    {statusFilter === 'all' ? 'All Statuses' : statusFilter.replace('_', ' ')}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="submitted">Submitted (Needs Review)</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="changes_requested">Changes Requested</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {monitoringQuery.isLoading ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : tasks.length === 0 ? (
            <Card className="border-[#e1e6dc]">
              <CardContent className="py-12 text-center text-sm text-[#546359]">
                No tasks found.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => {
                const ws = task.workStatus || 'pending';

                return (
                  <Card
                    key={task._id}
                    className="border-[#e1e6dc] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md"
                  >
                    <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">
                            {task.clientId?.companyName || task.clientId?.name || 'Client'}
                          </Badge>
                          <Badge className={WORK_STATUS_BADGE[ws] || ''} variant="outline">
                            {ws.replace('_', ' ')}
                          </Badge>
                          {task.isOverdue && (
                            <Badge className="bg-rose-100 text-rose-700">Overdue</Badge>
                          )}
                        </div>
                        <h3 className="font-semibold text-[#1d2d22]">{task.title}</h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#546359]">
                          <span>
                            Employee: <strong>{task.assignedTo?.name || 'Unassigned'}</strong>
                          </span>
                          <span>
                            Due: {formatDateSafe(task.deadline || task.scheduledDate)}
                          </span>
                          {task.lastActivityAt && (
                            <span>Last Activity: {formatDateTimeSafe(task.lastActivityAt)}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Select
                          value={task.assignedTo?._id || ''}
                          onValueChange={(empId) => {
                            if (empId) {
                              reassignMutation.mutate({
                                postId: task._id,
                                assignedTo: empId,
                              });
                            }
                          }}
                        >
                          <SelectTrigger className="h-8 w-44 text-xs">
                            <SelectValue>{task.assignedTo?.name || 'Assign employee'}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {employeeStats.map((row) => (
                              <SelectItem key={row.employee._id} value={row.employee._id}>
                                {row.employee.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Button
                          size="sm"
                          onClick={() => openReviewModal(task)}
                          className="h-8 gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          Review
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Employee-wise Tab */}
        <TabsContent value="employees">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {employeeStats.map((row) => (
              <Card
                key={row.employee._id}
                className="border-[#e1e6dc] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md"
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-[#1d2d22]">
                        {row.employee.name}
                      </h3>
                      <p className="text-xs text-[#546359]">
                        {row.employee.profession || row.employee.email}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setHistoryEmployee(row.employee)}
                      className="h-7 gap-1 text-xs"
                    >
                      <History className="h-3.5 w-3.5" />
                      History
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
                    <div className="rounded bg-[#f7f9f3] p-1.5">
                      <div className="font-bold">{row.total}</div>
                      <div className="text-[#546359]">Total</div>
                    </div>
                    <div className="rounded bg-[#f7f9f3] p-1.5">
                      <div className="font-bold">{row.pending}</div>
                      <div className="text-[#546359]">Pending</div>
                    </div>
                    <div className="rounded bg-[#e7f0e3] p-1.5 text-[#244530]">
                      <div className="font-bold">{row.inProgress}</div>
                      <div>Active</div>
                    </div>
                    <div className="rounded bg-amber-50 p-1.5 text-amber-700">
                      <div className="font-bold">{row.submitted}</div>
                      <div>Review</div>
                    </div>
                    <div className="rounded bg-emerald-50 p-1.5 text-emerald-700">
                      <div className="font-bold">{row.approved}</div>
                      <div>Done</div>
                    </div>
                    <div className="rounded bg-rose-50 p-1.5 text-rose-700">
                      <div className="font-bold">{row.overdue}</div>
                      <div>Overdue</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Company-wise Tab */}
        <TabsContent value="companies">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {companyStats.map((row) => (
              <Card
                key={row.client._id}
                className="border-[#e1e6dc] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md"
              >
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {row.client.companyName || row.client.name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex justify-between text-[#546359]">
                    <span>Completion ({row.approved}/{row.total})</span>
                    <span className="font-semibold">{row.progressPct}%</span>
                  </div>
                  <Progress value={row.progressPct} className="h-2" />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Badge variant="outline">Pending: {row.pending}</Badge>
                    <Badge variant="outline">In Progress: {row.inProgress}</Badge>
                    <Badge variant="outline">Submitted: {row.submitted}</Badge>
                    {row.overdue > 0 && (
                      <Badge className="bg-rose-100 text-rose-700">
                        Overdue: {row.overdue}
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Live Timeline Tab */}
        <TabsContent value="timeline" className="space-y-4">
          {(() => {
            const visibleEmployees = employeeStats.filter((row) => {
              if (currentUser?._id && row.employee._id === currentUser._id) {
                return false;
              }
              const viewerRole = currentUser?.role;
              const targetRole = row.employee.role;
              if (viewerRole === 'manager') {
                return targetRole === 'editor_designer' || targetRole === 'team_member';
              }
              if (viewerRole === 'agency_admin') {
                return (
                  targetRole === 'manager' ||
                  targetRole === 'editor_designer' ||
                  targetRole === 'team_member'
                );
              }
              if (viewerRole === 'super_admin') {
                return (
                  targetRole === 'agency_admin' ||
                  targetRole === 'manager' ||
                  targetRole === 'editor_designer' ||
                  targetRole === 'team_member'
                );
              }
              return true;
            });

            const memberRows = visibleEmployees.map((row) => {
              const empId = row.employee._id;
              const empTasks = tasks.filter(
                (t) => t.assignedTo?._id === empId
              );
              const activeTask = empTasks.find((t) => Boolean(t.activeSessionStart));
              const isOnline = onlineUserIds.has(empId) || Boolean(activeTask);
              const resumableTask = !activeTask
                ? empTasks
                    .filter((t) => (t.workSessions?.length ?? 0) > 0)
                    .sort((a, b) => {
                      const ta = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
                      const tb = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
                      return tb - ta;
                    })[0]
                : undefined;
              const latestActivity = empTasks.reduce<string | null>((latest, t) => {
                if (!t.lastActivityAt) return latest;
                if (!latest) return t.lastActivityAt;
                return new Date(t.lastActivityAt) > new Date(latest)
                  ? t.lastActivityAt
                  : latest;
              }, null);
              const activityPct =
                row.total > 0
                  ? Math.round(
                      ((row.approved + row.submitted + row.inProgress) / row.total) *
                        100
                    )
                  : 0;
              const initials = (row.employee.name || 'U')
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return {
                row,
                isOnline,
                activeTask,
                resumableTask,
                latestActivity,
                activityPct,
                initials,
              };
            });

            const onlineCount = memberRows.filter((m) => m.isOnline).length;
            const offlineCount = memberRows.length - onlineCount;
            const q = memberSearch.trim().toLowerCase();
            const filteredMembers = memberRows
              .filter((m) => {
                if (memberPresenceFilter === 'online') return m.isOnline;
                if (memberPresenceFilter === 'offline') return !m.isOnline;
                return true;
              })
              .filter((m) => {
                if (!q) return true;
                return (
                  (m.row.employee.name || '').toLowerCase().includes(q) ||
                  (m.row.employee.profession || '').toLowerCase().includes(q) ||
                  (m.activeTask?.title || '').toLowerCase().includes(q)
                );
              })
              .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || b.activityPct - a.activityPct);

            return (
              <Card className="border-[#e1e6dc]">
                <CardHeader className="space-y-3 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-base font-bold text-[#1d2d22]">
                          Real-time insights
                        </CardTitle>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Live
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#546359]">
                        What the team is doing right now
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setMemberPresenceFilter('all')}
                        className={`rounded-md px-3 py-1 font-medium transition ${
                          memberPresenceFilter === 'all'
                            ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                            : 'text-[#546359] hover:text-[#1d2d22]'
                        }`}
                      >
                        All ({memberRows.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMemberPresenceFilter('online')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                          memberPresenceFilter === 'online'
                            ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                            : 'text-[#546359] hover:text-[#1d2d22]'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Online ({onlineCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMemberPresenceFilter('offline')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                          memberPresenceFilter === 'offline'
                            ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                            : 'text-[#546359] hover:text-[#1d2d22]'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                        Offline ({offlineCount})
                      </button>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Search members..."
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-y border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                        <tr>
                          <th className="px-4 py-2.5">Member</th>
                          <th className="px-4 py-2.5">Team</th>
                          <th className="px-4 py-2.5">Activity</th>
                          <th className="px-4 py-2.5">Currently Working On</th>
                          <th className="px-4 py-2.5 text-right">Timer Control</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e1e6dc]">
                        {filteredMembers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-[#546359]">
                              No team members match the current filter.
                            </td>
                          </tr>
                        ) : (
                          filteredMembers.map((m) => {
                            const pctBadgeClass =
                              m.activityPct >= 50
                                ? 'bg-emerald-700 text-white'
                                : m.activityPct >= 25
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-rose-700 text-white';
                            const clientLabel =
                              m.activeTask?.clientId?.companyName ||
                              m.activeTask?.clientId?.name;

                            return (
                              <tr
                                key={m.row.employee._id}
                                onClick={() => setHistoryEmployee(m.row.employee)}
                                className="cursor-pointer transition hover:bg-[#f7f9f3]"
                              >
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                                      {m.initials}
                                      <span
                                        className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                                          m.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                        }`}
                                      />
                                    </div>
                                    <div>
                                      <p className="font-semibold text-[#1d2d22]">
                                        {m.row.employee.name}
                                      </p>
                                      <p
                                        className={`text-[11px] ${
                                          m.isOnline ? 'text-emerald-600 font-medium' : 'text-slate-400'
                                        }`}
                                      >
                                        {m.isOnline
                                          ? 'Online'
                                          : m.latestActivity
                                            ? `Offline · ${formatDateTimeSafe(m.latestActivity)}`
                                            : 'Offline'}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-[#546359] capitalize">
                                  {m.row.employee.profession ||
                                    (m.row.employee.role || '').replace('_', ' ')}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`inline-flex min-w-[42px] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-bold ${pctBadgeClass}`}
                                    >
                                      {m.activityPct}%
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  {m.activeTask ? (
                                    <div className="flex items-center gap-2">
                                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 animate-pulse" />
                                      <div className="min-w-0">
                                        <p className="truncate font-medium text-[#1d2d22] max-w-[260px]">
                                          {m.activeTask.title}
                                        </p>
                                        {clientLabel && (
                                          <p className="text-[11px] text-[#546359]">
                                            {clientLabel}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  ) : m.resumableTask ? (
                                    <div className="min-w-0">
                                      <p className="truncate text-[#546359] max-w-[260px]">
                                        Last: {m.resumableTask.title}
                                      </p>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                                <td
                                  className="px-4 py-3 text-right"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setHistoryEmployee(m.row.employee)}
                                    className="h-7 text-[11px]"
                                  >
                                    View History
                                  </Button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          <Card className="border-[#e1e6dc]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-emerald-600" />
                Real-Time Planner &amp; Work Activity Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {liveFeedQuery.isLoading ? (
                <Skeleton className="h-48 w-full" />
              ) : liveFeed.length === 0 ? (
                <p className="py-8 text-center text-[#546359]">
                  No activity recorded yet.
                </p>
              ) : (
                liveFeed.map((act) => {
                  const actorName =
                    typeof act.actorId === 'object' ? act.actorId?.name : 'Team Member';
                  const postTitle =
                    typeof act.postId === 'object' ? act.postId?.title : 'Task';
                  const clientName =
                    typeof act.clientId === 'object'
                      ? act.clientId?.companyName || act.clientId?.name
                      : '';
                  const changes = act.metadata?.changes ?? [];
                  return (
                    <div
                      key={act._id}
                      className="flex flex-col gap-1.5 rounded-lg border border-[#e1e6dc] p-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="capitalize">
                            {act.action.replace(/_/g, ' ')}
                          </Badge>
                          <span className="font-semibold text-[#1d2d22]">
                            {actorName}
                          </span>
                          <span className="text-[#546359]">on</span>
                          <span className="font-semibold text-[#244530]">
                            {postTitle}
                          </span>
                          {clientName && (
                            <span className="text-slate-400">({clientName})</span>
                          )}
                        </div>
                        {act.previousWorkStatus &&
                          act.newWorkStatus &&
                          act.previousWorkStatus !== act.newWorkStatus && (
                            <p className="text-[#546359]">
                              Status:{' '}
                              <span className="capitalize">
                                {act.previousWorkStatus.replace(/_/g, ' ')}
                              </span>{' '}
                              →{' '}
                              <span className="font-semibold capitalize">
                                {act.newWorkStatus.replace(/_/g, ' ')}
                              </span>
                            </p>
                          )}
                        {changes.length > 0 ? (
                          <div className="space-y-0.5 text-[#546359]">
                            {changes.map((c, idx) => (
                              <p key={idx}>
                                <strong>{c.label}:</strong>{' '}
                                <span className="line-through text-slate-400">
                                  {String(c.previousValue ?? 'None')}
                                </span>{' '}
                                →{' '}
                                <span className="font-medium text-slate-800">
                                  {String(c.newValue ?? 'None')}
                                </span>
                              </p>
                            ))}
                          </div>
                        ) : (
                          act.comment && (
                            <p className="text-[#546359]">{act.comment}</p>
                          )
                        )}
                      </div>
                      <span className="shrink-0 text-slate-400">
                        {formatDateTimeSafe(act.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Review Task Dialog */}
      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open && !reviewMutation.isPending) {
            setReviewTarget(null);
            setReviewFeedback('');
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {reviewTarget && (
            <>
              <DialogHeader>
                <DialogTitle>Review Work: {reviewTarget.title}</DialogTitle>
                <DialogDescription>
                  {reviewTarget.clientId?.companyName || reviewTarget.clientId?.name} • Assigned to{' '}
                  {reviewTarget.assignedTo?.name || 'Unassigned'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2 text-sm">
                <div className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-xs">
                  <p className="font-semibold text-slate-700">Employee Work Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-[#546359]">
                    {reviewTarget.workNotes || 'No work notes provided.'}
                  </p>
                </div>

                <div className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-xs">
                  <p className="font-semibold text-slate-700">Caption / Copy</p>
                  <p className="mt-1 whitespace-pre-wrap text-[#546359]">
                    {reviewTarget.contentCopy || '—'}
                  </p>
                </div>

                {reviewTarget.media?.length > 0 && (
                  <div className="space-y-1">
                    <Label className="text-xs">Attached Media ({reviewTarget.media.length})</Label>
                    <div className="flex flex-wrap gap-2">
                      {reviewTarget.media
                        .filter((m) => typeof m.url === 'string' && /^https?:\/\//i.test(m.url.trim()))
                        .map((m, idx) => (
                        <a
                          key={idx}
                          href={m.url.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-1 text-xs text-[#244530] hover:underline"
                        >
                          View {m.type} #{idx + 1}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-xs">
                  <p className="font-semibold text-slate-700">Task Activity Timeline</p>
                  {taskHistoryQuery.isLoading ? (
                    <Skeleton className="h-16 w-full" />
                  ) : taskHistory.length === 0 ? (
                    <p className="text-[#546359]">No activity recorded for this task yet.</p>
                  ) : (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                      {taskHistory.map((act) => {
                        const actorName =
                          typeof act.actorId === 'object' ? act.actorId?.name : 'User';
                        const changes = act.metadata?.changes ?? [];
                        return (
                          <div
                            key={act._id}
                            className="flex items-start justify-between gap-2 rounded border border-[#e1e6dc] bg-[#fefffb] p-2"
                          >
                            <div className="space-y-0.5">
                              <div>
                                <span className="font-semibold capitalize">
                                  {act.action.replace(/_/g, ' ')}
                                </span>{' '}
                                <span className="text-[#546359]">by {actorName}</span>
                              </div>
                              {changes.length > 0 ? (
                                changes.map((c, idx) => (
                                  <p key={idx} className="text-[#546359]">
                                    {c.label}: {String(c.previousValue ?? 'None')} →{' '}
                                    <strong>{String(c.newValue ?? 'None')}</strong>
                                  </p>
                                ))
                              ) : (
                                act.comment && <p className="text-[#546359]">{act.comment}</p>
                              )}
                            </div>
                            <span className="shrink-0 text-slate-400">
                              {formatDateTimeSafe(act.createdAt)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Review Feedback / Requested Changes</Label>
                  <Textarea
                    key={reviewTarget._id}
                    rows={3}
                    value={reviewFeedback}
                    onChange={(e) => setReviewFeedback(e.target.value)}
                    placeholder="Add feedback or instructions if requesting changes..."
                  />
                </div>
              </div>

              <DialogFooter className="flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={reviewMutation.isPending}
                  onClick={() => handleReviewSubmit('reject')}
                  className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={reviewMutation.isPending}
                  onClick={() => handleReviewSubmit('request_changes')}
                  className="gap-1.5 border-orange-200 text-orange-700 hover:bg-orange-50"
                >
                  <Clock className="h-4 w-4" />
                  Request Changes
                </Button>
                <Button
                  type="button"
                  disabled={reviewMutation.isPending}
                  onClick={() => handleReviewSubmit('approve')}
                  className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {reviewMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Approve Work
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Employee Activity History Dialog */}
      <Dialog
        open={Boolean(historyEmployee)}
        onOpenChange={(open) => !open && setHistoryEmployee(null)}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Work History: {historyEmployee?.name}
            </DialogTitle>
            <DialogDescription>
              Recent assignments, status updates, submissions, and reviews.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2 text-xs">
            {employeeHistoryQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : empHistory.length === 0 ? (
              <p className="text-[#546359]">No activity recorded for this employee yet.</p>
            ) : (
              empHistory.map((act) => (
                <div
                  key={act._id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[#e1e6dc] p-2.5"
                >
                  <div>
                    <span className="font-semibold capitalize">
                      {act.action.replace('_', ' ')}
                    </span>
                    {typeof act.postId === 'object' && act.postId?.title && (
                      <span> on &ldquo;{act.postId.title}&rdquo;</span>
                    )}
                    {act.comment && (
                      <p className="mt-0.5 text-[#546359]">{act.comment}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-slate-400">
                    {formatDateSafe(act.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
