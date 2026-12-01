'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/utils/cn';

export type StatColorClass =
  | 'indigo'
  | 'green'
  | 'emerald'
  | 'amber'
  | 'red'
  | 'rose'
  | 'blue'
  | 'sky'
  | 'slate';

const COLOR_STYLES: Record<StatColorClass, { badge: string; icon: string }> = {
  indigo: {
    badge: 'bg-blue-50/90 ring-1 ring-blue-200/70',
    icon: 'text-blue-600',
  },
  green: {
    badge: 'bg-emerald-50/90 ring-1 ring-emerald-200/70',
    icon: 'text-emerald-600',
  },
  emerald: {
    badge: 'bg-emerald-50/90 ring-1 ring-emerald-200/70',
    icon: 'text-emerald-600',
  },
  amber: {
    badge: 'bg-amber-50/90 ring-1 ring-amber-200/70',
    icon: 'text-amber-600',
  },
  red: {
    badge: 'bg-rose-50/90 ring-1 ring-rose-200/70',
    icon: 'text-rose-600',
  },
  rose: {
    badge: 'bg-rose-50/90 ring-1 ring-rose-200/70',
    icon: 'text-rose-600',
  },
  blue: {
    badge: 'bg-sky-50/90 ring-1 ring-sky-200/70',
    icon: 'text-sky-600',
  },
  sky: {
    badge: 'bg-sky-50/90 ring-1 ring-sky-200/70',
    icon: 'text-sky-600',
  },
  slate: {
    badge: 'bg-slate-100/90 ring-1 ring-slate-200/80',
    icon: 'text-slate-600',
  },
};

export interface StatCardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  description?: string;
  trend?: {
    value: string;
    positive?: boolean;
  };
  colorClass?: StatColorClass;
  loading?: boolean;
  className?: string;
  href?: string;
}

export function StatCard({
  title,
  value,
  icon: Icon,
  description,
  trend,
  colorClass = 'indigo',
  loading = false,
  className,
  href,
}: StatCardProps) {
  const styles = COLOR_STYLES[colorClass] ?? COLOR_STYLES.indigo;

  if (loading) {
    return (
      <Card
        className={cn(
          'gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0',
          className
        )}
      >
        <CardContent className="p-5">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-8 w-8 rounded-lg shrink-0" />
          </div>
          <Skeleton className="mt-3 h-8 w-16" />
          <Skeleton className="mt-2 h-3 w-32" />
        </CardContent>
      </Card>
    );
  }

  const cardContent = (
    <Card
      className={cn(
        'gap-0 border border-slate-200/80 bg-white py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-0 transition-all duration-200 hover:border-slate-300/80 hover:shadow-md',
        href && 'cursor-pointer hover:border-blue-300/80',
        className
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <div
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              styles.badge
            )}
          >
            <Icon className={cn('h-4 w-4', styles.icon)} />
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </span>
          {trend && (
            <span
              className={cn(
                'inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
                trend.positive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              )}
            >
              {trend.value}
            </span>
          )}
        </div>

        {description && (
          <p className="mt-1.5 truncate text-xs text-slate-500">{description}</p>
        )}
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
      >
        {cardContent}
      </Link>
    );
  }

  return cardContent;
}
