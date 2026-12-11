'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  FileText,
  CalendarDays,
  CheckCircle2,
} from 'lucide-react';
import { Sidebar, SidebarNavItem } from '@/components/layout/Sidebar';
import { TopNav } from '@/components/layout/TopNav';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/store/authStore';
import { clientsApi } from '@/services/api';
import { cn } from '@/utils/cn';

const CLIENT_NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Dashboard', href: '/client-dashboard', icon: LayoutDashboard },
  { label: 'My Posts', href: '/client-posts', icon: FileText },
  { label: 'Calendar', href: '/client-calendar', icon: CalendarDays },
  { label: 'Approvals', href: '/client-approvals', icon: CheckCircle2 },
];

function ClientLayoutSkeleton() {
  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      <div className="hidden w-[256px] flex-col space-y-4 border-r border-slate-200/80 bg-white/95 p-4 lg:flex">
        <div className="flex items-center gap-3 pb-2">
          <Skeleton className="h-9 w-9 rounded-xl" />
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="space-y-2 pt-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/80 px-6">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-8 w-28 rounded-full" />
        </div>
        <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export interface ClientLayoutProps {
  children: React.ReactNode;
}

export function ClientLayout({ children }: ClientLayoutProps) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, getMe } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      getMe();
    }
  }, [isAuthenticated, getMe]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const { data: clientInfo } = useQuery({
    queryKey: ['client', user?.clientId],
    queryFn: async () => {
      if (!user?.clientId) return null;
      const res = await clientsApi.getClient(user.clientId);
      return res?.data?.client || res?.client || res?.data || null;
    },
    enabled: !!user?.clientId,
    staleTime: 60_000,
  });

  if (isLoading || !isAuthenticated || !user) {
    return <ClientLayoutSkeleton />;
  }

  const companyName =
    clientInfo?.companyName || clientInfo?.name || 'Client Portal';

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      <Sidebar
        userRole={user.role}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        items={CLIENT_NAV_ITEMS}
        accent="teal"
        brandTitle={companyName}
        brandSubtitle="KVT Planner Client Portal"
      />

      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-all duration-200',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[256px]'
        )}
      >
        <TopNav
          onOpenMobileMenu={() => setMobileOpen(true)}
          notificationsHref="/client-approvals"
          settingsHref="/client-dashboard"
        />
        <main className="flex-1 bg-[#F8FAFC] px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default ClientLayout;
