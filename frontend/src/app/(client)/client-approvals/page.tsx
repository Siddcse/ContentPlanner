'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { approvalsApi, postsApi } from '@/services/api';
import type { Approval, Post, User } from '@/types';
import { PLATFORMS, POST_TYPES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const POST_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  POST_TYPES.map((t) => [t.value, t.label])
);

const ACTION_LABELS: Record<string, string> = {
  approved: 'Approved',
  rejected: 'Rejected',
  revision_requested: 'Revision Requested',
};

type PopulatedApproval = Omit<Approval, 'postId' | 'reviewedBy'> & {
  postId: string | Pick<Post, '_id' | 'title' | 'platforms' | 'status'>;
  reviewedBy: string | Pick<User, '_id' | 'name' | 'email'>;
};

type QueueFeedbackTarget = {
  postId: string;
  postTitle: string;
  mode: 'reject' | 'revision';
} | null;

function formatScheduledDate(dateStr?: string): string {
  if (!dateStr) return 'Date TBD';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

function formatReviewedTime(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true });
  } catch {
    return dateStr;
  }
}

function getCaptionPreview(captions?: Record<string, string>): string {
  if (!captions) return '';
  const firstNonEmpty = Object.values(captions).find((v) => Boolean(v?.trim()));
  return firstNonEmpty?.trim() ?? '';
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null) {
    const errObj = error as {
      response?: { data?: { error?: string; message?: string } };
      message?: string;
    };
    return (
      errObj.response?.data?.error ||
      errObj.response?.data?.message ||
      errObj.message ||
      fallback
    );
  }
  return fallback;
}

export default function ClientApprovalsPage() {
  const queryClient = useQueryClient();
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<QueueFeedbackTarget>(null);
  const [feedbackText, setFeedbackText] = useState('');

  const pendingQuery = useQuery({
    queryKey: ['client-approvals-pending'],
    queryFn: () => postsApi.getPosts({ status: 'pending_approval', limit: 50 }),
  });

  const historyQuery = useQuery({
    queryKey: ['client-approvals-history'],
    queryFn: () => approvalsApi.getApprovals({ limit: 20 }),
  });

  const pendingPosts: Post[] = useMemo(() => {
    const raw =
      pendingQuery.data?.data ?? pendingQuery.data?.posts ?? pendingQuery.data;
    return Array.isArray(raw) ? raw : [];
  }, [pendingQuery.data]);

  const recentApprovals: PopulatedApproval[] = useMemo(() => {
    const raw =
      historyQuery.data?.data ??
      historyQuery.data?.approvals ??
      historyQuery.data;
    return Array.isArray(raw) ? raw : [];
  }, [historyQuery.data]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['client-approvals-pending'] });
    queryClient.invalidateQueries({ queryKey: ['client-approvals-history'] });
    queryClient.invalidateQueries({ queryKey: ['client-posts'] });
    queryClient.invalidateQueries({ queryKey: ['client-dashboard-posts'] });
  };

  const approveMutation = useMutation({
    mutationFn: (postId: string) => {
      setApprovingId(postId);
      return approvalsApi.approvePost(postId);
    },
    onSuccess: (_data, postId) => {
      toast.success('Post approved');
      queryClient.invalidateQueries({ queryKey: ['client-post', postId] });
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to approve post'));
    },
    onSettled: () => {
      setApprovingId(null);
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: async ({
      postId,
      mode,
      feedback,
    }: {
      postId: string;
      mode: 'reject' | 'revision';
      feedback: string;
    }) => {
      if (mode === 'reject') {
        return approvalsApi.rejectPost(postId, feedback);
      }
      return approvalsApi.requestRevision(postId, feedback);
    },
    onSuccess: (_data, variables) => {
      toast.success(
        variables.mode === 'reject'
          ? 'Post rejected with feedback'
          : 'Revision requested with feedback'
      );
      queryClient.invalidateQueries({ queryKey: ['client-post', variables.postId] });
      setFeedbackTarget(null);
      setFeedbackText('');
      invalidateAll();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to submit feedback'));
    },
  });

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackTarget) return;
    const trimmed = feedbackText.trim();
    if (!trimmed) {
      toast.error('Please enter a feedback comment before submitting.');
      return;
    }
    feedbackMutation.mutate({
      postId: feedbackTarget.postId,
      mode: feedbackTarget.mode,
      feedback: trimmed,
    });
  };

  if (pendingQuery.isError) {
    return (
      <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load approvals queue
        </h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          We couldn&apos;t fetch posts awaiting your review right now. Please try again.
        </p>
        <Button
          onClick={() => pendingQuery.refetch()}
          className="mt-4 gap-2"
          variant="outline"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Approvals Queue
            </h1>
            <Badge
              variant="outline"
              className="border-amber-200 bg-amber-50 text-amber-800"
            >
              {pendingQuery.isLoading ? '...' : `${pendingPosts.length} pending`}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Review upcoming posts, approve content for scheduling, or request revisions.
          </p>
        </div>

        <Link
          href="/client-posts"
          className={cn(
            buttonVariants({ variant: 'outline' }),
            'h-9 gap-2 rounded-lg border-[#e1e6dc] bg-[#fefffb] px-4 text-sm font-medium text-slate-700 hover:bg-[#f7f9f3]'
          )}
        >
          <span>All My Posts</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Pending Approvals Queue */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-teal-600" />
            <CardTitle className="text-base font-semibold text-[#1d2d22]">
              Awaiting Your Approval
            </CardTitle>
          </div>
          <CardDescription className="mt-0.5 text-xs text-[#546359]">
            Approve directly or open any post to inspect full media, hashtags, and comments.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {pendingQuery.isLoading ? (
            <div className="divide-y divide-[#e1e6dc] px-6 py-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="py-4">
                  <Skeleton className="h-24 w-full rounded-xl" />
                </div>
              ))}
            </div>
          ) : pendingPosts.length === 0 ? (
            <div className="p-8">
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-teal-200 bg-teal-50/40 px-6 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-[#1d2d22]">
                  All caught up!
                </h2>
                <p className="mt-1 max-w-sm text-sm text-[#546359]">
                  There are no posts waiting for your approval right now.
                </p>
                <Link
                  href="/client-posts"
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'mt-4 border-teal-200 bg-[#fefffb] text-teal-700 hover:bg-teal-50'
                  )}
                >
                  Browse All Posts
                </Link>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#e1e6dc]">
              {pendingPosts.map((post) => {
                const thumbnail = post.media?.[0]?.thumbnail || post.media?.[0]?.url;
                const captionPreview = getCaptionPreview(post.captions);
                const isApproving =
                  approveMutation.isPending && approvingId === post._id;

                return (
                  <div
                    key={post._id}
                    className="flex flex-col justify-between gap-4 px-6 py-5 transition-colors hover:bg-[#f7f9f3] lg:flex-row lg:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      {thumbnail && (
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#e1e6dc] bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumbnail}
                            alt={post.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {post.platforms?.map((platform) => (
                            <span
                              key={platform}
                              className="inline-flex items-center rounded-md border border-[#e1e6dc] bg-[#f7f9f3] px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {PLATFORM_LABELS[platform] ?? platform}
                            </span>
                          ))}
                          <span className="inline-flex items-center rounded-md border border-teal-200/70 bg-teal-50/70 px-2 py-0.5 text-[11px] font-medium text-teal-700">
                            {POST_TYPE_LABELS[post.postType] ?? post.postType}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-medium',
                              STATUS_COLORS.pending_approval
                            )}
                          >
                            Pending Approval
                          </Badge>
                        </div>

                        <Link
                          href={`/client-posts/${post._id}`}
                          className="block truncate text-base font-semibold text-[#1d2d22] hover:text-teal-700"
                        >
                          {post.title}
                        </Link>

                        <p className="line-clamp-2 text-sm text-[#546359]">
                          {captionPreview || 'No caption provided.'}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-[#546359] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {formatScheduledDate(post.scheduledDate)}
                          </span>
                          {post.scheduledTime && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              {post.scheduledTime}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isApproving || feedbackMutation.isPending}
                        onClick={() => approveMutation.mutate(post._id)}
                        className="h-8 gap-1.5 rounded-lg bg-teal-600 px-3 text-xs font-medium text-white hover:bg-teal-700"
                      >
                        {isApproving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isApproving || feedbackMutation.isPending}
                        onClick={() => {
                          setFeedbackText('');
                          setFeedbackTarget({
                            postId: post._id,
                            postTitle: post.title,
                            mode: 'revision',
                          });
                        }}
                        className="h-8 gap-1.5 rounded-lg border-orange-200 bg-orange-50/70 px-3 text-xs font-medium text-orange-700 hover:bg-orange-100 hover:text-orange-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Revision
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isApproving || feedbackMutation.isPending}
                        onClick={() => {
                          setFeedbackText('');
                          setFeedbackTarget({
                            postId: post._id,
                            postTitle: post.title,
                            mode: 'reject',
                          });
                        }}
                        className="h-8 gap-1.5 rounded-lg border-red-200 bg-red-50/70 px-3 text-xs font-medium text-red-700 hover:bg-red-100 hover:text-red-800"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>

                      <Link
                        href={`/client-posts/${post._id}`}
                        className={cn(
                          buttonVariants({ variant: 'outline', size: 'sm' }),
                          'h-8 gap-1 rounded-lg border-[#e1e6dc] bg-[#fefffb] px-3 text-xs font-medium text-slate-700 hover:bg-[#f7f9f3]'
                        )}
                      >
                        <span>Details</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Approval Decisions */}
      <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardHeader className="border-b border-[#e1e6dc] px-6 py-4">
          <CardTitle className="text-base font-semibold text-[#1d2d22]">
            Recent Approval Decisions
          </CardTitle>
          <CardDescription className="mt-0.5 text-xs text-[#546359]">
            History of your latest approvals, revision requests, and rejections.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {historyQuery.isLoading ? (
            <div className="divide-y divide-[#e1e6dc] px-6 py-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="py-3.5">
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ))}
            </div>
          ) : recentApprovals.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No recent approval decisions yet
              </p>
              <p className="mt-1 text-xs text-[#546359]">
                Your approval history will appear here once you review posts.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#e1e6dc]">
              {recentApprovals.map((item) => {
                const postObj =
                  typeof item.postId === 'object' && item.postId !== null
                    ? item.postId
                    : null;
                const postIdStr = postObj?._id ?? (typeof item.postId === 'string' ? item.postId : '');
                const postTitle = postObj?.title || 'Post';
                const reviewer =
                  typeof item.reviewedBy === 'object' && item.reviewedBy !== null
                    ? item.reviewedBy.name
                    : null;

                return (
                  <div
                    key={item._id}
                    className="flex flex-col justify-between gap-3 px-6 py-4 transition-colors hover:bg-[#f7f9f3] sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            STATUS_COLORS[item.action] ??
                              'border-[#e1e6dc] bg-slate-100 text-slate-700'
                          )}
                        >
                          {ACTION_LABELS[item.action] ?? item.action}
                        </Badge>
                        {postIdStr ? (
                          <Link
                            href={`/client-posts/${postIdStr}`}
                            className="truncate text-sm font-semibold text-[#1d2d22] hover:text-teal-700"
                          >
                            {postTitle}
                          </Link>
                        ) : (
                          <span className="truncate text-sm font-semibold text-[#1d2d22]">
                            {postTitle}
                          </span>
                        )}
                      </div>

                      {item.feedback && (
                        <p className="line-clamp-2 text-xs text-[#546359]">
                          Feedback: &ldquo;{item.feedback}&rdquo;
                        </p>
                      )}

                      <p className="text-[11px] text-slate-400">
                        {reviewer ? `Reviewed by ${reviewer} · ` : ''}
                        {formatReviewedTime(item.reviewedAt || item.createdAt)}
                      </p>
                    </div>

                    {postIdStr && (
                      <Link
                        href={`/client-posts/${postIdStr}`}
                        className={cn(
                          buttonVariants({ variant: 'ghost', size: 'sm' }),
                          'h-8 shrink-0 gap-1 text-xs font-medium text-teal-700 hover:bg-teal-50 hover:text-teal-800'
                        )}
                      >
                        <span>View Post</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Feedback Dialog for Quick Reject / Request Revision */}
      <Dialog
        open={feedbackTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFeedbackTarget(null);
            setFeedbackText('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {feedbackTarget?.mode === 'reject'
                ? 'Reject Post'
                : 'Request Revision'}
            </DialogTitle>
            <DialogDescription>
              {feedbackTarget?.postTitle
                ? `Provide feedback for "${feedbackTarget.postTitle}".`
                : 'Provide feedback for your agency team.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFeedbackSubmit} className="space-y-4">
            <Textarea
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder={
                feedbackTarget?.mode === 'reject'
                  ? 'Reason for rejection (required)...'
                  : 'Describe the requested changes (required)...'
              }
              rows={4}
              required
              className="resize-none border-[#e1e6dc] text-sm focus-visible:border-teal-500 focus-visible:ring-teal-500/20"
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFeedbackTarget(null);
                  setFeedbackText('');
                }}
                disabled={feedbackMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!feedbackText.trim() || feedbackMutation.isPending}
                className={cn(
                  'gap-1.5 text-white',
                  feedbackTarget?.mode === 'reject'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-orange-600 hover:bg-orange-700'
                )}
              >
                {feedbackMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {feedbackTarget?.mode === 'reject'
                  ? 'Confirm Reject'
                  : 'Submit Revision Request'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
