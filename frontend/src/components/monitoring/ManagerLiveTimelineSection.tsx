'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  Activity,
  Clock,
  Filter,
  Pause,
  Radio,
  Search,
  Square,
  Timer,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import type { Client, Post, User, WorkActivity } from '@/types';
import { formatDurationHMS } from '@/utils/timerHelpers';
import { LiveTimer } from '@/components/timeline/LiveTimer';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

type MonitoringTask = Omit<Post, 'clientId' | 'assignedTo'> & {
  clientId?: Pick<Client, '_id' | 'name' | 'companyName'>;
  assignedTo?: Pick<User, '_id' | 'name' | 'email' | 'profession'>;
  isOverdue?: boolean;
};

interface MonitoringClientRow {
  _id: string;
  name: string;
  companyName?: string;
  assignedMembers: string[];
}

interface EmployeeStatRow {
  employee: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role' | 'avatar'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

const FEED_ACTION_OPTIONS = [
  { value: 'all', label: 'All Actions' },
  { value: 'work_started', label: 'Timer Started' },
  { value: 'work_resumed', label: 'Timer Resumed' },
  { value: 'work_paused', label: 'Timer Paused' },
  { value: 'work_stopped', label: 'Timer Stopped' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'changes_requested', label: 'Changes Requested' },
  { value: 'rejected', label: 'Rejected' },
];

function formatDateTimeSafe(dateStr?: string | null) {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, h:mm a');
  } catch {
    return '—';
  }
}

export function ManagerLiveTimelineSection() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);

  const [presenceFilter, setPresenceFilter] = useState<
    'all' | 'active_timer' | 'online' | 'offline'
  >('all');
  const [search, setSearch] = useState('');
  const [feedEmployeeId, setFeedEmployeeId] = useState<string>('all');
  const [feedClientId, setFeedClientId] = useState<string>('all');
  const [feedAction, setFeedAction] = useState<string>('all');

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'manager-live-timeline'],
    queryFn: () => workApi.getMonitoring({}),
    refetchInterval: 15000,
  });

  const liveFeedQuery = useQuery({
    queryKey: [
      'work',
      'live-feed',
      'manager-section',
      feedEmployeeId,
      feedClientId,
      feedAction,
    ],
    queryFn: () =>
      workApi.getLiveFeed({
        limit: 50,
        ...(feedEmployeeId !== 'all' ? { employeeId: feedEmployeeId } : {}),
        ...(feedClientId !== 'all' ? { clientId: feedClientId } : {}),
        ...(feedAction !== 'all' ? { action: feedAction } : {}),
      }),
    refetchInterval: 15000,
  });

  const timerMutation = useMutation({
    mutationFn: ({
      postId,
      action,
    }: {
      postId: string;
      action: 'pause' | 'stop';
    }) => workApi.controlTimer(postId, action),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.action === 'pause' ? 'Timer paused' : 'Timer stopped'
      );
      queryClient.invalidateQueries({ queryKey: ['work'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Failed to update timer';
      toast.error(msg);
    },
  });

  const data = monitoringQuery.data?.data;
  const employeeStats: EmployeeStatRow[] = useMemo(
    () => data?.employeeStats ?? [],
    [data?.employeeStats]
  );
  const tasks: MonitoringTask[] = useMemo(
    () => data?.tasks ?? [],
    [data?.tasks]
  );
  const clients: MonitoringClientRow[] = useMemo(
    () => data?.clients ?? [],
    [data?.clients]
  );
  const onlineUserIds = useMemo(
    () => new Set<string>(data?.onlineUserIds ?? []),
    [data?.onlineUserIds]
  );
  const liveFeed: WorkActivity[] = liveFeedQuery.data?.data ?? [];

  const designerRows = useMemo(
    () =>
      employeeStats.filter(
        (row) =>
          row.employee._id !== currentUser?._id &&
          (row.employee.role === 'editor_designer' ||
            row.employee.role === 'team_member')
      ),
    [employeeStats, currentUser?._id]
  );

  const {
    filteredMembers,
    onlineCount,
    offlineCount,
    activeTimerCount,
    totalCount,
  } = useMemo(() => {
    const rows = designerRows.map((row) => {
      const empId = row.employee._id;
      const empTasks = tasks.filter((t) => t.assignedTo?._id === empId);
      const activeTask = empTasks.find((t) => Boolean(t.activeSessionStart));
      const isOnline = onlineUserIds.has(empId) || Boolean(activeTask);
      const resumableTask = !activeTask
        ? empTasks
            .filter(
              (t) =>
                (t.workSessions?.length ?? 0) > 0 || (t.totalWorkSeconds ?? 0) > 0
            )
            .sort((a, b) => {
              const ta = a.lastActivityAt
                ? new Date(a.lastActivityAt).getTime()
                : 0;
              const tb = b.lastActivityAt
                ? new Date(b.lastActivityAt).getTime()
                : 0;
              return tb - ta;
            })[0]
        : undefined;
      const latestActivity = empTasks.reduce<string | null>((latest, t) => {
        if (!t.lastActivityAt) return latest;
        if (!latest) return t.lastActivityAt;
        return new Date(t.lastActivityAt) > new Date(latest)
          ? t.lastActivityAt
          : latest;
      }, null);
      const totalLoggedSeconds = empTasks.reduce(
        (sum, t) => sum + (t.totalWorkSeconds || 0),
        0
      );
      const activityPct =
        row.total > 0
          ? Math.round(
              ((row.approved + row.submitted + row.inProgress) / row.total) * 100
            )
          : 0;
      const initials = (row.employee.name || 'U')
        .split(' ')
        .filter(Boolean)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      return {
        row,
        isOnline,
        activeTask,
        resumableTask,
        latestActivity,
        totalLoggedSeconds,
        activityPct,
        initials,
      };
    });

    const online = rows.filter((m) => m.isOnline).length;
    const offline = rows.length - online;
    const activeTimers = rows.filter((m) => Boolean(m.activeTask)).length;
    const q = search.trim().toLowerCase();

    const filtered = rows
      .filter((m) => {
        if (presenceFilter === 'active_timer') return Boolean(m.activeTask);
        if (presenceFilter === 'online') return m.isOnline;
        if (presenceFilter === 'offline') return !m.isOnline;
        return true;
      })
      .filter((m) => {
        if (!q) return true;
        return (
          (m.row.employee.name || '').toLowerCase().includes(q) ||
          (m.row.employee.profession || '').toLowerCase().includes(q) ||
          (m.activeTask?.title || '').toLowerCase().includes(q) ||
          (m.activeTask?.clientId?.companyName || m.activeTask?.clientId?.name || '')
            .toLowerCase()
            .includes(q)
        );
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.activeTask)) - Number(Boolean(a.activeTask)) ||
          Number(b.isOnline) - Number(a.isOnline) ||
          b.activityPct - a.activityPct
      );

    return {
      filteredMembers: filtered,
      onlineCount: online,
      offlineCount: offline,
      activeTimerCount: activeTimers,
      totalCount: rows.length,
    };
  }, [designerRows, tasks, onlineUserIds, presenceFilter, search]);

  const hasActiveFeedFilters =
    feedEmployeeId !== 'all' || feedClientId !== 'all' || feedAction !== 'all';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
            <Activity className="h-4 w-4 text-emerald-600" />
            Designer &amp; Editor Live Timeline
          </h2>
          <p className="text-xs text-[#546359]">
            Live presence, active timers, and real-time activity for your assigned team.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
          <Radio className="h-3 w-3 animate-pulse text-emerald-600" />
          Live Sync
        </span>
      </div>

      {/* Live Designers Table */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#eef2e8] p-1 text-xs">
              <button
                type="button"
                onClick={() => setPresenceFilter('all')}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  presenceFilter === 'all'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                All ({totalCount})
              </button>
              <button
                type="button"
                onClick={() => setPresenceFilter('active_timer')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                  presenceFilter === 'active_timer'
                    ? 'bg-[#fefffb] text-emerald-700 shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <Timer className="h-3 w-3 text-emerald-600" />
                Running ({activeTimerCount})
              </button>
              <button
                type="button"
                onClick={() => setPresenceFilter('online')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                  presenceFilter === 'online'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Online ({onlineCount})
              </button>
              <button
                type="button"
                onClick={() => setPresenceFilter('offline')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                  presenceFilter === 'offline'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                Offline ({offlineCount})
              </button>
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search designer, task..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                <tr>
                  <th className="px-4 py-2.5">Designer / Editor</th>
                  <th className="px-4 py-2.5">Activity</th>
                  <th className="px-4 py-2.5">Currently Working On</th>
                  <th className="px-4 py-2.5">Live Timer</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e6dc]">
                {monitoringQuery.isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6">
                      <Skeleton className="h-24 w-full" />
                    </td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#546359]">
                      No designers or editors match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => {
                    const pctBadgeClass =
                      m.activityPct >= 50
                        ? 'bg-emerald-700 text-white'
                        : m.activityPct >= 25
                          ? 'bg-amber-600 text-white'
                          : 'bg-rose-700 text-white';
                    const clientLabel =
                      m.activeTask?.clientId?.companyName ||
                      m.activeTask?.clientId?.name;

                    return (
                      <tr
                        key={m.row.employee._id}
                        onClick={() =>
                          setFeedEmployeeId((prev) =>
                            prev === m.row.employee._id
                              ? 'all'
                              : m.row.employee._id
                          )
                        }
                        className="cursor-pointer transition hover:bg-[#f7f9f3]"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="relative">
                              <Avatar className="h-9 w-9 border border-[#d5ded1]">
                                <AvatarImage
                                  src={
                                    resolveAvatarUrl(m.row.employee.avatar) ||
                                    undefined
                                  }
                                  alt={m.row.employee.name || 'Designer'}
                                  className="object-cover"
                                />
                                <AvatarFallback className="bg-emerald-50 text-xs font-bold text-emerald-700">
                                  {m.initials}
                                </AvatarFallback>
                              </Avatar>
                              <span
                                className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white ${
                                  m.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                            </div>
                            <div>
                              <p className="font-semibold text-[#1d2d22]">
                                {m.row.employee.name}
                              </p>
                              <p
                                className={`text-[11px] ${
                                  m.isOnline
                                    ? 'font-medium text-emerald-600'
                                    : 'text-slate-400'
                                }`}
                              >
                                {m.isOnline
                                  ? 'Online'
                                  : m.latestActivity
                                    ? `Offline · ${formatDateTimeSafe(m.latestActivity)}`
                                    : 'Offline'}
                                {m.row.employee.profession
                                  ? ` · ${m.row.employee.profession}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex min-w-[42px] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-bold ${pctBadgeClass}`}
                          >
                            {m.activityPct}%
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          {m.activeTask ? (
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
                              <div className="min-w-0">
                                <p className="max-w-[230px] truncate font-medium text-[#1d2d22]">
                                  {m.activeTask.title}
                                </p>
                                {clientLabel && (
                                  <p className="text-[11px] font-medium text-[#1d2d22]">
                                    {clientLabel}
                                  </p>
                                )}
                              </div>
                            </div>
                          ) : m.resumableTask ? (
                            <div className="min-w-0">
                              <p className="max-w-[230px] truncate text-[#546359]">
                                Last: {m.resumableTask.title}
                              </p>
                              {(m.resumableTask.clientId?.companyName ||
                                m.resumableTask.clientId?.name) && (
                                <p className="text-[11px] font-medium text-[#1d2d22]">
                                  {m.resumableTask.clientId?.companyName ||
                                    m.resumableTask.clientId?.name}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          {m.activeTask ? (
                            <LiveTimer
                              baseSeconds={m.activeTask.totalWorkSeconds || 0}
                              activeSessionStart={m.activeTask.activeSessionStart}
                            />
                          ) : m.totalLoggedSeconds > 0 ? (
                            <LiveTimer
                              baseSeconds={m.totalLoggedSeconds}
                              variant="compact"
                            />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {m.activeTask && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={timerMutation.isPending}
                                  onClick={() =>
                                    timerMutation.mutate({
                                      postId: m.activeTask!._id,
                                      action: 'pause',
                                    })
                                  }
                                  title="Pause timer"
                                  className="h-7 px-2 text-[11px] text-amber-700 hover:bg-amber-50"
                                >
                                  <Pause className="mr-1 h-3 w-3" />
                                  Pause
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={timerMutation.isPending}
                                  onClick={() =>
                                    timerMutation.mutate({
                                      postId: m.activeTask!._id,
                                      action: 'stop',
                                    })
                                  }
                                  title="Stop timer"
                                  className="h-7 px-2 text-[11px] text-rose-700 hover:bg-rose-50"
                                >
                                  <Square className="mr-1 h-3 w-3" />
                                  Stop
                                </Button>
                              </>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                feedEmployeeId === m.row.employee._id
                                  ? 'default'
                                  : 'outline'
                              }
                              onClick={() =>
                                setFeedEmployeeId((prev) =>
                                  prev === m.row.employee._id
                                    ? 'all'
                                    : m.row.employee._id
                                )
                              }
                              title="Filter timeline feed by this member"
                              className="h-7 px-2 text-[11px]"
                            >
                              <Filter className="h-3 w-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Real-Time Activity Timeline Feed */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-bold">
              <Activity className="h-4 w-4 text-emerald-600" />
              Team Activity Timeline
            </CardTitle>
            {hasActiveFeedFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFeedEmployeeId('all');
                  setFeedClientId('all');
                  setFeedAction('all');
                }}
                className="h-7 text-xs text-[#546359]"
              >
                <X className="mr-1 h-3 w-3" />
                Clear filters
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={feedEmployeeId}
              onChange={(e) => setFeedEmployeeId(e.target.value)}
              aria-label="Filter feed by designer"
              className="h-8 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus:outline-none focus:ring-1 focus:ring-[#244530]"
            >
              <option value="all">All Designers / Editors</option>
              {designerRows.map((row) => (
                <option key={row.employee._id} value={row.employee._id}>
                  {row.employee.name}
                </option>
              ))}
            </select>

            <select
              value={feedClientId}
              onChange={(e) => setFeedClientId(e.target.value)}
              aria-label="Filter feed by client"
              className="h-8 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus:outline-none focus:ring-1 focus:ring-[#244530]"
            >
              <option value="all">All Clients</option>
              {clients.map((cl) => (
                <option key={cl._id} value={cl._id}>
                  {cl.companyName || cl.name}
                </option>
              ))}
            </select>

            <select
              value={feedAction}
              onChange={(e) => setFeedAction(e.target.value)}
              aria-label="Filter feed by action"
              className="h-8 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus:outline-none focus:ring-1 focus:ring-[#244530]"
            >
              {FEED_ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent className="space-y-2 text-xs">
          {liveFeedQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : liveFeed.length === 0 ? (
            <p className="py-6 text-center text-[#546359]">
              No activity recorded for the selected filters.
            </p>
          ) : (
            liveFeed.map((act) => {
              const actorName =
                typeof act.actorId === 'object' ? act.actorId?.name : 'Team Member';
              const postTitle =
                typeof act.postId === 'object' ? act.postId?.title : 'Task';
              const clientName =
                typeof act.clientId === 'object'
                  ? act.clientId?.companyName || act.clientId?.name
                  : '';
              const totalWorkSeconds = act.metadata?.totalWorkSeconds;
              const isTimerEvent = act.action.startsWith('work_');

              return (
                <div
                  key={act._id}
                  className="flex flex-col gap-1.5 rounded-lg border border-[#e1e6dc] p-2.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={
                          isTimerEvent
                            ? 'border-emerald-200 bg-emerald-50 capitalize text-emerald-700'
                            : 'capitalize'
                        }
                      >
                        {act.action.replace(/_/g, ' ')}
                      </Badge>
                      <span className="font-semibold text-[#1d2d22]">
                        {actorName}
                      </span>
                      <span className="text-[#546359]">on</span>
                      <span className="font-semibold text-[#244530]">
                        {postTitle}
                      </span>
                      {clientName && (
                        <span className="text-slate-400">({clientName})</span>
                      )}
                      {typeof totalWorkSeconds === 'number' &&
                        totalWorkSeconds > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#f7f9f3] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#244530] ring-1 ring-[#e1e6dc]">
                            <Clock className="h-2.5 w-2.5" />
                            {formatDurationHMS(totalWorkSeconds)}
                          </span>
                        )}
                    </div>
                    {act.comment && (
                      <p className="text-[#546359]">{act.comment}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-slate-400">
                    {formatDateTimeSafe(act.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
