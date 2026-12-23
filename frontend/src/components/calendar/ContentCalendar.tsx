'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  momentLocalizer,
  Views,
  type EventProps,
  type SlotInfo,
  type View,
} from 'react-big-calendar';
import withDragAndDrop, {
  type EventInteractionArgs,
} from 'react-big-calendar/lib/addons/dragAndDrop';
import moment from 'moment';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { PostTimerControl } from '@/components/timeline/PostTimerControl';
import {
  Briefcase,
  Calendar as CalendarIcon,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Columns3,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Filter,
  Hash,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  Send,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { calendarApi, clientsApi, importsApi, postsApi } from '@/services/api';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import type { ApiResponse, Client, Platform, Post, PostStatus } from '@/types';
import { PLATFORMS, POST_STATUSES, STAGE_OPTIONS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  PLATFORM_PILL_STYLES,
  type PopulatedClientRef,
  extractErrorMessage,
  formatScheduledDateTime,
  getCaptionPreview,
  getClientDisplayName,
  getPlatformLabel,
  getPostTypeLabel,
  getStatusBadgeClass,
  getStatusDotClass,
  getStatusLabel,
} from '@/components/posts/postHelpers';

const localizer = momentLocalizer(moment);

export type PopulatedAssigneeRef =
  | string
  | { _id: string; name: string; email?: string; profession?: string };

export type CalendarPost = Omit<Post, 'clientId' | 'assignedTo'> & {
  clientId: PopulatedClientRef;
  assignedTo?: PopulatedAssigneeRef;
};

function getAssigneeInfo(
  assignedTo?: PopulatedAssigneeRef,
  hideForClient = false
): {
  name: string;
  profession?: string;
  email?: string;
} | null {
  if (hideForClient || !assignedTo) return null;
  if (typeof assignedTo === 'string') return { name: 'Assigned Member' };
  return {
    name: assignedTo.name || assignedTo.email || 'Team Member',
    profession: assignedTo.profession,
    email: assignedTo.email,
  };
}

export interface CalendarEventItem {
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  post: CalendarPost;
}

export type CalendarViewMode = 'month' | 'week' | 'day' | 'list';

export interface ContentCalendarProps {
  isClientPortal?: boolean;
}

const DnDCalendar = withDragAndDrop<CalendarEventItem>(Calendar);

const STATUS_CARD_STYLES: Record<PostStatus, string> = {
  idea: 'border-purple-200/90 border-l-purple-500 bg-purple-50/90 hover:bg-purple-100/80',
  planned: 'border-indigo-200/90 border-l-indigo-500 bg-indigo-50/90 hover:bg-indigo-100/80',
  draft: 'border-[#e1e6dc] border-l-slate-400 bg-slate-50/95 hover:bg-slate-100/90',
  scheduled: 'border-blue-200/90 border-l-blue-600 bg-[#e7f0e3] hover:bg-[#e7f0e3]',
  published:
    'border-green-200/90 border-l-green-600 bg-green-50/90 hover:bg-green-100/80',
  cancelled: 'border-rose-200/90 border-l-rose-500 bg-rose-50/90 hover:bg-rose-100/80',
  pending_approval:
    'border-amber-200/90 border-l-amber-500 bg-amber-50/90 hover:bg-amber-100/80',
  approved:
    'border-emerald-200/90 border-l-emerald-500 bg-emerald-50/90 hover:bg-emerald-100/80',
  rejected: 'border-red-200/90 border-l-red-500 bg-red-50/90 hover:bg-red-100/80',
  revision_requested:
    'border-orange-200/90 border-l-orange-500 bg-orange-50/90 hover:bg-orange-100/80',
  publishing: 'border-blue-200/90 border-l-blue-600 bg-[#e7f0e3] hover:bg-[#e7f0e3]',
  failed: 'border-rose-200/90 border-l-rose-600 bg-rose-50/90 hover:bg-rose-100/80',
};

const WEEK_ROW_CARD_STYLES = [
  {
    card: 'border-[#e2d4ec] bg-[#f2eaf6] hover:bg-[#eadcf1]',
    clientText: 'text-[#624773]',
  },
  {
    card: 'border-[#d0dff2] bg-[#e6eef8] hover:bg-[#dce7f5]',
    clientText: 'text-[#345678]',
  },
  {
    card: 'border-[#d3dcd5] bg-[#e7ece8] hover:bg-[#dce4de]',
    clientText: 'text-[#37564b]',
  },
  {
    card: 'border-[#eed4d2] bg-[#f8eae9] hover:bg-[#f4dedc]',
    clientText: 'text-[#813e49]',
  },
  {
    card: 'border-[#f2deb8] bg-[#fcf0d8] hover:bg-[#fae7c2]',
    clientText: 'text-[#78531c]',
  },
] as const;

function getStatusCardStyle(status: string): string {
  return (
    STATUS_CARD_STYLES[status as PostStatus] ??
    'border-[#e1e6dc] border-l-slate-400 bg-[#fefffb] hover:bg-[#f7f9f3]'
  );
}

function PlatformIcon({
  platform,
  className,
}: {
  platform: Platform;
  className?: string;
}) {
  switch (platform) {
    case 'instagram':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('text-pink-600', className)}
          aria-hidden="true"
        >
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case 'facebook':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('text-[#244530]', className)}
          aria-hidden="true"
        >
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('text-sky-700', className)}
          aria-hidden="true"
        >
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect width="4" height="12" x="2" y="9" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      );
    case 'twitter':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('text-slate-800', className)}
          aria-hidden="true"
        >
          <path d="M4 4l11.733 16h4.267l-11.733 -16z" />
          <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('text-rose-600', className)}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M8 20l4-9" />
          <path d="M10.7 14c.437 1.263 1.43 2 2.55 2c2.071 0 3.75-1.554 3.75-4a5 5 0 1 0-9.7 1.7" />
        </svg>
      );
    case 'youtube':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('text-red-600', className)}
          aria-hidden="true"
        >
          <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
          <path d="m10 15 5-3-5-3v6Z" />
        </svg>
      );
    default:
      return <Send className={cn('text-[#546359]', className)} />;
  }
}

function parsePostDate(dateStr?: string): string | null {
  if (!dateStr) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parsed = moment.utc(dateStr);
  if (parsed.isValid()) {
    return parsed.format('YYYY-MM-DD');
  }
  const fallback = moment(dateStr);
  return fallback.isValid() ? fallback.format('YYYY-MM-DD') : null;
}

function buildEventRange(
  scheduledDate?: string,
  scheduledTime?: string,
  scheduledEndDate?: string
): { start: Date; end: Date } | null {
  const dateOnly = parsePostDate(scheduledDate);
  if (!dateOnly) return null;

  const rawTime = scheduledTime?.trim() || '09:00';
  let startMoment = moment(`${dateOnly} ${rawTime}`, [
    'YYYY-MM-DD HH:mm',
    'YYYY-MM-DD H:mm',
    'YYYY-MM-DD h:mm A',
    'YYYY-MM-DD hh:mm A',
  ]);

  if (!startMoment.isValid()) {
    startMoment = moment(`${dateOnly} 09:00`, 'YYYY-MM-DD HH:mm');
  }

  const endOnly = parsePostDate(scheduledEndDate);
  if (endOnly && endOnly >= dateOnly) {
    const endMoment = moment(`${endOnly} 23:59`, 'YYYY-MM-DD HH:mm');
    if (endMoment.isValid()) {
      return {
        start: startMoment.toDate(),
        end: endMoment.toDate(),
      };
    }
  }

  const endMoment = startMoment.clone().add(45, 'minutes');
  return {
    start: startMoment.toDate(),
    end: endMoment.toDate(),
  };
}

function formatDisplayTime(scheduledTime?: string, fallbackDate?: Date): string {
  if (scheduledTime?.trim()) {
    const parsed = moment(scheduledTime.trim(), ['HH:mm', 'H:mm', 'h:mm A', 'hh:mm A']);
    if (parsed.isValid()) {
      return parsed.format('h:mm A');
    }
    return scheduledTime;
  }
  if (fallbackDate) {
    return moment(fallbackDate).format('h:mm A');
  }
  return '9:00 AM';
}

function normalizeTimeForInput(scheduledTime?: string): string {
  if (!scheduledTime?.trim()) return '09:00';
  const parsed = moment(scheduledTime.trim(), ['HH:mm', 'H:mm', 'h:mm A', 'hh:mm A']);
  return parsed.isValid() ? parsed.format('HH:mm') : '09:00';
}

function getVisibleDateRange(
  currentDate: Date,
  view: CalendarViewMode
): { startDate: string; endDate: string } {
  const m = moment(currentDate);
  if (view === 'day') {
    return {
      startDate: m.clone().startOf('day').toISOString(),
      endDate: m.clone().endOf('day').toISOString(),
    };
  }
  if (view === 'week') {
    return {
      startDate: m.clone().startOf('week').startOf('day').toISOString(),
      endDate: m.clone().endOf('week').endOf('day').toISOString(),
    };
  }
  // Month and List views: include padding days for full month grid visibility
  return {
    startDate: m
      .clone()
      .startOf('month')
      .subtract(7, 'days')
      .startOf('day')
      .toISOString(),
    endDate: m.clone().endOf('month').add(7, 'days').endOf('day').toISOString(),
  };
}

function getToolbarRangeLabel(currentDate: Date, view: CalendarViewMode): string {
  const m = moment(currentDate);
  if (view === 'day') {
    return m.format('dddd, MMM D, YYYY');
  }
  if (view === 'week') {
    const start = m.clone().startOf('week');
    const end = m.clone().endOf('week');
    if (start.month() === end.month()) {
      return `${start.format('MMM D')} – ${end.format('D, YYYY')}`;
    }
    if (start.year() === end.year()) {
      return `${start.format('MMM D')} – ${end.format('MMM D, YYYY')}`;
    }
    return `${start.format('MMM D, YYYY')} – ${end.format('MMM D, YYYY')}`;
  }
  return m.format('MMMM YYYY');
}

function getFirstImageMedia(post: CalendarPost): {
  url: string | null;
  isVideo: boolean;
} {
  const firstMedia = post.media?.[0];
  if (!firstMedia?.url) return { url: null, isVideo: false };
  const isVideo =
    firstMedia.type?.toLowerCase().includes('video') ||
    post.postType === 'video' ||
    post.postType === 'reel';
  return {
    url: firstMedia.thumbnail || (!isVideo ? firstMedia.url : null),
    isVideo,
  };
}

export function ContentCalendar({ isClientPortal = false }: ContentCalendarProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [view, setView] = useState<CalendarViewMode>('month');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [workStageFilter, setWorkStageFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [selectedPost, setSelectedPost] = useState<CalendarPost | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('09:00');
  const [expandedBriefs, setExpandedBriefs] = useState<Record<string, boolean>>({});
  const [hoveredPreview, setHoveredPreview] = useState<{
    post: CalendarPost;
    top: number;
    left: number;
  } | null>(null);
  const [draggedPostId, setDraggedPostId] = useState<string | null>(null);
  const [dragOverDateKey, setDragOverDateKey] = useState<string | null>(null);
  const hoverCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggleBrief = (postId: string) => {
    setExpandedBriefs((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const cancelHoverClose = () => {
    if (hoverCloseTimer.current) {
      clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  };

  const handleCardMouseEnter = (
    post: CalendarPost,
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    cancelHoverClose();
    const rect = e.currentTarget.getBoundingClientRect();
    const cardWidth = 320;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;

    let left = rect.left - cardWidth - 10;
    if (left < 16) {
      left = rect.right + 10;
    }
    if (left + cardWidth > viewportW - 16) {
      left = Math.max(16, viewportW - cardWidth - 16);
    }
    let top = rect.top;
    if (top + 280 > viewportH - 16) {
      top = Math.max(16, viewportH - 296);
    }

    setHoveredPreview({ post, top, left });
  };

  const handleCardMouseLeave = () => {
    cancelHoverClose();
    hoverCloseTimer.current = setTimeout(() => {
      setHoveredPreview(null);
    }, 120);
  };

  const visibleRange = useMemo(
    () => getVisibleDateRange(currentDate, view),
    [currentDate, view]
  );

  const clientsQuery = useQuery<ApiResponse<Client[]>>({
    queryKey: ['clients', 'calendar-filter'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
    enabled: !isClientPortal,
  });

  const batchesQuery = useQuery({
    queryKey: ['client-calendar-batches'],
    queryFn: async () => {
      const res = await importsApi.getBatches();
      return (res?.data || []) as Array<{ _id: string; campaignName?: string; fileName?: string }>;
    },
    enabled: isClientPortal,
  });

  const clientBatches = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const calendarQuery = useQuery<ApiResponse<CalendarPost[]>>({
    queryKey: [
      'calendar',
      {
        isClientPortal,
        clientId: isClientPortal ? 'portal' : clientFilter,
        platform: platformFilter,
        status: statusFilter,
        startDate: visibleRange.startDate,
        endDate: visibleRange.endDate,
      },
    ],
    queryFn: () => {
      const params: Record<string, unknown> = {
        startDate: visibleRange.startDate,
        endDate: visibleRange.endDate,
      };
      if (!isClientPortal && clientFilter !== 'all') {
        params.clientId = clientFilter;
      }
      if (platformFilter !== 'all') {
        params.platform = platformFilter;
      }
      if (statusFilter !== 'all') {
        params.status = statusFilter;
      }
      return calendarApi.getCalendarEvents(params);
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: ({
      postId,
      scheduledDate,
      scheduledTime,
    }: {
      postId: string;
      scheduledDate: string;
      scheduledTime?: string;
    }) =>
      calendarApi.reschedulePost(postId, {
        scheduledDate,
        scheduledTime,
      }),
    onSuccess: (_res, variables) => {
      toast.success(
        `Rescheduled to ${formatScheduledDateTime(
          variables.scheduledDate,
          variables.scheduledTime
        )}`
      );
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });

      setSelectedPost((prev) =>
        prev && prev._id === variables.postId
          ? {
              ...prev,
              scheduledDate: variables.scheduledDate,
              scheduledTime: variables.scheduledTime ?? prev.scheduledTime,
            }
          : prev
      );
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to reschedule post'));
    },
  });

  const clients = useMemo(
    () => clientsQuery.data?.data ?? [],
    [clientsQuery.data?.data]
  );
  const rawPosts = useMemo(
    () => calendarQuery.data?.data ?? [],
    [calendarQuery.data?.data]
  );

  const stageMutation = useMutation({
    mutationFn: ({ postId, stage }: { postId: string; stage: string }) =>
      postsApi.updatePost(postId, { stage }),
    onSuccess: (_res, variables) => {
      const posted = variables.stage.trim().toLowerCase() === 'posted';
      setSelectedPost((prev) =>
        prev && prev._id === variables.postId
          ? {
              ...prev,
              stage: variables.stage,
              ...(posted
                ? {
                    status: 'published' as const,
                    workStatus: 'approved' as const,
                    executionStatus: 'completed' as const,
                    taskApprovalStatus: 'approved' as const,
                  }
                : {}),
            }
          : prev
      );
      toast.success(
        posted
          ? 'Task Posted — marked Completed & Published'
          : `Stage updated to "${variables.stage}"`
      );
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: () => {
      toast.error('Failed to update stage');
    },
  });

  const calendarEvents: CalendarEventItem[] = useMemo(() => {
    const items: CalendarEventItem[] = [];
    for (const post of rawPosts) {
      if (isClientPortal && projectFilter !== 'all') {
        const postBatch =
          post.importBatchId && typeof post.importBatchId === 'object'
            ? (post.importBatchId as { _id?: string })._id
            : post.importBatchId;
        if (String(postBatch || '') !== projectFilter) continue;
      }
      if (isClientPortal && workStageFilter !== 'all') {
        const ws = post.workStatus || 'pending';
        if (ws !== workStageFilter) continue;
      }
      const range = buildEventRange(
        post.scheduledDate,
        post.scheduledTime,
        post.scheduledEndDate
      );
      if (!range) continue;
      items.push({
        id: post._id,
        title: post.title,
        start: range.start,
        end: range.end,
        allDay: Boolean(post.scheduledEndDate),
        post,
      });
    }
    return items;
  }, [rawPosts]);

  // Chronological grouping for the custom List view (scoped to current month)
  const listGroupedDays = useMemo(() => {
    const monthStart = moment(currentDate).startOf('month');
    const monthEnd = moment(currentDate).endOf('month');

    const sorted = [...calendarEvents]
      .filter((ev) => moment(ev.start).isBetween(monthStart, monthEnd, 'day', '[]'))
      .sort((a, b) => a.start.getTime() - b.start.getTime());

    const groups = new Map<
      string,
      { dateKey: string; dateObj: Date; items: CalendarEventItem[] }
    >();

    for (const ev of sorted) {
      const dateKey = moment(ev.start).format('YYYY-MM-DD');
      const existing = groups.get(dateKey);
      if (existing) {
        existing.items.push(ev);
      } else {
        groups.set(dateKey, {
          dateKey,
          dateObj: ev.start,
          items: [ev],
        });
      }
    }

    return Array.from(groups.values());
  }, [calendarEvents, currentDate]);

  const hasActiveFilters =
    (!isClientPortal && clientFilter !== 'all') ||
    (isClientPortal && (projectFilter !== 'all' || workStageFilter !== 'all')) ||
    platformFilter !== 'all' ||
    statusFilter !== 'all';

  const handleClearFilters = () => {
    setClientFilter('all');
    setProjectFilter('all');
    setWorkStageFilter('all');
    setPlatformFilter('all');
    setStatusFilter('all');
  };

  const openPostPreview = (post: CalendarPost) => {
    if (isClientPortal) {
      router.push(`/client-posts/${post._id}`);
      return;
    }
    setSelectedPost(post);
    setRescheduleDate(parsePostDate(post.scheduledDate) ?? moment().format('YYYY-MM-DD'));
    setRescheduleTime(normalizeTimeForInput(post.scheduledTime));
  };

  const handleSelectEvent = (event: CalendarEventItem) => {
    openPostPreview(event.post);
  };

  const handleSelectSlot = (slotInfo: SlotInfo) => {
    if (isClientPortal) return;
    const dateParam = moment(slotInfo.start).format('YYYY-MM-DD');
    router.push(`/posts/new?date=${dateParam}`);
  };

  const handleEventDrop = ({ event, start }: EventInteractionArgs<CalendarEventItem>) => {
    if (isClientPortal) return;
    const startDate = new Date(start);
    const newDate = moment(startDate).format('YYYY-MM-DD');
    const existingTime =
      view === 'week' || view === 'day'
        ? moment(startDate).format('HH:mm')
        : event.post.scheduledTime || '09:00';

    rescheduleMutation.mutate({
      postId: event.post._id,
      scheduledDate: newDate,
      scheduledTime: existingTime,
    });
  };

  const handleInlineReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (isClientPortal || !selectedPost) return;
    if (!rescheduleDate) {
      toast.error('Please select a target date');
      return;
    }

    rescheduleMutation.mutate({
      postId: selectedPost._id,
      scheduledDate: rescheduleDate,
      scheduledTime: rescheduleTime || undefined,
    });
  };

  const handleNavigateToolbar = (direction: 'PREV' | 'TODAY' | 'NEXT') => {
    if (direction === 'TODAY') {
      setCurrentDate(new Date());
      return;
    }
    const unit =
      view === 'day' ? 'days' : view === 'week' ? 'weeks' : 'months';
    const next =
      direction === 'NEXT'
        ? moment(currentDate).add(1, unit).toDate()
        : moment(currentDate).subtract(1, unit).toDate();
    setCurrentDate(next);
  };

  const selectedClientLabel = useMemo(() => {
    if (clientFilter === 'all') return 'All Clients';
    const match = clients.find((c) => c._id === clientFilter);
    return match ? match.companyName || match.name : 'Selected Client';
  }, [clientFilter, clients]);

  const selectedPlatformLabel = useMemo(() => {
    if (platformFilter === 'all') return 'All Platforms';
    return getPlatformLabel(platformFilter);
  }, [platformFilter]);

  const selectedStatusLabel = useMemo(() => {
    if (statusFilter === 'all') return 'All Statuses';
    return getStatusLabel(statusFilter);
  }, [statusFilter]);

  // Custom event renderer for react-big-calendar Month, Week, and Day views
  const CalendarEventCard = ({ event }: EventProps<CalendarEventItem>) => {
    const { post } = event;
    const primaryPlatform = post.platforms?.[0];
    const extraPlatforms = Math.max(0, (post.platforms?.length ?? 0) - 1);
    const clientName = getClientDisplayName(post.clientId, clients);
    const isDetailedView = view === 'week' || view === 'day';

    return (
      <div
        onMouseEnter={(e) => handleCardMouseEnter(post, e)}
        onMouseLeave={handleCardMouseLeave}
        className={cn(
          'group flex w-full flex-col gap-1 rounded-md border border-l-[3px] px-1.5 py-1 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all',
          getStatusCardStyle(post.status),
          isDetailedView && 'h-full p-2'
        )}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1">
            <span
              className={cn(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                getStatusDotClass(post.status)
              )}
            />
            {(post.platforms?.length ?? 0) > 0 && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#fefffb] px-1 py-0.5 text-[10px] font-medium text-slate-700 ring-1 ring-slate-200/70">
                {(post.platforms ?? []).slice(0, 3).map((pl) => (
                  <PlatformIcon key={pl} platform={pl} className="h-2.5 w-2.5" />
                ))}
                {(post.platforms?.length ?? 0) > 3 && (
                  <span className="text-[9px] font-semibold text-[#546359]">
                    +{(post.platforms?.length ?? 0) - 3}
                  </span>
                )}
              </span>
            )}
          </div>
          {post.workStatus === 'approved' && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
              Approved
            </span>
          )}
        </div>

        <p className="truncate text-[11px] leading-tight font-semibold text-[#1d2d22]">
          {post.title}
        </p>

        <p className="truncate text-[10px] font-medium text-[#546359]">
          {!isClientPortal && clientName !== 'Unassigned'
            ? clientName
            : post.category || getStatusLabel(post.status)}
        </p>

        {isDetailedView && post.description && (
          <p className="line-clamp-2 text-[10px] leading-snug text-[#546359]">
            {post.description}
          </p>
        )}
      </div>
    );
  };

  const renderQuickPreviewModal = () => {
    if (!selectedPost) return null;

    const clientName = getClientDisplayName(selectedPost.clientId, clients);
    const assignee = getAssigneeInfo(selectedPost.assignedTo, isClientPortal);
    const detailHref = isClientPortal
      ? `/client-posts/${selectedPost._id}`
      : `/posts/${selectedPost._id}`;

    return (
      <Dialog
        open={!!selectedPost}
        onOpenChange={(open) => {
          if (!open) setSelectedPost(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2 pr-6">
              <Badge
                variant="outline"
                className={cn(
                  'gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                  getStatusBadgeClass(selectedPost.status)
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    getStatusDotClass(selectedPost.status)
                  )}
                />
                {getStatusLabel(selectedPost.status)}
              </Badge>
              {selectedPost.category && (
                <Badge
                  variant="outline"
                  className="rounded-full border-[#e1e6dc] bg-[#f7f9f3] text-xs font-medium text-slate-700"
                >
                  {selectedPost.category}
                </Badge>
              )}
              <Badge
                variant="outline"
                className="rounded-full border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-700"
              >
                Stage: {selectedPost.stage || 'Not Started'}
              </Badge>
            </div>
            <DialogTitle className="pt-1 text-lg font-bold text-[#1d2d22]">
              {selectedPost.title}
            </DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#546359]">
              {!isClientPortal && (
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  {clientName !== 'Unassigned' ? clientName : 'Internal / General'}
                </span>
              )}
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CalendarClock className="h-3.5 w-3.5 text-[#244530]" />
                {formatScheduledDateTime(selectedPost.scheduledDate)}
                {selectedPost.scheduledEndDate && (
                  <>
                    <span className="text-slate-400">→</span>
                    <span>{formatScheduledDateTime(selectedPost.scheduledEndDate)}</span>
                  </>
                )}
              </span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Assigned Team Member */}
            <div className="flex items-center justify-between rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#546359]">
                    Assigned Team Member
                  </p>
                  <p className="text-sm font-semibold text-[#1d2d22]">
                    {assignee ? assignee.name : 'Unassigned'}
                  </p>
                </div>
              </div>
              {assignee?.profession && (
                <Badge
                  variant="outline"
                  className="border-indigo-200 bg-indigo-50 text-xs font-medium text-indigo-700"
                >
                  {assignee.profession}
                </Badge>
              )}
            </div>

            {/* Work Timer */}
            {!isClientPortal && <PostTimerControl post={selectedPost} />}

            {/* Work Stage */}
            <div className="flex flex-col gap-2 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-medium text-[#546359]">
                  Work Stage
                </p>
                <p className="text-sm font-semibold text-[#1d2d22]">
                  {selectedPost.stage || 'Not Started'}
                </p>
              </div>
              {!isClientPortal && (
                <Select
                  value={selectedPost.stage || 'Not Started'}
                  disabled={stageMutation.isPending}
                  onValueChange={(val) => {
                    if (val) {
                      stageMutation.mutate({
                        postId: selectedPost._id,
                        stage: val,
                      });
                    }
                  }}
                >
                  <SelectTrigger className="h-8 w-full bg-[#fefffb] text-xs sm:w-52">
                    <SelectValue>{selectedPost.stage || 'Not Started'}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {STAGE_OPTIONS.map((stageOption) => (
                      <SelectItem key={stageOption} value={stageOption}>
                        {stageOption}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Platforms */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Target Platforms
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedPost.platforms?.map((platform) => (
                  <span
                    key={platform}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                      PLATFORM_PILL_STYLES[platform]
                    )}
                  >
                    <PlatformIcon platform={platform} className="h-3 w-3" />
                    {getPlatformLabel(platform)}
                  </span>
                ))}
              </div>
            </div>

            {/* Production Brief / Task Description */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Production Brief / Task
              </p>
              <div className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
                {selectedPost.description?.trim() || (
                  <span className="italic text-slate-400">No task description added yet.</span>
                )}
              </div>
            </div>

            {/* Additional Notes */}
            {selectedPost.notes?.trim() && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Additional Notes
                </p>
                <div className="rounded-lg border border-amber-200/70 bg-amber-50/50 p-3 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
                  {selectedPost.notes}
                </div>
              </div>
            )}

            {/* Inline Reschedule Form (Agency Only) */}
            {!isClientPortal && (
              <form
                onSubmit={handleInlineReschedule}
                className="space-y-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Clock className="h-3.5 w-3.5 text-[#244530]" />
                    Reschedule Date &amp; Time
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label
                      htmlFor="quick-reschedule-date"
                      className="text-xs text-[#546359]"
                    >
                      Date
                    </Label>
                    <Input
                      id="quick-reschedule-date"
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="h-8 border-[#e1e6dc] bg-[#fefffb] text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={rescheduleMutation.isPending}
                    className="h-8 gap-1.5 bg-[#ddf78c] px-3 text-xs font-medium font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                  >
                    {rescheduleMutation.isPending && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Update Schedule
                  </Button>
                </div>
              </form>
            )}
          </div>

          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedPost(null)}
            >
              Close
            </Button>
            <Button
              type="button"
              onClick={() => {
                setSelectedPost(null);
                router.push(detailHref);
              }}
              className="gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              Open Full Post
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  };

  const renderLoadingSkeleton = () => (
    <Card className="border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
      <CardContent className="p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-8 w-56 rounded-lg" />
        </div>
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={`hdr-${i}`} className="h-8 w-full rounded-md" />
          ))}
          {Array.from({ length: 28 }).map((_, i) => (
            <Skeleton key={`cell-${i}`} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      </CardContent>
    </Card>
  );

  const renderEmptyBanner = () => (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530]">
        <CalendarDays className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-[#1d2d22]">
        {hasActiveFilters
          ? 'No posts match your filters'
          : 'No scheduled posts in this period'}
      </h3>
      <p className="mt-1 max-w-md text-sm text-[#546359]">
        {hasActiveFilters
          ? 'Try adjusting or clearing your client, platform, or status filters to view more content.'
          : isClientPortal
            ? 'Your agency has not scheduled any posts in this date range yet.'
            : 'Click any date on the calendar or create a new post to start building your publishing schedule.'}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        {hasActiveFilters && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClearFilters}
            className="gap-1.5 border-[#e1e6dc] bg-[#fefffb]"
          >
            <X className="h-3.5 w-3.5" />
            Clear Filters
          </Button>
        )}
        {!isClientPortal && (
          <Link href="/posts/new">
            <Button
              size="sm"
              className="gap-1.5 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              <Plus className="h-4 w-4" />
              Create Post
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  const renderListView = () => {
    if (listGroupedDays.length === 0) {
      return renderEmptyBanner();
    }

    return (
      <div className="space-y-4">
        {listGroupedDays.map((group) => {
          const isToday = moment(group.dateObj).isSame(moment(), 'day');
          return (
            <div
              key={group.dateKey}
              className="overflow-hidden rounded-xl border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <div
                className={cn(
                  'flex items-center justify-between border-b border-[#e1e6dc] px-4 py-2.5',
                  isToday ? 'bg-[#e7f0e3]' : 'bg-[#f7f9f3]'
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'text-sm font-semibold',
                      isToday ? 'text-[#244530]' : 'text-[#1d2d22]'
                    )}
                  >
                    {moment(group.dateObj).format('dddd, MMM D, YYYY')}
                  </span>
                  {isToday && (
                    <Badge className="rounded-full bg-[#244530] px-2 py-0 text-[10px] font-semibold text-white">
                      Today
                    </Badge>
                  )}
                </div>
                <span className="text-xs font-medium text-[#546359] tabular-nums">
                  {group.items.length} {group.items.length === 1 ? 'post' : 'posts'}
                </span>
              </div>

              <div className="divide-y divide-[#e1e6dc]">
                {group.items.map((ev) => {
                  const { post } = ev;
                  const clientName = getClientDisplayName(post.clientId, clients);
                  const assignee = getAssigneeInfo(post.assignedTo, isClientPortal);
                  const isExpanded = Boolean(expandedBriefs[post._id]);
                  const detailHref = isClientPortal
                    ? `/client-posts/${post._id}`
                    : `/posts/${post._id}`;

                  return (
                    <div
                      key={ev.id}
                      className="px-4 py-3.5 transition-colors hover:bg-[#f7f9f3]"
                    >
                      {/* Top Summary Row */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3.5">
                          {/* Details */}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-semibold text-[#1d2d22]">
                                {post.title}
                              </span>
                              {!isClientPortal && clientName !== 'Unassigned' && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                  {clientName}
                                </span>
                              )}
                              {post.category && (
                                <span className="rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2 py-0.5 text-[11px] font-medium text-[#546359]">
                                  {post.category}
                                </span>
                              )}
                              {post.workStatus === 'approved' && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  Approved
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {post.platforms?.map((platform) => (
                                <span
                                  key={platform}
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                                    PLATFORM_PILL_STYLES[platform]
                                  )}
                                >
                                  <PlatformIcon platform={platform} className="h-2.5 w-2.5" />
                                  {getPlatformLabel(platform)}
                                </span>
                              ))}

                              {assignee && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                                  <UserCheck className="h-2.5 w-2.5" />
                                  {assignee.name}
                                  {assignee.profession ? ` · ${assignee.profession}` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Status + Expand Production Brief Toggle */}
                        <div className="flex shrink-0 flex-wrap items-center gap-2 self-end sm:self-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              'gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                              getStatusBadgeClass(post.status)
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                getStatusDotClass(post.status)
                              )}
                            />
                            {getStatusLabel(post.status)}
                          </Badge>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => toggleBrief(post._id)}
                            className="h-7 gap-1 border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {isExpanded ? 'Hide Production Brief' : 'Expand Production Brief'}
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* Expandable Production Brief Panel */}
                      {isExpanded && (
                        <div className="mt-3 ml-0 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-4 sm:ml-[94px]">
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                            <div className="space-y-2 md:col-span-7">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Task / Production Brief
                              </p>
                              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                                {post.description?.trim() || 'No task description added yet.'}
                              </p>
                              {post.notes?.trim() && (
                                <div className="mt-2 rounded-lg border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-xs text-slate-700">
                                  <span className="font-semibold text-amber-800">Notes: </span>
                                  {post.notes}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3 md:col-span-5">
                              {!isClientPortal && (
                                <div className="space-y-2">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                    Team Member Working On This
                                  </p>
                                  {assignee ? (
                                    <div className="flex items-start gap-2.5">
                                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                                        <Briefcase className="h-4 w-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-[#1d2d22]">
                                          {assignee.name}
                                        </p>
                                        <p className="text-xs font-medium text-indigo-600">
                                          {assignee.profession || 'Team Member'}
                                        </p>
                                        {assignee.email && (
                                          <p className="truncate text-[11px] text-slate-400">
                                            {assignee.email}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <p className="text-xs italic text-slate-400">
                                      No team member assigned yet.
                                    </p>
                                  )}
                                </div>
                              )}

                              <div className="flex items-center justify-end gap-2 border-t border-[#e1e6dc] pt-2.5">
                                {!isClientPortal && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openPostPreview(post)}
                                    className="h-7 px-2.5 text-xs"
                                  >
                                    Reschedule
                                  </Button>
                                )}
                                <Link
                                  href={detailHref}
                                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[#ddf78c] px-2.5 text-xs font-medium font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                                >
                                  {isClientPortal ? 'View Details' : 'Edit Plan'}
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderMonthGrid = () => {
    const monthStart = moment(currentDate).startOf('month');
    const gridStart = monthStart.clone().startOf('week');
    const gridEnd = moment(currentDate).endOf('month').endOf('week');

    const days: moment.Moment[] = [];
    const cursor = gridStart.clone();
    while (cursor.isSameOrBefore(gridEnd, 'day')) {
      days.push(cursor.clone());
      cursor.add(1, 'day');
    }

    const eventsByDay = new Map<string, CalendarEventItem[]>();
    for (const ev of calendarEvents) {
      const key = moment(ev.start).format('YYYY-MM-DD');
      const existing = eventsByDay.get(key);
      if (existing) {
        existing.push(ev);
      } else {
        eventsByDay.set(key, [ev]);
      }
    }

    const weekDays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

    return (
      <div className="overflow-x-auto rounded-xl border border-[#e1e6dc] bg-[#fefffb]">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-7 border-b border-[#e1e6dc] bg-[#f7f9f3]">
            {weekDays.map((day) => (
              <div
                key={day}
                className="border-r border-[#e1e6dc] px-2 py-2.5 text-center text-xs font-semibold tracking-wider text-[#546359] last:border-r-0"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {days.map((dayObj, dayIdx) => {
              const weekTheme = WEEK_ROW_CARD_STYLES[Math.floor(dayIdx / 7) % WEEK_ROW_CARD_STYLES.length];
              const dateKey = dayObj.format('YYYY-MM-DD');
              const isCurrentMonth = dayObj.isSame(monthStart, 'month');
              const isToday = dayObj.isSame(moment(), 'day');
              const dayEvents = eventsByDay.get(dateKey) ?? [];
              const isDropTarget = dragOverDateKey === dateKey;

              return (
                <div
                  key={dateKey}
                  onDragOver={(e) => {
                    if (isClientPortal || !draggedPostId) return;
                    e.preventDefault();
                    if (dragOverDateKey !== dateKey) {
                      setDragOverDateKey(dateKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverDateKey === dateKey) {
                      setDragOverDateKey(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (isClientPortal || !draggedPostId) return;
                    e.preventDefault();
                    const droppedEvent = calendarEvents.find(
                      (ev) => ev.post._id === draggedPostId
                    );
                    setDraggedPostId(null);
                    setDragOverDateKey(null);
                    if (droppedEvent) {
                      rescheduleMutation.mutate({
                        postId: droppedEvent.post._id,
                        scheduledDate: dateKey,
                        scheduledTime: droppedEvent.post.scheduledTime || '09:00',
                      });
                    }
                  }}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('[data-calendar-card="true"]')) {
                      return;
                    }
                    if (dayEvents.length > 0) {
                      setSelectedDateKey(dateKey);
                      return;
                    }
                    if (isClientPortal) return;
                    router.push(`/posts/new?date=${dateKey}`);
                  }}
                  className={cn(
                    'flex h-[178px] flex-col border-r border-b border-[#e1e6dc] p-1.5 transition-colors [&:nth-child(7n)]:border-r-0',
                    !isCurrentMonth && 'bg-[#f7f9f3]',
                    isToday && 'bg-[#eef6e2]',
                    isDropTarget && 'bg-[#e7f0e3]/80 ring-2 ring-inset ring-[#244530]',
                    !isClientPortal && 'cursor-pointer hover:bg-[#f7f9f3]'
                  )}
                >
                  <div className="mb-1 flex shrink-0 items-center justify-between px-1">
                    {dayEvents.length > 1 ? (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#546359] tabular-nums">
                        {dayEvents.length} tasks
                      </span>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentDate(dayObj.toDate());
                        setView('day');
                      }}
                      className={cn(
                        'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold transition-colors',
                        isToday
                          ? 'bg-[#ddf78c] font-bold text-[#1d2d22]'
                          : isCurrentMonth
                            ? 'text-slate-700 hover:bg-slate-200'
                            : 'text-slate-400 hover:bg-slate-200'
                      )}
                    >
                      {dayObj.format('DD')}
                    </button>
                  </div>

                  <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                    {dayEvents.map((ev) => {
                      const { post } = ev;
                      const primaryPlatform = post.platforms?.[0];
                      const extraPlatforms = Math.max(0, (post.platforms?.length ?? 0) - 1);
                      const clientName = getClientDisplayName(post.clientId, clients);

                      return (
                        <div
                          key={ev.id}
                          data-calendar-card="true"
                          draggable={!isClientPortal}
                          onDragStart={() => {
                            setHoveredPreview(null);
                            setDraggedPostId(post._id);
                          }}
                          onDragEnd={() => {
                            setDraggedPostId(null);
                            setDragOverDateKey(null);
                          }}
                          onMouseEnter={(e) => handleCardMouseEnter(post, e)}
                          onMouseLeave={handleCardMouseLeave}
                          onClick={(e) => {
                            e.stopPropagation();
                            setHoveredPreview(null);
                            setSelectedDateKey(dateKey);
                          }}
                          className={cn(
                            'group flex w-full cursor-pointer flex-col gap-1 rounded-[7px] border px-2 py-1.5 text-left shadow-[0_1px_2px_rgba(29,45,34,0.04)] transition-all',
                            weekTheme.card
                          )}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex min-w-0 items-center gap-1">
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 shrink-0 rounded-full',
                                  getStatusDotClass(post.status)
                                )}
                              />
                              {(post.platforms?.length ?? 0) > 0 && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#fefffb]/80 px-1 py-0.5 text-[10px] font-medium text-[#1d2d22] ring-1 ring-[#e1e6dc]">
                                  {(post.platforms ?? []).slice(0, 3).map((pl) => (
                                    <PlatformIcon
                                      key={pl}
                                      platform={pl}
                                      className="h-2.5 w-2.5"
                                    />
                                  ))}
                                  {(post.platforms?.length ?? 0) > 3 && (
                                    <span className="text-[9px] font-semibold text-[#546359]">
                                      +{(post.platforms?.length ?? 0) - 3}
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>
                            {post.workStatus === 'approved' && (
                              <span className="inline-flex shrink-0 items-center rounded-full border border-[#d8e5d3] bg-[#e8f1e6] px-1.5 py-0.5 text-[9px] font-semibold text-[#355e40]">
                                Approved
                              </span>
                            )}
                          </div>

                          <p className="truncate text-[11px] leading-tight font-semibold text-[#1d2d22]">
                            {post.title}
                          </p>

                          <p className={cn('truncate text-[10px] font-medium', weekTheme.clientText)}>
                            {!isClientPortal && clientName !== 'Unassigned'
                              ? clientName
                              : post.category || getStatusLabel(post.status)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <Card className="border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="hidden items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 sm:flex">
                <Filter className="h-3.5 w-3.5" />
                Filters
              </div>

              {!isClientPortal ? (
                <ClientFilterSelect
                  clients={clients}
                  value={clientFilter}
                  onValueChange={setClientFilter}
                  className="sm:w-[185px]"
                />
              ) : (
                <>
                  <Select
                    value={projectFilter}
                    onValueChange={(val) => setProjectFilter(val ?? 'all')}
                  >
                    <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm sm:w-[190px]">
                      <SelectValue placeholder="All Projects" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Projects</SelectItem>
                      {clientBatches.map((b) => (
                        <SelectItem key={b._id} value={b._id}>
                          {b.campaignName || b.fileName || 'Monthly Content Plan'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={workStageFilter}
                    onValueChange={(val) => setWorkStageFilter(val ?? 'all')}
                  >
                    <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm sm:w-[165px]">
                      <SelectValue placeholder="All Work Stages" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Work Stages</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="approved">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}

              <Select
                value={platformFilter}
                onValueChange={(val) => setPlatformFilter(val ?? 'all')}
              >
                <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm sm:w-[165px]">
                  <SelectValue placeholder="All Platforms">
                    <span className="truncate">{selectedPlatformLabel}</span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Platforms</SelectItem>
                  {PLATFORMS.map((platform) => (
                    <SelectItem key={platform.value} value={platform.value}>
                      {platform.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) => setStatusFilter(val ?? 'all')}
              >
                <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm sm:w-[175px]">
                  <SelectValue placeholder="All Statuses">
                    <span className="truncate">{selectedStatusLabel}</span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {POST_STATUSES.map((status) => (
                    <SelectItem key={status.value} value={status.value}>
                      {status.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearFilters}
                  className="h-9 gap-1 px-2.5 text-[#546359] hover:text-[#1d2d22]"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </Button>
              )}
            </div>

            {!isClientPortal && (
              <Link href="/posts/new" className="shrink-0">
                <Button className="h-9 w-full gap-1.5 rounded-[9px] bg-[#ddf78c] px-3.5 text-sm font-semibold text-[#1d2d22] shadow-2xs hover:bg-[#d2f074] sm:w-auto">
                  <Plus className="h-4 w-4" />
                  Create Post
                </Button>
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Calendar Navigation & View Switcher Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] px-4 py-3 shadow-[0_1px_2px_rgba(29,45,34,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => handleNavigateToolbar('PREV')}
              aria-label="Previous period"
              className="h-7 w-7 rounded-md text-[#546359] hover:bg-[#fefffb] hover:text-[#1d2d22]"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleNavigateToolbar('TODAY')}
              className="h-7 rounded-md px-2.5 text-xs font-semibold text-[#1d2d22] hover:bg-[#fefffb] hover:text-[#244530]"
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => handleNavigateToolbar('NEXT')}
              aria-label="Next period"
              className="h-7 w-7 rounded-md text-[#546359] hover:bg-[#fefffb] hover:text-[#1d2d22]"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <h2 className="ml-1 text-base font-bold tracking-tight text-[#1d2d22] sm:text-lg">
            {getToolbarRangeLabel(currentDate, view)}
          </h2>

          {rescheduleMutation.isPending && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e7f0e3] px-2 py-0.5 text-xs font-medium text-[#244530]">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving…
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <div className="inline-flex items-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-0.5">
            {(
              [
                { key: 'month', label: 'Month', icon: LayoutGrid },
                { key: 'week', label: 'Week', icon: Columns3 },
                { key: 'day', label: 'Day', icon: CalendarIcon },
                { key: 'list', label: 'List', icon: List },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = view === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all',
                    active
                      ? 'bg-[#fefffb] font-semibold text-[#1d2d22] shadow-2xs ring-1 ring-[#e1e6dc]'
                      : 'text-[#546359] hover:text-[#1d2d22]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Calendar / List Body */}
      {calendarQuery.isLoading ? (
        renderLoadingSkeleton()
      ) : view === 'list' ? (
        renderListView()
      ) : (
        <div
          className={cn(
            'grid grid-cols-1 gap-4',
            selectedDateKey ? 'xl:grid-cols-12 xl:items-start' : ''
          )}
        >
          <Card
            className={cn(
              'border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)] ring-0',
              selectedDateKey ? 'xl:col-span-8' : ''
            )}
          >
            <CardContent className="p-3 sm:p-4">
              {calendarEvents.length === 0 && !isClientPortal && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d5ded1] bg-[#f7f9f3] px-3 py-2 text-xs text-[#244530]">
                  <span>
                    No scheduled posts found for this period. Click any date slot on the
                    calendar to schedule a new post.
                  </span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="font-semibold underline underline-offset-2 hover:text-[#1d2d22]"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              )}

              {view === 'month' ? (
                renderMonthGrid()
              ) : (
                <div className="socialflow-calendar">
                  <DnDCalendar
                    localizer={localizer}
                    events={calendarEvents}
                    date={currentDate}
                    view={view as View}
                    views={[Views.WEEK, Views.DAY]}
                    toolbar={false}
                    selectable={!isClientPortal}
                    resizable={false}
                    draggableAccessor={() => !isClientPortal}
                    onNavigate={(nextDate) => setCurrentDate(nextDate)}
                    onView={(nextView) => {
                      if (
                        nextView === 'month' ||
                        nextView === 'week' ||
                        nextView === 'day'
                      ) {
                        setView(nextView);
                      }
                    }}
                    onDrillDown={(date) => {
                      setCurrentDate(date);
                      setView('day');
                    }}
                    onSelectEvent={handleSelectEvent}
                    onSelectSlot={handleSelectSlot}
                    onEventDrop={handleEventDrop}
                    components={{
                      event: CalendarEventCard,
                    }}
                    style={{
                      minHeight: 620,
                    }}
                  />
                </div>
              )}

              {!isClientPortal && (
                <p className="mt-3 text-xs text-slate-400">
                  Tip: Drag and drop posts across dates to reschedule, or click an empty
                  date slot to compose a post for that day.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Docked Day Inspector Panel (Reference Side-Drawer Style) */}
          {selectedDateKey && (() => {
            const dayPosts = calendarEvents
              .filter((ev) => moment(ev.start).format('YYYY-MM-DD') === selectedDateKey)
              .map((ev) => ev.post);
            const dateMoment = moment(selectedDateKey, 'YYYY-MM-DD');

            return (
              <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(29,45,34,0.04)] ring-0 xl:sticky xl:top-20 xl:col-span-4">
                <CardContent className="space-y-4 p-4">
                  {/* Panel Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] text-[#244530]">
                        <CalendarIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#1d2d22]">
                          {dateMoment.format('MMMM D, YYYY')}
                        </h3>
                        <p className="text-xs text-[#546359]">
                          {dateMoment.format('dddd')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-[11px] font-semibold text-[#244530] tabular-nums">
                        {dayPosts.length} {dayPosts.length === 1 ? 'Post' : 'Posts'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedDateKey(null)}
                        aria-label="Close day details"
                        className="rounded-lg p-1 text-[#546359] transition-colors hover:bg-[#f7f9f3] hover:text-[#1d2d22]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Summary Banner */}
                  <div className="flex items-center gap-2 rounded-lg border border-[#d5ded1] bg-[#e7f0e3]/60 px-3 py-2 text-xs font-medium text-[#244530]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {dayPosts.length} content {dayPosts.length === 1 ? 'plan' : 'plans'} scheduled for this day
                    </span>
                  </div>

                  {/* Day Posts List */}
                  <div className="max-h-[540px] space-y-3 overflow-y-auto pr-0.5">
                    {dayPosts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 py-8 text-center">
                        <p className="text-xs font-medium text-[#546359]">
                          No posts scheduled for this day.
                        </p>
                      </div>
                    ) : (
                      dayPosts.map((post) => {
                        const cName = getClientDisplayName(post.clientId, clients);
                        const clientObj =
                          typeof post.clientId === 'object' && post.clientId !== null
                            ? (post.clientId as unknown as Client)
                            : clients.find((c) => c._id === post.clientId);
                        const assignee = getAssigneeInfo(post.assignedTo, isClientPortal);

                        return (
                          <div
                            key={post._id}
                            className="space-y-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-3.5 shadow-2xs transition-colors hover:border-[#d5ded1]"
                          >
                            <div className="flex items-start gap-2.5">
                              <ClientLogo
                                logo={clientObj?.logo}
                                name={cName}
                                color={clientObj?.brandColors?.[0]}
                                sizeClassName="h-9 w-9 rounded-lg"
                                textClassName="text-xs"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-xs font-semibold text-[#1d2d22]">
                                    {cName}
                                  </span>
                                  {post.platforms?.slice(0, 2).map((pl) => (
                                    <span
                                      key={pl}
                                      className={cn(
                                        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                                        PLATFORM_PILL_STYLES[pl]
                                      )}
                                    >
                                      {getPlatformLabel(pl)}
                                    </span>
                                  ))}
                                </div>
                                <h4 className="mt-1 text-sm font-bold leading-snug text-[#1d2d22]">
                                  {post.title}
                                </h4>
                                <p className="mt-0.5 text-[11px] text-[#546359]">
                                  <span className="capitalize">
                                    {post.contentFormat || post.postType}
                                  </span>
                                  {post.category ? ` | ${post.category}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className={cn(
                                  'gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                                  getStatusBadgeClass(post.status)
                                )}
                              >
                                <span
                                  className={cn(
                                    'h-1.5 w-1.5 rounded-full',
                                    getStatusDotClass(post.status)
                                  )}
                                />
                                {getStatusLabel(post.status)}
                              </Badge>
                            </div>

                            <div className="space-y-1 border-t border-[#e1e6dc] pt-2.5 text-xs text-[#546359]">
                              {assignee && (
                                <p className="flex items-center gap-1.5">
                                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#244530]" />
                                  <span>
                                    Assigned to:{' '}
                                    <strong className="font-semibold text-[#1d2d22]">
                                      {assignee.name}
                                    </strong>
                                  </span>
                                </p>
                              )}
                              {(() => {
                                const assigner =
                                  post.assignedBy && typeof post.assignedBy === 'object'
                                    ? post.assignedBy
                                    : post.createdBy && typeof post.createdBy === 'object'
                                      ? post.createdBy
                                      : null;
                                if (!assigner?.name) return null;
                                return (
                                  <p className="flex items-center gap-1.5">
                                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#546359]" />
                                    <span>
                                      Assigned by:{' '}
                                      <strong className="font-semibold text-[#1d2d22]">
                                        {assigner.name}
                                      </strong>
                                    </span>
                                  </p>
                                );
                              })()}
                              <p className="flex items-center gap-1.5 tabular-nums">
                                <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-[#244530]" />
                                <span>
                                  Publish:{' '}
                                  <strong className="font-semibold text-[#1d2d22]">
                                    {dateMoment.format('D MMM, YYYY')}
                                  </strong>
                                </span>
                              </p>
                            </div>

                            {!isClientPortal && <PostTimerControl post={post} />}

                            <div className="grid grid-cols-2 gap-2 pt-0.5">
                              {!isClientPortal ? (
                                <Select
                                  value={post.stage || 'Not Started'}
                                  disabled={stageMutation.isPending}
                                  onValueChange={(val) => {
                                    if (!val || val === (post.stage || 'Not Started')) return;
                                    stageMutation.mutate({
                                      postId: post._id,
                                      stage: val,
                                    });
                                  }}
                                >
                                  <SelectTrigger className="h-8 w-full border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs font-semibold text-[#1d2d22] hover:bg-[#f7f9f3]">
                                    <SelectValue>
                                      {post.stage || 'Work Stage'}
                                    </SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    {STAGE_OPTIONS.map((stageOption) => (
                                      <SelectItem key={stageOption} value={stageOption}>
                                        {stageOption}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : (
                                <span className="inline-flex h-8 items-center justify-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 text-xs font-medium text-[#546359]">
                                  Stage: {post.stage || 'Not Started'}
                                </span>
                              )}
                              {!isClientPortal && (
                                <Link
                                  href={`/posts/${post._id}?edit=true`}
                                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#244530] px-3 text-xs font-semibold text-[#fefffb] transition-colors hover:bg-[#1d3827]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Edit
                                </Link>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {!isClientPortal && (
                    <Link
                      href={`/posts/new?date=${selectedDateKey}`}
                      className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] text-xs font-semibold text-[#1d2d22] transition-colors hover:bg-[#edf2e8]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Schedule Post for This Day
                    </Link>
                  )}
                </CardContent>
              </Card>
            );
          })()}
        </div>
      )}

      {renderQuickPreviewModal()}

      {/* Hover Preview Popover Card */}
      {hoveredPreview && !selectedPost && (
        <div
          onMouseEnter={cancelHoverClose}
          onMouseLeave={handleCardMouseLeave}
          style={{
            top: hoveredPreview.top,
            left: hoveredPreview.left,
          }}
          className="fixed z-50 w-80 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-4 shadow-xl ring-1 ring-slate-900/5 animate-in fade-in-0 zoom-in-95 duration-150"
        >
          {(() => {
            const p = hoveredPreview.post;
            const cName = getClientDisplayName(p.clientId, clients);
            const pAssignee = getAssigneeInfo(p.assignedTo, isClientPortal);
            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      'gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
                      getStatusBadgeClass(p.status)
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        getStatusDotClass(p.status)
                      )}
                    />
                    {getStatusLabel(p.status)}
                  </Badge>
                  <span className="text-[11px] font-medium text-[#546359] tabular-nums">
                    {formatScheduledDateTime(p.scheduledDate)}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-[#1d2d22]">{p.title}</h4>
                  {!isClientPortal && cName !== 'Unassigned' && (
                    <p className="mt-0.5 text-xs font-medium text-[#546359]">
                      Client: <span className="text-slate-700">{cName}</span>
                    </p>
                  )}
                </div>

                {pAssignee && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-indigo-50/80 px-2.5 py-1.5 text-xs font-medium text-indigo-700">
                    <UserCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {pAssignee.name}
                      {pAssignee.profession ? ` · ${pAssignee.profession}` : ''}
                    </span>
                  </div>
                )}

                {p.description?.trim() && (
                  <p className="line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-[#546359]">
                    {p.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {p.platforms?.map((platform) => (
                    <span
                      key={platform}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                        PLATFORM_PILL_STYLES[platform]
                      )}
                    >
                      <PlatformIcon platform={platform} className="h-2.5 w-2.5" />
                      {getPlatformLabel(platform)}
                    </span>
                  ))}
                </div>

                <p className="border-t border-[#e1e6dc] pt-2 text-[11px] text-slate-400">
                  Click card to edit, reschedule, or view full brief
                </p>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

export default ContentCalendar;
