'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { endOfWeek, format, parseISO, startOfWeek } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { clientsApi, postsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { ImportHtmlDialog } from '@/components/imports/ImportHtmlDialog';
import type { ApiResponse, Client, Platform, Post, User } from '@/types';
import { PLATFORMS, POST_STATUSES } from '@/utils/constants';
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
  const [page, setPage] = useState(1);

  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<PostListItem | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'active' | 'trash'>('active');
  const [importOpen, setImportOpen] = useState(false);
  const currentUser = useAuthStore((state) => state.user);
  const isAdmin = currentUser?.role === 'agency_admin';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get('status');
    if (statusParam && POST_STATUSES.some((s) => s.value === statusParam)) {
      setStatusFilter(statusParam);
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
  });

  const clients = clientsQuery.data?.data ?? [];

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
        onlyDeleted: viewMode === 'trash' ? true : undefined,
      }),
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
            className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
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
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (error) => {
      toast.error(extractErrorMessage(error, 'Failed to update status'));
    },
  });

  const posts = useMemo(() => postsQuery.data?.data ?? [], [postsQuery.data?.data]);
  const weekGroups = useMemo(() => groupPostsByWeek(posts), [posts]);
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
    Boolean(dateFilter);

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setClientFilter('all');
    setPlatformFilter('all');
    setStatusFilter('all');
    setDateFilter('');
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
          <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-700">
            Schedule View
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Content Plans (Master Chronology)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Day-by-day weekly rollout. Click any card to view brief, notes, and actions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={viewMode === 'trash' ? 'default' : 'outline'}
            onClick={() => {
              setViewMode((prev) => (prev === 'trash' ? 'active' : 'trash'));
              setSelectedIds([]);
              setPage(1);
            }}
            className={cn(
              'h-9 gap-2',
              viewMode === 'trash'
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            )}
          >
            <Trash2 className="h-4 w-4" />
            {viewMode === 'trash' ? 'Exit Trash' : 'Trash'}
          </Button>

          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(true)}
              className="h-9 gap-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              <FileCode2 className="h-4 w-4 text-blue-600" />
              Import HTML
            </Button>
          )}
          <Link
            href="/posts/new"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Content Plan
          </Link>
        </div>
      </div>

      {isAdmin && (
        <ImportHtmlDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          defaultClientId={clientFilter !== 'all' ? clientFilter : ''}
        />
      )}

      {/* Filter Bar */}
      <Card className="border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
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
              <Select
                value={clientFilter}
                onValueChange={(val) => {
                  setClientFilter(val ?? 'all');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{selectedClientLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Clients</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c._id} value={c._id}>
                      {c.companyName || c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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

            {/* Date filter + Clear */}
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by planned date"
                className="w-full"
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={clearFilters}
                  title="Clear filters"
                  aria-label="Clear filters"
                  className="shrink-0 text-slate-500 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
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
        <Card className="border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div
              className={cn(
                'flex h-12 w-12 items-center justify-center rounded-full',
                viewMode === 'trash'
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-blue-50 text-blue-600'
              )}
            >
              {viewMode === 'trash' ? (
                <Trash2 className="h-6 w-6" />
              ) : (
                <FileText className="h-6 w-6" />
              )}
            </div>
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              {viewMode === 'trash'
                ? 'Trash is empty'
                : hasFilters
                ? 'No matching content plans'
                : 'No content plans yet'}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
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
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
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
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {selectedIds.length} selected
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedIds([])}
                  className="h-8 text-xs text-slate-600"
                >
                  Clear
                </Button>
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
              </div>
            )}
          </div>

          {weekGroups.map((group) => (
            <div key={group.key} className="space-y-3">
              {/* Week Divider Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 border-l-4 border-l-blue-600 bg-gradient-to-r from-blue-50/80 via-white to-slate-50/70 px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="space-y-1">
                  {group.weekNumber !== null ? (
                    <span className="inline-block rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                      Week {group.weekNumber}
                    </span>
                  ) : (
                    <span className="inline-block rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      Backlog
                    </span>
                  )}
                  <h2 className="text-base font-semibold tracking-tight text-slate-900">
                    {group.title}
                  </h2>
                </div>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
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
                  const assignee = getAssigneeInfo(post.assignedTo);
                  const { dayNum, weekday } = getDateBadgeParts(post.scheduledDate);
                  const hasDate = Boolean(post.scheduledDate);

                  return (
                    <Card
                      key={post._id}
                      className={cn(
                        'overflow-hidden rounded-xl border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-slate-300',
                        isExpanded && 'ring-1 ring-blue-500/25 border-blue-300'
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
                            {/* Left Date Square */}
                            <div
                              className={cn(
                                'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-xl border',
                                hasDate
                                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-500'
                              )}
                            >
                              <span className="text-[15px] font-bold leading-none">
                                {dayNum}
                              </span>
                              <span
                                className={cn(
                                  'mt-0.5 text-[9px] font-bold uppercase tracking-wider',
                                  hasDate ? 'text-blue-600' : 'text-slate-400'
                                )}
                              >
                                {weekday}
                              </span>
                            </div>

                            {/* Center Title & Metadata Pills */}
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                                {post.title}
                              </h3>

                              <div className="flex flex-wrap items-center gap-1.5">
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

                                {(post.contentPillar || post.category) && (
                                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                    {post.contentPillar || post.category}
                                  </span>
                                )}

                                {post.contentFormat && (
                                  <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                                    {post.contentFormat}
                                  </span>
                                )}

                                {post.stage && (
                                  <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                                    {post.stage}
                                  </span>
                                )}

                                {(post.platforms ?? []).map((platform) => (
                                  <Badge
                                    key={platform}
                                    variant="outline"
                                    className={cn(
                                      'rounded-full px-2 py-0 text-[11px] font-medium',
                                      PLATFORM_PILL_STYLES[platform as Platform] ??
                                        'border-slate-200 bg-slate-50 text-slate-700'
                                    )}
                                  >
                                    {getPlatformLabel(platform)}
                                  </Badge>
                                ))}

                                {post.scheduledEndDate && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                                    <CalendarClock className="h-3 w-3" />
                                    {formatScheduledDateTime(post.scheduledDate)} →{' '}
                                    {formatScheduledDateTime(post.scheduledEndDate)}
                                  </span>
                                )}

                                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                  <Building2 className="h-3 w-3 text-slate-400" />
                                  {clientName}
                                  {assignee ? ` · ${assignee.name}` : ''}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Right Blue + / × Toggle */}
                          <span
                            className={cn(
                              'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-blue-600 transition-transform duration-200 hover:bg-blue-50',
                              isExpanded && 'rotate-45 text-slate-500'
                            )}
                          >
                            <Plus className="h-5 w-5" />
                          </span>
                        </div>

                        {/* Expanded Full Details Panel */}
                        {isExpanded && (
                          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                              <div className="space-y-3 md:col-span-8">
                                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200/80 bg-white p-3 text-xs sm:grid-cols-3">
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
                                      Target Audience
                                    </span>
                                    <p className="mt-0.5 font-semibold text-slate-800">
                                      {post.contentPillarSubtype || '—'}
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
                                  <div className="rounded-lg border border-slate-200/80 bg-white p-3">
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
                                    {post.liveUrl?.trim() && (
                                      <a
                                        href={post.liveUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline break-all"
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

                              <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200/80 bg-white p-3.5 md:col-span-4">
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
                                </div>

                                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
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
                                    className="h-8 gap-1 bg-blue-600 text-xs text-white hover:bg-blue-700"
                                  >
                                    Open &amp; Edit
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Pagination */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-500">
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
    </div>
  );
}
