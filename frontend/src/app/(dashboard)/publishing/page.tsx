'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Film,
  History,
  Image as ImageIcon,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { clientsApi, postsApi, publishingApi } from '@/services/api';
import type {
  ApiResponse,
  Client,
  Platform,
  Post,
  PublishingLog,
} from '@/types';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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

type PopulatedLogPostRef =
  | string
  | { _id: string; title?: string; platforms?: Platform[]; status?: string };

type PopulatedPublishingLog = Omit<PublishingLog, 'postId'> & {
  postId: PopulatedLogPostRef;
};

type PublishingTab = 'scheduled' | 'approved' | 'published' | 'failed' | 'logs';

const LOG_STATUS_STYLES: Record<PublishingLog['status'], string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  publishing: 'bg-blue-100 text-blue-800 border-blue-200',
  published: 'bg-green-100 text-green-800 border-green-200',
  failed: 'bg-rose-100 text-rose-800 border-rose-200',
};

const LOG_STATUS_LABELS: Record<PublishingLog['status'], string> = {
  pending: 'Pending',
  publishing: 'Publishing',
  published: 'Published',
  failed: 'Failed',
};

function getRefId(ref: string | { _id: string } | undefined | null): string {
  if (!ref) return '';
  return typeof ref === 'string' ? ref : ref._id;
}

function getLogPostTitle(postRef: PopulatedLogPostRef | undefined): string {
  if (!postRef) return 'Deleted Post';
  if (typeof postRef === 'object') return postRef.title || 'Untitled Post';
  return 'Post';
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toDateInputValue(dateStr?: string): string {
  if (!dateStr) return getTodayDateString();
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return getTodayDateString();
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function PostThumbnail({ post }: { post: PostListItem }) {
  const firstMedia = post.media?.[0];
  const thumbUrl = firstMedia?.thumbnail || firstMedia?.url;
  const isVideo =
    firstMedia?.type?.startsWith('video') ||
    post.postType === 'video' ||
    post.postType === 'reel';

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
            <Skeleton className="h-9 w-36 shrink-0" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function LogsTableSkeleton() {
  return (
    <Card>
      <CardContent className="p-0">
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="grid grid-cols-5 gap-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-5 w-24 rounded-md" />
              <Skeleton className="h-5 w-20 rounded-full" />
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

export default function PublishingPage() {
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<PublishingTab>('scheduled');
  const [searchInput, setSearchInput] = useState('');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Schedule dialog state
  const [scheduleTarget, setScheduleTarget] = useState<PostListItem | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>(getTodayDateString());
  const [scheduleTime, setScheduleTime] = useState<string>('09:00');

  const clientsQuery = useQuery<ApiResponse<Client[]>>({
    queryKey: ['clients', 'publishing-filter'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
  });

  const postsQuery = useQuery<ApiResponse<PostListItem[]>>({
    queryKey: ['posts', 'publishing-board'],
    queryFn: () => postsApi.getPosts({ limit: 200, sort: '-updatedAt' }),
  });

  const logsQuery = useQuery<ApiResponse<PopulatedPublishingLog[]>>({
    queryKey: ['publishing-logs'],
    queryFn: () => publishingApi.getPublishingLogs({ limit: 200, sort: '-createdAt' }),
  });

  const simulateMutation = useMutation({
    mutationFn: (postId: string) => publishingApi.simulatePublish(postId),
    onMutate: (postId) => {
      setSimulatingId(postId);
    },
    onSuccess: () => {
      toast.success('Post marked as published (simulated)');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['publishing-logs'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to simulate publishing'));
    },
    onSettled: () => {
      setSimulatingId(null);
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: ({
      postId,
      scheduledDate,
      scheduledTime,
    }: {
      postId: string;
      scheduledDate: string;
      scheduledTime?: string;
    }) => publishingApi.schedulePost(postId, { scheduledDate, scheduledTime }),
    onSuccess: () => {
      toast.success('Post scheduled for publishing');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      setScheduleTarget(null);
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to schedule post'));
    },
  });

  const retryMutation = useMutation({
    mutationFn: (postId: string) => publishingApi.retryPublish(postId),
    onMutate: (postId) => {
      setRetryingId(postId);
    },
    onSuccess: () => {
      toast.success('Post retry succeeded and marked as published');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['publishing-logs'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to retry publishing'));
    },
    onSettled: () => {
      setRetryingId(null);
    },
  });

  const clients = clientsQuery.data?.data ?? [];
  const allPosts = postsQuery.data?.data ?? [];
  const allLogs = logsQuery.data?.data ?? [];

  const normalizedSearch = searchInput.trim().toLowerCase();
  const hasFilters = Boolean(normalizedSearch) || clientFilter !== 'all';

  const clearFilters = () => {
    setSearchInput('');
    setClientFilter('all');
  };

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

  const scheduledPosts = useMemo(
    () =>
      filteredPosts
        .filter((p) => p.status === 'scheduled')
        .sort((a, b) => {
          const dateA = a.scheduledDate ? new Date(a.scheduledDate).getTime() : Infinity;
          const dateB = b.scheduledDate ? new Date(b.scheduledDate).getTime() : Infinity;
          return dateA - dateB;
        }),
    [filteredPosts]
  );

  const approvedPosts = useMemo(
    () => filteredPosts.filter((p) => p.status === 'approved'),
    [filteredPosts]
  );

  const publishedPosts = useMemo(
    () =>
      filteredPosts
        .filter((p) => p.status === 'published')
        .sort((a, b) => {
          const dateA = new Date(a.publishedAt || a.updatedAt).getTime();
          const dateB = new Date(b.publishedAt || b.updatedAt).getTime();
          return dateB - dateA;
        }),
    [filteredPosts]
  );

  const failedPosts = useMemo(
    () => filteredPosts.filter((p) => p.status === 'failed'),
    [filteredPosts]
  );

  const sortedAndFilteredLogs = useMemo(() => {
    const sorted = [...allLogs].sort((a, b) => {
      const dateA = new Date(a.publishedAt || a.createdAt).getTime();
      const dateB = new Date(b.publishedAt || b.createdAt).getTime();
      return dateB - dateA;
    });

    if (!normalizedSearch) return sorted;

    return sorted.filter((log) =>
      getLogPostTitle(log.postId).toLowerCase().includes(normalizedSearch)
    );
  }, [allLogs, normalizedSearch]);

  const openScheduleDialog = (post: PostListItem) => {
    setScheduleTarget(post);
    setScheduleDate(toDateInputValue(post.scheduledDate));
    setScheduleTime(post.scheduledTime || '09:00');
  };

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    if (!scheduleDate) {
      toast.error('Please select a schedule date');
      return;
    }

    let isoDate = scheduleDate;
    const combined = new Date(`${scheduleDate}T${scheduleTime || '09:00'}:00`);
    if (!Number.isNaN(combined.getTime())) {
      isoDate = combined.toISOString();
    }

    scheduleMutation.mutate({
      postId: scheduleTarget._id,
      scheduledDate: isoDate,
      scheduledTime: scheduleTime || undefined,
    });
  };

  const summaryCards = [
    {
      label: 'Scheduled',
      count: scheduledPosts.length,
      icon: CalendarClock,
      tab: 'scheduled' as PublishingTab,
      iconClass: 'text-blue-600 bg-blue-50 border-blue-200',
    },
    {
      label: 'Ready to Schedule (Approved)',
      count: approvedPosts.length,
      icon: CheckCircle2,
      tab: 'approved' as PublishingTab,
      iconClass: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Published',
      count: publishedPosts.length,
      icon: Send,
      tab: 'published' as PublishingTab,
      iconClass: 'text-green-600 bg-green-50 border-green-200',
    },
    {
      label: 'Failed',
      count: failedPosts.length,
      icon: XCircle,
      tab: 'failed' as PublishingTab,
      iconClass: 'text-rose-600 bg-rose-50 border-rose-200',
    },
  ];

  const renderPostMeta = (post: PostListItem, dateLabel: string) => {
    const caption = getCaptionPreview(post);
    return (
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
            {dateLabel}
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
          <p className="line-clamp-2 text-sm text-muted-foreground">{caption}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Publishing Management
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage scheduled posts, trigger simulated publishing, and review platform delivery logs.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            postsQuery.refetch();
            logsQuery.refetch();
          }}
          disabled={postsQuery.isFetching || logsQuery.isFetching}
        >
          <RefreshCw
            className={cn(
              'mr-2 h-4 w-4',
              (postsQuery.isFetching || logsQuery.isFetching) && 'animate-spin'
            )}
          />
          Refresh
        </Button>
      </div>

      {/* Simulated MVP Publishing Banner */}
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm text-blue-900"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p className="leading-relaxed">
          <span className="font-semibold">Simulated MVP Publishing:</span> Posts marked
          as Published here create internal publishing logs and status records. Official
          Instagram, Facebook, and LinkedIn API publishing will activate once OAuth
          integrations are connected.
        </p>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.tab;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => setActiveTab(item.tab)}
              className="text-left transition-transform hover:-translate-y-0.5 focus:outline-none"
            >
              <Card
                className={cn(
                  'h-full transition-colors hover:border-foreground/20',
                  isActive && 'border-blue-400 ring-1 ring-blue-500/20'
                )}
              >
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-muted-foreground">
                      {item.label}
                    </p>
                    {postsQuery.isLoading ? (
                      <Skeleton className="mt-1.5 h-7 w-12" />
                    ) : (
                      <p className="mt-1 text-2xl font-bold text-foreground">
                        {item.count}
                      </p>
                    )}
                  </div>
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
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
            <Select
              value={clientFilter}
              onValueChange={(val) => setClientFilter(val ?? 'all')}
            >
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
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as PublishingTab)}
      >
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger value="scheduled" className="gap-2 px-3 py-1.5">
            <CalendarClock className="h-4 w-4" />
            <span>Scheduled</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {scheduledPosts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="approved" className="gap-2 px-3 py-1.5">
            <CheckCircle2 className="h-4 w-4" />
            <span>Approved &amp; Ready</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {approvedPosts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="published" className="gap-2 px-3 py-1.5">
            <Send className="h-4 w-4" />
            <span>Published</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {publishedPosts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="failed" className="gap-2 px-3 py-1.5">
            <AlertTriangle className="h-4 w-4" />
            <span>Failed</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {failedPosts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-2 px-3 py-1.5">
            <History className="h-4 w-4" />
            <span>Publishing Logs</span>
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-xs">
              {sortedAndFilteredLogs.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Scheduled */}
        <TabsContent value="scheduled" className="mt-4">
          {postsQuery.isLoading ? (
            <PostCardsSkeleton />
          ) : postsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(postsQuery.error, 'Failed to load scheduled posts')}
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
          ) : scheduledPosts.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No scheduled posts"
              description={
                hasFilters
                  ? 'No scheduled posts match your current search or client filter.'
                  : 'Schedule an approved post to queue it for automated publishing.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <div className="space-y-3">
              {scheduledPosts.map((post) => {
                const isSimulating = simulatingId === post._id;
                return (
                  <Card
                    key={post._id}
                    className="transition-colors hover:border-foreground/20"
                  >
                    <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 gap-4">
                        <PostThumbnail post={post} />
                        {renderPostMeta(
                          post,
                          formatScheduledDateTime(post.scheduledDate, post.scheduledTime)
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          disabled={isSimulating}
                          onClick={() => simulateMutation.mutate(post._id)}
                        >
                          {isSimulating ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Publish Now (Simulate)
                        </Button>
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

        {/* Tab 2: Approved & Ready */}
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
              title="No approved posts ready to schedule"
              description={
                hasFilters
                  ? 'No approved posts match your current search or client filter.'
                  : 'Once clients approve posts, they will appear here ready to schedule or publish.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <div className="space-y-3">
              {approvedPosts.map((post) => {
                const isSimulating = simulatingId === post._id;
                return (
                  <Card
                    key={post._id}
                    className="transition-colors hover:border-foreground/20"
                  >
                    <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 gap-4">
                        <PostThumbnail post={post} />
                        {renderPostMeta(
                          post,
                          post.scheduledDate
                            ? `Target: ${formatScheduledDateTime(
                                post.scheduledDate,
                                post.scheduledTime
                              )}`
                            : 'Ready to schedule'
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openScheduleDialog(post)}
                        >
                          <Calendar className="mr-1.5 h-3.5 w-3.5" />
                          Schedule
                        </Button>
                        <Button
                          size="sm"
                          disabled={isSimulating}
                          onClick={() => simulateMutation.mutate(post._id)}
                        >
                          {isSimulating ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Publish Now (Simulate)
                        </Button>
                        <Link
                          href={`/posts/${post._id}`}
                          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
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

        {/* Tab 3: Published */}
        <TabsContent value="published" className="mt-4">
          {postsQuery.isLoading ? (
            <PostCardsSkeleton />
          ) : postsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(postsQuery.error, 'Failed to load published posts')}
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
          ) : publishedPosts.length === 0 ? (
            <EmptyState
              icon={Send}
              title="No published posts yet"
              description={
                hasFilters
                  ? 'No published posts match your current search or client filter.'
                  : 'Posts published manually or by the scheduler will appear here.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <div className="space-y-3">
              {publishedPosts.map((post) => (
                <Card
                  key={post._id}
                  className="transition-colors hover:border-foreground/20"
                >
                  <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 gap-4">
                      <PostThumbnail post={post} />
                      {renderPostMeta(
                        post,
                        `Published: ${formatDateTimeSafe(post.publishedAt || post.updatedAt)}`
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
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
              ))}
            </div>
          )}
        </TabsContent>

        {/* Tab 4: Failed */}
        <TabsContent value="failed" className="mt-4">
          {postsQuery.isLoading ? (
            <PostCardsSkeleton />
          ) : postsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(postsQuery.error, 'Failed to load failed posts')}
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
          ) : failedPosts.length === 0 ? (
            <EmptyState
              icon={XCircle}
              title="No failed posts"
              description={
                hasFilters
                  ? 'No failed posts match your current search or client filter.'
                  : 'All publishing attempts have completed without errors.'
              }
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
            />
          ) : (
            <div className="space-y-3">
              {failedPosts.map((post) => {
                const isRetrying = retryingId === post._id;
                return (
                  <Card
                    key={post._id}
                    className="border-rose-200/80 transition-colors hover:border-rose-300"
                  >
                    <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 gap-4">
                        <PostThumbnail post={post} />
                        {renderPostMeta(
                          post,
                          post.scheduledDate
                            ? `Scheduled: ${formatScheduledDateTime(
                                post.scheduledDate,
                                post.scheduledTime
                              )}`
                            : `Updated: ${formatDateTimeSafe(post.updatedAt)}`
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="default"
                          disabled={isRetrying}
                          onClick={() => retryMutation.mutate(post._id)}
                        >
                          {isRetrying ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Retry Publish
                        </Button>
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

        {/* Tab 5: Publishing Logs */}
        <TabsContent value="logs" className="mt-4">
          {logsQuery.isLoading ? (
            <LogsTableSkeleton />
          ) : logsQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-destructive">
                  {extractErrorMessage(logsQuery.error, 'Failed to load publishing logs')}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => logsQuery.refetch()}
                >
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : sortedAndFilteredLogs.length === 0 ? (
            <EmptyState
              icon={History}
              title="No publishing logs recorded"
              description={
                normalizedSearch
                  ? 'No publishing logs match your search query.'
                  : 'Publishing logs will appear here chronologically once posts are published.'
              }
              hasFilters={Boolean(normalizedSearch)}
              onClearFilters={clearFilters}
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Post Title</TableHead>
                      <TableHead>Platform</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Error Message</TableHead>
                      <TableHead className="text-right">Timestamp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAndFilteredLogs.map((log) => {
                      const postId = getRefId(log.postId);
                      const postTitle = getLogPostTitle(log.postId);
                      return (
                        <TableRow key={log._id}>
                          <TableCell className="max-w-[260px] truncate font-medium">
                            {postId ? (
                              <Link
                                href={`/posts/${postId}`}
                                className="hover:underline"
                              >
                                {postTitle}
                              </Link>
                            ) : (
                              postTitle
                            )}
                          </TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
                                PLATFORM_PILL_STYLES[log.platform] ??
                                  'border-slate-200 bg-slate-50 text-slate-700'
                              )}
                            >
                              {getPlatformLabel(log.platform)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                'font-medium',
                                LOG_STATUS_STYLES[log.status] ??
                                  'border-slate-200 bg-slate-100 text-slate-700'
                              )}
                            >
                              {LOG_STATUS_LABELS[log.status] ?? log.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[280px] whitespace-normal text-xs">
                            {log.errorMessage ? (
                              <span className="text-rose-700">{log.errorMessage}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground">
                            {formatDateTimeSafe(log.publishedAt || log.createdAt)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Schedule Post Dialog */}
      <Dialog
        open={Boolean(scheduleTarget)}
        onOpenChange={(open) => {
          if (!open) setScheduleTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule Post</DialogTitle>
            <DialogDescription>
              Choose when{' '}
              <span className="font-medium text-foreground">
                {scheduleTarget?.title || 'this post'}
              </span>{' '}
              should be queued for publishing.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleScheduleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="schedule-date" className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                Scheduled Date
              </Label>
              <Input
                id="schedule-date"
                type="date"
                required
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="schedule-time" className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                Scheduled Time
              </Label>
              <Input
                id="schedule-time"
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setScheduleTarget(null)}
                disabled={scheduleMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={scheduleMutation.isPending}>
                {scheduleMutation.isPending ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Scheduling...
                  </>
                ) : (
                  <>
                    <CalendarClock className="mr-1.5 h-4 w-4" />
                    Confirm Schedule
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
