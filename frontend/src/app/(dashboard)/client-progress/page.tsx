'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  ChevronRight,
  Radio,
  Search,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import type { Client } from '@/types';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

interface CompanyStatRow {
  client: Pick<Client, '_id' | 'publicId' | 'name' | 'companyName' | 'logo'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  overdue: number;
  progressPct: number;
}

export default function ClientProgressPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [progressFilter, setProgressFilter] = useState('all');

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'client-progress'],
    queryFn: () => workApi.getMonitoring({ includeTasks: 'false' }),
  });

  const data = monitoringQuery.data?.data;
  const companyStats: CompanyStatRow[] = useMemo(
    () => data?.companyStats ?? [],
    [data?.companyStats]
  );

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companyStats.filter((row) => {
      if (clientFilter !== 'all' && row.client._id !== clientFilter) {
        return false;
      }
      if (q) {
        const companyName = (row.client.companyName || '').toLowerCase();
        const clientName = (row.client.name || '').toLowerCase();
        if (!companyName.includes(q) && !clientName.includes(q)) {
          return false;
        }
      }
      if (progressFilter === 'on_track') return row.total > 0 && row.progressPct >= 75;
      if (progressFilter === 'in_progress') return row.inProgress > 0 || row.submitted > 0;
      if (progressFilter === 'overdue') return row.overdue > 0;
      if (progressFilter === 'no_tasks') return row.total === 0;
      return true;
    });
  }, [companyStats, clientFilter, search, progressFilter]);

  const summary = useMemo(() => {
    return filteredCompanies.reduce(
      (acc, row) => {
        acc.totalTasks += row.total;
        acc.approved += row.approved;
        acc.active += row.inProgress + row.submitted;
        acc.overdue += row.overdue;
        return acc;
      },
      { totalTasks: 0, approved: 0, active: 0, overdue: 0 }
    );
  }, [filteredCompanies]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-semibold text-[#244530]">
            <Building2 className="h-3.5 w-3.5" />
            Client-wise Progress
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            Company &amp; Client Progress
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Filter client companies and click any company card to open its full report, team, and work analysis page.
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
              placeholder="Search company or client..."
              className="pl-9"
            />
          </div>

          <ClientFilterSelect
            clients={companyStats.map((row) => row.client)}
            value={clientFilter}
            onValueChange={setClientFilter}
            allLabel="All Companies"
            searchPlaceholder="Search company..."
            emptyText="No company found."
            className="sm:w-full"
          />

          <Select
            value={progressFilter}
            onValueChange={(v) => setProgressFilter(v ?? 'all')}
          >
            <SelectTrigger className="w-full">
              <SelectValue>
                {progressFilter === 'all'
                  ? 'All Progress States'
                  : progressFilter === 'on_track'
                    ? 'On Track (75%+)'
                    : progressFilter === 'in_progress'
                      ? 'Active / In Review'
                      : progressFilter === 'overdue'
                        ? 'Has Overdue'
                        : 'No Tasks'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Progress States</SelectItem>
              <SelectItem value="on_track">On Track (75%+)</SelectItem>
              <SelectItem value="in_progress">Active / In Review</SelectItem>
              <SelectItem value="overdue">Has Overdue</SelectItem>
              <SelectItem value="no_tasks">No Tasks</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Summary Strip */}
      {!monitoringQuery.isLoading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-[#546359]">Companies</p>
              <p className="mt-1 text-2xl font-bold text-[#1d2d22] tabular-nums">
                {filteredCompanies.length}
              </p>
            </CardContent>
          </Card>
          <Card className="border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-[#546359]">Total Tasks</p>
              <p className="mt-1 text-2xl font-bold text-[#1d2d22] tabular-nums">
                {summary.totalTasks}
              </p>
            </CardContent>
          </Card>
          <Card className="border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-[#546359]">Active / In Review</p>
              <p className="mt-1 text-2xl font-bold text-[#244530] tabular-nums">
                {summary.active}
              </p>
            </CardContent>
          </Card>
          <Card className="border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
            <CardContent className="p-4">
              <p className="text-xs font-medium text-[#546359]">Overdue</p>
              <p
                className={`mt-1 text-2xl font-bold tabular-nums ${
                  summary.overdue > 0 ? 'text-red-600' : 'text-[#1d2d22]'
                }`}
              >
                {summary.overdue}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Company Progress Table */}
      {monitoringQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : filteredCompanies.length === 0 ? (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            No companies match the selected filters.
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 overflow-hidden border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-xs text-[#546359]">
                <tr>
                  <th className="px-4 py-3.5 font-semibold uppercase tracking-wider">Company</th>
                  <th className="min-w-[200px] px-4 py-3.5 font-semibold uppercase tracking-wider">
                    Completion
                  </th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Tasks</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Active</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">In Review</th>
                  <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Overdue</th>
                  <th className="w-10 px-3 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e6dc]">
                {filteredCompanies.map((row) => {
                  const displayName = row.client.companyName || row.client.name;
                  const clientRouteId = row.client.publicId || row.client._id;
                  const openClientDetails = () => {
                    if (typeof window !== 'undefined') {
                      window.sessionStorage.setItem('sf_client_progress_id', clientRouteId);
                    }
                    router.push('/client-progress/details');
                  };
                  return (
                    <tr
                      key={row.client._id}
                      role="button"
                      tabIndex={0}
                      onClick={openClientDetails}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openClientDetails();
                        }
                      }}
                      className="group cursor-pointer transition-colors hover:bg-[#f7f9f3]/80"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <ClientLogo
                            logo={row.client.logo}
                            name={displayName}
                            sizeClassName="h-10 w-10 shrink-0 rounded-xl"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold text-[#1d2d22]">
                              {displayName}
                            </p>
                            {row.client.companyName && row.client.name !== row.client.companyName && (
                              <p className="truncate text-xs text-[#546359]">
                                {row.client.name}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <Progress value={row.progressPct} className="h-2 w-28 shrink-0" />
                          <span className="text-xs font-semibold text-[#244530] tabular-nums">
                            {row.progressPct}%
                          </span>
                          <span className="text-xs text-[#546359] tabular-nums">
                            ({row.approved}/{row.total})
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-sm font-bold text-[#1d2d22] tabular-nums">
                        {row.total}
                      </td>
                      <td className="px-3 py-3.5 text-sm font-medium text-[#546359] tabular-nums">
                        {row.pending}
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
                        <span
                          className={`rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${
                            row.overdue > 0
                              ? 'bg-red-50 text-red-600'
                              : 'bg-slate-100 text-[#546359]'
                          }`}
                        >
                          {row.overdue}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <ChevronRight className="ml-auto h-4 w-4 text-[#546359] transition-transform group-hover:translate-x-0.5" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
