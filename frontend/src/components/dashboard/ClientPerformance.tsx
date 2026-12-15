'use client';

import Link from 'next/link';
import { ArrowRight, UserPlus, Users } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export interface ClientReportItem {
  clientId: string;
  clientName: string;
  companyName?: string;
  totalPosts: number;
  publishedPosts?: number;
  approvedPosts?: number;
}

interface ClientPerformanceProps {
  clients?: ClientReportItem[];
  loading?: boolean;
}

function getClientInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function ClientPerformance({
  clients = [],
  loading = false,
}: ClientPerformanceProps) {
  const maxPosts = clients.reduce((max, c) => Math.max(max, c.totalPosts), 0);

  return (
    <Card className="gap-0 border border-[#e1e6dc] bg-[#fefffb] py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0">
      <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-[#e1e6dc] px-6 py-4">
        <div className="min-w-0">
          <CardTitle className="text-base font-semibold tracking-tight text-[#1d2d22]">
            Client Content Distribution
          </CardTitle>
          <CardDescription className="mt-0.5 text-xs text-[#546359]">
            Post volume and approval progress by client
          </CardDescription>
        </div>
        <Link
          href="/clients"
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#244530] transition-colors hover:bg-[#e7f0e3] hover:text-[#244530]"
        >
          <span>All clients</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="divide-y divide-[#e1e6dc] px-6 py-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2 py-3.5">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <Skeleton className="h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        ) : clients.length === 0 ? (
          <div className="p-6">
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-4 py-8 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#d5ded1]">
                <Users className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No client content data yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#546359]">
                Onboard your first client and start creating posts to track per-client output.
              </p>
              <Link
                href="/clients?new=true"
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#ddf78c] px-3 text-xs font-medium font-semibold text-[#1d2d22] shadow-xs transition-colors hover:bg-[#d2f074]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Client</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#e1e6dc]">
            {clients.slice(0, 6).map((client) => {
              const hasBreakdown =
                typeof client.publishedPosts === 'number' ||
                typeof client.approvedPosts === 'number';
              const completed =
                (client.publishedPosts ?? 0) + (client.approvedPosts ?? 0);
              const percentage = hasBreakdown
                ? client.totalPosts > 0
                  ? Math.round((completed / client.totalPosts) * 100)
                  : 0
                : maxPosts > 0
                  ? Math.round((client.totalPosts / maxPosts) * 100)
                  : 0;

              return (
                <Link
                  key={client.clientId}
                  href={`/clients/${client.clientId}`}
                  className="block px-6 py-3.5 transition-colors hover:bg-[#f7f9f3]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e7f0e3] text-[11px] font-semibold text-[#244530] ring-1 ring-[#d5ded1]">
                        {getClientInitials(client.clientName)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1d2d22]">
                          {client.clientName}
                        </p>
                        {client.companyName &&
                          client.companyName !== client.clientName && (
                            <p className="truncate text-[11px] text-[#546359]">
                              {client.companyName}
                            </p>
                          )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                        {client.totalPosts}{' '}
                        {client.totalPosts === 1 ? 'post' : 'posts'}
                      </span>
                      <span className="w-9 text-right text-[11px] font-semibold text-[#546359]">
                        {percentage}%
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#244530] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
