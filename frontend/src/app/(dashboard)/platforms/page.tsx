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
    badgeClass: 'border-[#d5ded1] bg-[#e7f0e3] text-[#244530]',
    accentClass: 'bg-[#244530]',
  },
  linkedin: {
    description: 'Thought leadership, B2B insights, case studies, and company news.',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-700',
    accentClass: 'bg-sky-600',
  },
  twitter: {
    description: 'Real-time updates, product announcements, and short-form threads.',
    badgeClass: 'border-[#e1e6dc] bg-slate-100 text-slate-800',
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
          <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
            Social Media Platforms
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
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
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#ddf78c] px-4 text-sm font-medium font-semibold text-[#1d2d22] shadow-xs transition-colors hover:bg-[#d2f074]"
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
              badgeClass: 'border-[#e1e6dc] bg-[#f7f9f3] text-slate-700',
              accentClass: 'bg-[#244530]',
            };

            const total = stats?.totalPosts ?? 0;
            const published = stats?.publishedPosts ?? 0;
            const scheduled = stats?.scheduledPosts ?? 0;
            const pending = stats?.pendingPosts ?? 0;

            return (
              <Card
                key={platform.value}
                className="flex flex-col justify-between border-[#e1e6dc] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-md"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn('h-3 w-3 rounded-full', meta.accentClass)}
                      />
                      <CardTitle className="text-lg font-semibold text-[#1d2d22]">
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
                  <CardDescription className="mt-1.5 text-xs leading-relaxed text-[#546359]">
                    {meta.description}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3">
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 text-indigo-500" />
                      <div>
                        <p className="text-[11px] text-[#546359]">Total Plans</p>
                        <p className="text-sm font-bold text-[#1d2d22] tabular-nums">
                          {total}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      <div>
                        <p className="text-[11px] text-[#546359]">Published</p>
                        <p className="text-sm font-bold text-[#1d2d22] tabular-nums">
                          {published}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-3.5 w-3.5 text-sky-500" />
                      <div>
                        <p className="text-[11px] text-[#546359]">Scheduled</p>
                        <p className="text-sm font-bold text-[#1d2d22] tabular-nums">
                          {scheduled}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      <div>
                        <p className="text-[11px] text-[#546359]">Pending</p>
                        <p className="text-sm font-bold text-[#1d2d22] tabular-nums">
                          {pending}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Link
                      href="/posts"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#244530] hover:text-[#244530]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      View Content Plans
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                    <Link
                      href="/posts/new"
                      className="inline-flex items-center gap-1 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-[#f7f9f3]"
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
