'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  LayoutGrid,
  List,
  Loader2,
  MoreVertical,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import api from '@/lib/axios';
import { resolveAvatarUrl } from '@/lib/avatar';
import { cn } from '@/utils/cn';
import { useAuthStore } from '@/store/authStore';
import type { UserRole } from '@/types';
import { teamApi } from '@/services/api';
import { CsvImportDialog } from '@/components/common/CsvImportDialog';
import { InviteTeamDialog } from '@/components/team/InviteTeamDialog';
import {
  AssignWorkDialog,
  EditCurrentWorkDialog,
  RemoveMemberDialog,
} from '@/components/team/TeamDialogs';
import { TeamMemberCard } from '@/components/team/TeamMemberCard';
import {
  ROLE_LABELS,
  STATUS_CONFIG,
  type TeamMember,
  formatJoinedDate,
  getInitials,
} from '@/components/team/teamHelpers';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

export default function TeamPage() {
  const currentUser = useAuthStore((state) => state.user);
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const isAgencyAdmin =
    isSuperAdmin || currentUser?.role === 'agency_admin';
  const isManager = currentUser?.role === 'manager';
  const canAccessTeam = isAgencyAdmin || isManager;
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [importOpen, setImportOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteMode, setInviteMode] = useState<'invite' | 'manual'>('invite');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [changingRoleId, setChangingRoleId] = useState<string | null>(null);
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
    enabled: canAccessTeam,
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

  const updateRoleMutation = useMutation({
    mutationFn: async ({
      member,
      role,
    }: {
      member: TeamMember;
      role: UserRole;
    }) => {
      const res = await api.patch(`/team/${member._id}`, { role });
      return res.data;
    },
    onMutate: ({ member }) => {
      setChangingRoleId(member._id);
    },
    onSuccess: (_data, { member, role }) => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success(`${member.name}'s role updated to ${ROLE_LABELS[role] ?? role}`);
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
          'Failed to update team member role'
      );
    },
    onSettled: () => {
      setChangingRoleId(null);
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

  const members = useMemo(() => {
    const raw = Array.isArray(teamQuery.data) ? teamQuery.data : [];
    return raw.filter((m) =>
      currentUser?.role === 'super_admin'
        ? m.role !== 'super_admin'
        : m.role !== 'super_admin' && m.role !== 'agency_admin'
    );
  }, [teamQuery.data, currentUser?.role]);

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

  if (!canAccessTeam) {
    return (
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
            Access Restricted
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[#546359]">
            Team directory is only accessible to agency admins and managers.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Team Members
            </h1>
            <Badge
              variant="secondary"
              className="rounded-full bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-semibold text-[#244530] border border-[#d5ded1]"
            >
              {teamQuery.isLoading ? '—' : stats.total}
            </Badge>
          </div>
          <p className="text-sm text-[#546359]">
            {isManager
              ? 'View team members assigned to you, their workload, and profiles.'
              : 'Manage agency collaborators, roles, client assignments, and account access.'}
          </p>
        </div>

        {isAgencyAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setImportOpen(true)}
              className="border-[#d5ded1] bg-[#fefffb] font-semibold text-[#1d2d22] hover:bg-[#f7f9f3]"
            >
              <Upload className="mr-1.5 h-4 w-4 text-[#244530]" />
              Import CSV
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setInviteMode('manual');
                setInviteOpen(true);
              }}
              className="border-[#d5ded1] bg-[#fefffb] font-semibold text-[#1d2d22] hover:bg-[#f7f9f3]"
            >
              <UserPlus className="mr-1.5 h-4 w-4 text-[#244530]" />
              Add Employee
            </Button>
            <Button
              onClick={() => {
                setInviteMode('invite');
                setInviteOpen(true);
              }}
              className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074] shadow-xs"
            >
              <UserPlus className="mr-1.5 h-4 w-4" />
              Invite Team Member
            </Button>
          </div>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-[#546359]">Total Members</p>
              {teamQuery.isLoading ? (
                <Skeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-bold text-[#1d2d22]">{stats.total}</p>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#e7f0e3] text-[#244530]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-[#546359]">Active</p>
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

        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-[#546359]">Invited</p>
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

        <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-[#546359]">Inactive</p>
              {teamQuery.isLoading ? (
                <Skeleton className="mt-1.5 h-7 w-12" />
              ) : (
                <p className="mt-1 text-2xl font-bold text-[#546359]">{stats.inactive}</p>
              )}
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-[#546359]">
              <XCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* My Current Work (shown when logged in as team_member) */}
      {!isAgencyAdmin && selfMember && (
        <Card className="gap-0 border-[#d5ded1] bg-[#e7f0e3] py-0">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[#244530]" />
                  <h2 className="text-sm font-semibold text-[#1d2d22]">
                    My Current Work
                  </h2>
                </div>
                <p className="text-xs text-[#546359]">
                  Write what you are currently working on (e.g. &quot;Video edit kar raha hu for Jho&quot;, &quot;Image design in progress&quot;).
                </p>
              </div>
              {selfMember.currentWorkUpdatedAt && (
                <span className="text-[11px] text-[#546359]">
                  Last updated: {formatJoinedDate(selfMember.currentWorkUpdatedAt)}
                </span>
              )}
            </div>
            {selfMember.assignedWork && (
              <div className="mt-3 rounded-lg border border-[#d5ded1] bg-[#fefffb] px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#244530]">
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
                className="flex-1 bg-[#fefffb] border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
                disabled={updateWorkMutation.isPending}
              />
              <Button
                type="submit"
                disabled={updateWorkMutation.isPending}
                className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074] shrink-0"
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
      <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or profession..."
                className="pl-9 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value ?? 'all')}
              >
                <SelectTrigger className="w-[150px] border-[#e1e6dc] bg-[#fefffb] text-slate-700">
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
                  className="text-[#546359] hover:text-slate-800"
                >
                  Clear
                </Button>
              )}

              <div className="inline-flex rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    viewMode === 'table'
                      ? 'bg-[#fefffb] text-[#1d2d22] shadow-2xs'
                      : 'text-[#546359] hover:text-[#1d2d22]'
                  )}
                  aria-label="Table view"
                >
                  <List className="h-3.5 w-3.5" />
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    viewMode === 'cards'
                      ? 'bg-[#fefffb] text-[#1d2d22] shadow-2xs'
                      : 'text-[#546359] hover:text-[#1d2d22]'
                  )}
                  aria-label="Cards view"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Cards
                </button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Team Members Table */}
      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none overflow-hidden">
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
            <h3 className="mt-3 text-base font-semibold text-[#1d2d22]">
              Unable to load team members
            </h3>
            <p className="mt-1 max-w-sm text-sm text-[#546359]">
              Something went wrong while fetching your agency team. Please try again.
            </p>
            <Button
              variant="outline"
              onClick={() => teamQuery.refetch()}
              className="mt-4 border-[#e1e6dc] text-slate-700"
            >
              Retry
            </Button>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530]">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#1d2d22]">
              {hasActiveFilters ? 'No matching team members' : 'No team members yet'}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-[#546359]">
              {hasActiveFilters
                ? 'Try adjusting your search query or role and status filters.'
                : isManager
                  ? 'No team members are assigned to report to you yet.'
                  : 'Invite your first team member to start collaborating on client campaigns.'}
            </p>
            {hasActiveFilters ? (
              <Button
                variant="outline"
                onClick={clearFilters}
                className="mt-4 border-[#e1e6dc] text-slate-700"
              >
                Reset Filters
              </Button>
            ) : (
              isAgencyAdmin && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setInviteMode('manual');
                      setInviteOpen(true);
                    }}
                    className="border-[#d5ded1] bg-[#fefffb] font-semibold text-[#1d2d22] hover:bg-[#f7f9f3]"
                  >
                    <UserPlus className="mr-1.5 h-4 w-4 text-[#244530]" />
                    Add Employee
                  </Button>
                  <Button
                    onClick={() => {
                      setInviteMode('invite');
                      setInviteOpen(true);
                    }}
                    className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                  >
                    <UserPlus className="mr-1.5 h-4 w-4" />
                    Invite Team Member
                  </Button>
                </div>
              )
            )}
          </div>
        ) : viewMode === 'table' ? (
          <Table>
            <TableHeader className="border-b border-[#e1e6dc] bg-[#f7f9f3]">
              <TableRow className="border-[#e1e6dc] hover:bg-transparent">
                <TableHead className="py-3 pl-5 pr-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Employee ID
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Name
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Email
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  User Role
                </TableHead>
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Department
                </TableHead>
                {isAgencyAdmin && (
                  <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    HR (₹/hr)
                  </TableHead>
                )}
                <TableHead className="px-3 py-3 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Status
                </TableHead>
                <TableHead className="py-3 pl-3 pr-5 text-right text-xs font-semibold uppercase tracking-wider text-[#546359]">
                  Action
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMembers.map((member) => {
                const isSelf = currentUser?._id === member._id;
                const canManageMember =
                  !isSelf &&
                  member.role !== 'super_admin' &&
                  (isSuperAdmin ||
                    (currentUser?.role === 'agency_admin' &&
                      member.role !== 'agency_admin'));
                const statusInfo = STATUS_CONFIG[member.status] ?? STATUS_CONFIG.active;
                const isRoleBusy = changingRoleId === member._id;
                const isBusy = togglingId === member._id;

                return (
                  <TableRow
                    key={member._id}
                    className="border-[#e1e6dc] transition-colors hover:bg-[#f7f9f3]/80"
                  >
                    <TableCell className="whitespace-nowrap py-3.5 pl-5 pr-3 text-xs font-medium text-[#546359] tabular-nums">
                      {member.employeeNumber ?? '—'}
                    </TableCell>
                    <TableCell className="max-w-[240px] px-3 py-3.5">
                      <Link
                        href={`/team/${member.publicId || member._id}`}
                        className="group flex items-center gap-3"
                      >
                        <Avatar className="h-9 w-9 shrink-0 border border-[#e1e6dc]">
                          {member.avatar && (
                            <AvatarImage
                              src={resolveAvatarUrl(member.avatar)}
                              alt={member.name}
                            />
                          )}
                          <AvatarFallback className="bg-[#e7f0e3] text-xs font-semibold text-[#244530]">
                            {getInitials(member.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate font-semibold text-[#1d2d22] group-hover:text-[#244530]">
                              {member.name}
                            </p>
                            {isSelf && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-[#546359]">
                                You
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-[#546359]">
                            {member.profession || ROLE_LABELS[member.role] || member.role}
                          </p>
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-[220px] px-3 py-3.5 text-xs text-slate-700">
                      <span className="block truncate">{member.email}</span>
                    </TableCell>
                    <TableCell className="px-3 py-3.5">
                      {canManageMember ? (
                        <Select
                          value={member.role}
                          disabled={isRoleBusy}
                          onValueChange={(val) => {
                            if (val && val !== member.role) {
                              updateRoleMutation.mutate({
                                member,
                                role: val as UserRole,
                              });
                            }
                          }}
                        >
                          <SelectTrigger className="h-8 w-[165px] border-[#e1e6dc] bg-[#fefffb] text-xs font-medium text-slate-700">
                            <SelectValue>
                              {ROLE_LABELS[member.role] ?? member.role}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {isSuperAdmin && (
                              <SelectItem value="agency_admin">Admin</SelectItem>
                            )}
                            <SelectItem value="manager">Manager (SMM / SME)</SelectItem>
                            <SelectItem value="editor_designer">
                              Editor / Designer
                            </SelectItem>
                            <SelectItem value="team_member">
                              Employee
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-xs font-medium text-[#546359]">
                          {ROLE_LABELS[member.role] ?? member.role}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-3.5 text-xs text-[#546359]">
                      {member.department || '—'}
                    </TableCell>
                    {isAgencyAdmin && (
                      <TableCell className="whitespace-nowrap px-3 py-3.5 text-xs font-semibold text-[#1d2d22] tabular-nums">
                        {member.hourlyRate && member.hourlyRate > 0
                          ? `₹${member.hourlyRate}`
                          : '—'}
                      </TableCell>
                    )}
                    <TableCell className="px-3 py-3.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          'whitespace-nowrap px-2.5 py-0.5 text-[11px] font-medium',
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
                    </TableCell>
                    <TableCell className="py-3.5 pl-3 pr-5 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-[#546359] hover:bg-slate-100 hover:text-[#1d2d22]"
                              aria-label={`Actions for ${member.name}`}
                            />
                          }
                        >
                          <MoreVertical className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem
                            onClick={() =>
                              (window.location.href = `/team/${member.publicId || member._id}`)
                            }
                          >
                            <Eye className="h-4 w-4 text-[#546359]" />
                            View Profile
                          </DropdownMenuItem>
                          {isAgencyAdmin && (
                            <DropdownMenuItem
                              onClick={() => {
                                setAssigningWorkMember(member);
                                setAssignWorkInput(member.assignedWork ?? '');
                              }}
                            >
                              <Briefcase className="h-4 w-4 text-[#244530]" />
                              Assign Work
                            </DropdownMenuItem>
                          )}
                          {(isSelf || isAgencyAdmin) && (
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingWorkMember(member);
                                setDialogWorkInput(member.currentWork ?? '');
                              }}
                            >
                              <Clock className="h-4 w-4 text-[#546359]" />
                              Edit Current Work
                            </DropdownMenuItem>
                          )}
                          {canManageMember && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={isBusy}
                                onClick={() =>
                                  toggleStatusMutation.mutate({
                                    member,
                                    nextStatus:
                                      member.status === 'active'
                                        ? 'inactive'
                                        : 'active',
                                  })
                                }
                              >
                                {member.status === 'active' ? (
                                  <>
                                    <XCircle className="h-4 w-4 text-amber-600" />
                                    Deactivate
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                    Activate
                                  </>
                                )}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                disabled={removeMutation.isPending}
                                onClick={() => setMemberToRemove(member)}
                              >
                                <Trash2 className="h-4 w-4" />
                                Remove Member
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="divide-y divide-[#e1e6dc]">
            {filteredMembers.map((member) => {
              const isSelf = currentUser?._id === member._id;
              const canManageMember =
                !isSelf &&
                member.role !== 'super_admin' &&
                (isSuperAdmin ||
                  (currentUser?.role === 'agency_admin' &&
                    member.role !== 'agency_admin'));

              return (
                <TeamMemberCard
                  key={member._id}
                  member={member}
                  isSelf={isSelf}
                  isSuperAdmin={isSuperAdmin}
                  canManageMember={canManageMember}
                  isExpanded={Boolean(expandedMembers[member._id])}
                  isBusy={togglingId === member._id}
                  isRoleBusy={changingRoleId === member._id}
                  isRemoving={removeMutation.isPending}
                  onToggleExpand={() => toggleExpandMember(member._id)}
                  onEditCurrentWork={() => {
                    setEditingWorkMember(member);
                    setDialogWorkInput(member.currentWork ?? '');
                  }}
                  onAssignWork={() => {
                    setAssigningWorkMember(member);
                    setAssignWorkInput(member.assignedWork ?? '');
                  }}
                  onChangeRole={(role) =>
                    updateRoleMutation.mutate({ member, role })
                  }
                  onToggleStatus={(nextStatus) =>
                    toggleStatusMutation.mutate({ member, nextStatus })
                  }
                  onRequestRemove={() => setMemberToRemove(member)}
                />
              );
            })}
          </div>
        )}
      </Card>

      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Employees from CSV"
        description="Upload a CSV file with your team members. Existing members (by email or name) are skipped automatically."
        sampleFileName="employees-sample.csv"
        sampleHeaders={['Employee', 'Email', 'Role', 'Designation', 'Department', 'Mobile', 'Employee ID']}
        sampleRows={[
          ['Priya Verma', 'priya@company.com', 'Employee', 'Graphic Designer', 'Design', '+91 9876543210', '55'],
          ['Rahul Sharma', 'rahul@company.com', 'Manager', 'Social Media Manager', 'Social Media', '', '56'],
        ]}
        onImport={async (rows) => {
          const res = await teamApi.bulkImport(rows);
          return res?.data ?? res;
        }}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['team'] });
        }}
      />

      <InviteTeamDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        initialMode={inviteMode}
      />

      <AssignWorkDialog
        member={assigningWorkMember}
        value={assignWorkInput}
        isPending={assignWorkMutation.isPending}
        onChange={setAssignWorkInput}
        onClose={() => setAssigningWorkMember(null)}
        onSubmit={(memberId, assignedWork) =>
          assignWorkMutation.mutate({ memberId, assignedWork })
        }
      />

      <EditCurrentWorkDialog
        member={editingWorkMember}
        value={dialogWorkInput}
        isPending={updateWorkMutation.isPending}
        onChange={setDialogWorkInput}
        onClose={() => setEditingWorkMember(null)}
        onSubmit={(memberId, currentWork) =>
          updateWorkMutation.mutate({ memberId, currentWork })
        }
      />

      <RemoveMemberDialog
        member={memberToRemove}
        isPending={removeMutation.isPending}
        onClose={() => setMemberToRemove(null)}
        onConfirm={(member) => removeMutation.mutate(member)}
      />
    </div>
  );
}
