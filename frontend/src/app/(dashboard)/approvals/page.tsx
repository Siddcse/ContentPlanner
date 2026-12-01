'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Film,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquareWarning,
  Pencil,
  RefreshCw,
  Search,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { approvalsApi, clientsApi, postsApi } from '@/services/api';
import type { ApiResponse, Approval, ApprovalAction, Client, Platform, Post } from '@/types';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  PLATFORM_PILL_STYLES,
  type PopulatedClientRef,
  extractErrorMessage,
  formatDateTimeSafe,
  formatScheduledDateTime,
  getCaptionPreview,
  getClientDisplayName,
  getPlatformLabel,
  getPostTypeLabel,
  getStatusBadgeClass,
  getStatusDotClass,
  getStatusLabel,
} from '@/components/posts/postHelpers';

type PostListItem = Omit<Post, 'clientId'> & {
  clientId: PopulatedClientRef;
};

type PopulatedPostRef = string | { _id: string; title?: string; status?: string };
type PopulatedUserRef = string | { _id: string; name?: string; email?: string };

type PopulatedApproval = Omit<Approval, 'clientId' | 'postId' | 'reviewedBy'> & {
  clientId: PopulatedClientRef;
  postId: PopulatedPostRef;
  reviewedBy: PopulatedUserRef;
};

type ApprovalTab = 'pending' | 'revisions' | 'approved' | 'history';

function getRefId(ref: string | { _id: string } | undefined | null): string {
  if (!ref) return '';
  return typeof ref === 'string' ? ref : ref._id;
}

function getPostTitleFromRef(postRef: PopulatedPostRef | undefined): string {
  if (!postRef) return 'Untitled Post';
  if (typeof postRef === 'object') return postRef.title || 'Untitled Post';
  return 'Post';
}

function getReviewerName(reviewer: PopulatedUserRef | undefined): string {
  if (!reviewer) return '—';
  if (typeof reviewer === 'object') return reviewer.name || reviewer.email || 'Reviewer';
  return 'Reviewer';
}

function getActionLabel(action: ApprovalAction): string {
  if (action === 'approved') return 'Approved';
  if (action === 'rejected') return 'Rejected';
  return 'Revision Requested';
}

function PostThumbnail({ post }: { post: PostListItem }) {
  const firstMedia = post.media?.[0];
  const thumbUrl = firstMedia?.thumbnail || firstMedia?.url;
  const isVideo = firstMedia?.type?.startsWith('video') || post.postType === 'video' || post.postType === 'reel';

  if (thumbUrl && !firstMedia?.type?.startsWith('video')) {
    return (
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
        <img
          src={thumbUrl}
          alt={post.title}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
      {isVideo ? (
        <Film className="h-6 w-6" />
      ) : post.postType === 'text' ? (
        <FileText className="h-6 w-6" />
      ) : (
        <ImageIcon className="h-6 w-6" />
      )}
    </div>
  );
}

function PostCardsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, idx) => (
        <Card key={idx}>
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
            <Skeleton className="h-20 w-20 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-4 w-full max-w-xl" />
            </div>
            <Skeleton className="h-9 w-28 shrink-0" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function HistoryTableSkeleton() {
  return (
    <Card>
      <CardContent className="p-0">
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="grid grid-cols-6 gap-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  hasFilters,
  onClearFilters,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  hasFilters: boolean;
  onClearFilters: () => void;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-14 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
        {hasFilters && (
          <Button variant="outline" size="sm" className="mt-4" onClick={onClearFilters}>
            Clear filters
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export default function ApprovalsPage() {
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ApprovalTab>('pending');
  const [searchInput, setSearchInput] = useState('');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [resubmittingId, setResubmittingId] = useState<string | null>(null);

  const clientsQuery = useQuery<ApiResponse<Client[]>>({
    queryKey: ['clients', 'approvals-filter'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
  });

  const postsQuery = useQuery<ApiResponse<PostListItem[]>>({
    queryKey: ['posts', 'approvals-board'],
    queryFn: () => postsApi.getPosts({ limit: 200, sort: '-updatedAt' }),
  });

  const approvalsQuery = useQuery<ApiResponse<PopulatedApproval[]>>({
    queryKey: ['approvals', 'audit-log'],
    queryFn: () => approvalsApi.getApprovals({ limit: 200, sort: '-reviewedAt' }),
  });

  const resubmitMutation = useMutation({
    mutationFn: (postId: string) => postsApi.submitForApproval(postId),
    onMutate: (postId) => {
      setResubmittingId(postId);
    },
    onSuccess: () => {
      toast.success('Post resubmitted for client approval');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to resubmit post for approval'));
    },
    onSettled: () => {
      setResubmittingId(null);
    },
  });

  const clients = clientsQuery.data?.data ?? [];
  const allPosts = postsQuery.data?.data ?? [];
  const allApprovals = approvalsQuery.data?.data ?? [];

  const normalizedSearch = searchInput.trim().toLowerCase();
  const hasFilters = Boolean(normalizedSearch) || clientFilter !== 'all';

  const clearFilters = () => {
    setSearchInput('');
    setClientFilter('all');
  };

  // Posts filtered by client & search query
  const filteredPosts = useMemo(() => {
    return allPosts.filter((post) => {
      if (clientFilter !== 'all' && getRefId(post.clientId) !== clientFilter) {
        return false;
      }
      if (normalizedSearch && !post.title.toLowerCase().includes(normalizedSearch)) {
        return false;
      }
      return true;
    });
  }, [allPosts, clientFilter, normalizedSearch]);

  const pendingPosts = useMemo(
    () => filteredPosts.filter((p) => p.status === 'pending_approval'),
    [filteredPosts]
  );

  const revisionAndRejectedPosts = useMemo(
    () =>
      filteredPosts.filter(
        (p) => p.status === 'revision_requested' || p.status === 'rejected'
      ),
    [filteredPosts]
  );

  const approvedPosts = useMemo(
    () => filteredPosts.filter((p) => p.status === 'approved'),
    [filteredPosts]
  );

  // Summary counts (filtered by client if selected, otherwise agency-wide)
  const summaryCounts = useMemo(() => {
    let pending = 0;
    let revisionRequested = 0;
    let rejected = 0;
    let approved = 0;

    for (const post of filteredPosts) {
      if (post.status === 'pending_approval') pending += 1;
      else if (post.status === 'revision_requested') revisionRequested += 1;
      else if (post.status === 'rejected') rejected += 1;
      else if (post.status === 'approved') approved += 1;
    }

    return { pending, revisionRequested, rejected, approved };
  }, [filteredPosts]);

  // Chronological audit log (newest first)
  const sortedApprovals = useMemo(() => {
    return [...allApprovals].sort((a, b) => {
      const dateA = new Date(a.reviewedAt || a.createdAt).getTime();
      const dateB = new Date(b.reviewedAt || b.createdAt).getTime();
      return dateB - dateA;
    });
  }, [allApprovals]);

  // Map latest feedback per postId for Needs Revision & Rejected tab
  const latestFeedbackByPost = useMemo(() => {
    const map = new Map<string, PopulatedApproval>();
    for (const approval of sortedApprovals) {
      const pid = getRefId(approval.postId);
      if (!pid || map.has(pid)) continue;
      if (approval.action === 'revision_requested' || approval.action === 'rejected') {
        map.set(pid, approval);
      }
    }
    return map;
  }, [sortedApprovals]);

  // Filtered approval history for Tab 4
  const filteredApprovals = useMemo(() => {
    return sortedApprovals.filter((approval) => {
      if (clientFilter !== 'all' && getRefId(approval.clientId) !== clientFilter) {
        return false;
      }
      if (normalizedSearch) {
        const title = getPostTitleFromRef(approval.postId).toLowerCase();
        if (!title.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [sortedApprovals, clientFilter, normalizedSearch]);

  const summaryCards = [
    {
      label: 'Pending Approval',
      count: summaryCounts.pending,
      icon: Clock,
      tab: 'pending' as ApprovalTab,
      iconClass: 'text-amber-600 bg-amber-50 border-amber-200',
    },
    {
      label: 'Revision Requested',
      count: summaryCounts.revisionRequested,
      icon: AlertTriangle,
      tab: 'revisions' as ApprovalTab,
      iconClass: 'text-orange-600 bg-orange-50 border-orange-200',
    },
    {
      label: 'Rejected',
      count: summaryCounts.rejected,
      icon: XCircle,
      tab: 'revisions' as ApprovalTab,
      iconClass: 'text-red-600 bg-red-50 border-red-200',
    },
    {
      label: 'Approved',
      count: summaryCounts.approved,
      icon: CheckCircle2,
      tab: 'approved' as ApprovalTab,
      iconClass: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Approvals & Revisions
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track client sign-offs, address revision feedback, and review the approval audit log.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            postsQuery.refetch();
            approvalsQuery.refetch();
          }}
          disabled={postsQuery.isFetching || approvalsQuery.isFetching}
        >
          <RefreshCw
            className={cn(
              'mr-2 h-4 w-4',
              (postsQuery.isFetching || approvalsQuery.isFetching) && 'animate-spin'
            )}
          />
          Refresh
        </Button>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => setActiveTab(item.tab)}
              className="text-left transition-transform hover:-translate-y-0.5 focus:outline-none"
            >
              <Card className="h-full transition-colors hover:border-foreground/20">
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                    {postsQuery.isLoading ? (
                      <Skeleton className="mt-1.5 h-7 w-12" />
                    ) : (
                      <p className="mt-1 text-2xl font-bold text-foreground">{item.count}</p>
                    )}
                  </div>
                  <div
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-lg border',
                      item.iconClass
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by post title..."
              className="pl-9 pr-8"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="w-full sm:w-64">
            <Select value={clientFilter} onValueChange={(val) => setClientFilter(val ?? 'all')}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by client" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Clients</SelectItem>
                {clients.map((client) => (
                  <SelectItem key={client._id} value={client._id}>
                    {client.companyName || client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as ApprovalTab)}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger value="pending" className="gap-2 px-3 py-1.5">
            <Clock className="h-4 w-4" />
            <span>Pending Approval</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {pendingPosts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="revisions" className="gap-2 px-3 py-1.5">
            <MessageSquareWarning className="h-4 w-4" />
            <span>Needs Revision & Rejected</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {revisionAndRejectedPosts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="approved" className="gap-2 px-3 py-1.5">
            <CheckCircle2 className="h-4 w-4" />
            <span>Approved</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {approvedPosts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2 px-3 py-1.5">
            <History className="h-4 w-4" />
            <span>Approval History</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {filteredApprovals.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Pending Approval */}
        <TabsContent value="pending" className="mt-4">
          {postsQuery.isLoading ? (
            <PostCardsSkeleton />
          ) : postsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(postsQuery.error, 'Failed to load pending approvals')}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => postsQuery.refetch()}
                >
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : pendingPosts.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No posts pending approval"
              description={
                hasFilters
                  ? 'No pending posts match your current search or client filter.'
                  : 'All submitted posts have been reviewed by your clients.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <div className="space-y-3">
              {pendingPosts.map((post) => {
                const caption = getCaptionPreview(post);
                return (
                  <Card key={post._id} className="transition-colors hover:border-foreground/20">
                    <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 gap-4">
                        <PostThumbnail post={post} />
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/posts/${post._id}`}
                              className="truncate text-base font-semibold text-foreground hover:underline"
                            >
                              {post.title}
                            </Link>
                            <Badge
                              variant="outline"
                              className={cn('gap-1.5', getStatusBadgeClass(post.status))}
                            >
                              <span
                                className={cn('h-1.5 w-1.5 rounded-full', getStatusDotClass(post.status))}
                              />
                              {getStatusLabel(post.status)}
                            </Badge>
                            <Badge variant="outline" className="text-xs font-normal">
                              {getPostTypeLabel(post.postType)}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground/80">
                              {getClientDisplayName(post.clientId, clients)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="h-3.5 w-3.5" />
                              {formatScheduledDateTime(post.scheduledDate, post.scheduledTime)}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {(post.platforms ?? []).map((platform: Platform) => (
                              <span
                                key={platform}
                                className={cn(
                                  'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
                                  PLATFORM_PILL_STYLES[platform] ??
                                    'border-slate-200 bg-slate-50 text-slate-700'
                                )}
                              >
                                {getPlatformLabel(platform)}
                              </span>
                            ))}
                          </div>

                          {caption && (
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {caption}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 sm:self-center">
                        <Link
                          href={`/posts/${post._id}`}
                          className={buttonVariants({ variant: 'outline', size: 'sm' })}
                        >
                          View Post
                          <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Needs Revision & Rejected */}
        <TabsContent value="revisions" className="mt-4">
          {postsQuery.isLoading || approvalsQuery.isLoading ? (
            <PostCardsSkeleton />
          ) : postsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(postsQuery.error, 'Failed to load revision requests')}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => postsQuery.refetch()}
                >
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : revisionAndRejectedPosts.length === 0 ? (
            <EmptyState
              icon={MessageSquareWarning}
              title="No posts needing revision or rejected"
              description={
                hasFilters
                  ? 'No revision-requested or rejected posts match your current filters.'
                  : 'Great news — there are no posts waiting on revisions or rejected by clients.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <div className="space-y-3">
              {revisionAndRejectedPosts.map((post) => {
                const caption = getCaptionPreview(post);
                const latestFeedback = latestFeedbackByPost.get(post._id);
                const isRejected = post.status === 'rejected';
                const isResubmitting = resubmittingId === post._id;

                return (
                  <Card key={post._id} className="transition-colors hover:border-foreground/20">
                    <CardContent className="space-y-4 p-4">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 flex-1 gap-4">
                          <PostThumbnail post={post} />
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/posts/${post._id}`}
                                className="truncate text-base font-semibold text-foreground hover:underline"
                              >
                                {post.title}
                              </Link>
                              <Badge
                                variant="outline"
                                className={cn('gap-1.5', getStatusBadgeClass(post.status))}
                              >
                                <span
                                  className={cn(
                                    'h-1.5 w-1.5 rounded-full',
                                    getStatusDotClass(post.status)
                                  )}
                                />
                                {getStatusLabel(post.status)}
                              </Badge>
                              <Badge variant="outline" className="text-xs font-normal">
                                {getPostTypeLabel(post.postType)}
                              </Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground/80">
                                {getClientDisplayName(post.clientId, clients)}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <CalendarClock className="h-3.5 w-3.5" />
                                {formatScheduledDateTime(post.scheduledDate, post.scheduledTime)}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {(post.platforms ?? []).map((platform: Platform) => (
                                <span
                                  key={platform}
                                  className={cn(
                                    'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
                                    PLATFORM_PILL_STYLES[platform] ??
                                      'border-slate-200 bg-slate-50 text-slate-700'
                                  )}
                                >
                                  {getPlatformLabel(platform)}
                                </span>
                              ))}
                            </div>

                            {caption && (
                              <p className="line-clamp-2 text-sm text-muted-foreground">
                                {caption}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <Link
                            href={`/posts/${post._id}`}
                            className={buttonVariants({ variant: 'outline', size: 'sm' })}
                          >
                            <Pencil className="mr-1.5 h-3.5 w-3.5" />
                            Revise & Resubmit
                          </Link>
                          <Button
                            size="sm"
                            disabled={isResubmitting}
                            onClick={() => resubmitMutation.mutate(post._id)}
                          >
                            {isResubmitting ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Resubmit for Approval
                          </Button>
                        </div>
                      </div>

                      {/* Highlighted Client Feedback */}
                      <div
                        className={cn(
                          'rounded-lg border p-3 text-sm',
                          isRejected
                            ? 'border-red-200 bg-red-50/70 text-red-900'
                            : 'border-orange-200 bg-orange-50/70 text-orange-900'
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            {isRejected ? (
                              <XCircle className="h-3.5 w-3.5" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            )}
                            Client Feedback
                            {latestFeedback && (
                              <span className="font-normal opacity-80">
                                · {getReviewerName(latestFeedback.reviewedBy)}
                              </span>
                            )}
                          </span>
                          {latestFeedback && (
                            <span className="font-normal opacity-80">
                              {formatDateTimeSafe(
                                latestFeedback.reviewedAt || latestFeedback.createdAt
                              )}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 whitespace-pre-line text-sm">
                          {latestFeedback?.feedback?.trim()
                            ? latestFeedback.feedback
                            : 'No written feedback provided by the reviewer.'}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 3: Approved */}
        <TabsContent value="approved" className="mt-4">
          {postsQuery.isLoading ? (
            <PostCardsSkeleton />
          ) : postsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(postsQuery.error, 'Failed to load approved posts')}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => postsQuery.refetch()}
                >
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : approvedPosts.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No approved posts waiting"
              description={
                hasFilters
                  ? 'No approved posts match your current search or client filter.'
                  : 'Approved posts ready for scheduling or publishing will appear here.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <div className="space-y-3">
              {approvedPosts.map((post) => {
                const caption = getCaptionPreview(post);
                return (
                  <Card key={post._id} className="transition-colors hover:border-foreground/20">
                    <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 gap-4">
                        <PostThumbnail post={post} />
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/posts/${post._id}`}
                              className="truncate text-base font-semibold text-foreground hover:underline"
                            >
                              {post.title}
                            </Link>
                            <Badge
                              variant="outline"
                              className={cn('gap-1.5', getStatusBadgeClass(post.status))}
                            >
                              <span
                                className={cn('h-1.5 w-1.5 rounded-full', getStatusDotClass(post.status))}
                              />
                              {getStatusLabel(post.status)}
                            </Badge>
                            <Badge variant="outline" className="text-xs font-normal">
                              {getPostTypeLabel(post.postType)}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground/80">
                              {getClientDisplayName(post.clientId, clients)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="h-3.5 w-3.5" />
                              {formatScheduledDateTime(post.scheduledDate, post.scheduledTime)}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {(post.platforms ?? []).map((platform: Platform) => (
                              <span
                                key={platform}
                                className={cn(
                                  'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
                                  PLATFORM_PILL_STYLES[platform] ??
                                    'border-slate-200 bg-slate-50 text-slate-700'
                                )}
                              >
                                {getPlatformLabel(platform)}
                              </span>
                            ))}
                          </div>

                          {caption && (
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {caption}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 sm:self-center">
                        <Link
                          href={`/posts/${post._id}`}
                          className={buttonVariants({ variant: 'outline', size: 'sm' })}
                        >
                          View Post
                          <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href="/publishing"
                          className={buttonVariants({ size: 'sm' })}
                        >
                          Ready to Publish
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 4: Approval History */}
        <TabsContent value="history" className="mt-4">
          {approvalsQuery.isLoading ? (
            <HistoryTableSkeleton />
          ) : approvalsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(approvalsQuery.error, 'Failed to load approval history')}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => approvalsQuery.refetch()}
                >
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : filteredApprovals.length === 0 ? (
            <EmptyState
              icon={History}
              title="No approval history yet"
              description={
                hasFilters
                  ? 'No approval records match your current search or client filter.'
                  : 'Once clients approve, reject, or request revisions on posts, the audit log will appear here.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Post Title</TableHead>
                        <TableHead>Client</TableHead>
                        <TableHead>Action</TableHead>
                        <TableHead className="min-w-[220px]">Feedback</TableHead>
                        <TableHead>Reviewed By</TableHead>
                        <TableHead>Status Transition</TableHead>
                        <TableHead className="whitespace-nowrap">Review Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredApprovals.map((approval) => {
                        const postId = getRefId(approval.postId);
                        const postTitle = getPostTitleFromRef(approval.postId);
                        const reviewerName = getReviewerName(approval.reviewedBy);

                        return (
                          <TableRow key={approval._id}>
                            <TableCell className="font-medium">
                              {postId ? (
                                <Link
                                  href={`/posts/${postId}`}
                                  className="text-foreground hover:underline"
                                >
                                  {postTitle}
                                </Link>
                              ) : (
                                <span>{postTitle}</span>
                              )}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {getClientDisplayName(approval.clientId, clients)}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn('gap-1.5', getStatusBadgeClass(approval.action))}
                              >
                                <span
                                  className={cn(
                                    'h-1.5 w-1.5 rounded-full',
                                    getStatusDotClass(approval.action)
                                  )}
                                />
                                {getActionLabel(approval.action)}
                              </Badge>
                            </TableCell>
                            <TableCell className="max-w-xs text-sm text-muted-foreground">
                              {approval.feedback?.trim() ? (
                                <span className="line-clamp-2">{approval.feedback}</span>
                              ) : (
                                <span className="text-muted-foreground/60">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-sm">{reviewerName}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1.5 whitespace-nowrap text-xs">
                                <span className="text-muted-foreground">
                                  {approval.previousStatus
                                    ? getStatusLabel(approval.previousStatus)
                                    : '—'}
                                </span>
                                <ArrowRight className="h-3 w-3 text-muted-foreground" />
                                <span className="font-medium text-foreground">
                                  {approval.newStatus
                                    ? getStatusLabel(approval.newStatus)
                                    : getActionLabel(approval.action)}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {formatDateTimeSafe(approval.reviewedAt || approval.createdAt)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
