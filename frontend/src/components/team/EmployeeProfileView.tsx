'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Award,
  Briefcase,
  ClipboardList,
  Clock,
  ExternalLink,
  Info,
  Maximize2,
  MoreHorizontal,
  Pencil,
  TrendingUp,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { teamApi } from '@/services/api';
import { resolveAvatarUrl } from '@/lib/avatar';
import { useAuthStore } from '@/store/authStore';
import type { EmployeeDetail, User } from '@/types';
import {
  ROLE_LABELS,
  STATUS_CONFIG,
  formatJoinedDate,
  getInitials,
} from '@/components/team/teamHelpers';
import { EditEmployeeDialog } from '@/components/team/EditEmployeeDialog';
import { AssignWorkDialog } from '@/components/team/TeamDialogs';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip as UiTooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/utils/cn';

const TASK_CHART_COLORS: Record<string, string> = {
  Pending: '#94a3b8',
  'In Progress': '#244530',
  Submitted: '#eab308',
  Approved: '#10b981',
  'Changes Req.': '#f97316',
  Rejected: '#ef4444',
};

function formatDateSafe(dateStr?: string | null): string {
  if (!dateStr) return '--';
  try {
    return format(parseISO(dateStr), 'dd-MM-yyyy');
  } catch {
    return '--';
  }
}

function formatDateTimeSafe(dateStr?: string | null): string {
  if (!dateStr) return 'Never';
  try {
    return format(parseISO(dateStr), 'dd-MM-yyyy hh:mm a');
  } catch {
    return 'Never';
  }
}

function getWorkAnniversaryText(dateStr?: string | null): string {
  if (!dateStr) return '--';
  try {
    const joined = parseISO(dateStr);
    if (Number.isNaN(joined.getTime())) return '--';
    const now = new Date();
    let next = new Date(now.getFullYear(), joined.getMonth(), joined.getDate());
    if (next < now) {
      next = new Date(now.getFullYear() + 1, joined.getMonth(), joined.getDate());
    }
    if (
      next.getDate() === now.getDate() &&
      next.getMonth() === now.getMonth()
    ) {
      return 'Today!';
    }
    return `${formatDistanceToNowStrict(next)} from now`;
  } catch {
    return '--';
  }
}

function getCountryFlag(country?: string): string {
  if (!country) return '';
  const c = country.trim().toLowerCase();
  if (c === 'india' || c === 'in') return '🇮🇳';
  if (c === 'united states' || c === 'usa' || c === 'us') return '🇺🇸';
  if (c === 'united kingdom' || c === 'uk' || c === 'gb') return '🇬🇧';
  if (c === 'uae' || c === 'united arab emirates') return '🇦🇪';
  if (c === 'canada' || c === 'ca') return '🇨🇦';
  if (c === 'australia' || c === 'au') return '🇦🇺';
  return '';
}

interface EmployeeProfileViewProps {
  employeeId: string;
  isSelfProfileRoute?: boolean;
}

export function EmployeeProfileView({
  employeeId: id,
  isSelfProfileRoute = false,
}: EmployeeProfileViewProps) {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const isAdmin =
    isSuperAdmin || currentUser?.role === 'agency_admin';

  const [editOpen, setEditOpen] = useState(false);
  const [assignWorkOpen, setAssignWorkOpen] = useState(false);
  const [assignWorkInput, setAssignWorkInput] = useState('');

  const memberQuery = useQuery<{ data: EmployeeDetail }>({
    queryKey: ['team', 'member', id],
    queryFn: () => teamApi.getMember(id),
    enabled: Boolean(id),
  });

  const teamListQuery = useQuery<User[]>({
    queryKey: ['team'],
    queryFn: async () => {
      const res = await teamApi.getTeam();
      const payload = res?.data ?? res;
      return Array.isArray(payload) ? payload : [];
    },
    enabled: isAdmin,
  });

  const member = memberQuery.data?.data;
  const teamMembers: User[] = Array.isArray(teamListQuery.data)
    ? teamListQuery.data
    : [];

  const updateMemberMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      teamApi.updateMember(member?._id || id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team', 'member', id] });
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success('Employee profile updated');
      setEditOpen(false);
      setAssignWorkOpen(false);
    },
    onError: (err: unknown) => {
      const e = err as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      toast.error(
        e?.response?.data?.error ||
          e?.response?.data?.message ||
          e?.message ||
          'Failed to update employee'
      );
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (nextStatus: 'active' | 'inactive') => {
      if (nextStatus === 'inactive') {
        return teamApi.deactivateMember(member?._id || id);
      }
      return teamApi.updateMember(member?._id || id, { status: 'active' });
    },
    onSuccess: (_data, nextStatus) => {
      queryClient.invalidateQueries({ queryKey: ['team', 'member', id] });
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success(
        nextStatus === 'active'
          ? `${member?.name} activated`
          : `${member?.name} deactivated`
      );
    },
    onError: (err: unknown) => {
      const e = err as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      toast.error(
        e?.response?.data?.error ||
          e?.response?.data?.message ||
          e?.message ||
          'Failed to update status'
      );
    },
  });

  const taskSummary = member?.taskSummary;
  const chartData = useMemo(() => {
    if (!taskSummary) return [];
    return [
      { name: 'Pending', value: taskSummary.pending },
      { name: 'In Progress', value: taskSummary.inProgress },
      { name: 'Submitted', value: taskSummary.submitted },
      { name: 'Approved', value: taskSummary.approved },
      { name: 'Changes Req.', value: taskSummary.changesRequested },
      { name: 'Rejected', value: taskSummary.rejected },
    ].filter((item) => item.value > 0);
  }, [taskSummary]);

  if (!id || memberQuery.isLoading) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-9 w-40" />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <Skeleton className="h-52 w-full rounded-xl" />
            <Skeleton className="h-80 w-full rounded-xl" />
          </div>
          <div className="space-y-5 lg:col-span-5">
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (memberQuery.isError || !member) {
    return (
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
            Employee not found
          </h2>
          <p className="mt-1 max-w-sm text-sm text-[#546359]">
            We could not load this employee&apos;s profile. They may have been removed or you may not have access.
          </p>
          <Link href={isSelfProfileRoute ? '/dashboard' : '/team'} className="mt-4">
            <Button variant="outline" className="border-[#e1e6dc]">
              <ArrowLeft className="mr-2 h-4 w-4" />
              {isSelfProfileRoute ? 'Back to Dashboard' : 'Back to Team'}
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const statusInfo = STATUS_CONFIG[member.status] ?? STATUS_CONFIG.active;
  const reportingTo =
    member.reportingTo && typeof member.reportingTo === 'object'
      ? member.reportingTo
      : null;
  const reportingTeam = member.reportingTeam ?? [];
  const assignedClients = member.assignedClients ?? [];
  const hoursLogged = Math.round((member.totalWorkSeconds || 0) / 3600);
  const workSessionsCount = member.workSessions?.length || 0;
  const revisionsAndOverdue =
    (taskSummary?.changesRequested || 0) + (taskSummary?.overdue || 0);
  const isSelf = currentUser?._id === member._id;
  const showTeamBreadcrumb =
    !isSelfProfileRoute && !isSelf && (isAdmin || currentUser?.role === 'manager');
  const canManageMember =
    isAdmin &&
    !isSelf &&
    member.role !== 'super_admin' &&
    (isSuperAdmin || member.role !== 'agency_admin');
  const canEditProfile = isAdmin || isSelf;
  const countryFlag = getCountryFlag(member.country);

  const profileRows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: 'Employee ID',
      value:
        typeof member.employeeNumber === 'number'
          ? String(member.employeeNumber)
          : '--',
    },
    { label: 'Full Name', value: member.name },
    {
      label: 'Designation',
      value: member.profession || '--',
    },
    {
      label: 'Department',
      value: member.department || '--',
    },
    {
      label: 'Gender',
      value: member.gender || '--',
    },
    {
      label: 'Work Anniversary',
      value: getWorkAnniversaryText(member.joiningDate || member.createdAt),
    },
    {
      label: 'Date of Birth',
      value: formatDateSafe(member.dateOfBirth),
    },
    {
      label: 'Email',
      value: (
        <a
          href={`mailto:${member.email}`}
          className="text-[#244530] hover:underline"
        >
          {member.email}
        </a>
      ),
    },
    {
      label: 'Phone',
      value: member.phone || '--',
    },
    {
      label: 'Location',
      value: member.location || member.country || '--',
    },
    {
      label: 'Skills',
      value: member.skills || '--',
    },
  ];

  return (
    <TooltipProvider>
      <div className="space-y-5">
        {/* Top Breadcrumb & Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-[#546359]">
            <Link
              href={showTeamBreadcrumb ? '/team' : '/dashboard'}
              className="inline-flex items-center gap-1.5 font-medium text-[#244530] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              {showTeamBreadcrumb ? 'Team' : 'Dashboard'}
            </Link>
            <span>/</span>
            <span className="font-semibold text-[#1d2d22]">
              {isSelf || isSelfProfileRoute ? 'My Profile' : member.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Link href={`/employee-progress/${member.publicId || member._id}`}>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-[#d5ded1] bg-[#fefffb] text-xs font-semibold text-[#244530] hover:bg-[#e7f0e3]"
                >
                  <TrendingUp className="mr-1.5 h-3.5 w-3.5" />
                  Work Progression
                </Button>
              </Link>
            )}
            {isSelf ? (
              <Link href="/settings">
                <Button
                  size="sm"
                  className="bg-[#244530] text-xs font-semibold text-white hover:bg-[#1d2d22]"
                >
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  Edit Profile
                </Button>
              </Link>
            ) : canEditProfile ? (
              <Button
                size="sm"
                onClick={() => setEditOpen(true)}
                className="bg-[#244530] text-xs font-semibold text-white hover:bg-[#1d2d22]"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit Profile
              </Button>
            ) : null}
          </div>
        </div>

        {/* Main 2-Column Dashboard Grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT COLUMN */}
          <div className="space-y-5 lg:col-span-7">
            {/* 1. Hero Profile & KPI Card */}
            <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
              <CardContent className="p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <Avatar className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[#e1e6dc] after:rounded-xl">
                      {member.avatar && (
                        <AvatarImage
                          src={resolveAvatarUrl(member.avatar)}
                          alt={member.name}
                          className="rounded-xl object-cover"
                        />
                      )}
                      <AvatarFallback className="rounded-xl bg-[#e7f0e3] text-xl font-bold text-[#244530]">
                        {getInitials(member.name)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-lg font-bold text-[#1d2d22] sm:text-xl">
                          {member.salutation ? `${member.salutation} ` : ''}
                          {member.name}
                        </h1>
                        {countryFlag && (
                          <span title={member.country} className="text-base">
                            {countryFlag}
                          </span>
                        )}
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
                      </div>

                      <p className="text-xs font-medium text-[#546359] sm:text-sm">
                        {member.profession ||
                          (member.role === 'super_admin' ? 'CEO' : 'Team Member')}
                        {member.department ? ` • ${member.department}` : ''}
                        {' | '}
                        User Role: {ROLE_LABELS[member.role] ?? member.role}
                      </p>

                      <p className="text-xs text-slate-400">
                        Last login at {formatDateTimeSafe(member.lastLogin)}
                      </p>
                    </div>
                  </div>

                  {(canEditProfile || canManageMember) && (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0 text-[#546359] hover:bg-[#f7f9f3]"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        }
                      />
                      <DropdownMenuContent align="end" className="w-48">
                        {isSelf ? (
                          <DropdownMenuItem render={<Link href="/settings" />}>
                            <Pencil className="mr-2 h-3.5 w-3.5" />
                            Edit Profile in Settings
                          </DropdownMenuItem>
                        ) : canEditProfile ? (
                          <DropdownMenuItem onClick={() => setEditOpen(true)}>
                            <Pencil className="mr-2 h-3.5 w-3.5" />
                            Edit Profile Details
                          </DropdownMenuItem>
                        ) : null}
                        {isAdmin && (
                          <>
                            <DropdownMenuItem
                              onClick={() => {
                                setAssignWorkInput(member.assignedWork || '');
                                setAssignWorkOpen(true);
                              }}
                            >
                              <ClipboardList className="mr-2 h-3.5 w-3.5" />
                              Assign Work
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              render={
                                <Link
                                  href={`/employee-progress/${member.publicId || member._id}`}
                                />
                              }
                            >
                              <TrendingUp className="mr-2 h-3.5 w-3.5" />
                              Work Progression
                            </DropdownMenuItem>
                          </>
                        )}
                        {canManageMember && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() =>
                                toggleStatusMutation.mutate(
                                  member.status === 'inactive'
                                    ? 'active'
                                    : 'inactive'
                                )
                              }
                            >
                              {member.status === 'inactive' ? (
                                <>
                                  <UserCheck className="mr-2 h-3.5 w-3.5 text-emerald-600" />
                                  Activate Employee
                                </>
                              ) : (
                                <>
                                  <UserMinus className="mr-2 h-3.5 w-3.5 text-amber-600" />
                                  Deactivate Employee
                                </>
                              )}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>

                {/* 4-Column KPI Strip */}
                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#e1e6dc] pt-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs font-medium text-[#546359]">Open Tasks</p>
                    <p className="mt-1 text-xl font-bold text-[#1d2d22]">
                      {taskSummary?.openTasks ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#546359]">
                      Assigned Clients
                    </p>
                    <p className="mt-1 text-xl font-bold text-[#1d2d22]">
                      {assignedClients.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#546359]">
                      Hours Logged
                    </p>
                    <p className="mt-1 text-xl font-bold text-[#1d2d22]">
                      {hoursLogged}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#546359]">
                      Overdue Tasks
                    </p>
                    <p className="mt-1 text-xl font-bold text-[#1d2d22]">
                      {taskSummary?.overdue ?? 0}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 2. Profile Info Card */}
            <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold text-[#1d2d22]">
                  Profile Info
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="divide-y divide-[#f0f3ec]">
                  {profileRows.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-1 gap-1 py-2.5 text-sm sm:grid-cols-12 sm:gap-4"
                    >
                      <span className="text-xs font-medium text-[#546359] sm:col-span-4 sm:text-sm">
                        {row.label}
                      </span>
                      <span className="break-words text-sm font-medium text-[#1d2d22] sm:col-span-8">
                        {row.value}
                      </span>
                    </div>
                  ))}
                  {member.portfolioUrl && (
                    <div className="grid grid-cols-1 gap-1 py-2.5 text-sm sm:grid-cols-12 sm:gap-4">
                      <span className="text-xs font-medium text-[#546359] sm:col-span-4 sm:text-sm">
                        Portfolio
                      </span>
                      <span className="sm:col-span-8">
                        <a
                          href={member.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-medium text-[#244530] hover:underline"
                        >
                          View Portfolio / LinkedIn
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </span>
                    </div>
                  )}
                </div>
                {member.bio && (
                  <div className="mt-3 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                      About
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#1d2d22]">
                      {member.bio}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 3. Work & Assigned Clients Card */}
            <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-[#1d2d22]">
                  <Briefcase className="h-4 w-4 text-[#244530]" />
                  Work &amp; Assigned Clients
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                      Assigned Work (By Admin)
                    </p>
                    {member.assignedWork ? (
                      <div className="mt-1 space-y-0.5">
                        <p className="text-xs font-medium text-[#1d2d22]">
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

                  <div className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#546359]">
                      Current Work (By Member)
                    </p>
                    {member.currentWork ? (
                      <div className="mt-1 space-y-0.5">
                        <p className="text-xs font-medium text-[#1d2d22]">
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

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#546359]">
                    Assigned Clients ({assignedClients.length})
                  </p>
                  {assignedClients.length === 0 ? (
                    <p className="text-xs text-slate-400">No clients assigned</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {assignedClients.map((client) => (
                        <Link
                          key={client._id}
                          href={`/clients/${client.publicId || client._id}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-1.5 text-xs font-medium text-[#1d2d22] transition-colors hover:border-[#d5ded1] hover:bg-[#e7f0e3]"
                        >
                          <ClientLogo
                            name={client.companyName || client.name}
                            logo={client.logo}
                            sizeClassName="h-5 w-5 rounded-full"
                          />
                          <span>{client.companyName || client.name}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* RIGHT COLUMN */}
          <div className="space-y-5 lg:col-span-5">
            {/* 4. Appreciation Card */}
            <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold text-[#1d2d22]">
                  Appreciation
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                <Award className="h-7 w-7 text-slate-400" />
                <p className="mt-2 text-xs font-medium text-slate-400">
                  - No record found. -
                </p>
              </CardContent>
            </Card>

            {/* 5. Reporting To & Reporting Team Card */}
            <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
              <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-[#546359]">
                    Reporting To
                  </p>
                  {reportingTo ? (
                    <Link
                      href={`/team/${reportingTo.publicId || reportingTo._id}`}
                      className="mt-2.5 flex items-center gap-2.5 rounded-lg p-1 -ml-1 transition-colors hover:bg-[#f7f9f3]"
                    >
                      <Avatar className="h-9 w-9 border border-[#e1e6dc]">
                        {reportingTo.avatar && (
                          <AvatarImage
                            src={resolveAvatarUrl(reportingTo.avatar)}
                            alt={reportingTo.name}
                          />
                        )}
                        <AvatarFallback className="bg-[#e7f0e3] text-xs font-semibold text-[#244530]">
                          {getInitials(reportingTo.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#1d2d22]">
                          {reportingTo.name}
                        </p>
                        <p className="truncate text-[11px] text-[#546359]">
                          {reportingTo.profession ||
                            ROLE_LABELS[reportingTo.role] ||
                            reportingTo.role}
                        </p>
                      </div>
                    </Link>
                  ) : (
                    <p className="mt-2.5 text-sm text-slate-400">--</p>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium text-[#546359]">
                    Reporting Team
                  </p>
                  {reportingTeam.length === 0 ? (
                    <p className="mt-2.5 text-sm text-slate-400">--</p>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {reportingTeam.slice(0, 3).map((rep) => (
                        <Link
                          key={rep._id}
                          href={`/team/${rep.publicId || rep._id}`}
                          className="flex items-center gap-2 rounded-lg p-1 -ml-1 transition-colors hover:bg-[#f7f9f3]"
                        >
                          <Avatar className="h-7 w-7 border border-[#e1e6dc]">
                            {rep.avatar && (
                              <AvatarImage
                                src={resolveAvatarUrl(rep.avatar)}
                                alt={rep.name}
                              />
                            )}
                            <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                              {getInitials(rep.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#1d2d22]">
                              {rep.name}
                            </p>
                            <p className="truncate text-[10px] text-[#546359]">
                              {rep.profession || ROLE_LABELS[rep.role]}
                            </p>
                          </div>
                        </Link>
                      ))}
                      {reportingTeam.length > 3 && (
                        <p className="text-[11px] font-medium text-[#244530]">
                          +{reportingTeam.length - 3} more
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 6. Two Mini KPI Cards */}
            <div className="grid grid-cols-2 gap-4">
              <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-[#1d2d22]">
                      <span>Work Sessions</span>
                      <UiTooltip>
                        <TooltipTrigger className="text-slate-400 hover:text-[#244530]">
                          <Info className="h-3.5 w-3.5" />
                        </TooltipTrigger>
                        <TooltipContent>
                          Total logged work timer sessions
                        </TooltipContent>
                      </UiTooltip>
                    </div>
                    <p className="mt-2 text-lg font-bold text-[#244530]">
                      {workSessionsCount}
                    </p>
                  </div>
                  <Clock className="h-5 w-5 text-slate-400" />
                </CardContent>
              </Card>

              <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-[#1d2d22]">
                      <span>Revisions / Due</span>
                      <UiTooltip>
                        <TooltipTrigger className="text-slate-400 hover:text-[#244530]">
                          <Info className="h-3.5 w-3.5" />
                        </TooltipTrigger>
                        <TooltipContent>
                          Tasks with changes requested or past deadline
                        </TooltipContent>
                      </UiTooltip>
                    </div>
                    <p className="mt-2 text-lg font-bold text-[#244530]">
                      {revisionsAndOverdue}
                    </p>
                  </div>
                  <Activity className="h-5 w-5 text-slate-400" />
                </CardContent>
              </Card>
            </div>

            {/* 7. Tasks Donut Chart Card */}
            <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-none">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-base font-bold text-[#1d2d22]">
                  Tasks
                </CardTitle>
                {isAdmin && (
                  <Link
                    href={`/employee-progress/${member.publicId || member._id}`}
                    title="Open full task progression"
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-[#f7f9f3] hover:text-[#244530]"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </Link>
                )}
              </CardHeader>
              <CardContent>
                {chartData.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <Users className="h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-xs text-slate-400">
                      No tasks assigned yet
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={chartData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={82}
                            paddingAngle={2}
                          >
                            {chartData.map((entry) => (
                              <Cell
                                key={entry.name}
                                fill={TASK_CHART_COLORS[entry.name] || '#244530'}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#fefffb',
                              borderColor: '#e1e6dc',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-[#f0f3ec] pt-3">
                      {chartData.map((entry) => (
                        <div
                          key={entry.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-1.5 text-[#546359]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                backgroundColor:
                                  TASK_CHART_COLORS[entry.name] || '#244530',
                              }}
                            />
                            {entry.name}
                          </span>
                          <span className="font-semibold text-[#1d2d22]">
                            {entry.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Modals */}
        <EditEmployeeDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          member={member}
          teamMembers={teamMembers}
          isPending={updateMemberMutation.isPending}
          onSubmit={(payload) => updateMemberMutation.mutate(payload)}
        />

        <AssignWorkDialog
          member={assignWorkOpen ? member : null}
          value={assignWorkInput}
          isPending={updateMemberMutation.isPending}
          onChange={setAssignWorkInput}
          onClose={() => setAssignWorkOpen(false)}
          onSubmit={(_memberId, assignedWork) =>
            updateMemberMutation.mutate({ assignedWork })
          }
        />
      </div>
    </TooltipProvider>
  );
}
