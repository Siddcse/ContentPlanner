'use client';

import { Suspense, useState } from 'react';
import { CalendarDays, FileCode2 } from 'lucide-react';
import { ContentCalendar } from '@/components/calendar/ContentCalendar';
import { ImportHtmlDialog } from '@/components/imports/ImportHtmlDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/store/authStore';

function CalendarPageSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <Card className="border border-slate-200/80 bg-white ring-0">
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
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Content Calendar
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
              <CalendarDays className="h-3.5 w-3.5" />
              Schedule
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Plan, visualize, and drag-and-drop reschedule social media posts across
            all clients and channels.
          </p>
        </div>

        {isAdmin && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setImportOpen(true)}
            className="h-9 gap-2 self-start border-slate-300 bg-white text-slate-700 hover:bg-slate-50 sm:self-auto"
          >
            <FileCode2 className="h-4 w-4 text-blue-600" />
            Import HTML
          </Button>
        )}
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
