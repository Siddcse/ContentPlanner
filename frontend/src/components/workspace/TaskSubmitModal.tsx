'use client';

import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ExternalLink,
  History,
  Loader2,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { mediaApi, workApi } from '@/services/api';
import type { TaskSubmissionVersion } from '@/types';
import { extractErrorMessage } from '@/components/posts/postHelpers';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface MediaItem {
  url: string;
  publicId?: string;
  type?: string;
  thumbnail?: string;
  fileName?: string;
}

interface TaskSubmitModalProps {
  task: WorkspaceTaskItem | null;
  onClose: () => void;
}

export function TaskSubmitModal({ task, onClose }: TaskSubmitModalProps) {
  const queryClient = useQueryClient();
  const [workNotes, setWorkNotes] = useState('');
  const [contentCopy, setContentCopy] = useState('');
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (task) {
      setWorkNotes(task.workNotes || '');
      setContentCopy(task.contentCopy || '');
      setMediaList(
        (task.media || []).map((m) => ({
          url: m.url,
          publicId: m.publicId,
          type: m.type,
          thumbnail: m.thumbnail,
        }))
      );
    }
  }, [task?._id]);

  const historyQuery = useQuery({
    queryKey: ['work', 'approval-history', task?._id],
    queryFn: () => workApi.getTaskApprovalHistory(task!._id),
    enabled: Boolean(task?._id),
  });

  const previousVersions: TaskSubmissionVersion[] = historyQuery.data?.data?.submissions ?? [];

  const submitMutation = useMutation({
    mutationFn: () =>
      workApi.submitTask(task!._id, {
        workNotes,
        contentCopy,
        media: mediaList,
        comment: workNotes.trim() || 'Submitted work for manager review',
      }),
    onSuccess: () => {
      const nextVer = (task?.submissionVersion || 0) + 1;
      toast.success(`Submitted v${nextVer} for manager review`);
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      onClose();
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Failed to submit work')),
  });

  if (!task) return null;

  const isResubmission =
    task.taskApprovalStatus === 'revision_required' ||
    task.taskApprovalStatus === 'rejected' ||
    task.workStatus === 'changes_requested';

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const uploaded: MediaItem[] = [];
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await mediaApi.uploadMedia(fd);
        const item = res?.data;
        const itemUrl = item?.cloudinaryUrl || item?.url || item?.thumbnailUrl;
        if (itemUrl) {
          uploaded.push({
            url: itemUrl,
            publicId: item.cloudinaryPublicId || item.publicId,
            type: item.fileType || item.type || file.type,
            thumbnail: item.thumbnailUrl || item.thumbnail || itemUrl,
            fileName: item.fileName || file.name,
          });
        }
      }
      if (uploaded.length > 0) {
        setMediaList((prev) => [...prev, ...uploaded]);
        toast.success(`${uploaded.length} file(s) uploaded`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'File upload failed'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {task.clientId?.companyName || task.clientId?.name || 'Client'}
            </Badge>
            <Badge variant="outline" className="border-[#d5ded1] bg-[#e7f0e3] text-[#244530]">
              Submitting Version v{(task.submissionVersion || 0) + 1}
            </Badge>
          </div>
          <DialogTitle className="mt-1 text-base">
            {isResubmission ? 'Resubmit Corrected Work' : 'Submit Work for Review'}
          </DialogTitle>
          <DialogDescription className="text-xs">{task.title}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {isResubmission && task.reviewFeedback && (
            <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 text-orange-600" />
                Manager Feedback
              </p>
              <p className="mt-1 whitespace-pre-wrap">{task.reviewFeedback}</p>
            </div>
          )}

          {/* Upload Files */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-slate-700">
              Attach / Upload Deliverables
            </Label>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-[#f7f9f3]">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#244530]" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-[#244530]" />
                )}
                {uploading ? 'Uploading...' : 'Upload Files'}
                <Input
                  type="file"
                  multiple
                  accept="image/*,video/*,.pdf"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-400">
                Images, videos, or PDFs ({mediaList.length} attached)
              </span>
            </div>

            {mediaList.length > 0 && (
              <div className="space-y-1.5">
                {mediaList.map((m, idx) => (
                  <div
                    key={`${m.url}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-1.5 text-xs"
                  >
                    <a
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate text-[#244530] hover:underline"
                    >
                      {m.fileName || m.url}
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setMediaList((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="shrink-0 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">Caption / Copy</Label>
            <Textarea
              value={contentCopy}
              onChange={(e) => setContentCopy(e.target.value)}
              rows={3}
              placeholder="Updated caption or post copy..."
              className="text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">
              Submission Notes
            </Label>
            <Textarea
              value={workNotes}
              onChange={(e) => setWorkNotes(e.target.value)}
              rows={2}
              placeholder="Describe what was completed or corrected..."
              className="text-xs"
            />
          </div>

          {previousVersions.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <History className="h-3.5 w-3.5 text-[#546359]" />
                Previous Submissions ({previousVersions.length})
              </p>
              <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                {previousVersions.map((sub) => (
                  <div
                    key={sub.version}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#e1e6dc] bg-[#fefffb] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-slate-800">v{sub.version}</span>
                      <span className="ml-2 text-slate-400">
                        {sub.submittedAt
                          ? format(parseISO(sub.submittedAt), 'MMM d, h:mm a')
                          : ''}
                      </span>
                      {sub.notes && (
                        <p className="truncate text-[#546359]">{sub.notes}</p>
                      )}
                    </div>
                    {sub.media?.[0]?.url && (
                      <a
                        href={sub.media[0].url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-[#244530] hover:underline"
                      >
                        {sub.media.length} file(s)
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={submitMutation.isPending || uploading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => submitMutation.mutate()}
            disabled={submitMutation.isPending || uploading}
            className="gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
          >
            {submitMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {isResubmission ? 'Resubmit for Review' : 'Submit for Review'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
