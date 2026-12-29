'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import toast from 'react-hot-toast';
import {
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FileText,
  FolderOpen,
  Layers,
  List,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { clientsApi, postsApi, teamApi } from '@/services/api';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import { PostsDateFilter } from '@/components/posts/PostsDateFilter';
import { useAuthStore } from '@/store/authStore';
import { ImportHtmlDialog } from '@/components/imports/ImportHtmlDialog';
import { ContentCalendar } from '@/components/calendar/ContentCalendar';
import { PostTimerControl } from '@/components/timeline/PostTimerControl';
import { ActiveTimerBanner } from '@/components/timeline/ActiveTimerBanner';
import {
  UploadedClientLogo,
  useFailedMediaUrls,
  useManagerClientBadge,
} from '@/components/clients/ClientLogo';
import type { ApiResponse, Client, Platform, Post, User } from '@/types';
import { PLATFORMS, POST_STATUSES } from '@/utils/constants';
import {
  canAssignTasks,
  canDeletePlans,
  canImportHtml,
  canPermanentDelete,
  isManager,
} from '@/utils/permissions';
import { cn } from '@/utils/cn';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
  PLATFORM_PILL_STYLES,
  type PopulatedClientRef,
  extractErrorMessage,
  formatScheduledDateTime,
  getClientDisplayName,
  getClientLogo,
  getPlatformLabel,
  getStatusBadgeClass,
  getStatusDotClass,
  getStatusLabel,
} from '@/components/posts/postHelpers';

const PAGE_LIMIT = 50;

interface WeekGroup {
  key: string;
  weekNumber: number | null;
  title: string;
  items: PostListItem[];
}

function getDateBadgeParts(dateStr?: string): { dayNum: string; weekday: string } {
  if (!dateStr) return { dayNum: '--', weekday: 'TBD' };
  try {
    const d = parseISO(dateStr);
    return {
      dayNum: format(d, 'dd'),
      weekday: format(d, 'EEE').toUpperCase(),
    };
  } catch {
    return { dayNum: '--', weekday: 'TBD' };
  }
}

function formatLiveBadgeDate(dateStr?: string): string | null {
  if (!dateStr) return null;
  try {
    const parsed = parseISO(dateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    return format(parsed, 'MMM dd');
  } catch {
    return null;
  }
}

function groupPostsByWeek(posts: PostListItem[]): WeekGroup[] {
  const scheduled: PostListItem[] = [];
  const unscheduled: PostListItem[] = [];

  for (const post of posts) {
    if (post.scheduledDate) {
      scheduled.push(post);
    } else {
      unscheduled.push(post);
    }
  }

  scheduled.sort((a, b) => {
    const ta = new Date(a.scheduledDate as string).getTime();
    const tb = new Date(b.scheduledDate as string).getTime();
    return ta - tb;
  });

  const weekMap = new Map<
    string,
    { monthLabel: string; weekNumber: number; startDay: number; endDay: number; monthShort: string; items: PostListItem[] }
  >();

  for (const post of scheduled) {
    try {
      const d = parseISO(post.scheduledDate as string);
      const year = d.getFullYear();
      const monthIdx = d.getMonth();
      const day = d.getDate();
      const weekNum = Math.ceil(day / 7); // 1..5 per month, resets to 1 every new month
      const lastDayOfMonth = new Date(year, monthIdx + 1, 0).getDate();
      const startDay = (weekNum - 1) * 7 + 1;
      const endDay = Math.min(weekNum * 7, lastDayOfMonth);

      const monthKey = format(d, 'yyyy-MM');
      const key = `${monthKey}-w${weekNum}`;
      const existing = weekMap.get(key);
      if (existing) {
        existing.items.push(post);
      } else {
        weekMap.set(key, {
          monthLabel: format(d, 'MMMM yyyy'),
          monthShort: format(d, 'MMMM'),
          weekNumber: weekNum,
          startDay,
          endDay,
          items: [post],
        });
      }
    } catch {
      unscheduled.push(post);
    }
  }

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const groups: WeekGroup[] = Array.from(weekMap.entries()).map(([key, val]) => ({
    key,
    weekNumber: val.weekNumber,
    title: `${val.monthLabel} (${val.monthShort} ${pad2(val.startDay)} – ${pad2(val.endDay)})`,
    items: val.items,
  }));

  if (unscheduled.length > 0) {
    groups.push({
      key: 'unscheduled',
      weekNumber: null,
      title: 'Unscheduled / Backlog',
      items: unscheduled,
    });
  }

  return groups;
}

type PopulatedAssignee =
  | string
  | (Pick<User, '_id' | 'name' | 'email'> & { profession?: string });

type PostListItem = Omit<Post, 'assignedTo' | 'clientId'> & {
  clientId?: PopulatedClientRef;
  assignedTo?: PopulatedAssignee;
};

function getAssigneeInfo(assignedTo?: PopulatedAssignee): {
  name: string;
  profession?: string;
} | null {
  if (!assignedTo) return null;
  if (typeof assignedTo === 'string') return { name: 'Assigned' };
  return {
    name: assignedTo.name || assignedTo.email || 'Team Member',
    profession: assignedTo.profession,
  };
}

export default function PostsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [dateRangeFilter, setDateRangeFilter] = useState<{
    startDate?: string;
    endDate?: string;
    dateField?: string;
    period?: string;
  }>({});
  const [page, setPage] = useState(1);

  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<PostListItem | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'active' | 'trash'>('active');
  const [displayTab, setDisplayTab] = useState<'plans' | 'calendar'>('plans');
  const [importOpen, setImportOpen] = useState(false);
  const [groupMode, setGroupMode] = useState<'client' | 'week'>('client');
  const [expandedClients, setExpandedClients] = useState<Record<string, boolean>>({});
  const [monthFilter, setMonthFilter] = useState<string>('current_upcoming');
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [customMonth, setCustomMonth] = useState<number>(() => new Date().getMonth());
  const [customYear, setCustomYear] = useState<number>(() => new Date().getFullYear());
  const [reassignTargetId, setReassignTargetId] = useState<string>('');
  const { getValidUrl, markFailed } = useFailedMediaUrls();
  const currentUser = useAuthStore((state) => state.user);
  const isManagerUser = isManager(currentUser?.role);
  const [showClientBadge] = useManagerClientBadge(isManagerUser);
  const isAdmin = canImportHtml(currentUser?.role);
  const canDelete = canDeletePlans(currentUser?.role);
  const canPermDelete = canPermanentDelete(currentUser?.role);
  const canAssign = canAssignTasks(currentUser?.role);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get('status');
    if (statusParam) {
      const parts = statusParam.split(',').map((s) => s.trim()).filter(Boolean);
      const valid = parts.length > 0 && parts.every((p) => POST_STATUSES.some((s) => s.value === p));
      if (valid) {
        setStatusFilter(statusParam);
      }
    }

    const viewParam = params.get('view');
    if (viewParam === 'trash' && canDelete) {
      setViewMode('trash');
    }

    const startDate = params.get('startDate') || undefined;
    const endDate = params.get('endDate') || undefined;
    const dateField = params.get('dateField') || undefined;
    const period = params.get('period') || undefined;
    if (startDate || endDate) {
      setDateRangeFilter({ startDate, endDate, dateField, period });
      if (startDate && endDate && startDate === endDate) {
        setDateFilter(startDate);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const clientsQuery = useQuery<ApiResponse<Client[]>>({
    queryKey: ['clients', 'filter-options'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
    staleTime: 60000,
  });

  const clients = clientsQuery.data?.data ?? [];

  const teamQuery = useQuery<ApiResponse<User[]>>({
    queryKey: ['team', 'bulk-reassign-options'],
    queryFn: () => teamApi.getTeam(),
    enabled: canAssign,
    staleTime: 60000,
  });
  const teamMembers = teamQuery.data?.data ?? [];

  const hasExplicitDateOrSearch =
    Boolean(dateFilter) ||
    Boolean(dateRangeFilter.startDate) ||
    Boolean(dateRangeFilter.endDate) ||
    Boolean(debouncedSearch) ||
    statusFilter !== 'all' ||
    viewMode === 'trash';

  let effectiveStartDate = !dateFilter ? dateRangeFilter.startDate : undefined;
  let effectiveEndDate = !dateFilter ? dateRangeFilter.endDate : undefined;
  if (!hasExplicitDateOrSearch && monthFilter !== 'all') {
    if (monthFilter === 'current_upcoming') {
      effectiveStartDate = format(startOfMonth(new Date()), 'yyyy-MM-dd');
    } else if (/^\d{4}-\d{2}$/.test(monthFilter)) {
      effectiveStartDate = `${monthFilter}-01`;
      effectiveEndDate = format(endOfMonth(parseISO(`${monthFilter}-01`)), 'yyyy-MM-dd');
    }
  }

  const postsQuery = useQuery<ApiResponse<PostListItem[]>>({
    queryKey: [
      'posts',
      {
        page,
        search: debouncedSearch,
        clientId: clientFilter,
        platform: platformFilter,
        status: statusFilter,
        date: dateFilter,
        startDate: effectiveStartDate,
        endDate: effectiveEndDate,
        dateField: dateRangeFilter.dateField,
        monthFilter,
        viewMode,
      },
    ],
    queryFn: () =>
      postsApi.getPosts({
        page,
        limit: PAGE_LIMIT,
        sort: 'scheduledDate',
        search: debouncedSearch || undefined,
        clientId: clientFilter !== 'all' ? clientFilter : undefined,
        platform: platformFilter !== 'all' ? platformFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        date: dateFilter || undefined,
        startDate: effectiveStartDate,
        endDate: effectiveEndDate,
        dateField: dateRangeFilter.dateField,
        onlyDeleted: viewMode === 'trash' ? true : undefined,
      }),
    placeholderData: keepPreviousData,
    staleTime: 15000,
  });

  const invalidateAllPlanQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['posts'] });
    queryClient.invalidateQueries({ queryKey: ['calendar'] });
    queryClient.invalidateQueries({ queryKey: ['work'] });
    queryClient.invalidateQueries({ queryKey: ['reports'] });
  };

  const restoreMutation = useMutation({
    mutationFn: (ids: string[]) => postsApi.restorePosts(ids),
    onSuccess: (res, ids) => {
      const count = res?.data?.restoredCount ?? ids.length;
      toast.success(`${count} content plan(s) restored`);
      setSelectedIds([]);
      invalidateAllPlanQueries();
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to restore content plan(s)'));
    },
  });

  const showUndoToast = (deletedIds: string[], label: string) => {
    toast(
      (t) => (
        <div className="flex items-center gap-3 text-sm">
          <span>{label}</span>
          <button
            type="button"
            onClick={() => {
              toast.dismiss(t.id);
              restoreMutation.mutate(deletedIds);
            }}
            className="rounded-md bg-[#ddf78c] px-2.5 py-1 text-xs font-semibold font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
          >
            Undo
          </button>
        </div>
      ),
      { duration: 8000 }
    );
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      viewMode === 'trash'
        ? postsApi.permanentDeletePosts([id])
        : postsApi.deletePost(id),
    onSuccess: (_res, id) => {
      setDeleteTarget(null);
      invalidateAllPlanQueries();
      if (viewMode === 'trash') {
        toast.success('Content plan permanently deleted');
      } else {
        showUndoToast([id], 'Moved to Trash');
      }
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to delete content plan'));
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) =>
      viewMode === 'trash'
        ? postsApi.permanentDeletePosts(ids)
        : postsApi.bulkDeletePosts(ids),
    onSuccess: (res, ids) => {
      const count = res?.data?.deletedCount ?? ids.length;
      setSelectedIds([]);
      setBulkDeleteOpen(false);
      invalidateAllPlanQueries();
      if (viewMode === 'trash') {
        toast.success(`${count} content plan(s) permanently deleted`);
      } else {
        showUndoToast(ids, `${count} plan(s) moved to Trash`);
      }
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to delete selected plans'));
    },
  });

  const statusUpdateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      postsApi.updatePostStatus(id, status),
    onSuccess: () => {
      toast.success('Status updated');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to update status'));
    },
  });

  const bulkReassignMutation = useMutation({
    mutationFn: ({ ids, toUserId }: { ids: string[]; toUserId: string }) =>
      postsApi.bulkReassignPosts({ ids, toUserId }),
    onSuccess: (res) => {
      const count = res?.data?.reassignedCount ?? selectedIds.length;
      toast.success(`${count} task(s) reassigned`);
      setSelectedIds([]);
      setReassignTargetId('');
      invalidateAllPlanQueries();
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to reassign tasks'));
    },
  });

  const posts = useMemo(() => postsQuery.data?.data ?? [], [postsQuery.data?.data]);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const p of posts) {
      if (p.scheduledDate) {
        try {
          months.add(format(parseISO(p.scheduledDate), 'yyyy-MM'));
        } catch {
          // ignore invalid dates
        }
      }
    }
    return Array.from(months).sort();
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const hasExplicitDateOrSearch =
      Boolean(dateFilter) ||
      Boolean(dateRangeFilter.startDate) ||
      Boolean(dateRangeFilter.endDate) ||
      Boolean(debouncedSearch) ||
      statusFilter !== 'all' ||
      viewMode === 'trash';

    if (hasExplicitDateOrSearch || monthFilter === 'all') {
      return posts;
    }

    const currentMonthKey = format(new Date(), 'yyyy-MM');
    return posts.filter((p) => {
      if (!p.scheduledDate) return true;
      try {
        const key = format(parseISO(p.scheduledDate), 'yyyy-MM');
        if (monthFilter === 'current_upcoming') {
          return key >= currentMonthKey;
        }
        return key === monthFilter;
      } catch {
        return true;
      }
    });
  }, [posts, monthFilter, dateFilter, dateRangeFilter, debouncedSearch, statusFilter, viewMode]);

  const weekGroups = useMemo(() => groupPostsByWeek(filteredPosts), [filteredPosts]);

  const clientGroups = useMemo(() => {
    const map = new Map<string, { clientId: string; clientName: string; items: PostListItem[] }>();
    for (const p of filteredPosts) {
      const cId =
        typeof p.clientId === 'object' && p.clientId !== null
          ? p.clientId._id
          : String(p.clientId || 'general');
      const cName = p.clientId
        ? getClientDisplayName(p.clientId, clients)
        : 'Internal / General';
      const existing = map.get(cId);
      if (existing) {
        existing.items.push(p);
      } else {
        map.set(cId, { clientId: cId, clientName: cName, items: [p] });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.clientName.localeCompare(b.clientName));
  }, [filteredPosts, clients]);
  const pagination = postsQuery.data?.pagination ?? {
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
  };
  const totalPages = Math.max(1, Math.ceil((pagination.total || 0) / PAGE_LIMIT));

  const selectedClientLabel = useMemo(() => {
    if (clientFilter === 'all') return 'All Clients';
    const match = clients.find((c) => c._id === clientFilter);
    return match ? match.companyName || match.name : 'Selected Client';
  }, [clientFilter, clients]);

  const selectedStatusLabel = useMemo(() => {
    if (statusFilter === 'all') return 'All Statuses';
    if (statusFilter.includes(',')) return 'Pending (All)';
    return getStatusLabel(statusFilter);
  }, [statusFilter]);

  const selectedPlatformLabel = useMemo(() => {
    if (platformFilter === 'all') return 'All Platforms';
    return getPlatformLabel(platformFilter);
  }, [platformFilter]);

  const hasFilters =
    Boolean(debouncedSearch) ||
    clientFilter !== 'all' ||
    platformFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(dateFilter) ||
    Boolean(dateRangeFilter.startDate) ||
    Boolean(dateRangeFilter.endDate);

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setClientFilter('all');
    setPlatformFilter('all');
    setStatusFilter('all');
    setDateFilter('');
    setDateRangeFilter({});
    setMonthFilter('current_upcoming');
    setCustomRangeOpen(false);
    setPage(1);
    router.replace('/posts');
  };

  const applyTodayFilter = () => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({
      startDate: todayStr,
      endDate: todayStr,
      dateField: 'scheduled',
      period: 'today',
    });
    setCustomRangeOpen(false);
    setPage(1);
  };

  const applyWeekFilter = () => {
    const now = new Date();
    setDateFilter('');
    setMonthFilter('all');
    setDateRangeFilter({
      startDate: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      endDate: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      dateField: 'scheduled',
      period: 'week',
    });
    setCustomRangeOpen(false);
    setPage(1);
  };

  const applyThisMonthFilter = () => {
    const now = new Date();
    setDateFilter('');
    setMonthFilter(format(now, 'yyyy-MM'));
    setDateRangeFilter({
      startDate: format(startOfMonth(now), 'yyyy-MM-dd'),
      endDate: format(endOfMonth(now), 'yyyy-MM-dd'),
      dateField: 'scheduled',
      period: 'month',
    });
    setCustomRangeOpen(false);
    setPage(1);
  };

  const applyCustomMonthYear = (year: number, monthIndex: number) => {
    const target = new Date(year, monthIndex, 1);
    setDateFilter('');
    setMonthFilter(format(target, 'yyyy-MM'));
    setDateRangeFilter({
      startDate: format(startOfMonth(target), 'yyyy-MM-dd'),
      endDate: format(endOfMonth(target), 'yyyy-MM-dd'),
      dateField: 'scheduled',
      period: 'custom',
    });
    setPage(1);
  };

  const applyMonthPreset = (preset: 'current_upcoming' | 'all') => {
    setDateFilter('');
    setDateRangeFilter({});
    setMonthFilter(preset);
    setCustomRangeOpen(false);
    setPage(1);
  };

  const toggleExpand = (id: string) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allVisibleSelected =
    posts.length > 0 && posts.every((p: PostListItem) => selectedIds.includes(p._id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(posts.map((p: PostListItem) => p._id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#244530]">
            Schedule View
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            Content Plans (Master Chronology)
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Day-by-day weekly rollout. Click any card to view brief, notes, and actions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActiveTimerBanner />
          <div className="inline-flex rounded-lg border border-[#e1e6dc] bg-[#edf2e8] p-0.5">
            <button
              type="button"
              onClick={() => setDisplayTab('plans')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition',
                displayTab === 'plans'
                  ? 'bg-[#fefffb] text-[#1d2d22] shadow-2xs'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              )}
            >
              <List className="h-3.5 w-3.5" />
              Plans
            </button>
            <button
              type="button"
              onClick={() => setDisplayTab('calendar')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition',
                displayTab === 'calendar'
                  ? 'bg-[#fefffb] text-[#1d2d22] shadow-2xs'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              )}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>

          {displayTab === 'plans' && canDelete && viewMode === 'trash' && (
            <Button
              type="button"
              variant="default"
              onClick={() => {
                setViewMode('active');
                setSelectedIds([]);
                setPage(1);
              }}
              className="h-9 gap-2 bg-rose-600 text-white hover:bg-rose-700"
            >
              <Trash2 className="h-4 w-4" />
              Exit Trash
            </Button>
          )}

          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(true)}
              className="h-9 gap-2 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
            >
              <FileCode2 className="h-4 w-4 text-[#244530]" />
              Import HTML
            </Button>
          )}
        </div>
      </div>

      {isAdmin && (
        <ImportHtmlDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          defaultClientId={clientFilter !== 'all' ? clientFilter : ''}
        />
      )}

      {displayTab === 'calendar' ? (
        <Suspense fallback={<Skeleton className="h-[600px] w-full rounded-xl" />}>
          <ContentCalendar />
        </Suspense>
      ) : (
        <>
          {/* Filter Bar */}
      <Card className="gap-0 border-[#e1e6dc] py-0">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {/* Search by title */}
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by title..."
                className="w-full pl-9"
              />
            </div>

            {/* Client filter */}
            <div>
              <ClientFilterSelect
                clients={clients}
                value={clientFilter}
                onValueChange={(val) => {
                  setClientFilter(val);
                  setPage(1);
                }}
                className="sm:w-full"
              />
            </div>

            {/* Status filter */}
            <div>
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val ?? 'all');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{selectedStatusLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {POST_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Platform filter */}
            <div>
              <Select
                value={platformFilter}
                onValueChange={(val) => {
                  setPlatformFilter(val ?? 'all');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{selectedPlatformLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Platforms</SelectItem>
                  {PLATFORMS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Date / Timeframe filter + Clear */}
            <div className="flex items-center gap-2">
              <PostsDateFilter
                open={customRangeOpen}
                onOpenChange={setCustomRangeOpen}
                dateFilter={dateFilter}
                monthFilter={monthFilter}
                dateRangeFilter={dateRangeFilter}
                customMonth={customMonth}
                customYear={customYear}
                onSelectToday={applyTodayFilter}
                onSelectWeek={applyWeekFilter}
                onSelectThisMonth={applyThisMonthFilter}
                onSelectPreset={applyMonthPreset}
                onSelectSingleDate={(val) => {
                  setDateFilter(val);
                  setDateRangeFilter(
                    val ? { dateField: 'scheduled', period: 'custom' } : {}
                  );
                  setPage(1);
                }}
                onSelectCustomMonthYear={(y, m) => {
                  setCustomYear(y);
                  setCustomMonth(m);
                  applyCustomMonthYear(y, m);
                }}
                onSelectCustomRange={(startDate, endDate) => {
                  setDateFilter('');
                  setMonthFilter('all');
                  setDateRangeFilter({
                    startDate,
                    endDate,
                    dateField: 'scheduled',
                    period: 'custom',
                  });
                  setPage(1);
                }}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={clearFilters}
                  title="Clear filters"
                  aria-label="Clear filters"
                  className="shrink-0 text-[#546359] hover:text-[#1d2d22]"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
          {(dateRangeFilter.startDate || dateRangeFilter.endDate || statusFilter.includes(',')) && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d5ded1] bg-[#e7f0e3] px-3 py-2 text-xs text-[#244530]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">Active Overview Filter:</span>
                {dateRangeFilter.period && (
                  <Badge variant="secondary" className="bg-[#fefffb] text-[#244530] capitalize">
                    {dateRangeFilter.period === 'today'
                      ? `Today (${dateRangeFilter.startDate})`
                      : dateRangeFilter.period === 'week'
                      ? `This Week (${dateRangeFilter.startDate} – ${dateRangeFilter.endDate})`
                      : dateRangeFilter.period === 'month'
                      ? `This Month (${dateRangeFilter.startDate} – ${dateRangeFilter.endDate})`
                      : `${dateRangeFilter.startDate} – ${dateRangeFilter.endDate}`}
                  </Badge>
                )}
                {statusFilter.includes(',') && (
                  <Badge variant="secondary" className="bg-[#fefffb] text-amber-700">
                    Pending (Idea, Planned, Draft, Approval, Revision)
                  </Badge>
                )}
              </div>
              <button
                type="button"
                onClick={clearFilters}
                className="font-medium text-[#244530] underline hover:text-[#244530]"
              >
                Show All Plans
              </button>
            </div>
          )}

          {canAssign && clientFilter === 'all' && clientGroups.length > 1 && (
            <div className="mt-3 flex items-center justify-end border-t border-[#e1e6dc] pt-3">
              <div className="inline-flex items-center rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setGroupMode('client')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition',
                    groupMode === 'client'
                      ? 'bg-[#fefffb] font-semibold text-[#1d2d22] shadow-2xs'
                      : 'text-[#546359] hover:text-[#1d2d22]'
                  )}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  By Client
                </button>
                <button
                  type="button"
                  onClick={() => setGroupMode('week')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition',
                    groupMode === 'week'
                      ? 'bg-[#fefffb] font-semibold text-[#1d2d22] shadow-2xs'
                      : 'text-[#546359] hover:text-[#1d2d22]'
                  )}
                >
                  <Layers className="h-3.5 w-3.5" />
                  By Week
                </button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Content Plans Card List */}
      {postsQuery.isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <Card className="border-[#e1e6dc] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div
              className={cn(
                'flex h-12 w-12 items-center justify-center rounded-full',
                viewMode === 'trash'
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-[#e7f0e3] text-[#244530]'
              )}
            >
              {viewMode === 'trash' ? (
                <Trash2 className="h-6 w-6" />
              ) : (
                <FileText className="h-6 w-6" />
              )}
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#1d2d22]">
              {viewMode === 'trash'
                ? 'Trash is empty'
                : hasFilters
                ? 'No matching content plans'
                : 'No content plans yet'}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-[#546359]">
              {viewMode === 'trash'
                ? 'Deleted content plans will appear here so you can restore or permanently delete them.'
                : hasFilters
                ? 'Try adjusting your search or filter criteria.'
                : 'Create your first social media content plan to start organizing your schedule.'}
            </p>
            {viewMode === 'trash' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewMode('active');
                  setSelectedIds([]);
                  setPage(1);
                }}
                className="mt-4"
              >
                Back to Active Plans
              </Button>
            ) : hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters} className="mt-4">
                Clear Filters
              </Button>
            ) : (
              <Link
                href="/posts/new"
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-[9px] bg-[#ddf78c] px-4 text-sm font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
              >
                <Plus className="h-4 w-4" />
                Create Content Plan
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Bulk Selection Bar */}
          {(canDelete || canAssign) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700">
                <Checkbox
                  checked={allVisibleSelected}
                  onCheckedChange={toggleSelectAllVisible}
                />
                <span>
                  Select All ({posts.length})
                </span>
              </label>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#546359]">
                  {selectedIds.length} selected
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedIds([])}
                  className="h-8 text-xs text-[#546359]"
                >
                  Clear
                </Button>
                {viewMode === 'active' && canAssign && teamMembers.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Reassign selected tasks to team member"
                      value={reassignTargetId}
                      onChange={(e) => setReassignTargetId(e.target.value)}
                      className="h-8 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2 text-xs text-slate-700 outline-none focus:border-[#244530]"
                    >
                      <option value="">Reassign to...</option>
                      {teamMembers
                        .filter((m) => m.status !== 'inactive')
                        .map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name} {m.profession ? `(${m.profession})` : ''}
                          </option>
                        ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!reassignTargetId || bulkReassignMutation.isPending}
                      onClick={() =>
                        bulkReassignMutation.mutate({
                          ids: selectedIds,
                          toUserId: reassignTargetId,
                        })
                      }
                      className="h-8 gap-1 border-[#d5ded1] text-xs text-[#244530] hover:bg-[#e7f0e3]"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Reassign
                    </Button>
                  </div>
                )}
                {viewMode === 'trash' && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={restoreMutation.isPending}
                    onClick={() => restoreMutation.mutate(selectedIds)}
                    className="h-8 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore Selected ({selectedIds.length})
                  </Button>
                )}
                {(viewMode === 'active' ? canDelete : canPermDelete) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setBulkDeleteOpen(true)}
                    className="h-8 gap-1.5 bg-rose-600 text-xs text-white hover:bg-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {viewMode === 'trash'
                      ? `Delete Permanently (${selectedIds.length})`
                      : `Delete Selected (${selectedIds.length})`}
                  </Button>
                )}
              </div>
            )}
            </div>
          )}

          {(() => {
            const isOverdueCheck = (p: PostListItem) => {
              const due = p.deadline || p.scheduledDate;
              if (!due) return false;
              if (
                p.status === 'published' ||
                p.status === 'approved' ||
                p.status === 'cancelled' ||
                p.workStatus === 'approved' ||
                p.workStatus === 'submitted' ||
                p.executionStatus === 'completed'
              ) {
                return false;
              }
              return new Date(due).getTime() < new Date().setHours(0, 0, 0, 0);
            };

            const renderWeekGroups = (groups: WeekGroup[]) =>
              groups.map((group) => (
            <div key={group.key} className="space-y-3">
              {/* Week Divider Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e1e6dc] border-l-4 border-l-blue-600 bg-gradient-to-r from-blue-50/80 via-white to-slate-50/70 px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="space-y-1">
                  {group.weekNumber !== null ? (
                    <span className="inline-block rounded-full bg-[#244530] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                      Week {group.weekNumber}
                    </span>
                  ) : (
                    <span className="inline-block rounded-full border border-[#e1e6dc] bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                      Backlog
                    </span>
                  )}
                  <h2 className="text-base font-semibold tracking-tight text-[#1d2d22]">
                    {group.title}
                  </h2>
                </div>
                <span className="rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-medium text-[#244530]">
                  {group.items.length}{' '}
                  {group.items.length === 1 ? 'Release' : 'Releases'}
                </span>
              </div>

              {/* Chronological Accordion Cards */}
              <div className="space-y-2.5">
                {group.items.map((post) => {
                  const isExpanded = Boolean(expandedCards[post._id]);
                  const clientName = post.clientId
                    ? getClientDisplayName(post.clientId, clients)
                    : 'Internal / General';
                  const clientLogoUrl = getValidUrl(getClientLogo(post.clientId, clients));
                  const assignee = getAssigneeInfo(post.assignedTo);
                  const { dayNum, weekday } = getDateBadgeParts(post.scheduledDate);
                  const hasDate = Boolean(post.scheduledDate);

                  return (
                    <Card
                      key={post._id}
                      className={cn(
                        'overflow-hidden rounded-xl border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md',
                        isExpanded && 'ring-1 ring-blue-500/25 border-[#d5ded1] shadow-md'
                      )}
                    >
                      <CardContent className="p-0">
                        {/* Accordion Header Row */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => toggleExpand(post._id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleExpand(post._id);
                            }
                          }}
                          className="flex cursor-pointer items-center justify-between gap-3.5 px-4 py-3.5 sm:px-5"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3.5">
                            {(canDelete || canAssign) && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => e.stopPropagation()}
                                className="flex shrink-0 items-center"
                              >
                                <Checkbox
                                  checked={selectedIds.includes(post._id)}
                                  onCheckedChange={() => toggleSelectOne(post._id)}
                                  aria-label={`Select ${post.title}`}
                                />
                              </div>
                            )}
                            {/* Left Date Square */}
                            <div
                              className={cn(
                                'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-xl border',
                                hasDate
                                  ? 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]'
                                  : 'border-[#e1e6dc] bg-slate-100 text-[#546359]'
                              )}
                            >
                              <span className="text-[15px] font-bold leading-none">
                                {dayNum}
                              </span>
                              <span
                                className={cn(
                                  'mt-0.5 text-[9px] font-bold uppercase tracking-wider',
                                  hasDate ? 'text-[#244530]' : 'text-slate-400'
                                )}
                              >
                                {weekday}
                              </span>
                            </div>

                            {clientLogoUrl && (
                              <UploadedClientLogo
                                src={clientLogoUrl}
                                name={clientName}
                                sizeClassName="h-[46px] w-[46px] rounded-full"
                                onError={() => markFailed(clientLogoUrl)}
                              />
                            )}

                            {/* Center Title & Metadata Pills */}
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <h3 className="truncate text-sm font-bold text-[#1d2d22] sm:text-base">
                                {post.title}
                              </h3>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {(!clientLogoUrl || showClientBadge) && (
                                  <Badge
                                    variant="outline"
                                    className="rounded-full border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                                  >
                                    {clientName}
                                  </Badge>
                                )}
                                {isOverdueCheck(post) && (
                                  <Badge
                                    variant="outline"
                                    className="rounded-full border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                                  >
                                    Overdue
                                  </Badge>
                                )}
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    'gap-1 rounded-full px-2 py-0 text-[11px] font-medium',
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

                                {post.workStatus === 'approved' &&
                                  post.status !== 'approved' && (
                                    <Badge
                                      variant="outline"
                                      className="gap-1 rounded-full border-emerald-200 bg-emerald-50 px-2 py-0 text-[11px] font-semibold text-emerald-700"
                                    >
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      Approved
                                    </Badge>
                                  )}

                                {(post.contentFormat || post.postType) && (
                                  <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                                    {post.contentFormat || post.postType}
                                  </span>
                                )}

                                {(() => {
                                  if (post.status === 'published') {
                                    const pubDate = formatLiveBadgeDate(
                                      post.publishedAt || post.goLiveDate || post.scheduledDate
                                    );
                                    return pubDate ? (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                                        Published · {pubDate}
                                      </span>
                                    ) : null;
                                  }

                                  const liveDate = formatLiveBadgeDate(
                                    post.goLiveDate || post.scheduledDate
                                  );
                                  return liveDate ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-[11px] font-medium text-[#244530]">
                                      Live · {liveDate}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center rounded-full border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-medium text-[#546359]">
                                      Live date not set
                                    </span>
                                  );
                                })()}

                                {post.scheduledEndDate && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#e7f0e3] px-2 py-0.5 text-[11px] font-medium text-[#244530]">
                                    <CalendarClock className="h-3 w-3" />
                                    {formatScheduledDateTime(post.scheduledDate)} →{' '}
                                    {formatScheduledDateTime(post.scheduledEndDate)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right Blue + / × Toggle */}
                          <span
                            className={cn(
                              'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#244530] transition-transform duration-200 hover:bg-[#e7f0e3]',
                              isExpanded && 'rotate-45 text-[#546359]'
                            )}
                          >
                            <Plus className="h-5 w-5" />
                          </span>
                        </div>

                        {/* Expanded Full Details Panel (Smooth Accordion) */}
                        <div
                          className={cn(
                            'grid transition-all duration-300 ease-out',
                            isExpanded
                              ? 'grid-rows-[1fr] opacity-100'
                              : 'grid-rows-[0fr] opacity-0'
                          )}
                        >
                          <div className="overflow-hidden">
                            <div className="border-t border-[#e1e6dc] bg-[#f7f9f3] px-4 py-4 sm:px-5">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                              <div className="space-y-3 md:col-span-8">
                                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3 text-xs sm:grid-cols-3">
                                  <div>
                                    <span className="text-[11px] font-medium text-slate-400">
                                      Go-Live Date &amp; Day
                                    </span>
                                    <p className="mt-0.5 font-semibold text-slate-800">
                                      {post.goLiveDate
                                        ? `${formatScheduledDateTime(post.goLiveDate)} (${format(parseISO(post.goLiveDate), 'EEEE')})`
                                        : post.scheduledDate
                                          ? `${formatScheduledDateTime(post.scheduledDate)} (${format(parseISO(post.scheduledDate), 'EEEE')})`
                                          : 'Not set'}
                                    </p>
                                  </div>
                                  <div>
                                    <span className="text-[11px] font-medium text-slate-400">
                                      Content Goal
                                    </span>
                                    <p className="mt-0.5 font-semibold text-slate-800">
                                      {post.contentPillar || '—'}
                                    </p>
                                  </div>
                                  <div>
                                    <span className="text-[11px] font-medium text-slate-400">
                                      Type / Format
                                    </span>
                                    <p className="mt-0.5 font-semibold text-slate-800">
                                      {post.contentFormat || post.postType || '—'}
                                    </p>
                                  </div>
                                  <div>
                                    <span className="text-[11px] font-medium text-slate-400">
                                      Stage
                                    </span>
                                    <p className="mt-0.5 font-semibold text-slate-800">
                                      {post.stage || '—'}
                                    </p>
                                  </div>
                                </div>

                                {post.contentCopy?.trim() && (
                                  <div className="rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                      Content Copy (Caption &amp; Hashtags)
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                                      {post.contentCopy}
                                    </p>
                                  </div>
                                )}

                                {post.description?.trim() && (
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                      Brief / Description
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                                      {post.description}
                                    </p>
                                  </div>
                                )}

                                {(post.notes?.trim() || post.liveUrl?.trim()) && (
                                  <div className="rounded-lg border border-amber-200/70 bg-amber-50/70 p-3 space-y-1.5">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                                      Remarks / Live URL / Notes
                                    </p>
                                    {post.liveUrl?.trim() && /^https?:\/\//i.test(post.liveUrl.trim()) && (
                                      <a
                                        href={post.liveUrl.trim()}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-xs font-medium text-[#244530] hover:underline break-all"
                                      >
                                        {post.liveUrl}
                                        <ExternalLink className="h-3 w-3 shrink-0" />
                                      </a>
                                    )}
                                    {post.notes?.trim() && (
                                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                                        {post.notes}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-3.5 md:col-span-4">
                                <div className="space-y-2.5 text-xs">
                                  <div>
                                    <span className="text-slate-400">Client:</span>{' '}
                                    <span className="font-semibold text-slate-800">
                                      {clientName}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400">
                                      Assigned To:
                                    </span>{' '}
                                    <span className="font-semibold text-slate-800">
                                      {assignee
                                        ? `${assignee.name}${assignee.profession ? ` (${assignee.profession})` : ''}`
                                        : 'Unassigned'}
                                    </span>
                                  </div>
                                  {(() => {
                                    const assigner =
                                      post.assignedBy && typeof post.assignedBy === 'object'
                                        ? post.assignedBy
                                        : post.createdBy && typeof post.createdBy === 'object'
                                          ? post.createdBy
                                          : null;
                                    return (
                                      <div>
                                        <span className="text-slate-400">
                                          Assigned By:
                                        </span>{' '}
                                        <span className="font-semibold text-slate-800">
                                          {assigner?.name || '—'}
                                        </span>
                                      </div>
                                    );
                                  })()}
                                  {(post.platforms ?? []).length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-slate-400">Platforms:</span>
                                      {(post.platforms ?? []).map((platform) => (
                                        <Badge
                                          key={platform}
                                          variant="outline"
                                          className={cn(
                                            'rounded-full px-2 py-0 text-[11px] font-medium',
                                            PLATFORM_PILL_STYLES[platform as Platform] ??
                                              'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700'
                                          )}
                                        >
                                          {getPlatformLabel(platform)}
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                  {canAssign && (
                                    <div className="space-y-1 pt-1">
                                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                        Update Status
                                      </span>
                                      <Select
                                        value={post.status}
                                        disabled={statusUpdateMutation.isPending}
                                        onValueChange={(nextStatus) => {
                                          if (nextStatus && nextStatus !== post.status) {
                                            statusUpdateMutation.mutate({
                                              id: post._id,
                                              status: nextStatus,
                                            });
                                          }
                                        }}
                                      >
                                        <SelectTrigger className="h-8 w-full text-xs">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {POST_STATUSES.map((s) => (
                                            <SelectItem key={s.value} value={s.value}>
                                              {s.label}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  )}

                                  {viewMode !== 'trash' && (
                                    <PostTimerControl post={post} className="mt-2" />
                                  )}
                                </div>

                                <div className="flex items-center justify-end gap-2 border-t border-[#e1e6dc] pt-2.5">
                                  {viewMode === 'trash' && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={restoreMutation.isPending}
                                      onClick={() => restoreMutation.mutate([post._id])}
                                      className="h-8 gap-1 border-emerald-200 text-xs text-emerald-700 hover:bg-emerald-50"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      Restore
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setDeleteTarget(post)}
                                    className="h-8 gap-1 border-rose-200 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    {viewMode === 'trash' ? 'Delete Permanently' : 'Delete'}
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => router.push(`/posts/${post._id}`)}
                                    className="h-8 gap-1 bg-[#ddf78c] text-xs font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                                  >
                                    Open &amp; Edit
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </div>
                            </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ));

            const showClientFolders =
              groupMode === 'client' &&
              canAssign &&
              clientFilter === 'all' &&
              clientGroups.length > 1;

            if (!showClientFolders) {
              return renderWeekGroups(weekGroups);
            }

            return (
              <div className="space-y-4">
                {clientGroups.map((cg) => {
                  const isOpen = expandedClients[cg.clientId] ?? false;
                  const overdueCount = cg.items.filter(isOverdueCheck).length;
                  return (
                    <div
                      key={cg.clientId}
                      className="overflow-hidden rounded-xl border border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-out hover:border-[#d5ded1] hover:shadow-md"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedClients((prev) => ({
                            ...prev,
                            [cg.clientId]: !isOpen,
                          }))
                        }
                        className="flex w-full items-center justify-between gap-3 bg-[#f7f9f3] px-5 py-3.5 text-left transition hover:bg-slate-100/70"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-[#546359]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#546359]" />
                          )}
                          <Building2 className="h-4 w-4 shrink-0 text-[#244530]" />
                          <span className="truncate text-sm font-semibold text-[#1d2d22]">
                            {cg.clientName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {overdueCount > 0 && (
                            <Badge
                              variant="outline"
                              className="rounded-full border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                            >
                              {overdueCount} overdue
                            </Badge>
                          )}
                          <Badge
                            variant="outline"
                            className="rounded-full border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-medium text-[#244530]"
                          >
                            {cg.items.length} {cg.items.length === 1 ? 'plan' : 'plans'}
                          </Badge>
                        </div>
                      </button>
                      {isOpen && (
                        <div className="space-y-4 border-t border-[#e1e6dc] p-4">
                          {renderWeekGroups(groupPostsByWeek(cg.items))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* Pagination */}
          <div className="flex items-center justify-between rounded-xl border border-[#e1e6dc] bg-[#fefffb] px-4 py-3 text-xs text-[#546359]">
            <span>
              Showing page <strong className="text-slate-700">{page}</strong> of{' '}
              <strong className="text-slate-700">{totalPages}</strong> (
              {pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 gap-1 px-2.5"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 gap-1 px-2.5"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Content Plan</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &ldquo;{deleteTarget?.title}&rdquo;? This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
              disabled={deleteMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              {deleteMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation Dialog */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {viewMode === 'trash'
                ? 'Permanently Delete Content Plans'
                : 'Move Selected Content Plans to Trash'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {viewMode === 'trash' ? (
                <>
                  Are you sure you want to <strong>permanently delete {selectedIds.length}</strong> content plan(s)? This cannot be undone.
                </>
              ) : (
                <>
                  <strong>{selectedIds.length}</strong> selected content plan(s) will be moved to Trash. You can Undo immediately or restore them anytime from Trash.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => bulkDeleteMutation.mutate(selectedIds)}
              disabled={bulkDeleteMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              {bulkDeleteMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {viewMode === 'trash'
                ? `Delete Permanently (${selectedIds.length})`
                : `Move ${selectedIds.length} to Trash`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
        </>
      )}
    </div>
  );
}
