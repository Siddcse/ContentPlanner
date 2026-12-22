'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns';
import {
  AlertCircle,
  ArrowRight,
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Image as ImageIcon,
  Layers,
  List as ListIcon,
  RefreshCw,
  Sparkles,
  Type,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { calendarApi, importsApi } from '@/services/api';
import type { Post, PostStatus, PostType } from '@/types';
import { PLATFORMS, POST_STATUSES, STATUS_COLORS } from '@/utils/constants';
import { cn } from '@/utils/cn';

type CalendarView = 'month' | 'week' | 'list';

const CLIENT_STATUS_FILTERS: Array<{ value: 'all' | PostStatus; label: string }> = [
  { value: 'all', label: 'All Statuses' },
  { value: 'planned', label: 'Planned' },
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'published', label: 'Published' },
];

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const PLATFORM_PILL_STYLES: Record<string, string> = {
  instagram: 'bg-pink-50 text-pink-700 border-pink-200',
  facebook: 'bg-[#e7f0e3] text-[#244530] border-[#d5ded1]',
  linkedin: 'bg-sky-50 text-sky-700 border-sky-200',
  twitter: 'bg-slate-100 text-slate-700 border-[#e1e6dc]',
  pinterest: 'bg-rose-50 text-rose-700 border-rose-200',
  youtube: 'bg-red-50 text-red-700 border-red-200',
};

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  POST_STATUSES.map((s) => [s.value, s.label])
);

const STATUS_DOT_COLORS: Record<string, string> = {
  draft: 'bg-slate-400',
  pending_approval: 'bg-amber-500',
  approved: 'bg-emerald-500',
  rejected: 'bg-red-500',
  revision_requested: 'bg-orange-500',
  scheduled: 'bg-blue-500',
  publishing: 'bg-blue-500',
  published: 'bg-green-500',
  failed: 'bg-rose-600',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getPostTypeIcon(type: PostType) {
  switch (type) {
    case 'video':
    case 'reel':
      return Film;
    case 'carousel':
      return Layers;
    case 'story':
      return Sparkles;
    case 'text':
      return Type;
    case 'image':
    default:
      return ImageIcon;
  }
}

function getDateKey(dateStr?: string): string | null {
  if (!dateStr) return null;
  try {
    return format(parseISO(dateStr), 'yyyy-MM-dd');
  } catch {
    return null;
  }
}

function getPreviewThumbnail(post: Post): string | null {
  const firstMedia = post.media?.[0];
  if (!firstMedia) return null;
  if (firstMedia.thumbnail) return firstMedia.thumbnail;
  if (firstMedia.type === 'image' && firstMedia.url) return firstMedia.url;
  return null;
}

function getCaptionPreview(captions?: Record<string, string>): string {
  if (!captions) return '';
  const first = Object.values(captions).find((val) => Boolean(val?.trim()));
  return first?.trim() ?? '';
}

function PostThumbnail({
  post,
  size = 'sm',
}: {
  post: Post;
  size?: 'sm' | 'md';
}) {
  const thumbUrl = getPreviewThumbnail(post);
  const TypeIcon = getPostTypeIcon(post.postType);
  const dims = size === 'sm' ? 'h-8 w-8 rounded-md' : 'h-14 w-14 rounded-lg';

  if (thumbUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={thumbUrl}
        alt={post.title}
        className={cn(dims, 'shrink-0 border border-[#e1e6dc] object-cover')}
      />
    );
  }

  return (
    <div
      className={cn(
        dims,
        'flex shrink-0 items-center justify-center border border-[#e1e6dc] bg-slate-100 text-slate-400'
      )}
    >
      <TypeIcon className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
    </div>
  );
}

const WORK_STAGE_FILTERS = [
  { value: 'all', label: 'All Work Stages' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'approved', label: 'Completed' },
];

export default function ClientCalendarPage() {
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [view, setView] = useState<CalendarView>('month');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [workStageFilter, setWorkStageFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const dateRange = useMemo(() => {
    if (view === 'week') {
      const start = startOfWeek(currentDate, { weekStartsOn: 0 });
      const end = endOfWeek(currentDate, { weekStartsOn: 0 });
      return { start, end };
    }
    if (view === 'list') {
      const start = startOfMonth(currentDate);
      const end = endOfMonth(currentDate);
      return { start, end };
    }
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const start = startOfWeek(monthStart, { weekStartsOn: 0 });
    const end = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return { start, end };
  }, [currentDate, view]);

  const startDateParam = format(dateRange.start, 'yyyy-MM-dd');
  const endDateParam = format(dateRange.end, 'yyyy-MM-dd');

  const calendarQuery = useQuery({
    queryKey: [
      'client-calendar',
      startDateParam,
      endDateParam,
      statusFilter,
    ],
    queryFn: () =>
      calendarApi.getCalendarEvents({
        startDate: startDateParam,
        endDate: endDateParam,
        ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
      }),
  });

  const batchesQuery = useQuery({
    queryKey: ['client-calendar-batches'],
    queryFn: async () => {
      const res = await importsApi.getBatches();
      return (res?.data || []) as Array<{ _id: string; campaignName?: string; fileName?: string }>;
    },
  });

  const batches = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const rawPosts: Post[] = useMemo(
    () => calendarQuery.data?.data ?? [],
    [calendarQuery.data]
  );

  const posts: Post[] = useMemo(() => {
    return rawPosts.filter((post) => {
      if (projectFilter !== 'all') {
        const postBatch =
          post.importBatchId && typeof post.importBatchId === 'object'
            ? (post.importBatchId as { _id?: string })._id
            : post.importBatchId;
        if (String(postBatch || '') !== projectFilter) return false;
      }
      if (workStageFilter !== 'all') {
        const ws = post.workStatus || 'pending';
        if (ws !== workStageFilter) return false;
      }
      return true;
    });
  }, [rawPosts, projectFilter, workStageFilter]);

  const postsByDate = useMemo(() => {
    const grouped: Record<string, Post[]> = {};
    for (const post of posts) {
      const key = getDateKey(post.scheduledDate);
      if (!key) continue;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(post);
    }
    for (const key of Object.keys(grouped)) {
      grouped[key].sort((a, b) =>
        (a.scheduledTime ?? '').localeCompare(b.scheduledTime ?? '')
      );
    }
    return grouped;
  }, [posts]);

  const calendarDays = useMemo(
    () => eachDayOfInterval({ start: dateRange.start, end: dateRange.end }),
    [dateRange]
  );

  const listGroups = useMemo(() => {
    const keys = Object.keys(postsByDate).sort();
    return keys.map((key) => ({
      dateKey: key,
      date: parseISO(key),
      items: postsByDate[key],
    }));
  }, [postsByDate]);

  const periodLabel = useMemo(() => {
    if (view === 'week') {
      const startLabel = format(dateRange.start, 'MMM d');
      const endLabel = format(dateRange.end, 'MMM d, yyyy');
      return `${startLabel} – ${endLabel}`;
    }
    return format(currentDate, 'MMMM yyyy');
  }, [currentDate, dateRange, view]);

  const handlePrev = () => {
    setCurrentDate((prev) =>
      view === 'week' ? subWeeks(prev, 1) : subMonths(prev, 1)
    );
  };

  const handleNext = () => {
    setCurrentDate((prev) =>
      view === 'week' ? addWeeks(prev, 1) : addMonths(prev, 1)
    );
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const hasActiveFilters =
    projectFilter !== 'all' || workStageFilter !== 'all' || statusFilter !== 'all';

  const clearFilters = () => {
    setProjectFilter('all');
    setWorkStageFilter('all');
    setStatusFilter('all');
  };

  if (calendarQuery.isError) {
    return (
      <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load your content calendar
        </h2>
        <p className="mt-1 max-w-md text-sm text-[#546359]">
          We couldn&apos;t fetch your scheduled posts right now. Please try again.
        </p>
        <Button
          onClick={() => calendarQuery.refetch()}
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
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Content Calendar
            </h1>
            <Badge
              variant="outline"
              className="border-teal-200 bg-teal-50 text-teal-700"
            >
              {calendarQuery.isLoading ? '...' : `${posts.length} scheduled`}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Monitor your planned, scheduled, and published deliverables by date.
          </p>
        </div>

        <Link
          href="/client-posts"
          className={cn(
            buttonVariants({ variant: 'default' }),
            'h-9 gap-2 rounded-lg bg-[#ddf78c] px-4 text-sm font-semibold text-[#1d2d22] shadow-xs hover:bg-[#d2f074]'
          )}
        >
          <span>My Tasks</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Controls Toolbar */}
      <Card className="border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Date Navigation + View Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={handlePrev}
                aria-label="Previous period"
                className="border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToday}
                className="h-8 border-[#e1e6dc] bg-[#fefffb] px-3 text-xs font-medium text-slate-700 hover:bg-[#f7f9f3]"
              >
                Today
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={handleNext}
                aria-label="Next period"
                className="border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <h2 className="text-base font-semibold tracking-tight text-[#1d2d22] sm:ml-1">
              {periodLabel}
            </h2>
          </div>

          {/* Filters + View Switcher */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={projectFilter}
              onValueChange={(value) => setProjectFilter(value ?? 'all')}
            >
              <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm text-slate-700 sm:w-[195px]">
                <SelectValue>
                  <span className="truncate">
                    {projectFilter === 'all'
                      ? 'All Projects'
                      : batches.find((b) => b._id === projectFilter)?.campaignName ||
                        batches.find((b) => b._id === projectFilter)?.fileName ||
                        'Selected Project'}
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent
                align="start"
                sideOffset={6}
                className="w-max min-w-[220px] max-w-[360px] border-[#e1e6dc] bg-[#fefffb]"
              >
                <SelectItem value="all">All Projects</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b._id} value={b._id}>
                    {b.campaignName?.trim() || b.fileName || 'Monthly Project'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={workStageFilter}
              onValueChange={(value) => setWorkStageFilter(value ?? 'all')}
            >
              <SelectTrigger className="h-9 w-full min-w-[150px] border-[#e1e6dc] bg-[#fefffb] text-sm text-slate-700 sm:w-[165px]">
                <SelectValue>
                  {WORK_STAGE_FILTERS.find((w) => w.value === workStageFilter)?.label ||
                    'All Work Stages'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {WORK_STAGE_FILTERS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value ?? 'all')}
            >
              <SelectTrigger className="h-9 w-full min-w-[150px] border-[#e1e6dc] bg-[#fefffb] text-sm text-slate-700 sm:w-[165px]">
                <SelectValue>
                  {CLIENT_STATUS_FILTERS.find((s) => s.value === statusFilter)?.label ||
                    'All Statuses'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CLIENT_STATUS_FILTERS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* View Toggle */}
            <div
              role="group"
              aria-label="Calendar view"
              className="inline-flex h-9 items-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-0.5"
            >
              <button
                type="button"
                onClick={() => setView('month')}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                  view === 'month'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                )}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Month</span>
              </button>
              <button
                type="button"
                onClick={() => setView('week')}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                  view === 'week'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                )}
              >
                <CalendarIcon className="h-3.5 w-3.5" />
                <span>Week</span>
              </button>
              <button
                type="button"
                onClick={() => setView('list')}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                  view === 'list'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                )}
              >
                <ListIcon className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading Skeletons */}
      {calendarQuery.isLoading ? (
        view === 'list' ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Card
                key={idx}
                className="border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-none ring-0"
              >
                <CardContent className="flex items-center gap-4 p-4">
                  <Skeleton className="h-14 w-14 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-72" />
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="grid grid-cols-7 border-b border-[#e1e6dc] bg-[#f7f9f3]">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="px-3 py-2.5 text-center text-xs font-semibold tracking-wide text-[#546359] uppercase"
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-[#e1e6dc]">
              {Array.from({ length: view === 'week' ? 7 : 35 }).map((_, idx) => (
                <div key={idx} className="min-h-[120px] p-2.5">
                  <Skeleton className="h-5 w-6 rounded-full" />
                  <Skeleton className="mt-3 h-10 w-full rounded-md" />
                </div>
              ))}
            </div>
          </div>
        )
      ) : view === 'list' ? (
        /* List View */
        listGroups.length === 0 ? (
          <Card className="border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-none ring-0">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <CalendarDays className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-[#1d2d22]">
                No scheduled posts in {periodLabel}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-[#546359]">
                {hasActiveFilters
                  ? 'No posts match the selected platform or status filters.'
                  : 'Scheduled content for your brand will appear here once your agency adds dates.'}
              </p>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  className="mt-4"
                >
                  Clear filters
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {listGroups.map((group) => {
              const today = isToday(group.date);
              return (
                <div key={group.dateKey} className="space-y-2">
                  <div className="flex items-center gap-2 px-1">
                    <span
                      className={cn(
                        'text-sm font-semibold',
                        today ? 'text-teal-700' : 'text-slate-800'
                      )}
                    >
                      {format(group.date, 'EEEE, MMM d, yyyy')}
                    </span>
                    {today && (
                      <Badge
                        variant="outline"
                        className="border-teal-200 bg-teal-50 text-[10px] font-semibold text-teal-700"
                      >
                        Today
                      </Badge>
                    )}
                    <span className="text-xs text-slate-400">
                      · {group.items.length}{' '}
                      {group.items.length === 1 ? 'post' : 'posts'}
                    </span>
                  </div>

                  <div className="divide-y divide-[#e1e6dc] overflow-hidden rounded-xl border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    {group.items.map((post) => {
                      const caption = getCaptionPreview(post.captions);
                      const statusClass =
                        STATUS_COLORS[post.status] ??
                        'bg-slate-100 text-slate-700 border-[#e1e6dc]';
                      const dotClass =
                        STATUS_DOT_COLORS[post.status] ?? 'bg-slate-400';

                      return (
                        <Link
                          key={post._id}
                          href={`/client-posts/${post._id}`}
                          className="group flex flex-col gap-3 p-4 transition-colors hover:bg-[#f7f9f3] sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-start gap-3.5">
                            <PostThumbnail post={post} size="md" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-semibold text-[#1d2d22] group-hover:text-teal-700">
                                  {post.title}
                                </span>
                                {post.scheduledTime && (
                                  <span className="inline-flex items-center gap-1 text-xs text-[#546359]">
                                    <Clock className="h-3 w-3" />
                                    {post.scheduledTime}
                                  </span>
                                )}
                              </div>
                              {caption && (
                                <p className="mt-1 line-clamp-1 text-xs text-[#546359]">
                                  {caption}
                                </p>
                              )}
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {post.platforms.map((platform) => (
                                  <span
                                    key={platform}
                                    className={cn(
                                      'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium',
                                      PLATFORM_PILL_STYLES[platform] ??
                                        'border-[#e1e6dc] bg-slate-100 text-slate-700'
                                    )}
                                  >
                                    {PLATFORM_LABELS[platform] ?? platform}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                                statusClass
                              )}
                            >
                              <span
                                className={cn('h-1.5 w-1.5 rounded-full', dotClass)}
                              />
                              {STATUS_LABELS[post.status] ?? post.status}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 group-hover:text-teal-700">
                              Review
                              <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Month & Week Grid Views */
        <div className="space-y-4">
          {posts.length === 0 && (
            <Card className="border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-none ring-0">
              <CardContent className="flex flex-col items-center justify-between gap-3 px-5 py-4 sm:flex-row">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <CalendarDays className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      No scheduled posts for {periodLabel}
                    </p>
                    <p className="text-xs text-[#546359]">
                      {hasActiveFilters
                        ? 'Try clearing your platform or status filter to see more posts.'
                        : 'Posts with scheduled dates will appear on the calendar below.'}
                    </p>
                  </div>
                </div>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="min-w-[780px]">
              {/* Weekday Header */}
              <div className="grid grid-cols-7 border-b border-[#e1e6dc] bg-[#f7f9f3]">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="px-3 py-2.5 text-center text-xs font-semibold tracking-wide text-[#546359] uppercase"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Date Cells */}
              <div className="grid grid-cols-7 divide-x divide-y divide-[#e1e6dc]">
                {calendarDays.map((day) => {
                  const key = format(day, 'yyyy-MM-dd');
                  const dayPosts = postsByDate[key] ?? [];
                  const inCurrentMonth =
                    view === 'week' || isSameMonth(day, currentDate);
                  const today = isToday(day);
                  const maxVisible = view === 'week' ? 8 : 3;
                  const visiblePosts = dayPosts.slice(0, maxVisible);
                  const overflowCount = dayPosts.length - visiblePosts.length;

                  return (
                    <div
                      key={key}
                      className={cn(
                        'flex flex-col p-2 transition-colors',
                        view === 'week' ? 'min-h-[260px]' : 'min-h-[136px]',
                        !inCurrentMonth && 'bg-[#f7f9f3] text-slate-400',
                        today && 'bg-teal-50/30'
                      )}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span
                          className={cn(
                            'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold',
                            today
                              ? 'bg-teal-600 text-white'
                              : inCurrentMonth
                                ? 'text-slate-700'
                                : 'text-slate-400'
                          )}
                        >
                          {format(day, 'd')}
                        </span>
                        {dayPosts.length > 0 && (
                          <span className="text-[10px] font-medium text-slate-400">
                            {dayPosts.length}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col gap-1.5">
                        {visiblePosts.map((post) => {
                          const statusClass =
                            STATUS_COLORS[post.status] ??
                            'bg-slate-100 text-slate-700 border-[#e1e6dc]';
                          const dotClass =
                            STATUS_DOT_COLORS[post.status] ?? 'bg-slate-400';

                          return (
                            <Link
                              key={post._id}
                              href={`/client-posts/${post._id}`}
                              className="group block rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-teal-300 hover:shadow-xs"
                            >
                              <div className="flex items-start gap-1.5">
                                <PostThumbnail post={post} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-medium text-slate-800 group-hover:text-teal-700">
                                    {post.title}
                                  </p>
                                  <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[#546359]">
                                    {post.scheduledTime && (
                                      <span>{post.scheduledTime}</span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1">
                                <div className="flex flex-wrap items-center gap-1">
                                  {post.platforms.slice(0, 2).map((platform) => (
                                    <span
                                      key={platform}
                                      className={cn(
                                        'inline-flex items-center rounded border px-1 py-0 text-[10px] font-medium leading-4',
                                        PLATFORM_PILL_STYLES[platform] ??
                                          'border-[#e1e6dc] bg-slate-100 text-[#546359]'
                                      )}
                                    >
                                      {PLATFORM_LABELS[platform] ?? platform}
                                    </span>
                                  ))}
                                  {post.platforms.length > 2 && (
                                    <span className="text-[10px] text-slate-400">
                                      +{post.platforms.length - 2}
                                    </span>
                                  )}
                                </div>

                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded-full border px-1.5 py-0 text-[10px] font-medium leading-4',
                                    statusClass
                                  )}
                                >
                                  <span
                                    className={cn(
                                      'h-1.5 w-1.5 rounded-full',
                                      dotClass
                                    )}
                                  />
                                  <span className="max-w-[72px] truncate">
                                    {STATUS_LABELS[post.status] ?? post.status}
                                  </span>
                                </span>
                              </div>
                            </Link>
                          );
                        })}

                        {overflowCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentDate(day);
                              setView('list');
                            }}
                            className="rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium text-teal-600 hover:bg-teal-50 hover:text-teal-700"
                          >
                            +{overflowCount} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
