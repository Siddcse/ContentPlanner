'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  AlertCircle,
  ArrowRight,
  FolderKanban,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { importsApi, postsApi } from '@/services/api';
import type { Post } from '@/types';

interface ImportBatchItem {
  _id: string;
  campaignName?: string;
  fileName?: string;
  dateRange?: string;
  totalPosts?: number;
  createdAt?: string;
}

interface ProjectSummary {
  id: string;
  name: string;
  dateRange: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  progressPct: number;
  href: string;
}

function isTaskCompleted(post: Post): boolean {
  return (
    post.workStatus === 'approved' ||
    post.status === 'published' ||
    post.status === 'scheduled' ||
    post.status === 'approved'
  );
}

export default function ClientProjectsPage() {
  const postsQuery = useQuery({
    queryKey: ['client-projects-posts'],
    queryFn: () => postsApi.getPosts({ limit: 200, sort: '-scheduledDate' }),
  });

  const batchesQuery = useQuery({
    queryKey: ['client-projects-batches'],
    queryFn: async () => {
      const res = await importsApi.getBatches();
      return (res?.data || []) as ImportBatchItem[];
    },
  });

  const posts: Post[] = useMemo(() => {
    const raw = postsQuery.data?.data ?? postsQuery.data?.posts ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [postsQuery.data]);

  const batches: ImportBatchItem[] = useMemo(
    () => (Array.isArray(batchesQuery.data) ? batchesQuery.data : []),
    [batchesQuery.data]
  );

  const projects: ProjectSummary[] = useMemo(() => {
    const list: ProjectSummary[] = [];
    const batchMap = new Map<string, Post[]>();
    const unbatchedPosts: Post[] = [];

    for (const post of posts) {
      const bId =
        post.importBatchId && typeof post.importBatchId === 'object'
          ? (post.importBatchId as { _id?: string })._id
          : post.importBatchId;
      if (bId) {
        const key = String(bId);
        if (!batchMap.has(key)) batchMap.set(key, []);
        batchMap.get(key)!.push(post);
      } else {
        unbatchedPosts.push(post);
      }
    }

    for (const batch of batches) {
      const batchPosts = batchMap.get(String(batch._id)) || [];
      const totalTasks = batchPosts.length || batch.totalPosts || 0;
      const completedTasks = batchPosts.filter(isTaskCompleted).length;
      const inProgressTasks = batchPosts.filter(
        (p) => p.workStatus === 'in_progress'
      ).length;
      const pendingTasks = Math.max(0, totalTasks - completedTasks - inProgressTasks);
      const progressPct =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      list.push({
        id: batch._id,
        name:
          batch.campaignName?.trim() ||
          batch.fileName?.replace(/\.(html|htm)$/i, '') ||
          'Monthly Project',
        dateRange:
          batch.dateRange ||
          (batch.createdAt ? format(parseISO(batch.createdAt), 'MMMM yyyy') : 'Monthly Plan'),
        totalTasks,
        completedTasks,
        inProgressTasks,
        pendingTasks,
        progressPct,
        href: `/client-posts?batchId=${batch._id}`,
      });
    }

    const monthBuckets = new Map<string, Post[]>();
    for (const post of unbatchedPosts) {
      const dateRef = post.scheduledDate || post.createdAt;
      let key = 'unscheduled';
      if (dateRef) {
        try {
          key = format(parseISO(dateRef), 'yyyy-MM');
        } catch {
          key = 'unscheduled';
        }
      }
      if (!monthBuckets.has(key)) monthBuckets.set(key, []);
      monthBuckets.get(key)!.push(post);
    }

    for (const [monthKey, monthPosts] of Array.from(monthBuckets.entries()).sort((a, b) =>
      b[0].localeCompare(a[0])
    )) {
      let label = 'General Tasks';
      if (monthKey !== 'unscheduled') {
        try {
          label = `${format(parseISO(`${monthKey}-01`), 'MMMM yyyy')} Work`;
        } catch {
          label = monthKey;
        }
      }
      const totalTasks = monthPosts.length;
      const completedTasks = monthPosts.filter(isTaskCompleted).length;
      const inProgressTasks = monthPosts.filter(
        (p) => p.workStatus === 'in_progress'
      ).length;
      const pendingTasks = Math.max(0, totalTasks - completedTasks - inProgressTasks);
      const progressPct =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      list.push({
        id: `month-${monthKey}`,
        name: label,
        dateRange:
          monthKey !== 'unscheduled'
            ? format(parseISO(`${monthKey}-01`), 'MMM yyyy')
            : 'Ongoing',
        totalTasks,
        completedTasks,
        inProgressTasks,
        pendingTasks,
        progressPct,
        href:
          monthKey !== 'unscheduled'
            ? `/client-posts?month=${monthKey}`
            : '/client-posts',
      });
    }

    return list;
  }, [posts, batches]);

  if (postsQuery.isError) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
          Unable to load projects
        </h2>
        <Button
          variant="outline"
          onClick={() => postsQuery.refetch()}
          className="mt-4 gap-2"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(29,45,34,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
            My Projects (Monthly Work)
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            All monthly content plans and campaigns delivered for your brand.
          </p>
        </div>
        <Badge
          variant="outline"
          className="w-fit border-[#d5ded1] bg-[#e7f0e3] px-3 py-1 text-xs font-semibold text-[#244530]"
        >
          {projects.length} Total Projects
        </Badge>
      </div>

      {postsQuery.isLoading || batchesQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card className="border-[#e1e6dc] bg-[#fefffb]">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <FolderKanban className="h-10 w-10 text-[#9ca89f]" />
            <p className="mt-3 text-base font-semibold text-[#1d2d22]">
              No projects found
            </p>
            <p className="mt-1 text-sm text-[#546359]">
              Your monthly work projects will appear here once created by your agency.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((proj) => (
            <Card
              key={proj.id}
              className="flex flex-col justify-between border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)] transition-colors hover:border-[#c8dec0]"
            >
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e7f0e3] text-[#244530]">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="line-clamp-1 font-semibold text-[#1d2d22]">
                        {proj.name}
                      </h3>
                      <p className="text-xs text-[#546359]">{proj.dateRange}</p>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className="shrink-0 border-[#d5ded1] bg-[#e7f0e3] text-xs font-semibold text-[#244530]"
                  >
                    {proj.progressPct}%
                  </Badge>
                </div>

                <Progress value={proj.progressPct} className="h-2 bg-[#eef2ea]" />

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-2.5 text-center text-xs">
                  <div>
                    <p className="font-bold tabular-nums text-[#1d2d22]">
                      {proj.totalTasks}
                    </p>
                    <p className="text-[10px] text-[#546359]">Total Tasks</p>
                  </div>
                  <div>
                    <p className="font-bold tabular-nums text-amber-700">
                      {proj.inProgressTasks}
                    </p>
                    <p className="text-[10px] text-[#546359]">In Progress</p>
                  </div>
                  <div>
                    <p className="font-bold tabular-nums text-[#244530]">
                      {proj.completedTasks}
                    </p>
                    <p className="text-[10px] text-[#546359]">Completed</p>
                  </div>
                </div>

                <Link
                  href={proj.href}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#244530] hover:underline"
                >
                  Open Project Tasks
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
