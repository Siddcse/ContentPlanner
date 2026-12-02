'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  Search,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { mediaApi, workApi } from '@/services/api';
import type {
  Client,
  ContentImportBatch,
  Post,
  PostMediaItem,
  WorkActivity,
  WorkStatus,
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
import { Textarea } from '@/components/ui/textarea';

type WorkspaceTask = Omit<Post, 'clientId' | 'importBatchId'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  importBatchId?: Pick<ContentImportBatch, '_id' | 'campaignName' | 'dateRange' | 'brandName'>;
  isOverdue?: boolean;
};

const WORK_STATUS_BADGE: Record<string, string> = {
  pending: 'border-slate-200 bg-slate-100 text-slate-700',
  in_progress: 'border-blue-200 bg-blue-50 text-blue-700',
  submitted: 'border-amber-200 bg-amber-50 text-amber-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  changes_requested: 'border-orange-200 bg-orange-50 text-orange-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

const PRIORITY_BADGE: Record<string, string> = {
  low: 'border-slate-200 bg-slate-50 text-slate-600',
  medium: 'border-sky-200 bg-sky-50 text-sky-700',
  high: 'border-orange-200 bg-orange-50 text-orange-700',
  urgent: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatDateSafe(dateStr?: string) {
  if (!dateStr) return 'No deadline';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return 'No deadline';
  }
}

export default function EmployeeWorkspacePage() {
  const queryClient = useQueryClient();

  const [clientFilter, setClientFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [activeTask, setActiveTask] = useState<WorkspaceTask | null>(null);
  const [workNotesDraft, setWorkNotesDraft] = useState('');
  const [captionDraft, setCaptionDraft] = useState('');
  const [mediaDraft, setMediaDraft] = useState<PostMediaItem[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const workspaceQuery = useQuery({
    queryKey: [
      'work',
      'my-tasks',
      { clientFilter, statusFilter, priorityFilter, search },
    ],
    queryFn: () =>
      workApi.getMyTasks({
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        workStatus: statusFilter !== 'all' ? statusFilter : undefined,
        priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        search: search.trim() || undefined,
      }),
  });

  const historyQuery = useQuery({
    queryKey: ['work', 'task-history', activeTask?._id],
    queryFn: () => workApi.getTaskHistory(activeTask!._id),
    enabled: Boolean(activeTask?._id),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      postId,
      data,
    }: {
      postId: string;
      data: Record<string, unknown>;
    }) => workApi.updateTaskStatus(postId, data),
    onSuccess: () => {
      toast.success('Task updated');
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Update failed')),
  });

  const submitMutation = useMutation({
    mutationFn: ({
      postId,
      data,
    }: {
      postId: string;
      data: Record<string, unknown>;
    }) => workApi.submitTask(postId, data),
    onSuccess: () => {
      toast.success('Work submitted for Admin review');
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setActiveTask(null);
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Submission failed')),
  });

  const data = workspaceQuery.data?.data;
  const assignedClients: Client[] = data?.assignedClients ?? [];
  const assignedPlans: ContentImportBatch[] = data?.assignedPlans ?? [];
  const tasks: WorkspaceTask[] = data?.tasks ?? [];
  const stats = data?.stats ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    submitted: 0,
    approved: 0,
    changesRequested: 0,
    overdue: 0,
  };

  const openTaskModal = (task: WorkspaceTask) => {
    setActiveTask(task);
    setWorkNotesDraft(task.workNotes || '');
    setCaptionDraft(
      task.contentCopy ||
        (task.captions ? Object.values(task.captions)[0] || '' : '')
    );
    setMediaDraft(task.media || []);
  };

  const handleUploadFile = async (file: File) => {
    setUploadingMedia(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (activeTask?.clientId?._id) {
        formData.append('clientId', activeTask.clientId._id);
      }
      const res = await mediaApi.uploadMedia(formData);
      const uploaded = res?.data;
      if (uploaded) {
        const nextItem: PostMediaItem = {
          url: uploaded.cloudinaryUrl || uploaded.url,
          publicId: uploaded.publicId,
          type: uploaded.fileType?.startsWith('video') ? 'video' : 'image',
          thumbnail: uploaded.thumbnailUrl,
        };
        setMediaDraft((prev) => [...prev, nextItem]);
        toast.success('Media uploaded to library');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to upload media'));
    } finally {
      setUploadingMedia(false);
    }
  };

  const historyList: WorkActivity[] = useMemo(
    () => historyQuery.data?.data ?? [],
    [historyQuery.data]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            <Briefcase className="h-3.5 w-3.5" />
            Employee Workspace
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            My Assigned Tasks & Content Plans
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            View assigned companies, creative instructions, upload deliverables, and submit work for Admin review.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="border-slate-200">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Tasks</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Pending</p>
            <p className="mt-1 text-2xl font-bold text-slate-700">{stats.pending}</p>
          </CardContent>
        </Card>
        <Card className="border-blue-200 bg-blue-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-blue-700">In Progress</p>
            <p className="mt-1 text-2xl font-bold text-blue-700">{stats.inProgress}</p>
          </CardContent>
        </Card>
        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-amber-700">Submitted</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{stats.submitted}</p>
          </CardContent>
        </Card>
        <Card className="border-orange-200 bg-orange-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-orange-700">Changes Req.</p>
            <p className="mt-1 text-2xl font-bold text-orange-700">{stats.changesRequested}</p>
          </CardContent>
        </Card>
        <Card className="border-rose-200 bg-rose-50/40">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-rose-700">Overdue</p>
            <p className="mt-1 text-2xl font-bold text-rose-700">{stats.overdue}</p>
          </CardContent>
        </Card>
      </div>

      {/* Assigned Companies & Plans */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-blue-600" />
              Assigned Companies ({assignedClients.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {assignedClients.length === 0 ? (
              <p className="text-xs text-slate-500">No companies assigned yet.</p>
            ) : (
              assignedClients.map((c) => (
                <Badge key={c._id} variant="secondary" className="py-1 text-xs">
                  {c.companyName || c.name}
                </Badge>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <FileText className="h-4 w-4 text-indigo-600" />
              Assigned Content Plans ({assignedPlans.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {assignedPlans.length === 0 ? (
              <p className="text-xs text-slate-500">No imported content plans yet.</p>
            ) : (
              assignedPlans.map((plan) => (
                <Badge key={plan._id} variant="outline" className="py-1 text-xs">
                  {plan.campaignName || plan.fileName} ({plan.totalPosts} posts)
                </Badge>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="border-slate-200">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="pl-9"
            />
          </div>
          <Select value={clientFilter} onValueChange={(v) => setClientFilter(v ?? 'all')}>
            <SelectTrigger>
              <SelectValue>
                {clientFilter === 'all'
                  ? 'All Companies'
                  : (() => {
                      const cl = assignedClients.find((c) => c._id === clientFilter);
                      return cl ? cl.companyName || cl.name : 'Company';
                    })()}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Companies</SelectItem>
              {assignedClients.map((c) => (
                <SelectItem key={c._id} value={c._id}>
                  {c.companyName || c.name}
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
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="changes_requested">Changes Requested</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Task List */}
      {workspaceQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <Card className="border-slate-200">
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No tasks match your current filters.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {tasks.map((task) => {
            const ws = task.workStatus || 'pending';
            return (
              <Card
                key={task._id}
                className="border-slate-200 transition hover:border-blue-300"
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-xs">
                          {task.clientId?.companyName || task.clientId?.name || 'Client'}
                        </Badge>
                        <Badge className="capitalize" variant="secondary">
                          {task.contentFormat || task.postType}
                        </Badge>
                        {task.isOverdue && (
                          <Badge className="bg-rose-100 text-rose-700">
                            Overdue
                          </Badge>
                        )}
                      </div>
                      <h3 className="mt-1.5 font-semibold text-slate-900">
                        {task.title}
                      </h3>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <Badge className={WORK_STATUS_BADGE[ws] || ''} variant="outline">
                        {ws.replace('_', ' ')}
                      </Badge>
                    </div>
                  </div>

                  {task.reviewFeedback && ws === 'changes_requested' && (
                    <div className="rounded-lg border border-orange-200 bg-orange-50 p-2.5 text-xs text-orange-900">
                      <span className="font-semibold">Admin Feedback: </span>
                      {task.reviewFeedback}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5" />
                      Due: {formatDateSafe(task.deadline || task.scheduledDate)}
                    </span>
                    {task.platforms?.length > 0 && (
                      <span className="capitalize">
                        {task.platforms.join(', ')}
                      </span>
                    )}
                    {task.media?.length > 0 && (
                      <span className="flex items-center gap-1 text-emerald-700">
                        <ImageIcon className="h-3.5 w-3.5" />
                        {task.media.length} media attached
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex gap-2">
                      {ws === 'pending' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            updateMutation.mutate({
                              postId: task._id,
                              data: { workStatus: 'in_progress' },
                            })
                          }
                        >
                          Start Work
                        </Button>
                      )}
                    </div>
                    <Button
                      size="sm"
                      onClick={() => openTaskModal(task)}
                      className="bg-blue-600 text-white hover:bg-blue-700"
                    >
                      Open Workspace
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Task Detail & Submission Dialog */}
      <Dialog
        open={Boolean(activeTask)}
        onOpenChange={(open) => !open && setActiveTask(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {activeTask && (
            <>
              <DialogHeader>
                <DialogTitle>{activeTask.title}</DialogTitle>
                <DialogDescription>
                  {activeTask.clientId?.companyName || activeTask.clientId?.name} • Due{' '}
                  {formatDateSafe(activeTask.deadline || activeTask.scheduledDate)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-sm">
                {activeTask.reviewFeedback && (
                  <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-4 w-4 text-orange-600" />
                      Admin Review Feedback
                    </div>
                    <p className="mt-1">{activeTask.reviewFeedback}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Concept / Instructions
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">
                      {activeTask.description || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Shot List / Visual Requirements
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">
                      {activeTask.shotList || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      On-Screen Text
                    </p>
                    <p className="mt-1 text-xs text-slate-700">
                      {activeTask.onScreenText || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      CTA & Hashtags
                    </p>
                    <p className="mt-1 text-xs text-slate-700">
                      {activeTask.cta || '—'}{' '}
                      {activeTask.hashtags?.length > 0 && (
                        <span className="text-blue-600">
                          {activeTask.hashtags.join(' ')}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Caption / Copy</Label>
                  <Textarea
                    rows={3}
                    value={captionDraft}
                    onChange={(e) => setCaptionDraft(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Work Notes</Label>
                  <Textarea
                    rows={2}
                    value={workNotesDraft}
                    onChange={(e) => setWorkNotesDraft(e.target.value)}
                    placeholder="Add production notes, links, or comments for Admin..."
                  />
                </div>

                <div className="space-y-2">
                  <Label>Completed Media (Media Library)</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      {uploadingMedia ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload Media
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        disabled={uploadingMedia}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadFile(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <span className="text-xs text-slate-500">
                      {mediaDraft.length} file(s) attached
                    </span>
                  </div>
                  {mediaDraft.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {mediaDraft.map((m, i) => (
                        <div
                          key={`${m.url}-${i}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 py-1 pl-2.5 pr-1.5 text-xs font-medium text-slate-700"
                        >
                          <a
                            href={m.url}
                            target="_blank"
                            rel="noreferrer"
                            className="max-w-[220px] truncate hover:text-blue-600 hover:underline"
                          >
                            {m.type}: {m.url.split('/').pop()}
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setMediaDraft((prev) =>
                                prev.filter((_, idx) => idx !== i)
                              )
                            }
                            aria-label="Remove attached media"
                            title="Remove media"
                            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-500 transition hover:bg-rose-100 hover:text-rose-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Activity History */}
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
                    <History className="h-3.5 w-3.5" />
                    Activity History
                  </Label>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5 text-xs">
                    {historyList.length === 0 ? (
                      <p className="text-slate-400">No activity recorded yet.</p>
                    ) : (
                      historyList.map((act) => (
                        <div key={act._id} className="flex justify-between gap-2">
                          <span>
                            <strong className="capitalize">
                              {act.action.replace('_', ' ')}
                            </strong>
                            {act.comment ? ` — ${act.comment}` : ''}
                          </span>
                          <span className="shrink-0 text-slate-400">
                            {formatDateSafe(act.createdAt)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({
                      postId: activeTask._id,
                      data: {
                        workStatus:
                          activeTask.workStatus === 'pending'
                            ? 'in_progress'
                            : activeTask.workStatus,
                        workNotes: workNotesDraft,
                        contentCopy: captionDraft,
                        media: mediaDraft,
                      },
                    })
                  }
                >
                  Save Progress
                </Button>
                <Button
                  type="button"
                  disabled={submitMutation.isPending}
                  onClick={() =>
                    submitMutation.mutate({
                      postId: activeTask._id,
                      data: {
                        workNotes: workNotesDraft,
                        contentCopy: captionDraft,
                        media: mediaDraft,
                      },
                    })
                  }
                  className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {submitMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {activeTask.workStatus === 'changes_requested'
                    ? 'Resubmit Work'
                    : 'Submit for Review'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
