'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  Radio,
  Search,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { ClientFilterSelect } from '@/components/common/ClientFilterSelect';
import type { Client } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  client: Pick<Client, '_id' | 'name' | 'companyName' | 'logo'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  overdue: number;
  progressPct: number;
}

export default function ClientProgressPage() {
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [progressFilter, setProgressFilter] = useState('all');

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring', 'client-progress'],
    queryFn: () => workApi.getMonitoring({}),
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
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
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
            <SelectTrigger>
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

      {/* Company Progress Cards */}
      {monitoringQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : filteredCompanies.length === 0 ? (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="py-12 text-center text-sm text-[#546359]">
            No companies match the selected filters.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredCompanies.map((row) => {
            const displayName = row.client.companyName || row.client.name;
            return (
              <Link
                key={row.client._id}
                href={`/client-progress/${row.client._id}`}
                className="block focus:outline-none"
              >
                <Card className="group h-full cursor-pointer border-[#e1e6dc] bg-[#fefffb] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#244530]/40 hover:shadow-md">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <ClientLogo
                          logo={row.client.logo}
                          name={displayName}
                          sizeClassName="h-11 w-11 rounded-xl"
                        />
                        <div className="min-w-0">
                          <CardTitle className="truncate text-base text-[#1d2d22]">
                            {displayName}
                          </CardTitle>
                          {row.client.companyName && row.client.name !== row.client.companyName && (
                            <p className="truncate text-xs text-[#546359]">
                              {row.client.name}
                            </p>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-[#d5ded1] bg-[#e7f0e3] text-xs font-semibold text-[#244530]"
                      >
                        {row.progressPct}%
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="flex justify-between text-[#546359]">
                      <span>Completion ({row.approved}/{row.total})</span>
                      <span className="font-semibold text-[#1d2d22]">{row.total} tasks</span>
                    </div>
                    <Progress value={row.progressPct} className="h-2" />
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Badge variant="outline">Pending: {row.pending}</Badge>
                      <Badge variant="outline" className="border-[#d5ded1] bg-[#e7f0e3] text-[#244530]">
                        Active: {row.inProgress}
                      </Badge>
                      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                        Review: {row.submitted}
                      </Badge>
                      {row.overdue > 0 && (
                        <Badge className="bg-rose-100 text-rose-700">
                          Overdue: {row.overdue}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-[#e1e6dc] pt-2 text-[11px] font-medium text-[#244530]">
                      <span className="inline-flex items-center gap-1">
                        <BarChart3 className="h-3.5 w-3.5" />
                        Open Report &amp; Team Details
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
