'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, FileCode2, Sparkles, Upload } from 'lucide-react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ImportHtmlDialog } from '@/components/imports/ImportHtmlDialog';
import { PostForm } from '@/components/posts/PostForm';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/utils/cn';

function NewPostComposerContent() {
  const searchParams = useSearchParams();
  const defaultClientId = searchParams.get('clientId') ?? undefined;
  const defaultDate = searchParams.get('date') ?? undefined;
  const [importOpen, setImportOpen] = useState(false);
  const currentUser = useAuthStore((state) => state.user);
  const isAdmin =
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'agency_admin' ||
    currentUser?.role === 'manager';

  return (
    <div className="space-y-6">
      {isAdmin && (
        <Card className="gap-0 border-[#d5ded1] bg-gradient-to-r from-[#e7f0e3]/75 via-[#f7f9f3] to-[#fefffb] py-0 shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#244530] text-white shadow-xs">
                <FileCode2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1d2d22]">
                  Auto-Fetch from HTML Content Calendar
                </h2>
                <p className="mt-0.5 text-xs text-[#546359]">
                  Upload an HTML content calendar file to auto-extract all posts, dates, captions, shot lists, and assign them to the client&apos;s team automatically.
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setImportOpen(true)}
              className="shrink-0 gap-2 bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              <Upload className="h-4 w-4" />
              Upload HTML &amp; Auto-Fetch
            </Button>
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <ImportHtmlDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          defaultClientId={defaultClientId || ''}
        />
      )}

      <PostForm defaultClientId={defaultClientId} defaultDate={defaultDate} />
    </div>
  );
}

function ComposerSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-7">
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
      <div className="lg:col-span-5">
        <Skeleton className="h-[460px] w-full rounded-xl" />
      </div>
    </div>
  );
}

export default function NewPostPage() {
  return (
    <div className="space-y-6">
      {/* Header & Breadcrumb */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink render={<Link href="/posts" />}>
                  Content Plans
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>New Content Plan</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>

          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
              Create Content Plan
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-medium text-[#244530]">
              <Sparkles className="h-3 w-3" />
              Planner
            </span>
          </div>
          <p className="text-sm text-[#546359]">
            Plan your content topic, target platforms, category, publishing schedule, and status.
          </p>
        </div>

        <Link
          href="/posts"
          className={cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            'h-9 w-fit gap-1.5 border-[#e1e6dc] bg-[#fefffb] text-slate-700 hover:bg-[#f7f9f3]'
          )}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Content Plans
        </Link>
      </div>

      <Suspense fallback={<ComposerSkeleton />}>
        <NewPostComposerContent />
      </Suspense>
    </div>
  );
}
