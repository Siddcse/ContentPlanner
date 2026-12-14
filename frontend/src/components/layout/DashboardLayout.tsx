'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopNav } from '@/components/layout/TopNav';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/utils/cn';

function DashboardSkeleton() {
  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      <div className="hidden w-[256px] flex-col space-y-4 border-r border-slate-200/80 bg-white/95 p-4 lg:flex">
        <div className="flex items-center gap-3 pb-2">
          <Skeleton className="h-9 w-9 rounded-xl" />
          <Skeleton className="h-5 w-28" />
        </div>
        <div className="space-y-2 pt-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/80 px-6">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="hidden h-9 w-72 rounded-lg md:block" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-28 rounded-full" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export interface DashboardLayoutProps {
  children: React.ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'socialflow-sidebar-collapsed';

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, getMe } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === 'true') {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!isAuthenticated) {
      getMe();
    }
  }, [isAuthenticated, getMe]);

  useEffect(() => {
    if (!isLoading && (!isAuthenticated || !user)) {
      router.replace('/login');
    } else if (!isLoading && user?.role === 'client') {
      router.replace('/client-dashboard');
    }
  }, [isLoading, isAuthenticated, user, router]);

  if (isLoading || !isAuthenticated || !user || user.role === 'client') {
    // Keep rendering the page segment (hidden) while auth resolves.
    // Returning only the skeleton dropped {children} from rendering,
    // so the page segments below this shared layout never rendered
    // during prerendering and Next.js instant-navigation validation
    // reported them as dropped/unvalidatable segments. The skeleton
    // stays the only visible UI; auth redirects above still apply.
    return (
      <>
        <DashboardSkeleton />
        <div hidden aria-hidden="true">
          <Suspense fallback={null}>{children}</Suspense>
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      <Sidebar
        userRole={user.role}
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-all duration-300 ease-out',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[256px]'
        )}
      >
        <TopNav
          onOpenMobileMenu={() => setMobileOpen(true)}
          sidebarCollapsed={collapsed}
          onToggleSidebar={handleToggleCollapse}
        />
        <main className="flex-1 bg-[#F8FAFC] px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1440px] animate-page-enter">
            <Suspense fallback={<DashboardSkeleton />}>{children}</Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
