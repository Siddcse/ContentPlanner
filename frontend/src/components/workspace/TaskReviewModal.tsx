'use client';

import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileText,
  Film,
  History,
  Loader2,
  MessageSquareWarning,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { workApi } from '@/services/api';
import type { TaskApprovalLogItem, TaskSubmissionVersion } from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
import {
  formatWorkspaceDeadline,
  type WorkspaceTaskItem,
} from '@/components/workspace/WorkspaceTaskCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const DEFAULT_CHECKLIST = [
  'Brand guidelines and tone followed',
  'Media quality, dimensions, and format verified',
  'Caption, hashtags, and CTA match brief',
  'All task requirements completed accurately',
];

const APPROVAL_BADGE_MAP: Record<string, string> = {
  not_submitted: 'border-[#e1e6dc] bg-slate-100 text-slate-700',
  submitted: 'border-amber-200 bg-amber-50 text-amber-800',
  under_review: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  revision_required: 'border-orange-200 bg-orange-50 text-orange-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatDecisionLabel(val?: string) {
  if (!val) return 'Not Submitted';
  return val.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy · h:mm a');
  } catch {
    return '—';
  }
}

interface TaskReviewModalProps {
  task: WorkspaceTaskItem | null;
  onClose: () => void;
}

export function TaskReviewModal({ task, onClose }: TaskReviewModalProps) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [checklist, setChecklist] = useState<Array<{ label: string; checked: boolean }>>(() =>
    DEFAULT_CHECKLIST.map((label) => ({ label, checked: false }))
  );

  useEffect(() => {
    if (task) {
      setFeedback('');
      setSelectedVersion(task.submissionVersion || null);
      setChecklist(DEFAULT_CHECKLIST.map((label) => ({ label, checked: false })));
    }
  }, [task?._id]);

  const historyQuery = useQuery({
    queryKey: ['work', 'approval-history', task?._id],
    queryFn: () => workApi.getTaskApprovalHistory(task!._id),
    enabled: Boolean(task?._id),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      action,
      comment,
    }: {
      action: 'under_review' | 'approve' | 'request_changes' | 'reject';
      comment?: string;
    }) =>
      workApi.reviewTask(task!._id, {
        action,
        feedback: comment,
        checklist,
      }),
    onSuccess: (_res, vars) => {
      const msgMap = {
        under_review: 'Task marked Under Review',
        approve: 'Task approved successfully',
        request_changes: 'Revision requested and employee notified',
        reject: 'Task rejected with reason recorded',
      };
      toast.success(msgMap[vars.action]);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      if (vars.action !== 'under_review') {
        onClose();
      } else {
        historyQuery.refetch();
      }
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Review action failed')),
  });

  if (!task) return null;

  const historyData = historyQuery.data?.data;
  const submissions: TaskSubmissionVersion[] = historyData?.submissions ?? task.submissions ?? [];
  const logs: TaskApprovalLogItem[] = historyData?.logs ?? [];
  const currentApprovalStatus =
    historyData?.taskApprovalStatus || task.taskApprovalStatus || 'not_submitted';

  const activeSubmission =
    submissions.find((s) => s.version === selectedVersion) || submissions[0] || null;
  const displayMedia = activeSubmission?.media?.length ? activeSubmission.media : task.media || [];
  const displayCopy = activeSubmission?.contentCopy || task.contentCopy || '';
  const displayNotes = activeSubmission?.notes || task.workNotes || '';

  const handleAction = (action: 'under_review' | 'approve' | 'request_changes' | 'reject') => {
    const trimmed = feedback.trim();
    if (action === 'request_changes' && !trimmed) {
      toast.error('Feedback is mandatory when requesting a revision.');
      return;
    }
    if (action === 'reject' && !trimmed) {
      toast.error('Rejection reason is mandatory when rejecting a submission.');
      return;
    }
    reviewMutation.mutate({ action, comment: trimmed });
  };

  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {task.clientId?.companyName || task.clientId?.name || 'Client'}
            </Badge>
            <Badge
              variant="outline"
              className={APPROVAL_BADGE_MAP[currentApprovalStatus] || ''}
            >
              {formatDecisionLabel(currentApprovalStatus)}
            </Badge>
            {(task.submissionVersion || 0) > 0 && (
              <Badge variant="outline" className="border-[#e1e6dc] bg-[#f7f9f3] text-slate-700">
                Version v{task.submissionVersion}
              </Badge>
            )}
          </div>
          <DialogTitle className="mt-1 text-lg">{task.title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1">
              <UserIcon className="h-3.5 w-3.5" />
              Employee: <strong>{task.assignedTo?.name || 'Unassigned'}</strong>
              {task.assignedTo?.profession ? ` (${task.assignedTo.profession})` : ''}
            </span>
            <span>• Deadline: {formatWorkspaceDeadline(task.deadline || task.scheduledDate)}</span>
            {task.submittedAt && <span>• Submitted: {formatDateTime(task.submittedAt)}</span>}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-5 py-2 lg:grid-cols-12">
          {/* Left: Submitted Files, Previews & Task Requirements */}
          <div className="space-y-4 lg:col-span-7">
            {/* Version Switcher if multiple versions exist */}
            {submissions.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-3 py-2">
                <span className="text-xs font-semibold text-slate-700">
                  Submission Versions ({submissions.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {submissions.map((sub) => {
                    const isActive = (activeSubmission?.version ?? 0) === sub.version;
                    return (
                      <button
                        key={sub.version}
                        type="button"
                        onClick={() => setSelectedVersion(sub.version)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                          isActive
                            ? 'bg-[#244530] text-white shadow-2xs'
                            : 'border border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        v{sub.version}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Submitted Media Previews */}
            <div className="space-y-2 rounded-lg border border-[#e1e6dc] p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Eye className="h-3.5 w-3.5 text-[#244530]" />
                Submitted Files &amp; Previews
                {activeSubmission ? ` (v${activeSubmission.version})` : ''}
              </p>
              {displayMedia.length === 0 ? (
                <p className="rounded-md bg-[#f7f9f3] px-3 py-4 text-center text-xs text-[#546359]">
                  No media files attached to this submission.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {displayMedia.map((m, idx) => {
                    const url = m.url || m.thumbnail || '';
                    const isVideo =
                      m.type?.startsWith('video') || /\.(mp4|mov|webm|mkv)$/i.test(url);
                    return (
                      <div
                        key={`${url}-${idx}`}
                        className="overflow-hidden rounded-lg border border-[#e1e6dc] bg-[#f7f9f3]"
                      >
                        {isVideo ? (
                          <div className="flex h-36 flex-col items-center justify-center gap-1.5 bg-slate-900 text-slate-200">
                            <Film className="h-7 w-7 text-blue-400" />
                            <span className="text-[11px]">Video Asset</span>
                          </div>
                        ) : url ? (
                          <img
                            src={url}
                            alt={`Submission file ${idx + 1}`}
                            className="h-36 w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-36 items-center justify-center text-xs text-slate-400">
                            File
                          </div>
                        )}
                        {url && (
                          <div className="flex items-center justify-between border-t border-[#e1e6dc] bg-[#fefffb] px-2.5 py-1.5 text-[11px]">
                            <span className="truncate text-[#546359]">
                              {'fileName' in m && m.fileName ? m.fileName : `Attachment ${idx + 1}`}
                            </span>
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 font-medium text-[#244530] hover:underline"
                            >
                              Open <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {displayNotes && (
                <div className="rounded-md bg-[#f7f9f3] p-2.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-800">Employee Notes: </span>
                  {displayNotes}
                </div>
              )}
              {displayCopy && (
                <div className="rounded-md bg-[#f7f9f3] p-2.5 text-xs text-slate-700">
                  <span className="font-semibold text-slate-800">Caption / Copy: </span>
                  <p className="mt-1 whitespace-pre-wrap">{displayCopy}</p>
                </div>
              )}
            </div>

            {/* Task Requirements */}
            <div className="space-y-2 rounded-lg border border-[#e1e6dc] p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                <FileText className="h-3.5 w-3.5 text-indigo-600" />
                Task Requirements &amp; Brief
              </p>
              <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
                <div>
                  <span className="text-slate-400">Format:</span>{' '}
                  <strong className="capitalize text-slate-700">
                    {task.contentFormat || task.postType}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Platforms:</span>{' '}
                  <strong className="capitalize text-slate-700">
                    {task.platforms?.length ? task.platforms.join(', ') : '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Plan:</span>{' '}
                  <strong className="text-slate-700">
                    {task.importBatchId?.campaignName || '—'}
                  </strong>
                </div>
              </div>
              {task.description && <p className="text-[#546359]">{task.description}</p>}
              {task.shotList && (
                <p className="text-[#546359]">
                  <strong className="text-slate-800">Shot List:</strong> {task.shotList}
                </p>
              )}
              {task.onScreenText && (
                <p className="text-[#546359]">
                  <strong className="text-slate-800">On-Screen Text:</strong> {task.onScreenText}
                </p>
              )}
              {task.cta && (
                <p className="text-[#546359]">
                  <strong className="text-slate-800">CTA:</strong> {task.cta}
                </p>
              )}
            </div>
          </div>

          {/* Right: Review Checklist, Decision Feedback & Previous History */}
          <div className="space-y-4 lg:col-span-5">
            {/* Review Checklist */}
            <div className="space-y-2.5 rounded-lg border border-[#e1e6dc] p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                Review Checklist
              </p>
              <div className="space-y-2">
                {checklist.map((item, idx) => (
                  <label
                    key={item.label}
                    className="flex cursor-pointer items-start gap-2 text-xs text-slate-700"
                  >
                    <Checkbox
                      checked={item.checked}
                      onCheckedChange={(checked) =>
                        setChecklist((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, checked: Boolean(checked) } : c
                          )
                        )
                      }
                      className="mt-0.5"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Feedback / Reason Input */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Manager Feedback / Rejection Reason
              </Label>
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                rows={3}
                placeholder="Optional for Approve. Mandatory for Request Revision or Reject..."
                className="text-xs"
              />
            </div>

            {/* Previous Review History */}
            <div className="space-y-2 rounded-lg border border-[#e1e6dc] p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <History className="h-3.5 w-3.5 text-[#546359]" />
                Previous Review History
              </p>
              {historyQuery.isLoading ? (
                <div className="flex items-center gap-2 py-2 text-xs text-[#546359]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading history...
                </div>
              ) : logs.length === 0 ? (
                <p className="text-xs text-slate-400">No review history recorded yet.</p>
              ) : (
                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {logs.map((log) => {
                    const mgrName =
                      typeof log.managerId === 'object' ? log.managerId?.name : 'Manager';
                    return (
                      <div
                        key={log._id}
                        className="rounded-md border border-[#e1e6dc] bg-[#f7f9f3] p-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800">
                            {formatDecisionLabel(log.decision)} (v{log.submissionVersion})
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[#546359]">
                          By {mgrName} • {formatDecisionLabel(log.previousStatus)} →{' '}
                          {formatDecisionLabel(log.newStatus)}
                        </p>
                        {log.feedback && (
                          <p className="mt-1 text-slate-700">&ldquo;{log.feedback}&rdquo;</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 border-t border-[#e1e6dc] pt-3 sm:flex-row sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {currentApprovalStatus === 'submitted' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={reviewMutation.isPending}
                onClick={() => handleAction('under_review')}
                className="border-indigo-200 text-indigo-700 hover:bg-indigo-50"
              >
                Mark Under Review
              </Button>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reviewMutation.isPending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reviewMutation.isPending}
              onClick={() => handleAction('reject')}
              className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              Reject
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reviewMutation.isPending}
              onClick={() => handleAction('request_changes')}
              className="gap-1.5 border-orange-200 text-orange-700 hover:bg-orange-50"
            >
              <MessageSquareWarning className="h-3.5 w-3.5" />
              Request Revision
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={reviewMutation.isPending}
              onClick={() => handleAction('approve')}
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
