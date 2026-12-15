'use client';

import { format, parseISO } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { History, Loader2 } from 'lucide-react';
import { workApi } from '@/services/api';
import type { TaskApprovalLogItem, TaskSubmissionVersion } from '@/types';
import type { WorkspaceTaskItem } from '@/components/workspace/WorkspaceTaskCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

function formatLabel(val?: string) {
  if (!val) return '—';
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

interface TaskApprovalHistoryModalProps {
  task: WorkspaceTaskItem | null;
  onClose: () => void;
}

export function TaskApprovalHistoryModal({
  task,
  onClose,
}: TaskApprovalHistoryModalProps) {
  const historyQuery = useQuery({
    queryKey: ['work', 'approval-history', task?._id],
    queryFn: () => workApi.getTaskApprovalHistory(task!._id),
    enabled: Boolean(task?._id),
  });

  if (!task) return null;

  const data = historyQuery.data?.data;
  const logs: TaskApprovalLogItem[] = data?.logs ?? [];
  const submissions: TaskSubmissionVersion[] = data?.submissions ?? [];

  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-[#244530]" />
            Approval Audit Trail
          </DialogTitle>
          <DialogDescription className="text-xs">
            {task.title} • {task.clientId?.companyName || task.clientId?.name || 'Client'}
          </DialogDescription>
        </DialogHeader>

        {historyQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-[#546359]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading approval history...
          </div>
        ) : (
          <div className="space-y-4 py-1">
            {submissions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Submission Versions ({submissions.length})
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {submissions.map((sub) => {
                    const empName =
                      typeof sub.submittedBy === 'object' ? sub.submittedBy?.name : 'Employee';
                    return (
                      <div
                        key={sub.version}
                        className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <Badge variant="outline" className="bg-[#fefffb] text-[11px]">
                            Version v{sub.version}
                          </Badge>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(sub.submittedAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-[#546359]">
                          By {empName} • {sub.media?.length || 0} file(s)
                        </p>
                        {sub.notes && (
                          <p className="mt-1 line-clamp-2 text-[11px] text-[#546359]">
                            {sub.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Immutable Decision Log ({logs.length})
              </p>
              {logs.length === 0 ? (
                <p className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] py-6 text-center text-xs text-[#546359]">
                  No approval decisions recorded for this task yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {logs.map((log) => {
                    const mgrName =
                      typeof log.managerId === 'object' ? log.managerId?.name : 'User';
                    const empName =
                      typeof log.employeeId === 'object' ? log.employeeId?.name : 'Employee';
                    return (
                      <div
                        key={log._id}
                        className="rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3 text-xs shadow-2xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-[11px] font-semibold">
                              {formatLabel(log.decision)}
                            </Badge>
                            <span className="text-[11px] text-[#546359]">
                              v{log.submissionVersion}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[#546359]">
                          Actor: <strong className="text-slate-800">{mgrName}</strong>
                          {empName ? ` • Employee: ${empName}` : ''}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#546359]">
                          Status: {formatLabel(log.previousStatus)} →{' '}
                          <strong className="text-slate-700">{formatLabel(log.newStatus)}</strong>
                        </p>
                        {log.feedback && (
                          <p className="mt-1.5 rounded bg-[#f7f9f3] p-2 text-slate-700">
                            {log.feedback}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
