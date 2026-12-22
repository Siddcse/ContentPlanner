'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { CalendarDays, Plus } from 'lucide-react';
import { ContentCalendar } from '@/components/calendar/ContentCalendar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function ClientCalendarSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <Card className="gap-0 border-[#e1e6dc] bg-[#fefffb] py-0">
        <CardContent className="p-4">
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 35 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-lg" />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ClientCalendarPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Content Calendar
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-medium text-[#244530]">
              <CalendarDays className="h-3.5 w-3.5" />
              Schedule
            </span>
          </div>
          <p className="mt-1 text-sm text-[#546359]">
            Monitor your monthly campaigns, post schedule, and production progress across channels.
          </p>
        </div>

        <Link href="/client-posts/new" className="self-start sm:self-auto">
          <Button className="h-9 gap-1.5 rounded-[9px] bg-[#ddf78c] px-3.5 text-sm font-semibold text-[#1d2d22] shadow-2xs hover:bg-[#d2f074]">
            <Plus className="h-4 w-4" />
            Add Task
          </Button>
        </Link>
      </div>

      <Suspense fallback={<ClientCalendarSkeleton />}>
        <ContentCalendar isClientPortal />
      </Suspense>
    </div>
  );
}
