'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Film,
  Hash,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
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
import { approvalsApi, commentsApi, postsApi } from '@/services/api';
import type { Comment, PostMediaItem, PostWithDetails, User } from '@/types';
import { PLATFORMS, POST_STATUSES, POST_TYPES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const POST_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  POST_TYPES.map((t) => [t.value, t.label])
);

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Agency Owner',
  agency_admin: 'Agency Admin',
  manager: 'Manager',
  editor_designer: 'Agency Team',
  team_member: 'Agency Team',
  client: 'Client',
};

function formatDate(dateStr?: string): string {
  if (!dateStr) return 'Unscheduled';
  try {
    return format(parseISO(dateStr), 'EEEE, MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

function formatCommentTime(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true });
  } catch {
    return dateStr;
  }
}

function isVideoMedia(item: PostMediaItem): boolean {
  if (item.type?.toLowerCase().includes('video')) return true;
  return /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(item.url);
}

function getInitials(name?: string): string {
  if (!name) return 'U';
  return name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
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

type FeedbackDialogMode = 'reject' | 'revision' | null;

export default function ClientPostDetailPage() {
  const params = useParams<{ id: string }>();
  const postId = params?.id;
  const queryClient = useQueryClient();

  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const [feedbackMode, setFeedbackMode] = useState<FeedbackDialogMode>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [commentText, setCommentText] = useState('');

  const postQuery = useQuery({
    queryKey: ['client-post', postId],
    queryFn: () => postsApi.getPost(postId),
    enabled: Boolean(postId),
  });

  const commentsQuery = useQuery({
    queryKey: ['client-post-comments', postId],
    queryFn: () => commentsApi.getComments(postId),
    enabled: Boolean(postId),
  });

  const post: PostWithDetails | null = useMemo(() => {
    const raw =
      postQuery.data?.data?.post ?? postQuery.data?.data ?? postQuery.data?.post ?? null;
    return raw;
  }, [postQuery.data]);

  const comments: Comment[] = useMemo(() => {
    const raw =
      commentsQuery.data?.data?.comments ??
      commentsQuery.data?.data ??
      commentsQuery.data?.comments;
    return Array.isArray(raw) ? raw : [];
  }, [commentsQuery.data]);

  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: ['client-post', postId] });
    queryClient.invalidateQueries({ queryKey: ['client-post-comments', postId] });
    queryClient.invalidateQueries({ queryKey: ['client-posts'] });
    queryClient.invalidateQueries({ queryKey: ['client-approvals-pending'] });
    queryClient.invalidateQueries({ queryKey: ['client-approvals-history'] });
    queryClient.invalidateQueries({ queryKey: ['client-dashboard-posts'] });
  };

  const approveMutation = useMutation({
    mutationFn: () => approvalsApi.approvePost(postId),
    onSuccess: () => {
      toast.success('Post approved successfully');
      invalidateRelated();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to approve post'));
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: async ({
      mode,
      feedback,
    }: {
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
      setFeedbackMode(null);
      setFeedbackText('');
      invalidateRelated();
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to submit feedback'));
    },
  });

  const commentMutation = useMutation({
    mutationFn: (message: string) => commentsApi.createComment(postId, { message }),
    onSuccess: () => {
      toast.success('Comment posted');
      setCommentText('');
      queryClient.invalidateQueries({ queryKey: ['client-post-comments', postId] });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to post comment'));
    },
  });

  const activePlatform = useMemo(() => {
    if (!post?.platforms?.length) return null;
    if (selectedPlatform && post.platforms.includes(selectedPlatform as never)) {
      return selectedPlatform;
    }
    return post.platforms[0];
  }, [post, selectedPlatform]);

  const activeCaption = useMemo(() => {
    if (!post?.captions) return '';
    if (activePlatform && post.captions[activePlatform]) {
      return post.captions[activePlatform];
    }
    const firstNonEmpty = Object.values(post.captions).find((v) => Boolean(v?.trim()));
    return firstNonEmpty ?? '';
  }, [post, activePlatform]);

  const canReview =
    post?.status === 'pending_approval' || post?.status === 'revision_requested';

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackMode) return;
    const trimmed = feedbackText.trim();
    if (!trimmed) {
      toast.error('Please enter a feedback comment before submitting.');
      return;
    }
    feedbackMutation.mutate({ mode: feedbackMode, feedback: trimmed });
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    commentMutation.mutate(trimmed);
  };

  if (postQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-36 rounded-lg" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Skeleton className="h-[420px] w-full rounded-xl" />
          </div>
          <div className="space-y-4 lg:col-span-5">
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (postQuery.isError || !post) {
    return (
      <div className="space-y-4">
        <Link
          href="/client-posts"
          className={cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            'gap-2 border-slate-200 bg-white text-slate-700'
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Posts
        </Link>
        <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
          <AlertCircle className="h-10 w-10 text-rose-500" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">
            Unable to load post details
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-600">
            This post may have been removed or you may not have permission to view it.
          </p>
          <Button
            onClick={() => postQuery.refetch()}
            className="mt-4 gap-2"
            variant="outline"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Action Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/client-posts"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-teal-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to My Posts
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-medium text-teal-700">Post Review</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {post.title}
            </h1>
            <Badge
              variant="outline"
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-medium',
                STATUS_COLORS[post.status] ??
                  'border-slate-200 bg-slate-100 text-slate-700'
              )}
            >
              {STATUS_LABELS[post.status] ?? post.status}
            </Badge>
          </div>
        </div>

        {canReview && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => approveMutation.mutate()}
              disabled={approveMutation.isPending || feedbackMutation.isPending}
              className="h-9 gap-1.5 rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700"
            >
              {approveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Approve
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFeedbackText('');
                setFeedbackMode('revision');
              }}
              disabled={approveMutation.isPending || feedbackMutation.isPending}
              className="h-9 gap-1.5 rounded-lg border-orange-200 bg-orange-50/70 px-3.5 text-sm font-medium text-orange-700 hover:bg-orange-100 hover:text-orange-800"
            >
              <RotateCcw className="h-4 w-4" />
              Request Revision
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFeedbackText('');
                setFeedbackMode('reject');
              }}
              disabled={approveMutation.isPending || feedbackMutation.isPending}
              className="h-9 gap-1.5 rounded-lg border-red-200 bg-red-50/70 px-3.5 text-sm font-medium text-red-700 hover:bg-red-100 hover:text-red-800"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </Button>
          </div>
        )}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Visual Post Preview */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
            <CardHeader className="border-b border-slate-100 px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Post Preview
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-xs text-slate-500">
                    {POST_TYPE_LABELS[post.postType] ?? post.postType} post across{' '}
                    {post.platforms?.length ?? 0} platform
                    {post.platforms?.length === 1 ? '' : 's'}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {post.platforms?.map((platform) => (
                    <button
                      key={platform}
                      type="button"
                      onClick={() => setSelectedPlatform(platform)}
                      className={cn(
                        'inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        activePlatform === platform
                          ? 'border-teal-300 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      )}
                    >
                      {PLATFORM_LABELS[platform] ?? platform}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 p-6">
              {/* Media Gallery */}
              {post.media && post.media.length > 0 ? (
                <div
                  className={cn(
                    'grid gap-3',
                    post.media.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                  )}
                >
                  {post.media.map((item, idx) => (
                    <div
                      key={item.publicId || item.url || idx}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950/5"
                    >
                      {isVideoMedia(item) ? (
                        <video
                          src={item.url}
                          poster={item.thumbnail}
                          controls
                          className="max-h-[420px] w-full bg-black object-contain"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.url || item.thumbnail}
                          alt={`${post.title} media ${idx + 1}`}
                          className="max-h-[420px] w-full object-cover"
                        />
                      )}
                      <div className="flex items-center justify-between border-t border-slate-200/70 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 font-medium">
                          {isVideoMedia(item) ? (
                            <Film className="h-3 w-3 text-teal-600" />
                          ) : (
                            <ImageIcon className="h-3 w-3 text-teal-600" />
                          )}
                          {isVideoMedia(item) ? 'Video' : 'Image'} {idx + 1}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center">
                  <ImageIcon className="h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-xs font-medium text-slate-500">
                    Text-only post or no media attached
                  </p>
                </div>
              )}

              {/* Caption */}
              <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    {activePlatform
                      ? `${PLATFORM_LABELS[activePlatform] ?? activePlatform} Caption`
                      : 'Caption'}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {activeCaption || 'No caption has been added for this platform yet.'}
                </p>
              </div>

              {/* Hashtags */}
              {post.hashtags && post.hashtags.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <Hash className="h-3.5 w-3.5 text-teal-600" />
                    Hashtags
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {post.hashtags.map((tag) => {
                      const formatted = tag.startsWith('#') ? tag : `#${tag}`;
                      return (
                        <span
                          key={tag}
                          className="inline-flex items-center rounded-full border border-teal-200/70 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700"
                        >
                          {formatted}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Schedule Info & Comments Thread */}
        <div className="space-y-6 lg:col-span-5">
          {/* Publishing & Approval Summary */}
          <Card className="gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
            <CardHeader className="border-b border-slate-100 px-6 py-4">
              <CardTitle className="text-base font-semibold text-slate-900">
                Schedule & Status
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-6 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-slate-500">
                  <Calendar className="h-4 w-4 text-teal-600" />
                  Scheduled Date
                </span>
                <span className="font-medium text-slate-900">
                  {formatDate(post.scheduledDate)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-slate-500">
                  <Clock className="h-4 w-4 text-teal-600" />
                  Scheduled Time
                </span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {post.scheduledTime || 'Time TBD'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="text-slate-500">Approval Status</span>
                <Badge
                  variant="outline"
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-medium',
                    STATUS_COLORS[post.approvalStatus] ??
                      STATUS_COLORS[post.status] ??
                      'border-slate-200 bg-slate-100 text-slate-700'
                  )}
                >
                  {STATUS_LABELS[post.approvalStatus] ?? post.approvalStatus}
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Comments & Feedback Thread */}
          <Card className="gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
            <CardHeader className="border-b border-slate-100 px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-teal-600" />
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Comments & Feedback
                  </CardTitle>
                </div>
                <Badge variant="secondary" className="bg-slate-100 text-slate-700">
                  {comments.length}
                </Badge>
              </div>
              <CardDescription className="mt-0.5 text-xs text-slate-500">
                Discuss copy, visuals, or schedule details with your agency team.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 p-6">
              {commentsQuery.isLoading ? (
                <div className="space-y-3">
                  {[1, 2].map((i) => (
                    <Skeleton key={i} className="h-16 w-full rounded-lg" />
                  ))}
                </div>
              ) : comments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center">
                  <p className="text-sm font-medium text-slate-700">No comments yet</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Leave a note below to share thoughts or questions with your team.
                  </p>
                </div>
              ) : (
                <div className="max-h-[360px] space-y-3 overflow-y-auto pr-1">
                  {comments.map((comment) => {
                    const author =
                      typeof comment.userId === 'object' && comment.userId !== null
                        ? (comment.userId as User)
                        : null;
                    const authorName = author?.name || 'Team Member';
                    const authorRole = author?.role
                      ? ROLE_LABELS[author.role] ?? author.role
                      : null;

                    return (
                      <div
                        key={comment._id}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                      >
                        <div className="flex items-start gap-3">
                          <Avatar size="sm" className="mt-0.5">
                            {author?.avatar && (
                              <AvatarImage src={resolveAvatarUrl(author.avatar)} alt={authorName} />
                            )}
                            <AvatarFallback className="bg-teal-100 text-[11px] font-semibold text-teal-800">
                              {getInitials(authorName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900">
                                  {authorName}
                                </span>
                                {authorRole && (
                                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                    {authorRole}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400">
                                {formatCommentTime(comment.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">
                              {comment.message}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* New Comment Form */}
              <form
                onSubmit={handleCommentSubmit}
                className="space-y-2.5 border-t border-slate-100 pt-4"
              >
                <Textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment or feedback..."
                  rows={3}
                  className="resize-none border-slate-200 bg-white text-sm focus-visible:border-teal-500 focus-visible:ring-teal-500/20"
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={!commentText.trim() || commentMutation.isPending}
                    className="h-8 gap-1.5 rounded-lg bg-teal-600 px-3.5 text-xs font-medium text-white hover:bg-teal-700"
                  >
                    {commentMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Post Comment
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Feedback Dialog for Reject / Request Revision */}
      <Dialog
        open={feedbackMode !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFeedbackMode(null);
            setFeedbackText('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {feedbackMode === 'reject' ? 'Reject Post' : 'Request Revision'}
            </DialogTitle>
            <DialogDescription>
              {feedbackMode === 'reject'
                ? 'Please explain why this post is being rejected so your agency team knows how to proceed.'
                : 'Share the specific edits or changes you would like your agency team to make.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFeedbackSubmit} className="space-y-4">
            <Textarea
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder={
                feedbackMode === 'reject'
                  ? 'Reason for rejection (required)...'
                  : 'Describe the requested changes (required)...'
              }
              rows={4}
              required
              className="resize-none border-slate-200 text-sm focus-visible:border-teal-500 focus-visible:ring-teal-500/20"
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFeedbackMode(null);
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
                  feedbackMode === 'reject'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-orange-600 hover:bg-orange-700'
                )}
              >
                {feedbackMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {feedbackMode === 'reject' ? 'Confirm Reject' : 'Submit Revision Request'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
