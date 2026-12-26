'use client';

import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquareWarning,
  MoreVertical,
  User as UserIcon,
  Users,
  XCircle,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { useAgencyFeatures } from '@/hooks/useAgencyFeatures';
import { useAuthStore } from '@/store/authStore';
import { isManager } from '@/utils/permissions';
import { cn } from '@/lib/utils';
import {
  WORK_STAGE_OPTIONS,
  getStageStyle,
} from '@/components/workspace/WorkspaceTaskCard';
import {
  UploadedClientLogo,
  useFailedMediaUrls,
} from '@/components/clients/ClientLogo';
import type {
  Client,
  ContentImportBatch,
  Post,
  User,
  WorkActivity,
} from '@/types';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { Textarea } from '@/components/ui/textarea';

type ClientTask = Omit<Post, 'clientId' | 'assignedTo' | 'importBatchId'> & {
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
    logo?: string;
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

interface PlanItem extends Omit<ContentImportBatch, 'clientId'> {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  submittedTasks: number;
  overdueTasks: number;
  progressPct: number;
}

interface MonitoringEmployeeItem {
  employee: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role'>;
  isOnline: boolean;
  workState: string;
  activeTask: {
    _id: string;
    title: string;
    clientName: string;
    clientId?: string;
    workStatus: string;
    progressPct: number;
    activeSessionStart?: string | null;
    startedAt?: string | null;
    totalWorkSeconds: number;
    lastActivityAt?: string | null;
    latestUpdate?: string;
  } | null;
}

const WORK_STATUS_BADGE: Record<string, string> = {
  pending: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
  in_progress: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
  submitted: 'border-amber-200 bg-amber-50 text-amber-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  changes_requested: 'border-orange-200 bg-orange-50 text-orange-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

const HEALTH_BADGE: Record<string, string> = {
  'On Track': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'At Risk': 'border-amber-200 bg-amber-50 text-amber-800',
  Overdue: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatDateSafe(dateStr?: string | null) {
  if (!dateStr) return 'No deadline';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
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

export default function ManagerClientWorkDetailPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = use(params);
  const user = useAuthStore((state) => state.user);
  const { taskApprovalEnabled } = useAgencyFeatures();
  const queryClient = useQueryClient();
  const { getValidUrl, markFailed } = useFailedMediaUrls();

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [standalonePage, setStandalonePage] = useState(1);
  const [standalonePageSize, setStandalonePageSize] = useState(15);
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});
  const [selectedTask, setSelectedTask] = useState<ClientTask | null>(null);
  const [reviewActionIntent, setReviewActionIntent] = useState<
    'request_changes' | 'reject' | null
  >(null);
  const [reviewFeedback, setReviewFeedback] = useState('');

  const clientDetailQuery = useQuery({
    queryKey: ['work', 'my-tasks', 'manager-client-detail', clientId],
    queryFn: () => workApi.getMyTasks({ clientId }),
    enabled: Boolean(clientId) && isManager(user?.role),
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
        setSelectedTask(null);
        setReviewActionIntent(null);
        setReviewFeedback('');
      }
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Failed to update status')),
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

  const data = clientDetailQuery.data?.data;
  const companyStats: CompanyStatItem[] = data?.companyStats ?? [];
  const clientInfo = companyStats.find((c) => c.client._id === clientId) || null;
  const allClientPlans: PlanItem[] = useMemo(
    () =>
      (data?.assignedPlans ?? []).filter(
        (p: PlanItem) => String(p.clientId?._id || p.clientId) === clientId
      ),
    [data?.assignedPlans, clientId]
  );
  const allClientTasks: ClientTask[] = data?.tasks ?? [];
  const monitoringEmployees: MonitoringEmployeeItem[] = useMemo(() => {
    const allowedEmpIds = new Set(
      (clientInfo?.assignedEmployees ?? []).map((e) => String(e._id))
    );
    return (data?.monitoringEmployees ?? []).filter((m: MonitoringEmployeeItem) =>
      allowedEmpIds.has(String(m.employee._id))
    );
  }, [data?.monitoringEmployees, clientInfo?.assignedEmployees]);

  // Expand all plans by default once loaded
  useEffect(() => {
    if (allClientPlans.length === 0) return;
    setExpandedPlans((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const p of allClientPlans) {
        if (next[p._id] === undefined) {
          next[p._id] = true;
          changed = true;
        }
      }
      if (next.__standalone === undefined) {
        next.__standalone = true;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [allClientPlans]);

  const filteredTasks = useMemo(() => {
    const base =
      statusFilter === 'all'
        ? allClientTasks
        : statusFilter === 'overdue'
          ? allClientTasks.filter((t) => t.isOverdue)
          : allClientTasks.filter((t) => (t.workStatus || 'pending') === statusFilter);

    const getTaskTime = (t: ClientTask) => {
      const raw = t.deadline || t.scheduledDate || t.createdAt;
      if (!raw) return 0;
      const ms = new Date(raw).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    };

    return [...base].sort((a, b) => getTaskTime(b) - getTaskTime(a));
  }, [allClientTasks, statusFilter]);

  useEffect(() => {
    setStandalonePage(1);
  }, [statusFilter, standalonePageSize]);

  const tasksByPlan = useMemo(() => {
    const map = new Map<string, ClientTask[]>();
    const standalone: ClientTask[] = [];
    for (const task of filteredTasks) {
      const batchId = task.importBatchId?._id || task.importBatchId;
      if (batchId) {
        const key = String(batchId);
        const list = map.get(key) || [];
        list.push(task);
        map.set(key, list);
      } else {
        standalone.push(task);
      }
    }
    return { map, standalone };
  }, [filteredTasks]);

  const standaloneTotalPages = Math.max(
    1,
    Math.ceil(tasksByPlan.standalone.length / standalonePageSize)
  );
  const standaloneCurrentPage = Math.min(standalonePage, standaloneTotalPages);
  const standaloneStart =
    tasksByPlan.standalone.length === 0
      ? 0
      : (standaloneCurrentPage - 1) * standalonePageSize + 1;
  const standaloneEnd = Math.min(
    standaloneCurrentPage * standalonePageSize,
    tasksByPlan.standalone.length
  );
  const paginatedStandaloneTasks = useMemo(
    () =>
      tasksByPlan.standalone.slice(
        (standaloneCurrentPage - 1) * standalonePageSize,
        standaloneCurrentPage * standalonePageSize
      ),
    [tasksByPlan.standalone, standaloneCurrentPage, standalonePageSize]
  );

  const openTaskModal = (
    task: ClientTask,
    intent: 'request_changes' | 'reject' | null = null
  ) => {
    setSelectedTask(task);
    setReviewActionIntent(intent);
    setReviewFeedback(task.reviewFeedback || '');
  };

  const submitDecision = (
    postId: string,
    action: 'approve' | 'request_changes' | 'reject',
    feedback = ''
  ) => {
    if (taskApprovalEnabled) {
      reviewMutation.mutate({ postId, action, feedback });
      return;
    }

    const fallbackMap: Record<
      'approve' | 'request_changes' | 'reject',
      { workStatus: string; comment: string }
    > = {
      approve: {
        workStatus: 'approved',
        comment: feedback || 'Marked Approved by Manager',
      },
      request_changes: {
        workStatus: 'changes_requested',
        comment: feedback || 'Changes requested by Manager',
      },
      reject: {
        workStatus: 'rejected',
        comment: feedback || 'Marked Rejected by Manager',
      },
    };

    statusMutation.mutate({
      postId,
      ...fallbackMap[action],
    });
  };

  const handleReviewSubmit = (action: 'approve' | 'request_changes' | 'reject') => {
    if (!selectedTask || reviewMutation.isPending || statusMutation.isPending) return;
    const trimmed = reviewFeedback.trim();
    if (action === 'request_changes' && !trimmed) {
      toast.error('Please enter feedback explaining what needs to be corrected.');
      return;
    }
    if (action === 'reject' && !trimmed) {
      toast.error('Please enter a rejection reason for the assigned employee.');
      return;
    }
    submitDecision(selectedTask._id, action, trimmed);
  };

  if (user && !isManager(user.role)) {
    return (
      <Card className="border-[#e1e6dc]">
        <CardContent className="space-y-3 py-10 text-center">
          <p className="text-sm text-[#546359]">
            This client workspace detail page is available for Managers only.
          </p>
          <Link href="/workspace">
            <Button variant="outline" size="sm">
              Back to My Works
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (clientDetailQuery.isError) {
    return (
      <Card className="border-rose-200 bg-rose-50/40">
        <CardContent className="space-y-3 py-10 text-center">
          <p className="text-sm font-medium text-rose-700">
            {extractErrorMessage(
              clientDetailQuery.error,
              'Unable to load this client workspace.'
            )}
          </p>
          <Link href="/workspace">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="h-4 w-4" />
              Back to My Works
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const clientName =
    clientInfo?.client.companyName || clientInfo?.client.name || 'Client Workspace';
  const clientLogoUrl = getValidUrl(clientInfo?.client.logo);
  const empNames = (clientInfo?.assignedEmployees ?? [])
    .map((e) => e.name)
    .filter(Boolean);
  const taskHistory: WorkActivity[] = taskHistoryQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      {/* Top Navigation & Client Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <Link href="/workspace">
            <Button variant="ghost" size="sm" className="-ml-2 h-8 gap-1.5 text-[#546359]">
              <ArrowLeft className="h-4 w-4" />
              Back to My Works
            </Button>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            {clientLogoUrl ? (
              <UploadedClientLogo
                src={clientLogoUrl}
                name={clientName}
                sizeClassName="h-9 w-9 rounded-full"
                onError={() => markFailed(clientLogoUrl)}
              />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7f0e3] text-[#244530]">
                <Building2 className="h-5 w-5" />
              </span>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
                  {clientDetailQuery.isLoading ? 'Loading...' : clientName}
                </h1>
                {clientInfo?.healthStatus && (
                  <Badge
                    variant="outline"
                    className={HEALTH_BADGE[clientInfo.healthStatus] || ''}
                  >
                    {clientInfo.healthStatus}
                  </Badge>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-sm text-[#546359]">
                <Users className="h-3.5 w-3.5" />
                {empNames.length > 0
                  ? `Assigned Team: ${empNames.join(', ')}`
                  : 'No employees assigned yet'}
              </p>
            </div>
          </div>
        </div>

        <Link href="/monitoring">
          <Button variant="outline" size="sm" className="gap-1.5">
            <Activity className="h-4 w-4 text-[#244530]" />
            Open Work Monitoring
          </Button>
        </Link>
      </div>

      {/* Client-Level Summary */}
      {clientDetailQuery.isLoading ? (
        <Skeleton className="h-28 w-full rounded-xl" />
      ) : (
        clientInfo && (
          <Card className="gap-0 border-[#e1e6dc] py-0">
            <CardContent className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#546359]">
                  Overall Client Completion ({clientInfo.completedTasks}/
                  {clientInfo.totalTasks} tasks approved)
                </span>
                <span className="text-sm font-bold text-[#1d2d22]">
                  {clientInfo.progressPct}%
                </span>
              </div>
              <Progress value={clientInfo.progressPct} className="h-2" />

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                {[
                  { key: 'all', label: 'All Tasks', value: clientInfo.totalTasks },
                  { key: 'pending', label: 'Pending', value: clientInfo.pendingTasks },
                  {
                    key: 'in_progress',
                    label: 'In Progress',
                    value: clientInfo.inProgressTasks,
                  },
                  {
                    key: 'submitted',
                    label: 'Awaiting Review',
                    value: clientInfo.submittedTasks,
                  },
                  {
                    key: 'approved',
                    label: 'Completed',
                    value: clientInfo.completedTasks,
                  },
                  {
                    key: 'overdue',
                    label: 'Overdue',
                    value: clientInfo.overdueTasks,
                  },
                  {
                    key: 'plans',
                    label: 'Content Plans',
                    value: clientInfo.totalPlans,
                    nonFilter: true,
                  },
                ].map((item) => {
                  const isActive = !item.nonFilter && statusFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={item.nonFilter}
                      onClick={() =>
                        !item.nonFilter &&
                        setStatusFilter((prev) =>
                          item.key === 'all' ? 'all' : prev === item.key ? 'all' : item.key
                        )
                      }
                      className={`rounded-lg border p-2.5 text-left transition ${
                        item.nonFilter
                          ? 'cursor-default border-[#e1e6dc] bg-[#f7f9f3]'
                          : isActive
                            ? 'border-blue-500 bg-[#e7f0e3] ring-1 ring-blue-500/30'
                            : 'border-[#e1e6dc] bg-[#fefffb] hover:border-[#e1e6dc]'
                      }`}
                    >
                      <p className="text-[11px] font-medium text-[#546359]">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-[#1d2d22]">
                        {item.value}
                      </p>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )
      )}

      {/* Content Plans (Expandable) & Tasks */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#1d2d22]">
            <FileText className="h-4 w-4 text-indigo-600" />
            Content Plans ({allClientPlans.length})
          </h2>
          {statusFilter !== 'all' && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-[#546359]"
              onClick={() => setStatusFilter('all')}
            >
              Show All Statuses
            </Button>
          )}
        </div>

        {clientDetailQuery.isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full rounded-xl" />
            ))}
          </div>
        ) : allClientPlans.length === 0 && tasksByPlan.standalone.length === 0 ? (
          <Card className="border-[#e1e6dc]">
            <CardContent className="py-12 text-center text-sm text-[#546359]">
              No content plans or tasks found for this client yet.
            </CardContent>
          </Card>
        ) : (
          <>
            {allClientPlans.map((plan) => {
              const planTasks = tasksByPlan.map.get(plan._id) || [];
              const isExpanded = expandedPlans[plan._id] ?? true;

              return (
                <Card key={plan._id} className="overflow-hidden border-[#e1e6dc]">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPlans((prev) => ({
                        ...prev,
                        [plan._id]: !isExpanded,
                      }))
                    }
                    className="flex w-full items-center justify-between gap-3 bg-[#f7f9f3] px-4 py-3.5 text-left transition hover:bg-slate-100/70"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#546359]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#546359]" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#1d2d22]">
                          {plan.campaignName || plan.fileName}
                        </p>
                        <p className="text-xs text-[#546359]">
                          {plan.dateRange ? `${plan.dateRange} • ` : ''}
                          {plan.totalTasks} tasks • {plan.completedTasks} completed •{' '}
                          {plan.pendingTasks} remaining
                          {plan.overdueTasks > 0 ? ` • ${plan.overdueTasks} overdue` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <div className="hidden w-24 sm:block">
                        <Progress value={plan.progressPct} className="h-1.5" />
                      </div>
                      <span className="text-xs font-semibold text-indigo-700">
                        {plan.progressPct}%
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <CardContent className="divide-y divide-[#e1e6dc] p-0">
                      {planTasks.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-[#546359]">
                          No tasks in this content plan match the selected filter.
                        </p>
                      ) : (
                        planTasks.map((task) => (
                          <TaskRow
                            key={task._id}
                            task={task}
                            isMutating={
                              statusMutation.isPending ||
                              reviewMutation.isPending ||
                              stageMutation.isPending
                            }
                            onOpenDetails={(intent) => openTaskModal(task, intent)}
                            onChangeStage={(stage) =>
                              stageMutation.mutate({ postId: task._id, stage })
                            }
                            onApprove={() => submitDecision(task._id, 'approve', '')}
                          />
                        ))
                      )}
                    </CardContent>
                  )}
                </Card>
              );
            })}

            {tasksByPlan.standalone.length > 0 && (
              <Card className="overflow-hidden border-[#e1e6dc]">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedPlans((prev) => ({
                      ...prev,
                      __standalone: !(prev.__standalone ?? true),
                    }))
                  }
                  className="flex w-full items-center justify-between gap-3 bg-[#f7f9f3] px-4 py-3.5 text-left transition hover:bg-slate-100/70"
                >
                  <div className="flex items-center gap-2.5">
                    {expandedPlans.__standalone ?? true ? (
                      <ChevronDown className="h-4 w-4 text-[#546359]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[#546359]" />
                    )}
                    <div>
                      <p className="font-semibold text-[#1d2d22]">
                        Other Client Tasks ({tasksByPlan.standalone.length})
                      </p>
                      <p className="text-xs text-[#546359]">
                        Tasks not linked to an imported content plan
                      </p>
                    </div>
                  </div>
                </button>
                {(expandedPlans.__standalone ?? true) && (
                  <>
                    <CardContent className="divide-y divide-[#e1e6dc] p-0">
                      {paginatedStandaloneTasks.map((task) => (
                        <TaskRow
                          key={task._id}
                          task={task}
                          isMutating={
                            statusMutation.isPending ||
                            reviewMutation.isPending ||
                            stageMutation.isPending
                          }
                          onOpenDetails={(intent) => openTaskModal(task, intent)}
                          onChangeStage={(stage) =>
                            stageMutation.mutate({ postId: task._id, stage })
                          }
                          onApprove={() => submitDecision(task._id, 'approve', '')}
                        />
                      ))}
                    </CardContent>

                    {/* Table Footer Pagination */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e1e6dc] bg-[#f7f9f3]/50 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#546359]">
                        <span>
                          Showing{' '}
                          <span className="font-semibold text-[#1d2d22]">
                            {standaloneStart}–{standaloneEnd}
                          </span>{' '}
                          of{' '}
                          <span className="font-semibold text-[#1d2d22]">
                            {tasksByPlan.standalone.length}
                          </span>{' '}
                          entries
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span>Show</span>
                          <Select
                            value={String(standalonePageSize)}
                            onValueChange={(v) => v && setStandalonePageSize(Number(v))}
                          >
                            <SelectTrigger className="h-7 w-[68px] rounded-md border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent
                              align="start"
                              className="border-[#e1e6dc] bg-[#fefffb]"
                            >
                              {[15, 25, 50, 100].map((size) => (
                                <SelectItem
                                  key={size}
                                  value={String(size)}
                                  className="text-xs"
                                >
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
                            {standaloneCurrentPage}
                          </span>{' '}
                          of{' '}
                          <span className="font-semibold text-[#1d2d22]">
                            {standaloneTotalPages}
                          </span>
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={standaloneCurrentPage <= 1}
                            onClick={() =>
                              setStandalonePage((p) => Math.max(1, p - 1))
                            }
                            className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]"
                          >
                            <ChevronLeft className="mr-0.5 h-3.5 w-3.5" />
                            Prev
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={standaloneCurrentPage >= standaloneTotalPages}
                            onClick={() =>
                              setStandalonePage((p) =>
                                Math.min(standaloneTotalPages, p + 1)
                              )
                            }
                            className="h-7 border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-[#1d2d22]"
                          >
                            Next
                            <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </Card>
            )}
          </>
        )}
      </div>

      {/* Task Detail & Review Dialog */}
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
                  <Badge variant="outline">{clientName}</Badge>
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
                  Assigned to: {selectedTask.assignedTo?.name || 'Unassigned'} • Due:{' '}
                  {formatDateSafe(selectedTask.deadline || selectedTask.scheduledDate)}
                  {selectedTask.importBatchId?.campaignName
                    ? ` • Plan: ${selectedTask.importBatchId.campaignName}`
                    : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-sm">
                {/* Progress Summary */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3">
                  <div>
                    <span className="text-xs text-[#546359]">Progress</span>
                    <p className="font-semibold text-[#1d2d22]">
                      {selectedTask.progressPct ?? 0}%
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-[#546359]">Submitted At</span>
                    <p className="text-xs font-medium text-slate-800">
                      {formatDateTimeSafe(selectedTask.submittedAt)}
                    </p>
                  </div>
                </div>

                {/* Brief */}
                {(selectedTask.description ||
                  selectedTask.shotList ||
                  selectedTask.onScreenText ||
                  selectedTask.cta) && (
                  <div className="space-y-2 rounded-lg border border-[#e1e6dc] p-3 text-xs">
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
                  </div>
                )}

                {/* Submission & Deliverables */}
                <div className="space-y-3 rounded-lg border border-[#d5ded1] bg-blue-50/30 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#244530]">
                      Work &amp; Submission Details
                    </p>
                    {selectedTask.assignedTo?._id && (
                      <Link
                        href={`/monitoring?employeeId=${selectedTask.assignedTo._id}&status=${
                          selectedTask.workStatus || 'pending'
                        }`}
                      >
                        <Button variant="outline" size="sm" className="h-7 gap-1 text-xs">
                          <Activity className="h-3 w-3 text-[#244530]" />
                          Monitor Work
                        </Button>
                      </Link>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs text-[#546359]">Caption / Copy</Label>
                    <div className="whitespace-pre-wrap rounded-md border border-[#e1e6dc] bg-[#fefffb] p-2.5 text-xs text-slate-800">
                      {selectedTask.contentCopy ||
                        (selectedTask.captions
                          ? Object.values(selectedTask.captions)[0]
                          : '') ||
                        'No caption provided yet.'}
                    </div>
                  </div>
                </div>

                {selectedTask.reviewFeedback && (
                  <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-4 w-4 text-orange-600" />
                      Recorded Review Feedback
                    </div>
                    <p className="mt-1">{selectedTask.reviewFeedback}</p>
                  </div>
                )}

                {/* Review Actions (for Submitted tasks or explicit review intent) */}
                {((selectedTask.workStatus || 'pending') === 'submitted' ||
                  reviewActionIntent !== null) && (
                  <div className="space-y-2 rounded-lg border border-[#e1e6dc] p-3.5">
                    <Label
                      htmlFor="client-detail-review-feedback"
                      className="text-xs font-semibold"
                    >
                      Manager Review Feedback{' '}
                      {reviewActionIntent === 'reject'
                        ? '(Rejection Reason Required)'
                        : reviewActionIntent === 'request_changes'
                          ? '(Feedback Required)'
                          : '(Required for Request Changes / Reject)'}
                    </Label>
                    <Textarea
                      id="client-detail-review-feedback"
                      rows={3}
                      value={reviewFeedback}
                      onChange={(e) => setReviewFeedback(e.target.value)}
                      placeholder="Explain what needs to be corrected or why the task is rejected..."
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={reviewMutation.isPending}
                        onClick={() => handleReviewSubmit('reject')}
                        className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        {reviewMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        Reject
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={reviewMutation.isPending}
                        onClick={() => handleReviewSubmit('request_changes')}
                        className="gap-1.5 border-orange-200 text-orange-700 hover:bg-orange-50"
                      >
                        {reviewMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MessageSquareWarning className="h-3.5 w-3.5" />
                        )}
                        Request Changes
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={reviewMutation.isPending}
                        onClick={() => handleReviewSubmit('approve')}
                        className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        {reviewMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve
                      </Button>
                    </div>
                  </div>
                )}

                {/* Activity History */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <History className="h-3.5 w-3.5" />
                    Task Activity History
                  </div>
                  {taskHistoryQuery.isLoading ? (
                    <Skeleton className="h-16 w-full rounded-lg" />
                  ) : taskHistory.length === 0 ? (
                    <p className="text-xs text-[#546359]">No activity recorded yet.</p>
                  ) : (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-[#e1e6dc] p-2.5">
                      {taskHistory.map((act) => (
                        <div
                          key={act._id}
                          className="flex items-start justify-between gap-2 border-b border-[#e1e6dc] pb-1.5 text-xs last:border-b-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-slate-800">
                              {typeof act.actorId === 'object' && act.actorId
                                ? act.actorId.name
                                : 'System'}
                            </span>{' '}
                            <span className="text-[#546359]">
                              {act.action.replace(/_/g, ' ')}
                            </span>
                            {act.comment && (
                              <p className="mt-0.5 text-[11px] text-[#546359]">
                                {act.comment}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {formatDateTimeSafe(act.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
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

function TaskRow({
  task,
  isMutating,
  onOpenDetails,
  onChangeStage,
  onApprove,
}: {
  task: ClientTask;
  isMutating: boolean;
  onOpenDetails: (intent?: 'request_changes' | 'reject' | null) => void;
  onChangeStage: (stage: string) => void;
  onApprove: () => void;
}) {
  const isPostedStage =
    typeof task.stage === 'string' && task.stage.trim().toLowerCase() === 'posted';
  const ws = isPostedStage ? 'approved' : task.workStatus || 'pending';
  const progressPct = task.progressPct ?? (isPostedStage ? 100 : 0);
  const stageStyle = getStageStyle(task.stage);

  return (
    <div className="flex flex-col gap-3 p-4 transition hover:bg-[#f7f9f3] lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenDetails(null)}
            className="text-left font-semibold text-[#1d2d22] hover:text-[#244530] hover:underline"
          >
            {task.title}
          </button>
          <Badge variant="secondary" className="capitalize text-[11px]">
            {task.contentFormat || task.postType}
          </Badge>
          <Badge
            variant="outline"
            className={`text-[11px] ${WORK_STATUS_BADGE[ws] || ''}`}
          >
            {ws.replace('_', ' ')}
          </Badge>
          {stageStyle && (
            <Badge
              variant="outline"
              className={cn(
                'gap-1 rounded-full px-2 py-0 text-[11px] font-medium',
                stageStyle.badgeClass
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', stageStyle.dotClass)} />
              {task.stage}
            </Badge>
          )}
          {task.isOverdue && (
            <Badge className="bg-rose-100 text-[11px] text-rose-700">Overdue</Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#546359]">
          <span className="flex items-center gap-1">
            <UserIcon className="h-3.5 w-3.5" />
            {task.assignedTo?.name || 'Unassigned'}
          </span>
          <span className="flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" />
            Due: {formatDateSafe(task.deadline || task.scheduledDate)}
          </span>
          <span className="truncate text-[11px] text-[#546359]">
            Last update:{' '}
            {task.latestActivity?.comment ||
              (task.latestActivity?.action
                ? task.latestActivity.action.replace(/_/g, ' ')
                : ws.replace('_', ' '))}{' '}
            ({formatDateTimeSafe(task.lastActivityAt || task.updatedAt)})
          </span>
        </div>

        <div className="flex max-w-xs items-center gap-2">
          <Progress value={progressPct} className="h-1.5 flex-1" />
          <span className="text-[11px] font-semibold text-[#546359]">
            {progressPct}%
          </span>
        </div>
      </div>

      {/* All Manager Actions in Kebab Menu */}
      <div className="flex flex-wrap items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={isMutating}
            aria-label="Task actions"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e1e6dc] bg-[#fefffb] text-[#546359] shadow-2xs transition hover:bg-[#f7f9f3] disabled:opacity-50"
          >
            <MoreVertical className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {WORK_STAGE_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.value}
                disabled={task.stage === opt.value}
                onClick={() => onChangeStage(opt.value)}
              >
                <span className={cn('mr-2 h-2 w-2 shrink-0 rounded-full', opt.dotClass)} />
                <span>{opt.value}</span>
              </DropdownMenuItem>
            ))}

            <DropdownMenuSeparator />

            <DropdownMenuItem disabled={ws === 'approved'} onClick={onApprove}>
              <CheckCircle2 className="mr-2 h-3.5 w-3.5 text-emerald-600" />
              Approve
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={ws === 'changes_requested'}
              onClick={() => onOpenDetails('request_changes')}
            >
              <MessageSquareWarning className="mr-2 h-3.5 w-3.5 text-orange-600" />
              Request Changes
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={ws === 'rejected'}
              onClick={() => onOpenDetails('reject')}
            >
              <XCircle className="mr-2 h-3.5 w-3.5 text-rose-600" />
              Reject
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
