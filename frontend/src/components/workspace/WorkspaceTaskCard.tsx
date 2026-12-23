'use client';

import { format, parseISO } from 'date-fns';
import {
  CheckCircle2,
  Eye,
  History,
  MessageSquareWarning,
  MoreVertical,
  Pause,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  Send,
  Square,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { LiveTimer } from '@/components/timeline/LiveTimer';
import type {
  Client,
  ContentImportBatch,
  ExecutionStatus,
  Post,
  TaskApprovalStatus,
  TaskSubmissionVersion,
  User,
} from '@/types';
import { cn } from '@/utils/cn';
import { POST_STATUSES, STATUS_COLORS } from '@/utils/constants';
import {
  UploadedClientLogo,
  useFailedMediaUrls,
} from '@/components/clients/ClientLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type WorkspaceTaskItem = Omit<Post, 'clientId' | 'assignedTo' | 'importBatchId' | 'assignedBy' | 'createdBy'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role'>;
  assignedBy?: Pick<User, '_id' | 'name' | 'email'> | string | null;
  createdBy?: Pick<User, '_id' | 'name' | 'email'> | string | null;
  importBatchId?: Pick<
    ContentImportBatch,
    '_id' | 'campaignName' | 'dateRange' | 'brandName' | 'fileName' | 'totalPosts'
  >;
  isOverdue?: boolean;
  executionStatus?: ExecutionStatus;
  taskApprovalStatus?: TaskApprovalStatus;
  publishingStatus?: string;
  submissionVersion?: number;
  submissions?: TaskSubmissionVersion[];
  latestActivity?: {
    action?: string;
    comment?: string;
    createdAt?: string;
  } | null;
};

const EXECUTION_STATUS_BADGE: Record<ExecutionStatus, { badge: string; dot: string; label: string }> = {
  pending: {
    badge: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
    dot: 'bg-slate-400',
    label: 'Pending',
  },
  in_progress: {
    badge: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
    dot: 'bg-blue-500',
    label: 'In Progress',
  },
  completed: {
    badge: 'border-teal-200 bg-teal-50 text-teal-700',
    dot: 'bg-teal-500',
    label: 'Completed',
  },
};

const APPROVAL_STATUS_BADGE: Record<TaskApprovalStatus, { badge: string; dot: string; label: string }> = {
  not_submitted: {
    badge: 'border-[#e1e6dc] bg-[#f7f9f3] text-[#546359]',
    dot: 'bg-slate-400',
    label: 'Not Submitted',
  },
  submitted: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    dot: 'bg-amber-500',
    label: 'Submitted',
  },
  under_review: {
    badge: 'border-[#c8dec0] bg-[#e7f0e3] text-[#244530]',
    dot: 'bg-[#244530]',
    label: 'Under Review',
  },
  revision_required: {
    badge: 'border-orange-200 bg-orange-50 text-orange-800',
    dot: 'bg-orange-500',
    label: 'Change Required',
  },
  approved: {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
    label: 'Approved',
  },
  rejected: {
    badge: 'border-rose-200 bg-rose-50 text-rose-700',
    dot: 'bg-rose-500',
    label: 'Rejected',
  },
};

export const WORK_STAGE_OPTIONS = [
  {
    value: 'Posted',
    dotClass: 'bg-emerald-500',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  {
    value: 'In Process',
    dotClass: 'bg-orange-500',
    badgeClass: 'border-orange-200 bg-orange-50 text-orange-700',
  },
  {
    value: 'Design Is Ready',
    dotClass: 'bg-amber-500',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  {
    value: 'VDO NOT RCVD',
    dotClass: 'bg-rose-500',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  {
    value: 'Delayed',
    dotClass: 'bg-pink-500',
    badgeClass: 'border-pink-200 bg-pink-50 text-pink-700',
  },
] as const;

export function getStageStyle(stage?: string) {
  if (!stage) return null;
  return (
    WORK_STAGE_OPTIONS.find(
      (opt) => opt.value.toLowerCase() === stage.trim().toLowerCase()
    ) || {
      value: stage,
      dotClass: 'bg-slate-400',
      badgeClass: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
    }
  );
}

function getDateBadgeParts(dateStr?: string | null): { dayNum: string; weekday: string } {
  if (!dateStr) return { dayNum: '--', weekday: 'TBD' };
  try {
    const d = parseISO(dateStr);
    if (Number.isNaN(d.getTime())) return { dayNum: '--', weekday: 'TBD' };
    return {
      dayNum: format(d, 'dd'),
      weekday: format(d, 'EEE').toUpperCase(),
    };
  } catch {
    return { dayNum: '--', weekday: 'TBD' };
  }
}

export function formatWorkspaceDeadline(dateStr?: string | null): string {
  if (!dateStr) return 'No deadline';
  try {
    const parsed = parseISO(dateStr);
    if (Number.isNaN(parsed.getTime())) return 'No deadline';
    const hasTime = dateStr.includes('T') && !dateStr.endsWith('T00:00:00.000Z');
    return format(parsed, hasTime ? 'MMM d, h:mm a' : 'MMM d, yyyy');
  } catch {
    return 'No deadline';
  }
}

interface WorkspaceTaskCardProps {
  task: WorkspaceTaskItem;
  isExpanded: boolean;
  onToggleExpand: () => void;
  isReviewPending?: boolean;
  isStatusPending?: boolean;
  isTimerPending?: boolean;
  showAssignee?: boolean;
  showClientBadgeWithLogo?: boolean;
  showApprovalWorkflow?: boolean;
  canReview?: boolean;
  onReviewAction?: (
    action: 'under_review' | 'approve' | 'request_changes' | 'reject',
    feedback?: string
  ) => void;
  onExecutionStatusChange?: (executionStatus: ExecutionStatus) => void;
  onTimerAction?: (action: 'start' | 'pause' | 'resume' | 'stop') => void;
  onStageChange?: (stage: string) => void;
  onViewApprovalHistory?: () => void;
  onSubmitWork?: () => void;
}

export function WorkspaceTaskCard({
  task,
  isExpanded,
  onToggleExpand,
  isReviewPending = false,
  isStatusPending = false,
  isTimerPending = false,
  showAssignee = false,
  showClientBadgeWithLogo = false,
  showApprovalWorkflow = true,
  canReview = false,
  onReviewAction,
  onExecutionStatusChange,
  onTimerAction,
  onStageChange,
  onViewApprovalHistory,
  onSubmitWork,
}: WorkspaceTaskCardProps) {
  const ws = task.workStatus || 'pending';
  // Posted is terminal: show Completed/Approved right away, even if a
  // cached task still carries the old pending workStatus.
  const isPostedStage =
    typeof task.stage === 'string' && task.stage.trim().toLowerCase() === 'posted';
  const execStatus: ExecutionStatus = isPostedStage
    ? 'completed'
    : task.executionStatus ||
      (ws === 'approved' || ws === 'submitted'
        ? 'completed'
        : ws === 'in_progress'
          ? 'in_progress'
          : 'pending');
  const approvalStatus: TaskApprovalStatus = isPostedStage
    ? 'approved'
    : task.taskApprovalStatus ||
      (ws === 'approved'
        ? 'approved'
        : ws === 'submitted'
          ? 'submitted'
          : ws === 'changes_requested'
            ? 'revision_required'
            : ws === 'rejected'
              ? 'rejected'
              : 'not_submitted');

  const execStyle = EXECUTION_STATUS_BADGE[execStatus] || EXECUTION_STATUS_BADGE.pending;
  const approvalStyle = APPROVAL_STATUS_BADGE[approvalStatus] || APPROVAL_STATUS_BADGE.not_submitted;
  const dateRef = task.deadline || task.scheduledDate;
  const { dayNum, weekday } = getDateBadgeParts(dateRef);
  const hasDate = Boolean(dateRef);
  const clientName = task.clientId?.companyName || task.clientId?.name || 'Internal / General';
  const empName = task.assignedTo?.name || 'Unassigned';
  const formatLabel = task.contentFormat || task.postType;
  const submissionVersion = task.submissionVersion || (task.submittedAt ? 1 : 0);
  const isResubmit = approvalStatus === 'revision_required' || approvalStatus === 'rejected';
  const { getValidUrl, markFailed } = useFailedMediaUrls();
  const clientLogoUrl = getValidUrl(task.clientId?.logo);

  return (
    <Card
      className={cn(
        'overflow-hidden rounded-xl border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md',
        approvalStatus === 'revision_required' && 'border-l-4 border-l-orange-500',
        approvalStatus === 'rejected' && 'border-l-4 border-l-rose-500',
        isPostedStage && 'border-l-4 border-l-emerald-500',
        isExpanded && 'border-[#d5ded1] shadow-md ring-1 ring-blue-500/25'
      )}
    >
      <CardContent className="p-0">
        {/* Accordion Header Row (matching Content Planner) */}
        <div
          role="button"
          tabIndex={0}
          onClick={onToggleExpand}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleExpand();
            }
          }}
          className="flex cursor-pointer items-center justify-between gap-3.5 px-4 py-3.5 sm:px-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            {/* Left Date Square */}
            <div
              className={cn(
                'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-xl border',
                hasDate
                  ? 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]'
                  : 'border-[#e1e6dc] bg-slate-100 text-[#546359]'
              )}
            >
              <span className="text-[15px] font-bold leading-none">{dayNum}</span>
              <span
                className={cn(
                  'mt-0.5 text-[9px] font-bold uppercase tracking-wider',
                  hasDate ? 'text-[#244530]' : 'text-slate-400'
                )}
              >
                {weekday}
              </span>
            </div>

            {clientLogoUrl && (
              <UploadedClientLogo
                src={clientLogoUrl}
                name={clientName}
                sizeClassName="h-[46px] w-[46px] rounded-full"
                onError={() => markFailed(clientLogoUrl)}
              />
            )}

            {/* Center Title & Clean Metadata Pills */}
            <div className="min-w-0 flex-1 space-y-1.5">
              <h3 className="truncate text-sm font-bold text-[#1d2d22] sm:text-base">
                {task.title}
              </h3>

              <div className="flex flex-wrap items-center gap-1.5">
                {(!clientLogoUrl || showClientBadgeWithLogo) && (
                  <Badge
                    variant="outline"
                    className="rounded-full border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                  >
                    {clientName}
                  </Badge>
                )}

                {task.isOverdue && (
                  <Badge
                    variant="outline"
                    className="rounded-full border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                  >
                    Overdue
                  </Badge>
                )}

                <Badge
                  variant="outline"
                  className={cn(
                    'gap-1 rounded-full px-2 py-0 text-[11px] font-medium',
                    execStyle.badge
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', execStyle.dot)} />
                  {execStyle.label}
                </Badge>

                {(() => {
                  const planStatus = task.status || task.publishingStatus;
                  if (!planStatus) return null;
                  const statusLabel =
                    POST_STATUSES.find((s) => s.value === planStatus)?.label ||
                    planStatus.replace(/_/g, ' ');
                  const statusColorClass =
                    STATUS_COLORS[planStatus] ||
                    'bg-slate-100 text-slate-700 border-slate-200';
                  return (
                    <Badge
                      variant="outline"
                      className={cn(
                        'rounded-full px-2 py-0 text-[11px] font-medium capitalize',
                        statusColorClass
                      )}
                    >
                      {statusLabel}
                    </Badge>
                  );
                })()}

                {(showApprovalWorkflow || approvalStatus === 'rejected') && (
                  <Badge
                    variant="outline"
                    className={cn(
                      'gap-1 rounded-full px-2 py-0 text-[11px] font-medium',
                      approvalStyle.badge
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', approvalStyle.dot)} />
                    {approvalStyle.label}
                  </Badge>
                )}

                {showApprovalWorkflow && submissionVersion > 0 && (
                  <span className="inline-flex items-center rounded-full border border-[#e1e6dc] bg-[#fefffb] px-2 py-0.5 text-[11px] font-medium text-[#546359]">
                    v{submissionVersion}
                    {task.submittedAt ? ` · ${formatWorkspaceDeadline(task.submittedAt)}` : ''}
                  </span>
                )}

                {(() => {
                  const stageStyle = getStageStyle(task.stage);
                  if (!stageStyle) return null;
                  return (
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
                  );
                })()}

                {formatLabel && (
                  <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium capitalize text-indigo-700">
                    {formatLabel}
                  </span>
                )}

                {showAssignee && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#e1e6dc] bg-[#fefffb] px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                    <UserIcon className="h-3 w-3 text-slate-400" />
                    {empName}
                  </span>
                )}

                <span className="inline-flex items-center rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-[11px] font-medium text-[#244530]">
                  Due · {formatWorkspaceDeadline(dateRef)}
                </span>

                {(Boolean(task.activeSessionStart) || (task.totalWorkSeconds || 0) > 0) && (
                  <LiveTimer
                    baseSeconds={task.totalWorkSeconds || 0}
                    activeSessionStart={task.activeSessionStart}
                    variant="compact"
                    className="rounded-full border border-[#e1e6dc] bg-[#fefffb] px-2.5 py-0.5"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Right Actions: Timer Controls + Submit (Employee) + Kebab Menu (Manager) + Accordion Toggle */}
          <div
            className="flex shrink-0 items-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {onTimerAction && approvalStatus !== 'approved' && (() => {
              const isTimerRunning = Boolean(task.activeSessionStart);
              const sessions = task.workSessions || [];
              const lastSession = sessions[sessions.length - 1];
              const hasPrevious = sessions.length > 0 || (task.totalWorkSeconds || 0) > 0;
              const isPaused = !isTimerRunning && lastSession?.status === 'paused';

              if (isTimerRunning) {
                return (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isTimerPending}
                      onClick={() => onTimerAction('pause')}
                      title="Pause timer"
                      className="h-8 gap-1 border-amber-200 bg-amber-50 px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      Pause
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isTimerPending}
                      onClick={() => onTimerAction('stop')}
                      title="Stop timer"
                      className="h-8 gap-1 border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Stop
                    </Button>
                  </>
                );
              }

              return (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isTimerPending}
                    onClick={() => onTimerAction(hasPrevious ? 'resume' : 'start')}
                    title={hasPrevious ? 'Resume timer' : 'Start timer'}
                    className="h-8 gap-1 border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {hasPrevious ? 'Resume' : 'Start'}
                  </Button>
                  {isPaused && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isTimerPending}
                      onClick={() => onTimerAction('stop')}
                      title="Stop timer"
                      className="h-8 gap-1 border-rose-200 bg-rose-50 px-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      <Square className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </>
              );
            })()}
            {showApprovalWorkflow && onSubmitWork && approvalStatus !== 'approved' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onSubmitWork}
                className={cn(
                  'h-8 gap-1.5 px-2.5 text-xs font-medium',
                  isResubmit
                    ? 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100'
                    : 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530] hover:bg-[#e7f0e3]'
                )}
              >
                <Send className="h-3.5 w-3.5" />
                {isResubmit ? 'Resubmit' : 'Submit'}
              </Button>
            )}

            {(onStageChange || (showApprovalWorkflow && canReview && onReviewAction)) ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  disabled={isReviewPending || isStatusPending}
                  aria-label="Task actions"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e1e6dc] bg-[#fefffb] text-[#546359] shadow-2xs transition hover:bg-[#f7f9f3] disabled:opacity-50"
                >
                  <MoreVertical className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {onStageChange &&
                    WORK_STAGE_OPTIONS.map((opt) => (
                      <DropdownMenuItem
                        key={opt.value}
                        disabled={task.stage === opt.value}
                        onClick={() => onStageChange(opt.value)}
                      >
                        <span className={cn('mr-2 h-2 w-2 shrink-0 rounded-full', opt.dotClass)} />
                        <span>{opt.value}</span>
                      </DropdownMenuItem>
                    ))}
                  {onStageChange && onExecutionStatusChange && <DropdownMenuSeparator />}
                  {onExecutionStatusChange && (
                    <>
                      <DropdownMenuItem
                        disabled={execStatus === 'pending'}
                        onClick={() => onExecutionStatusChange('pending')}
                      >
                        <RotateCcw className="mr-2 h-4 w-4 text-[#546359]" />
                        Mark Pending
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={execStatus === 'in_progress'}
                        onClick={() => onExecutionStatusChange('in_progress')}
                      >
                        <PlayCircle className="mr-2 h-4 w-4 text-[#244530]" />
                        Mark In Progress
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={execStatus === 'completed'}
                        onClick={() => onExecutionStatusChange('completed')}
                      >
                        <CheckCircle2 className="mr-2 h-4 w-4 text-teal-600" />
                        Mark Execution Completed
                      </DropdownMenuItem>
                    </>
                  )}
                  {(onStageChange || onExecutionStatusChange) &&
                    showApprovalWorkflow &&
                    canReview &&
                    onReviewAction && <DropdownMenuSeparator />}
                  {showApprovalWorkflow && canReview && onReviewAction && (
                    <>
                      <DropdownMenuItem
                        disabled={approvalStatus === 'approved'}
                        onClick={() => onReviewAction('approve')}
                      >
                        <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-600" />
                        Approved
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={approvalStatus === 'revision_required'}
                        onClick={() => onReviewAction('request_changes')}
                      >
                        <MessageSquareWarning className="mr-2 h-4 w-4 text-orange-600" />
                        Request Revision
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={approvalStatus === 'rejected'}
                        onClick={() => onReviewAction('reject')}
                      >
                        <XCircle className="mr-2 h-4 w-4 text-rose-600" />
                        Reject
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={approvalStatus === 'under_review'}
                        onClick={() => onReviewAction('under_review')}
                      >
                        <Eye className="mr-2 h-4 w-4 text-indigo-600" />
                        Mark Under Review
                      </DropdownMenuItem>
                      {onViewApprovalHistory && (
                        <DropdownMenuItem onClick={onViewApprovalHistory}>
                          <History className="mr-2 h-4 w-4 text-[#546359]" />
                          Approval History
                        </DropdownMenuItem>
                      )}
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : onExecutionStatusChange ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  disabled={isStatusPending}
                  aria-label="Employee task actions"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e1e6dc] bg-[#fefffb] text-[#546359] shadow-2xs transition hover:bg-[#f7f9f3] disabled:opacity-50"
                >
                  <MoreVertical className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem
                    disabled={execStatus === 'pending'}
                    onClick={() => onExecutionStatusChange('pending')}
                  >
                    <RotateCcw className="mr-2 h-4 w-4 text-[#546359]" />
                    Mark Pending
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={execStatus === 'in_progress'}
                    onClick={() => onExecutionStatusChange('in_progress')}
                  >
                    <PlayCircle className="mr-2 h-4 w-4 text-[#244530]" />
                    Mark In Progress
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={execStatus === 'completed'}
                    onClick={() => onExecutionStatusChange('completed')}
                  >
                    <CheckCircle2 className="mr-2 h-4 w-4 text-teal-600" />
                    Mark Execution Completed
                  </DropdownMenuItem>
                  {showApprovalWorkflow && onSubmitWork && approvalStatus !== 'approved' && (
                    <DropdownMenuItem onClick={onSubmitWork}>
                      <Send className="mr-2 h-4 w-4 text-indigo-600" />
                      {isResubmit ? 'Resubmit Work' : 'Submit Work'}
                    </DropdownMenuItem>
                  )}
                  {showApprovalWorkflow && onViewApprovalHistory && (
                    <DropdownMenuItem onClick={onViewApprovalHistory}>
                      <History className="mr-2 h-4 w-4 text-[#546359]" />
                      Approval History
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              showApprovalWorkflow &&
              onViewApprovalHistory && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onViewApprovalHistory}
                  title="Approval History"
                  className="h-8 w-8 p-0 text-[#546359] hover:bg-slate-100 hover:text-slate-700"
                >
                  <History className="h-4 w-4" />
                </Button>
              )
            )}

            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={isExpanded ? 'Collapse task details' : 'Expand task details'}
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#244530] transition-transform duration-200 hover:bg-[#e7f0e3]',
                isExpanded && 'rotate-45 text-[#546359]'
              )}
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Expanded Details Panel (Smooth Accordion matching Content Planner) */}
        <div
          className={cn(
            'grid transition-all duration-300 ease-out',
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          )}
        >
          <div className="overflow-hidden">
            <div className="space-y-3 border-t border-[#e1e6dc] bg-[#f7f9f3] px-4 py-4 sm:px-5">
              <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Deadline</span>
                  <p className="mt-0.5 font-semibold text-slate-800">
                    {formatWorkspaceDeadline(dateRef)}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Type / Format</span>
                  <p className="mt-0.5 font-semibold capitalize text-slate-800">
                    {formatLabel || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Platforms</span>
                  <p className="mt-0.5 font-semibold capitalize text-slate-800">
                    {task.platforms?.length ? task.platforms.join(', ') : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Content Plan</span>
                  <p className="mt-0.5 truncate font-semibold text-slate-800">
                    {task.importBatchId?.campaignName || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-slate-400">Assigned By</span>
                  <p className="mt-0.5 truncate font-semibold text-slate-800">
                    {(task.assignedBy && typeof task.assignedBy === 'object' ? task.assignedBy.name : null) ||
                      (task.createdBy && typeof task.createdBy === 'object' ? task.createdBy.name : null) ||
                      '—'}
                  </p>
                </div>
              </div>

              {(task.description ||
                task.shotList ||
                task.onScreenText ||
                task.cta ||
                task.notes) && (
                <div className="space-y-1.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3 text-xs">
                  <p className="font-semibold text-slate-800">Task Brief</p>
                  {task.description && <p className="text-[#546359]">{task.description}</p>}
                  {task.shotList && (
                    <p className="text-[#546359]">
                      <span className="font-medium text-slate-800">Shot List: </span>
                      {task.shotList}
                    </p>
                  )}
                  {task.onScreenText && (
                    <p className="text-[#546359]">
                      <span className="font-medium text-slate-800">On-Screen Text: </span>
                      {task.onScreenText}
                    </p>
                  )}
                  {task.cta && (
                    <p className="text-[#546359]">
                      <span className="font-medium text-slate-800">CTA: </span>
                      {task.cta}
                    </p>
                  )}
                  {task.notes && (
                    <p className="text-[#546359]">
                      <span className="font-medium text-slate-800">Notes: </span>
                      {task.notes}
                    </p>
                  )}
                </div>
              )}

              {(task.contentCopy?.trim() || task.latestActivity?.comment) && (
                <div className="space-y-1 text-xs text-[#546359]">
                  {task.contentCopy?.trim() && (
                    <p className="line-clamp-2">
                      <span className="font-medium text-slate-800">Caption: </span>
                      {task.contentCopy}
                    </p>
                  )}
                  {task.latestActivity?.comment && (
                    <p className="truncate text-[11px] text-[#546359]">
                      <span className="font-medium text-slate-700">Latest update: </span>
                      {task.latestActivity.comment}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
