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
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import { workApi } from '@/services/api';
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
  pending: 'border-slate-200 bg-slate-100 text-slate-700',
  in_progress: 'border-blue-200 bg-blue-50 text-blue-700',
  submitted: 'border-amber-200 bg-amber-50 text-amber-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  changes_requested: 'border-orange-200 bg-orange-50 text-orange-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatDateSafe(dateStr?: string) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

export default function AdminMonitoringPage() {
  const queryClient = useQueryClient();

  const [employeeFilter, setEmployeeFilter] = useState('all');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const empParam = params.get('employeeId');
    if (empParam) {
      setEmployeeFilter(empParam);
    }
  }, []);
  const [clientFilter, setClientFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [reviewTarget, setReviewTarget] = useState<MonitoringTask | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [historyEmployee, setHistoryEmployee] = useState<EmployeeStatRow['employee'] | null>(null);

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
  const empHistory: WorkActivity[] = employeeHistoryQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
          <Activity className="h-3.5 w-3.5" />
          Admin Work Monitoring
        </span>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          Employee Work & Submission Review
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor team progress, track deadlines, review employee submissions, and view company-wise completion.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {[
          { label: 'Total', value: summary.total, cls: 'text-slate-900' },
          { label: 'Pending', value: summary.pending, cls: 'text-slate-600' },
          { label: 'In Progress', value: summary.inProgress, cls: 'text-blue-600' },
          { label: 'Submitted', value: summary.submitted, cls: 'text-amber-600' },
          { label: 'Changes Req.', value: summary.changesRequested, cls: 'text-orange-600' },
          { label: 'Approved', value: summary.approved, cls: 'text-emerald-600' },
          { label: 'Overdue', value: summary.overdue, cls: 'text-rose-600' },
        ].map((card) => (
          <Card key={card.label} className="border-slate-200">
            <CardContent className="p-3.5">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className={`mt-1 text-2xl font-bold ${card.cls}`}>{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="tasks" className="space-y-4">
        <TabsList>
          <TabsTrigger value="tasks">Tasks & Reviews ({tasks.length})</TabsTrigger>
          <TabsTrigger value="employees">Employee Progress ({employeeStats.length})</TabsTrigger>
          <TabsTrigger value="companies">Company Progress ({companyStats.length})</TabsTrigger>
        </TabsList>

        {/* Tasks Tab */}
        <TabsContent value="tasks" className="space-y-4">
          <Card className="border-slate-200">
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
              <Select value={clientFilter} onValueChange={(v) => setClientFilter(v ?? 'all')}>
                <SelectTrigger>
                  <SelectValue>
                    {clientFilter === 'all'
                      ? 'All Companies'
                      : (() => {
                          const cl = companyStats.find((r) => r.client._id === clientFilter)?.client;
                          return cl ? cl.companyName || cl.name : 'Company';
                        })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Companies</SelectItem>
                  {companyStats.map((row) => (
                    <SelectItem key={row.client._id} value={row.client._id}>
                      {row.client.companyName || row.client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
            <Card className="border-slate-200">
              <CardContent className="py-12 text-center text-sm text-slate-500">
                No tasks found.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => {
                const ws = task.workStatus || 'pending';
                return (
                  <Card key={task._id} className="border-slate-200">
                    <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                      <div className="space-y-1">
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
                        <h3 className="font-semibold text-slate-900">{task.title}</h3>
                        <p className="text-xs text-slate-500">
                          Assigned to: <strong>{task.assignedTo?.name || 'Unassigned'}</strong> • Due:{' '}
                          {formatDateSafe(task.deadline || task.scheduledDate)}
                        </p>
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
                          onClick={() => {
                            setReviewTarget(task);
                            setReviewFeedback(task.reviewFeedback || '');
                          }}
                          className="h-8 gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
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
              <Card key={row.employee._id} className="border-slate-200">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        {row.employee.name}
                      </h3>
                      <p className="text-xs text-slate-500">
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
                    <div className="rounded bg-slate-50 p-1.5">
                      <div className="font-bold">{row.total}</div>
                      <div className="text-slate-500">Total</div>
                    </div>
                    <div className="rounded bg-slate-50 p-1.5">
                      <div className="font-bold">{row.pending}</div>
                      <div className="text-slate-500">Pending</div>
                    </div>
                    <div className="rounded bg-blue-50 p-1.5 text-blue-700">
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
              <Card key={row.client._id} className="border-slate-200">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {row.client.companyName || row.client.name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex justify-between text-slate-600">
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
      </Tabs>

      {/* Review Task Dialog */}
      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => !open && setReviewTarget(null)}
      >
        <DialogContent className="max-w-2xl">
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
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-700">Employee Work Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600">
                    {reviewTarget.workNotes || 'No work notes provided.'}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-700">Caption / Copy</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600">
                    {reviewTarget.contentCopy || '—'}
                  </p>
                </div>

                {reviewTarget.media?.length > 0 && (
                  <div className="space-y-1">
                    <Label className="text-xs">Attached Media ({reviewTarget.media.length})</Label>
                    <div className="flex flex-wrap gap-2">
                      {reviewTarget.media.map((m, idx) => (
                        <a
                          key={idx}
                          href={m.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs text-blue-700 hover:underline"
                        >
                          View {m.type} #{idx + 1}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Review Feedback / Requested Changes</Label>
                  <Textarea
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
                  onClick={() =>
                    reviewMutation.mutate({
                      postId: reviewTarget._id,
                      action: 'reject',
                      feedback: reviewFeedback,
                    })
                  }
                  className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={reviewMutation.isPending}
                  onClick={() =>
                    reviewMutation.mutate({
                      postId: reviewTarget._id,
                      action: 'request_changes',
                      feedback: reviewFeedback,
                    })
                  }
                  className="gap-1.5 border-orange-200 text-orange-700 hover:bg-orange-50"
                >
                  <Clock className="h-4 w-4" />
                  Request Changes
                </Button>
                <Button
                  type="button"
                  disabled={reviewMutation.isPending}
                  onClick={() =>
                    reviewMutation.mutate({
                      postId: reviewTarget._id,
                      action: 'approve',
                      feedback: reviewFeedback,
                    })
                  }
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
              <p className="text-slate-500">No activity recorded for this employee yet.</p>
            ) : (
              empHistory.map((act) => (
                <div
                  key={act._id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-2.5"
                >
                  <div>
                    <span className="font-semibold capitalize">
                      {act.action.replace('_', ' ')}
                    </span>
                    {typeof act.postId === 'object' && act.postId?.title && (
                      <span> on &ldquo;{act.postId.title}&rdquo;</span>
                    )}
                    {act.comment && (
                      <p className="mt-0.5 text-slate-500">{act.comment}</p>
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
