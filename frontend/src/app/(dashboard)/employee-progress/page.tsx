'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Radio, Search, Users } from 'lucide-react';
import { workApi } from '@/services/api';
import { resolveAvatarUrl } from '@/lib/avatar';
import { getInitials } from '@/components/clients/clientHelpers';
import type { User } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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

interface EmployeeStatRow {
  employee: Pick<User, '_id' | 'publicId' | 'name' | 'email' | 'profession' | 'role' | 'avatar'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

export default function EmployeeProgressPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'employee-progress'],
    queryFn: () => workApi.getMonitoring({ includeTasks: 'false' }),
  });

  const data = monitoringQuery.data?.data;
  const employeeStats: EmployeeStatRow[] = useMemo(
    () => data?.employeeStats ?? [],
    [data?.employeeStats]
  );

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employeeStats.filter((row) => {
      if (roleFilter === 'designers') {
        if (
          row.employee.role !== 'editor_designer' &&
          row.employee.role !== 'team_member'
        ) {
          return false;
        }
      } else if (roleFilter === 'managers') {
        if (row.employee.role !== 'manager') {
          return false;
        }
      }

      if (statusFilter === 'active' && row.inProgress === 0) return false;
      if (statusFilter === 'overdue' && row.overdue === 0) return false;

      if (q) {
        const name = (row.employee.name || '').toLowerCase();
        const email = (row.employee.email || '').toLowerCase();
        const prof = (row.employee.profession || '').toLowerCase();
        if (!name.includes(q) && !email.includes(q) && !prof.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [employeeStats, roleFilter, statusFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-semibold text-[#244530]">
            <Users className="h-3.5 w-3.5" />
            Employees Progression
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            Team &amp; Designer Progression
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Track individual workload, active tasks, approvals, and overdue items across the team.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
          Live Sync Active
        </span>
      </div>

      {/* Filters */}
      <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee or role..."
              className="pl-9"
            />
          </div>

          <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v ?? 'all')}>
            <SelectTrigger className="w-full">
              <SelectValue>
                {roleFilter === 'all'
                  ? 'All Roles'
                  : roleFilter === 'designers'
                    ? 'Designers / Editors'
                    : 'Managers'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="designers">Designers / Editors</SelectItem>
              <SelectItem value="managers">Managers</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? 'all')}>
            <SelectTrigger className="w-full">
              <SelectValue>
                {statusFilter === 'all'
                  ? 'All Workloads'
                  : statusFilter === 'active'
                    ? 'Has Active Tasks'
                    : 'Has Overdue'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Workloads</SelectItem>
              <SelectItem value="active">Has Active Tasks</SelectItem>
              <SelectItem value="overdue">Has Overdue</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {monitoringQuery.isLoading ? (
        <Card className="gap-0 overflow-hidden border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-xs text-[#546359]">
                <tr>
                  <th className="px-4 py-3.5 font-semibold uppercase tracking-wider">Employee</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Total Tasks</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">In Progress</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending Review</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Completed</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Rejected</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Overdue</th>
                  <th className="w-10 px-3 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e6dc]">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 shrink-0 rounded-full bg-[#e3e9de]" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-36 bg-[#e3e9de]" />
                          <Skeleton className="h-3 w-24 bg-[#eef2ea]" />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-4 w-8 bg-[#e3e9de]" />
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-4 w-10 bg-[#e3e9de]" />
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-6 w-10 rounded-full bg-[#e3e9de]" />
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-6 w-10 rounded-full bg-[#e3e9de]" />
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-6 w-10 rounded-full bg-[#e3e9de]" />
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-6 w-10 rounded-full bg-[#e3e9de]" />
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-6 w-10 rounded-full bg-[#e3e9de]" />
                    </td>
                    <td className="px-3 py-3.5">
                      <Skeleton className="h-4 w-4 bg-[#eef2ea]" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : filteredEmployees.length === 0 ? (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            No employees match the selected filters.
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 overflow-hidden border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-xs text-[#546359]">
                <tr>
                  <th className="px-4 py-3.5 font-semibold uppercase tracking-wider">Employee</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Total Tasks</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">In Progress</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending Review</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Completed</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Rejected</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Overdue</th>
                  <th className="w-10 px-3 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e6dc]">
                {filteredEmployees.map((row) => (
                  <tr
                    key={row.employee._id}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      router.push(`/employee-progress/${row.employee.publicId || row.employee._id}`)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        router.push(`/employee-progress/${row.employee.publicId || row.employee._id}`);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-[#f7f9f3]/80"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 shrink-0 border border-[#d5ded1]">
                          {resolveAvatarUrl(row.employee.avatar) && (
                            <AvatarImage
                              src={resolveAvatarUrl(row.employee.avatar)}
                              alt={row.employee.name}
                            />
                          )}
                          <AvatarFallback className="bg-[#e7f0e3] text-sm font-bold text-[#244530]">
                            {getInitials(row.employee.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="text-[15px] font-semibold text-[#1d2d22]">{row.employee.name}</p>
                          <p className="text-xs text-[#546359]">
                            {row.employee.profession || row.employee.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-sm font-medium text-[#546359] tabular-nums">
                      {row.pending}
                    </td>
                    <td className="px-3 py-3.5 text-sm font-bold text-[#1d2d22] tabular-nums">
                      {row.total}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-full bg-[#e7f0e3] px-3 py-1 text-sm font-semibold text-[#244530] tabular-nums">
                        {row.inProgress}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 tabular-nums">
                        {row.submitted}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 tabular-nums">
                        {row.approved}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600 tabular-nums">
                        {row.rejected}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600 tabular-nums">
                        {row.overdue}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-right text-slate-400">
                      <ChevronRight className="inline-block h-4 w-4" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
