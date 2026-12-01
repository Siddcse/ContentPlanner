'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import api from '@/lib/axios';
import { useAuthStore } from '@/store/authStore';
import type { User, UserRole, UserStatus } from '@/types';
import { InviteTeamDialog } from '@/components/team/InviteTeamDialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { cn } from '@/utils/cn';

interface AssignedClientSummary {
  _id: string;
  name: string;
  companyName?: string;
}

interface TeamMember extends User {
  assignedClients?: AssignedClientSummary[];
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function formatJoinedDate(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

const ROLE_LABELS: Record<UserRole, string> = {
  agency_admin: 'Admin / Manager',
  team_member: 'Team Member',
  client: 'Client',
};

const STATUS_CONFIG: Record<
  UserStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  active: {
    label: 'Active',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
  invited: {
    label: 'Invited',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
    dotClass: 'bg-amber-500',
  },
  inactive: {
    label: 'Inactive',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
    dotClass: 'bg-slate-400',
  },
};

export default function TeamPage() {
  const currentUser = useAuthStore((state) => state.user);
  const isAgencyAdmin = currentUser?.role === 'agency_admin';
  const queryClient = useQueryClient();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null);
  const [myWorkDraft, setMyWorkDraft] = useState<string | null>(null);
  const [editingWorkMember, setEditingWorkMember] = useState<TeamMember | null>(null);
  const [dialogWorkInput, setDialogWorkInput] = useState('');
  const [assigningWorkMember, setAssigningWorkMember] = useState<TeamMember | null>(null);
  const [assignWorkInput, setAssignWorkInput] = useState('');
  const [expandedMembers, setExpandedMembers] = useState<Record<string, boolean>>({});

  const toggleExpandMember = (id: string) => {
    setExpandedMembers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const teamQuery = useQuery<TeamMember[]>({
    queryKey: ['team'],
    queryFn: async () => {
      const res = await api.get('/team');
      const payload = res.data?.data ?? res.data;
      return Array.isArray(payload) ? payload : [];
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({
      member,
      nextStatus,
    }: {
      member: TeamMember;
      nextStatus: 'active' | 'inactive';
    }) => {
      if (nextStatus === 'inactive') {
        const res = await api.delete(`/team/${member._id}`);
        return res.data;
      }
      const res = await api.patch(`/team/${member._id}`, { status: 'active' });
      return res.data;
    },
    onMutate: ({ member }) => {
      setTogglingId(member._id);
    },
    onSuccess: (_data, { member, nextStatus }) => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success(
        nextStatus === 'active'
          ? `${member.name} has been activated`
          : `${member.name} has been deactivated`
      );
    },
    onError: (error: unknown) => {
      const err = error as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      const message =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to update team member status';
      toast.error(message);
    },
    onSettled: () => {
      setTogglingId(null);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (member: TeamMember) => {
      const res = await api.delete(`/team/${member._id}?permanent=true`);
      return res.data;
    },
    onSuccess: (_data, member) => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      toast.success(`${member.name} has been removed from the team`);
      setMemberToRemove(null);
    },
    onError: (error: unknown) => {
      const err = error as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          'Failed to remove team member'
      );
    },
  });

  const updateWorkMutation = useMutation({
    mutationFn: async ({
      memberId,
      currentWork,
    }: {
      memberId: string;
      currentWork: string;
    }) => {
      const res = await api.patch(`/team/${memberId}`, { currentWork });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success('Current work updated');
      setEditingWorkMember(null);
      setMyWorkDraft(null);
    },
    onError: (error: unknown) => {
      const err = error as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          'Failed to update current work'
      );
    },
  });

  const assignWorkMutation = useMutation({
    mutationFn: async ({
      memberId,
      assignedWork,
    }: {
      memberId: string;
      assignedWork: string;
    }) => {
      const res = await api.patch(`/team/${memberId}`, { assignedWork });
      return res.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success(
        variables.assignedWork.trim()
          ? 'Work assigned to team member'
          : 'Assigned work cleared'
      );
      setAssigningWorkMember(null);
    },
    onError: (error: unknown) => {
      const err = error as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      toast.error(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          'Failed to assign work'
      );
    },
  });

  const members = useMemo(
    () => (teamQuery.data ?? []).filter((m) => m.role !== 'agency_admin'),
    [teamQuery.data]
  );

  const selfMember = useMemo(
    () => members.find((m) => m._id === currentUser?._id) ?? null,
    [members, currentUser?._id]
  );

  const effectiveMyWork = myWorkDraft ?? selfMember?.currentWork ?? '';

  const stats = useMemo(() => {
    const total = members.length;
    const active = members.filter((m) => m.status === 'active').length;
    const invited = members.filter((m) => m.status === 'invited').length;
    const inactive = members.filter((m) => m.status === 'inactive').length;
    return { total, active, invited, inactive };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      const matchesSearch =
        !q ||
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        (member.profession ?? '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || member.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [members, searchQuery, statusFilter]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || statusFilter !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Team Members
            </h1>
            <Badge
              variant="secondary"
              className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200"
            >
              {teamQuery.isLoading ? '—' : stats.total}
            </Badge>
          </div>
          <p className="text-sm text-slate-500">
            Manage agency collaborators, roles, client assignments, and account access.
          </p>
        </div>

        {isAgencyAdmin && (
          <Button
            onClick={() => setInviteOpen(true)}
            className="bg-blue-600 text-white hover:bg-blue-700 shadow-xs"
          >
            <UserPlus className="mr-1.5 h-4 w-4" />
            Invite Team Member
          </Button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="border-slate-200 bg-white shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Members</p>
              {teamQuery.isLoading ? (
                <Skeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</p>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Active</p>
              {teamQuery.isLoading ? (
                <Skeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-bold text-emerald-700">{stats.active}</p>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Invited</p>
              {teamQuery.isLoading ? (
                <Skeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-bold text-amber-700">{stats.invited}</p>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Inactive</p>
              {teamQuery.isLoading ? (
                <Skeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-bold text-slate-600">{stats.inactive}</p>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
              <XCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* My Current Work (shown when logged in as team_member) */}
      {!isAgencyAdmin && selfMember && (
        <Card className="border-blue-200 bg-blue-50/40 shadow-none">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-blue-600" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    My Current Work
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Write what you are currently working on (e.g. &quot;Video edit kar raha hu for Jho&quot;, &quot;Image design in progress&quot;).
                </p>
              </div>
              {selfMember.currentWorkUpdatedAt && (
                <span className="text-[11px] text-slate-500">
                  Last updated: {formatJoinedDate(selfMember.currentWorkUpdatedAt)}
                </span>
              )}
            </div>
            {selfMember.assignedWork && (
              <div className="mt-3 rounded-lg border border-blue-200 bg-white px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                  Assigned by Admin
                </p>
                <p className="mt-0.5 text-sm font-medium text-slate-800">
                  {selfMember.assignedWork}
                </p>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateWorkMutation.mutate({
                  memberId: selfMember._id,
                  currentWork: effectiveMyWork,
                });
              }}
              className="mt-3 flex flex-col gap-2 sm:flex-row"
            >
              <Input
                value={effectiveMyWork}
                onChange={(e) => setMyWorkDraft(e.target.value)}
                placeholder="e.g. Main Jho company ki reel video edit kar raha hu..."
                className="flex-1 bg-white border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                disabled={updateWorkMutation.isPending}
              />
              <Button
                type="submit"
                disabled={updateWorkMutation.isPending}
                className="bg-blue-600 text-white hover:bg-blue-700 shrink-0"
              >
                {updateWorkMutation.isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Save Update
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters & Search */}
      <Card className="border-slate-200 bg-white shadow-none">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or profession..."
                className="pl-9 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value ?? 'all')}
              >
                <SelectTrigger className="w-[150px] border-slate-200 bg-white text-slate-700">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="invited">Invited</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="text-slate-500 hover:text-slate-800"
                >
                  Clear
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Team Members Table */}
      <Card className="border-slate-200 bg-white shadow-none overflow-hidden">
        {teamQuery.isLoading ? (
          <div className="p-6 space-y-4">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="hidden h-5 w-32 md:block" />
                <Skeleton className="hidden h-4 w-24 sm:block" />
              </div>
            ))}
          </div>
        ) : teamQuery.isError ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <XCircle className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              Unable to load team members
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Something went wrong while fetching your agency team. Please try again.
            </p>
            <Button
              variant="outline"
              onClick={() => teamQuery.refetch()}
              className="mt-4 border-slate-200 text-slate-700"
            >
              Retry
            </Button>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              {hasActiveFilters ? 'No matching team members' : 'No team members yet'}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {hasActiveFilters
                ? 'Try adjusting your search query or role and status filters.'
                : 'Invite your first team member to start collaborating on client campaigns.'}
            </p>
            {hasActiveFilters ? (
              <Button
                variant="outline"
                onClick={clearFilters}
                className="mt-4 border-slate-200 text-slate-700"
              >
                Reset Filters
              </Button>
            ) : (
              isAgencyAdmin && (
                <Button
                  onClick={() => setInviteOpen(true)}
                  className="mt-4 bg-blue-600 text-white hover:bg-blue-700"
                >
                  <UserPlus className="mr-1.5 h-4 w-4" />
                  Invite Team Member
                </Button>
              )
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredMembers.map((member) => {
              const statusInfo = STATUS_CONFIG[member.status] ?? STATUS_CONFIG.active;
              const assignedClients = member.assignedClients ?? [];
              const isSelf = currentUser?._id === member._id;
              const canToggle =
                isAgencyAdmin && member.role === 'team_member' && !isSelf;
              const isBusy = togglingId === member._id;
              const nextStatus = member.status === 'inactive' ? 'active' : 'inactive';
              const isExpanded = Boolean(expandedMembers[member._id]);

              return (
                <div key={member._id} className="bg-white transition-colors">
                  {/* Clickable Card Header (No horizontal scroll) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleExpandMember(member._id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleExpandMember(member._id);
                      }
                    }}
                    className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/70 sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <Avatar className="h-10 w-10 shrink-0 border border-slate-200">
                        {member.avatar && (
                          <AvatarImage src={member.avatar} alt={member.name} />
                        )}
                        <AvatarFallback className="bg-blue-50 text-xs font-semibold text-blue-700">
                          {getInitials(member.name)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {member.name}
                          </p>
                          {isSelf && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              You
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {member.profession && (
                            <Badge
                              variant="outline"
                              className="border-indigo-200 bg-indigo-50 px-2 py-0 text-[11px] font-medium text-indigo-700"
                            >
                              {member.profession}
                            </Badge>
                          )}
                          <Badge
                            variant="outline"
                            className="border-slate-200 bg-slate-50 px-2 py-0 text-[11px] font-medium text-slate-700"
                          >
                            {ROLE_LABELS[member.role] ?? member.role}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn(
                              'px-2 py-0 text-[11px] font-medium',
                              statusInfo.badgeClass
                            )}
                          >
                            <span
                              className={cn(
                                'mr-1.5 h-1.5 w-1.5 rounded-full',
                                statusInfo.dotClass
                              )}
                            />
                            {statusInfo.label}
                          </Badge>
                          {member.currentWork && (
                            <span className="truncate max-w-[260px] text-xs font-medium text-emerald-700">
                              • Working on: {member.currentWork}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-blue-600 transition-transform duration-200 hover:bg-blue-50',
                        isExpanded && 'rotate-45 text-slate-500'
                      )}
                    >
                      <Plus className="h-5 w-5" />
                    </span>
                  </div>

                  {/* Expanded Details Panel */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-5">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                        <div className="space-y-3 md:col-span-8">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {/* Assigned Work by Admin */}
                            <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Assigned Work (By Admin)
                              </p>
                              {member.assignedWork ? (
                                <div className="mt-1 space-y-0.5">
                                  <p className="text-xs font-medium text-slate-800 whitespace-normal break-words">
                                    {member.assignedWork}
                                  </p>
                                  {member.assignedWorkAt && (
                                    <p className="text-[11px] text-slate-400">
                                      Assigned {formatJoinedDate(member.assignedWorkAt)}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className="mt-1 text-xs text-slate-400">
                                  No work assigned
                                </p>
                              )}
                            </div>

                            {/* Current Work by Member */}
                            <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                  Current Work (By Member)
                                </p>
                                {isSelf && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setEditingWorkMember(member);
                                      setDialogWorkInput(member.currentWork ?? '');
                                    }}
                                    className="h-6 border-slate-200 px-2 text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                                  >
                                    <Pencil className="mr-1 h-3 w-3" />
                                    Edit
                                  </Button>
                                )}
                              </div>
                              {member.currentWork ? (
                                <div className="mt-1 space-y-0.5">
                                  <p className="text-xs font-medium text-slate-800 whitespace-normal break-words">
                                    {member.currentWork}
                                  </p>
                                  {member.currentWorkUpdatedAt && (
                                    <p className="text-[11px] text-slate-400">
                                      Updated {formatJoinedDate(member.currentWorkUpdatedAt)}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className="mt-1 text-xs text-slate-400">
                                  Not updated yet
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Assigned Clients */}
                          <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Assigned Clients
                            </p>
                            {assignedClients.length === 0 ? (
                              <p className="mt-1 text-xs text-slate-400">
                                No clients assigned
                              </p>
                            ) : (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {assignedClients.map((client) => (
                                  <Badge
                                    key={client._id}
                                    variant="secondary"
                                    className="bg-slate-100 text-slate-700 font-normal"
                                  >
                                    {client.name}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Meta & Admin Actions */}
                        <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200/80 bg-white p-3.5 md:col-span-4">
                          <div className="space-y-1.5 text-xs">
                            <div>
                              <span className="text-slate-400">Joined:</span>{' '}
                              <span className="font-semibold text-slate-800">
                                {formatJoinedDate(member.createdAt)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400">Profession:</span>{' '}
                              <span className="font-semibold text-slate-800">
                                {member.profession || 'Not specified'}
                              </span>
                            </div>
                          </div>

                          {canToggle && (
                            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setAssigningWorkMember(member);
                                  setAssignWorkInput(member.assignedWork ?? '');
                                }}
                                className="h-8 border-blue-200 text-xs font-medium text-blue-700 hover:bg-blue-50"
                              >
                                <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
                                Assign Work
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() =>
                                  toggleStatusMutation.mutate({ member, nextStatus })
                                }
                                className={cn(
                                  'h-8 text-xs font-medium',
                                  nextStatus === 'active'
                                    ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                    : 'border-slate-200 text-slate-700 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200'
                                )}
                              >
                                {isBusy ? (
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : nextStatus === 'active' ? (
                                  <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                                ) : (
                                  <UserMinus className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                {nextStatus === 'active' ? 'Activate' : 'Deactivate'}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={removeMutation.isPending}
                                onClick={() => setMemberToRemove(member)}
                                className="h-8 border-rose-200 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2 className="mr-1 h-3.5 w-3.5" />
                                Remove
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <InviteTeamDialog open={inviteOpen} onOpenChange={setInviteOpen} />

      <Dialog
        open={!!assigningWorkMember}
        onOpenChange={(open) => {
          if (!open) setAssigningWorkMember(null);
        }}
      >
        <DialogContent className="sm:max-w-md border-slate-200 bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Assign Work to {assigningWorkMember?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Assign a task or work instruction for this team member (e.g. &quot;Edit 2 reels for Jho&quot;).
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!assigningWorkMember) return;
              assignWorkMutation.mutate({
                memberId: assigningWorkMember._id,
                assignedWork: assignWorkInput,
              });
            }}
            className="space-y-4"
          >
            <Input
              value={assignWorkInput}
              onChange={(e) => setAssignWorkInput(e.target.value)}
              placeholder="e.g. Jho company ki reel video edit karni hai"
              disabled={assignWorkMutation.isPending}
              className="border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssigningWorkMember(null)}
                disabled={assignWorkMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={assignWorkMutation.isPending}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                {assignWorkMutation.isPending ? 'Assigning...' : 'Assign Work'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editingWorkMember}
        onOpenChange={(open) => {
          if (!open) setEditingWorkMember(null);
        }}
      >
        <DialogContent className="sm:max-w-md border-slate-200 bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Update Current Work
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Write what you are currently working on so your admin can see your progress.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editingWorkMember) return;
              updateWorkMutation.mutate({
                memberId: editingWorkMember._id,
                currentWork: dialogWorkInput,
              });
            }}
            className="space-y-4"
          >
            <Input
              value={dialogWorkInput}
              onChange={(e) => setDialogWorkInput(e.target.value)}
              placeholder="e.g. Video edit kar raha hu for Jho"
              disabled={updateWorkMutation.isPending}
              className="border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingWorkMember(null)}
                disabled={updateWorkMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateWorkMutation.isPending}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                {updateWorkMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!memberToRemove}
        onOpenChange={(open) => {
          if (!open) setMemberToRemove(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove team member?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove{' '}
              <span className="font-semibold text-slate-900">
                {memberToRemove?.name}
              </span>{' '}
              from your agency and unassign them from all clients. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={removeMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (memberToRemove) {
                  removeMutation.mutate(memberToRemove);
                }
              }}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              {removeMutation.isPending ? 'Removing...' : 'Remove Member'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
