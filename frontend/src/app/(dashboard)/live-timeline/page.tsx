'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  Activity,
  Clock,
  Filter,
  Lock,
  Pause,
  Radio,
  Search,
  Square,
  Timer,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useAgencyFeatures } from '@/hooks/useAgencyFeatures';
import { isAdmin, isManager } from '@/utils/permissions';
import { ManagerLiveTimelineSection } from '@/components/monitoring/ManagerLiveTimelineSection';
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
  employee: Pick<
    User,
    | '_id'
    | 'name'
    | 'email'
    | 'profession'
    | 'role'
    | 'avatar'
    | 'activeWorkSessionStart'
    | 'totalWorkSeconds'
    | 'lastWorkActivityAt'
    | 'currentWork'
  >;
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

export default function LiveTimelinePage() {
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.user);
  const { managerLiveTimelineEnabled, isLoading: isFeaturesLoading } =
    useAgencyFeatures();

  const canAccess = isAdmin(currentUser?.role) || isManager(currentUser?.role);

  useEffect(() => {
    if (currentUser && !canAccess) {
      router.replace('/dashboard');
    }
  }, [currentUser, canAccess, router]);

  if (!currentUser) {
    return <Skeleton className="h-48 w-full" />;
  }

  if (!canAccess) {
    return (
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
          <Lock className="h-6 w-6 text-[#546359]" />
          <p className="text-sm font-semibold text-[#1d2d22]">Access Restricted</p>
          <p className="text-xs text-[#546359]">
            You do not have permission to view Live Timeline. Redirecting to Dashboard...
          </p>
        </CardContent>
      </Card>
    );
  }

  if (isManager(currentUser.role)) {
    if (isFeaturesLoading) {
      return <Skeleton className="h-48 w-full" />;
    }
    if (!managerLiveTimelineEnabled) {
      return (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            Live Timeline is currently turned OFF by Admin.
          </CardContent>
        </Card>
      );
    }
    return (
      <div className="space-y-6">
        <ManagerLiveTimelineSection />
      </div>
    );
  }

  return <AdminLiveTimelinePage />;
}

function AdminLiveTimelinePage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);

  const [memberPresenceFilter, setMemberPresenceFilter] = useState<
    'all' | 'active_timer' | 'online' | 'offline'
  >('all');
  const [selectedManagerId, setSelectedManagerId] = useState<string>('all');
  const [memberSearch, setMemberSearch] = useState('');

  // Feed filters (connected to backend getLiveActivityFeed)
  const [feedEmployeeId, setFeedEmployeeId] = useState<string>('all');
  const [feedClientId, setFeedClientId] = useState<string>('all');
  const [feedAction, setFeedAction] = useState<string>('all');

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'live-timeline'],
    queryFn: () => workApi.getMonitoring({}),
    refetchInterval: 15000,
  });

  const liveFeedQuery = useQuery({
    queryKey: [
      'work',
      'live-feed',
      'standalone',
      feedEmployeeId,
      feedClientId,
      feedAction,
    ],
    queryFn: () =>
      workApi.getLiveFeed({
        limit: 80,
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
    onSuccess: (_, vars) => {
      toast.success(
        vars.action === 'pause' ? 'Timer paused by admin' : 'Timer stopped by admin'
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

  const personalTimerMutation = useMutation({
    mutationFn: ({
      userId,
      action,
    }: {
      userId: string;
      action: 'pause' | 'stop';
    }) => workApi.controlMyTimer(action, { userId }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.action === 'pause'
          ? 'Manager timer paused by admin'
          : 'Manager timer stopped by admin'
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

  const managersList = useMemo(
    () =>
      employeeStats
        .filter((row) => row.employee.role === 'manager')
        .map((row) => row.employee),
    [employeeStats]
  );

  // Build Employee -> Clients -> Managers connectivity map + per-client manager lookup
  const { connectivityByUserId, managersByClientId } = useMemo(() => {
    const managerById = new Map<string, EmployeeStatRow['employee']>();
    for (const row of employeeStats) {
      if (row.employee.role === 'manager') {
        managerById.set(row.employee._id, row.employee);
      }
    }

    const clientMgrMap = new Map<string, EmployeeStatRow['employee'][]>();
    for (const cl of clients) {
      const mgrs = (cl.assignedMembers || [])
        .map((mid) => managerById.get(mid))
        .filter((m): m is EmployeeStatRow['employee'] => Boolean(m));
      clientMgrMap.set(cl._id, mgrs);
    }

    const map = new Map<
      string,
      {
        clients: MonitoringClientRow[];
        managers: EmployeeStatRow['employee'][];
      }
    >();

    for (const row of employeeStats) {
      const uid = row.employee._id;
      const memberClients = clients.filter((c) =>
        (c.assignedMembers || []).includes(uid)
      );
      const connectedManagerIds = new Set<string>();
      for (const cl of memberClients) {
        for (const mgr of clientMgrMap.get(cl._id) || []) {
          if (mgr._id !== uid) {
            connectedManagerIds.add(mgr._id);
          }
        }
      }
      const connectedManagers = Array.from(connectedManagerIds)
        .map((mid) => managerById.get(mid)!)
        .filter(Boolean);

      map.set(uid, {
        clients: memberClients,
        managers: connectedManagers,
      });
    }
    return { connectivityByUserId: map, managersByClientId: clientMgrMap };
  }, [employeeStats, clients]);

  const {
    filteredMembers,
    onlineCount,
    offlineCount,
    activeTimerCount,
    totalCount,
  } = useMemo(() => {
    const visibleEmployees = employeeStats.filter((row) => {
      if (currentUser?._id && row.employee._id === currentUser._id) {
        return false;
      }
      const viewerRole = currentUser?.role;
      const targetRole = row.employee.role;
      if (viewerRole === 'manager') {
        return targetRole === 'editor_designer' || targetRole === 'team_member';
      }
      if (viewerRole === 'agency_admin') {
        return (
          targetRole === 'manager' ||
          targetRole === 'editor_designer' ||
          targetRole === 'team_member'
        );
      }
      if (viewerRole === 'super_admin') {
        return (
          targetRole === 'agency_admin' ||
          targetRole === 'manager' ||
          targetRole === 'editor_designer' ||
          targetRole === 'team_member'
        );
      }
      return true;
    });

    const memberRows = visibleEmployees.map((row) => {
      const empId = row.employee._id;
      const empTasks = tasks.filter(
        (t) => t.assignedTo?._id === empId || t.activeTimerUserId === empId
      );
      const activeTask = empTasks.find(
        (t) =>
          Boolean(t.activeSessionStart) &&
          (!t.activeTimerUserId || t.activeTimerUserId === empId)
      );
      const hasPersonalTimer = Boolean(row.employee.activeWorkSessionStart);
      const isOnline =
        onlineUserIds.has(empId) || Boolean(activeTask) || hasPersonalTimer;
      const resumableTask = !activeTask
        ? empTasks
            .filter((t) => (t.workSessions?.length ?? 0) > 0 || (t.totalWorkSeconds ?? 0) > 0)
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
      const totalLoggedSeconds =
        empTasks.reduce((sum, t) => sum + (t.totalWorkSeconds || 0), 0) +
        (row.employee.totalWorkSeconds || 0);
      const activityPct =
        row.total > 0
          ? Math.round(
              ((row.approved + row.submitted + row.inProgress) / row.total) * 100
            )
          : 0;
      const initials = (row.employee.name || 'U')
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      const connectivity = connectivityByUserId.get(empId) || {
        clients: [],
        managers: [],
      };
      const focusedTask = activeTask || resumableTask;
      const focusedClientId = focusedTask?.clientId?._id;
      const focusedClientName =
        focusedTask?.clientId?.companyName || focusedTask?.clientId?.name;
      const focusedManagers = focusedClientId
        ? managersByClientId.get(focusedClientId) || []
        : [];

      return {
        row,
        isOnline,
        activeTask,
        hasPersonalTimer,
        resumableTask,
        focusedClientName,
        focusedManagers,
        latestActivity,
        totalLoggedSeconds,
        activityPct,
        initials,
        connectivity,
      };
    });

    const online = memberRows.filter((m) => m.isOnline).length;
    const offline = memberRows.length - online;
    const activeTimers = memberRows.filter(
      (m) => Boolean(m.activeTask) || m.hasPersonalTimer
    ).length;

    const q = memberSearch.trim().toLowerCase();
    const filtered = memberRows
      .filter((m) => {
        if (memberPresenceFilter === 'active_timer') {
          return Boolean(m.activeTask) || m.hasPersonalTimer;
        }
        if (memberPresenceFilter === 'online') return m.isOnline;
        if (memberPresenceFilter === 'offline') return !m.isOnline;
        return true;
      })
      .filter((m) => {
        if (selectedManagerId === 'all') return true;
        if (m.row.employee._id === selectedManagerId) return true;
        return m.connectivity.managers.some(
          (mgr) => mgr._id === selectedManagerId
        );
      })
      .filter((m) => {
        if (!q) return true;
        return (
          (m.row.employee.name || '').toLowerCase().includes(q) ||
          (m.row.employee.profession || '').toLowerCase().includes(q) ||
          (m.activeTask?.title || '').toLowerCase().includes(q) ||
          m.connectivity.clients.some((c) =>
            (c.companyName || c.name).toLowerCase().includes(q)
          )
        );
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.activeTask) || b.hasPersonalTimer) -
            Number(Boolean(a.activeTask) || a.hasPersonalTimer) ||
          Number(b.isOnline) - Number(a.isOnline) ||
          b.activityPct - a.activityPct
      );

    return {
      filteredMembers: filtered,
      onlineCount: online,
      offlineCount: offline,
      activeTimerCount: activeTimers,
      totalCount: memberRows.length,
    };
  }, [
    employeeStats,
    tasks,
    onlineUserIds,
    currentUser,
    memberPresenceFilter,
    selectedManagerId,
    memberSearch,
    connectivityByUserId,
    managersByClientId,
  ]);

  const hasActiveFeedFilters =
    feedEmployeeId !== 'all' || feedClientId !== 'all' || feedAction !== 'all';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-semibold text-[#244530]">
            <Activity className="h-3.5 w-3.5" />
            Live Timeline
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            Real-Time Team, Timers &amp; Connectivity
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Monitor Employee → Manager → Client links, live running timers, and real-time planner activity.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
          Live Sync Active
        </span>
      </div>

      {/* Live Timer & Presence Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card
          onClick={() =>
            setMemberPresenceFilter((prev) =>
              prev === 'active_timer' ? 'all' : 'active_timer'
            )
          }
          className="cursor-pointer border-[#e1e6dc] bg-[#fefffb] transition hover:border-emerald-300"
        >
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-[#546359]">Active Timers Now</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {activeTimerCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[#546359]">
                Click to filter running timers
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Timer className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-[#546359]">Online Team</p>
              <p className="mt-1 text-2xl font-bold text-[#1d2d22]">
                {onlineCount}
                <span className="text-sm font-normal text-[#546359]">
                  {' '}
                  / {totalCount}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[#546359]">
                {offlineCount} offline
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e7f0e3] text-[#244530]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-[#546359]">
                Manager Coverage
              </p>
              <p className="mt-1 text-2xl font-bold text-[#1d2d22]">
                {managersList.length}
                <span className="text-sm font-normal text-[#546359]">
                  {' '}
                  managers
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[#546359]">
                Across {clients.length} active clients
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Activity className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Real-time insights table */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-bold text-[#1d2d22]">
                  Real-time insights
                </CardTitle>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#546359]">
                Live timers, reporting manager links, and current task execution
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#eef2e8] p-1 text-xs">
              <button
                type="button"
                onClick={() => setMemberPresenceFilter('all')}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  memberPresenceFilter === 'all'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                All ({totalCount})
              </button>
              <button
                type="button"
                onClick={() => setMemberPresenceFilter('active_timer')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                  memberPresenceFilter === 'active_timer'
                    ? 'bg-[#fefffb] text-emerald-700 shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <Timer className="h-3 w-3 text-emerald-600" />
                Running ({activeTimerCount})
              </button>
              <button
                type="button"
                onClick={() => setMemberPresenceFilter('online')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                  memberPresenceFilter === 'online'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Online ({onlineCount})
              </button>
              <button
                type="button"
                onClick={() => setMemberPresenceFilter('offline')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${
                  memberPresenceFilter === 'offline'
                    ? 'bg-[#fefffb] text-[#1d2d22] shadow-xs'
                    : 'text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                Offline ({offlineCount})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {managersList.length > 0 && (
                <select
                  value={selectedManagerId}
                  onChange={(e) => setSelectedManagerId(e.target.value)}
                  aria-label="Filter by Manager"
                  className="h-8 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus:outline-none focus:ring-1 focus:ring-[#244530]"
                >
                  <option value="all">All Managers</option>
                  {managersList.map((mgr) => (
                    <option key={mgr._id} value={mgr._id}>
                      Manager: {mgr.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search member, client, task..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#e1e6dc] bg-[#f7f9f3] text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                <tr>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Manager</th>
                  <th className="px-4 py-2.5">Activity</th>
                  <th className="px-4 py-2.5">Currently Working On</th>
                  <th className="px-4 py-2.5">Live Timer</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e6dc]">
                {monitoringQuery.isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6">
                      <Skeleton className="h-24 w-full" />
                    </td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#546359]">
                      No team members match the current filter.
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
                    const isRoleManager = m.row.employee.role === 'manager';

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
                            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                              {m.initials}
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

                        {/* Manager with Avatar only */}
                        <td className="px-4 py-3">
                          {isRoleManager ? (
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className="border-[#d5ded1] bg-[#e7f0e3] px-2 py-0.5 text-[11px] font-semibold text-[#244530]"
                              >
                                Manager
                              </Badge>
                            </div>
                          ) : m.focusedManagers.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {m.focusedManagers.map((mgr) => {
                                const mgrInitials = (mgr.name || 'M')
                                  .split(' ')
                                  .filter(Boolean)
                                  .map((p) => p[0])
                                  .join('')
                                  .toUpperCase()
                                  .slice(0, 2);
                                return (
                                  <div
                                    key={mgr._id}
                                    className="flex items-center gap-1.5"
                                  >
                                    <Avatar className="h-6 w-6 shrink-0 border border-[#d5ded1]">
                                      <AvatarImage
                                        src={resolveAvatarUrl(mgr.avatar) || undefined}
                                        alt={mgr.name || 'Manager'}
                                        className="object-cover"
                                      />
                                      <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-bold text-[#244530]">
                                        {mgrInitials}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="text-xs font-medium text-[#1d2d22]">
                                      {mgr.name}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : m.focusedClientName ? (
                            <span className="text-[11px] text-slate-400">
                              Direct to Admin
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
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
                          ) : m.hasPersonalTimer ? (
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
                              <p className="max-w-[230px] truncate font-medium text-[#1d2d22]">
                                {m.row.employee.currentWork ||
                                  'Managing & Reviewing Team Work'}
                              </p>
                            </div>
                          ) : m.resumableTask ? (
                            <div className="min-w-0">
                              <p className="max-w-[230px] truncate text-[#546359]">
                                Last: {m.resumableTask.title}
                              </p>
                              {m.focusedClientName && (
                                <p className="text-[11px] font-medium text-[#1d2d22]">
                                  {m.focusedClientName}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        {/* Live Ticking Timer */}
                        <td className="px-4 py-3">
                          {m.activeTask ? (
                            <LiveTimer
                              baseSeconds={m.activeTask.totalWorkSeconds || 0}
                              activeSessionStart={m.activeTask.activeSessionStart}
                            />
                          ) : m.hasPersonalTimer ? (
                            <LiveTimer
                              baseSeconds={m.row.employee.totalWorkSeconds || 0}
                              activeSessionStart={
                                m.row.employee.activeWorkSessionStart
                              }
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

                        {/* Admin Actions: Pause / Stop Timer, Filter Feed */}
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {(m.activeTask || m.hasPersonalTimer) && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={
                                    timerMutation.isPending ||
                                    personalTimerMutation.isPending
                                  }
                                  onClick={() =>
                                    m.activeTask
                                      ? timerMutation.mutate({
                                          postId: m.activeTask._id,
                                          action: 'pause',
                                        })
                                      : personalTimerMutation.mutate({
                                          userId: m.row.employee._id,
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
                                  disabled={
                                    timerMutation.isPending ||
                                    personalTimerMutation.isPending
                                  }
                                  onClick={() =>
                                    m.activeTask
                                      ? timerMutation.mutate({
                                          postId: m.activeTask._id,
                                          action: 'stop',
                                        })
                                      : personalTimerMutation.mutate({
                                          userId: m.row.employee._id,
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

      {/* Connected Activity Feed */}
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-emerald-600" />
              Real-Time Planner &amp; Work Activity Timeline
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
              aria-label="Filter feed by member"
              className="h-8 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs text-[#1d2d22] focus:outline-none focus:ring-1 focus:ring-[#244530]"
            >
              <option value="all">All Team Members</option>
              {employeeStats.map((row) => (
                <option key={row.employee._id} value={row.employee._id}>
                  {row.employee.name} ({row.employee.role.replace('_', ' ')})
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

        <CardContent className="space-y-2.5 text-xs">
          {liveFeedQuery.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : liveFeed.length === 0 ? (
            <p className="py-8 text-center text-[#546359]">
              No activity recorded for the selected filters.
            </p>
          ) : (
            liveFeed.map((act) => {
              const actorName =
                typeof act.actorId === 'object' ? act.actorId?.name : 'Team Member';
              const actorRole =
                typeof act.actorId === 'object' ? act.actorId?.role : undefined;
              const postTitle =
                typeof act.postId === 'object' ? act.postId?.title : 'Task';
              const clientName =
                typeof act.clientId === 'object'
                  ? act.clientId?.companyName || act.clientId?.name
                  : '';
              const changes = act.metadata?.changes ?? [];
              const totalWorkSeconds = act.metadata?.totalWorkSeconds;
              const isTimerEvent = act.action.startsWith('work_');

              return (
                <div
                  key={act._id}
                  className="flex flex-col gap-1.5 rounded-lg border border-[#e1e6dc] p-3 sm:flex-row sm:items-start sm:justify-between"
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
                      {actorRole && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] capitalize text-[#546359]">
                          {actorRole.replace(/_/g, ' ')}
                        </span>
                      )}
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
                    {act.previousWorkStatus &&
                      act.newWorkStatus &&
                      act.previousWorkStatus !== act.newWorkStatus && (
                        <p className="text-[#546359]">
                          Status:{' '}
                          <span className="capitalize">
                            {act.previousWorkStatus.replace(/_/g, ' ')}
                          </span>{' '}
                          →{' '}
                          <span className="font-semibold capitalize">
                            {act.newWorkStatus.replace(/_/g, ' ')}
                          </span>
                        </p>
                      )}
                    {changes.length > 0 ? (
                      <div className="space-y-0.5 text-[#546359]">
                        {changes.map((c, idx) => (
                          <p key={idx}>
                            <strong>{c.label}:</strong>{' '}
                            <span className="text-slate-400 line-through">
                              {String(c.previousValue ?? 'None')}
                            </span>{' '}
                            →{' '}
                            <span className="font-medium text-slate-800">
                              {String(c.newValue ?? 'None')}
                            </span>
                          </p>
                        ))}
                      </div>
                    ) : (
                      act.comment && <p className="text-[#546359]">{act.comment}</p>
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
