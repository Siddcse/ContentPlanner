'use client';

import { Suspense, useState } from 'react';
import { CalendarDays, FileCode2 } from 'lucide-react';
import { ContentCalendar } from '@/components/calendar/ContentCalendar';
import { ImportHtmlDialog } from '@/components/imports/ImportHtmlDialog';
import { ActiveTimerBanner } from '@/components/timeline/ActiveTimerBanner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/store/authStore';

function CalendarPageSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <Card className="border border-[#e1e6dc] bg-[#fefffb] ring-0">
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

export default function CalendarPage() {
  const [importOpen, setImportOpen] = useState(false);
  const currentUser = useAuthStore((state) => state.user);
  const isAdmin =
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'agency_admin' ||
    currentUser?.role === 'manager';

  return (
    <div className="space-y-6">
      {/* Page Header */}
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
            Plan, visualize, and drag-and-drop reschedule social media posts across
            all clients and channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <ActiveTimerBanner />
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(true)}
              className="h-9 gap-2 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]"
            >
              <FileCode2 className="h-4 w-4 text-[#244530]" />
              Import HTML
            </Button>
          )}
        </div>
      </div>

      {isAdmin && (
        <ImportHtmlDialog open={importOpen} onOpenChange={setImportOpen} />
      )}

      <Suspense fallback={<CalendarPageSkeleton />}>
        <ContentCalendar />
      </Suspense>
    </div>
  );
}
