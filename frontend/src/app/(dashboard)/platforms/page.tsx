'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { reportsApi } from '@/services/api';
import { PLATFORMS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface PlatformReportRow {
  platform: string;
  totalPosts: number;
  publishedPosts?: number;
  scheduledPosts?: number;
  pendingPosts?: number;
}

const PLATFORM_META: Record<
  string,
  { description: string; badgeClass: string; accentClass: string }
> = {
  instagram: {
    description: 'Visual storytelling, reels, carousels, and community engagement.',
    badgeClass: 'border-pink-200 bg-pink-50 text-pink-700',
    accentClass: 'bg-pink-500',
  },
  facebook: {
    description: 'Brand updates, community posts, events, and promotional campaigns.',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-700',
    accentClass: 'bg-blue-600',
  },
  linkedin: {
    description: 'Thought leadership, B2B insights, case studies, and company news.',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-700',
    accentClass: 'bg-sky-600',
  },
  twitter: {
    description: 'Real-time updates, product announcements, and short-form threads.',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-800',
    accentClass: 'bg-slate-900',
  },
  youtube: {
    description: 'Long-form tutorials, product demos, shorts, and video series.',
    badgeClass: 'border-red-200 bg-red-50 text-red-700',
    accentClass: 'bg-red-600',
  },
};

export default function PlatformsPage() {
  const platformsQuery = useQuery({
    queryKey: ['reports', 'platforms', 'all'],
    queryFn: () => reportsApi.getPlatforms(),
  });

  const rows: PlatformReportRow[] = platformsQuery.data?.data ?? [];
  const statsByPlatform = new Map(rows.map((r) => [r.platform, r]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Social Media Platforms
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor content distribution and manage planning across your supported social channels.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => platformsQuery.refetch()}
            disabled={platformsQuery.isFetching}
            className="h-9 gap-1.5"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', platformsQuery.isFetching && 'animate-spin')}
            />
            Refresh
          </Button>
          <Link
            href="/posts/new"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Content Plan
          </Link>
        </div>
      </div>

      {/* Platform Cards Grid */}
      {platformsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {PLATFORMS.map((platform) => {
            const stats = statsByPlatform.get(platform.value);
            const meta = PLATFORM_META[platform.value] ?? {
              description: 'Manage content plans for this social media platform.',
              badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
              accentClass: 'bg-blue-600',
            };

            const total = stats?.totalPosts ?? 0;
            const published = stats?.publishedPosts ?? 0;
            const scheduled = stats?.scheduledPosts ?? 0;
            const pending = stats?.pendingPosts ?? 0;

            return (
              <Card
                key={platform.value}
                className="flex flex-col justify-between border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-md"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn('h-3 w-3 rounded-full', meta.accentClass)}
                      />
                      <CardTitle className="text-lg font-semibold text-slate-900">
                        {platform.label}
                      </CardTitle>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn('rounded-full text-[11px] font-medium', meta.badgeClass)}
                    >
                      Active
                    </Badge>
                  </div>
                  <CardDescription className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    {meta.description}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 text-indigo-500" />
                      <div>
                        <p className="text-[11px] text-slate-500">Total Plans</p>
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {total}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      <div>
                        <p className="text-[11px] text-slate-500">Published</p>
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {published}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-3.5 w-3.5 text-sky-500" />
                      <div>
                        <p className="text-[11px] text-slate-500">Scheduled</p>
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {scheduled}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      <div>
                        <p className="text-[11px] text-slate-500">Pending</p>
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {pending}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Link
                      href="/posts"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      View Content Plans
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                    <Link
                      href="/posts/new"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3 w-3" />
                      Plan Post
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
