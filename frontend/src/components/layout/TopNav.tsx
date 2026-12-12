'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Bell,
  ChevronRight,
  ChevronDown,
  Menu,
  User as UserIcon,
  Settings,
  LogOut,
  CheckCheck,
  Home,
  PanelLeftOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore } from '@/store/authStore';
import { notificationsApi } from '@/services/api';
import { Notification, UserRole } from '@/types';
import { cn } from '@/utils/cn';
import { useSocketNotifications } from '@/hooks/useSocketNotifications';
import toast from 'react-hot-toast';

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  clients: 'Clients',
  platforms: 'Platforms',
  calendar: 'Content Calendar',
  posts: 'Content Plans',
  team: 'Team',
  reports: 'Reports & Analytics',
  settings: 'Settings',
  new: 'New Content Plan',
  'client-dashboard': 'Dashboard',
  'client-posts': 'My Posts',
  'client-calendar': 'Calendar',
};

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  agency_admin: 'Admin',
  manager: 'Manager (SMM / SME)',
  editor_designer: 'Editor / Designer',
  team_member: 'Editor / Designer',
  client: 'Client',
};

function formatSegment(segment: string): string {
  if (SEGMENT_LABELS[segment]) return SEGMENT_LABELS[segment];
  if (segment.length >= 20 && /^[a-f0-9]+$/i.test(segment)) {
    return 'Details';
  }
  return segment
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function getInitials(name?: string): string {
  if (!name) return 'SF';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface TopNavProps {
  onOpenMobileMenu?: () => void;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  notificationsHref?: string;
  settingsHref?: string;
}

export function TopNav({
  onOpenMobileMenu,
  sidebarCollapsed = false,
  onToggleSidebar,
  notificationsHref = '/approvals',
  settingsHref = '/settings',
}: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuthStore();
  useSocketNotifications();
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isClientRoute = pathname.startsWith('/client-');
  const homeHref = isClientRoute ? '/client-dashboard' : '/dashboard';

  const segments = pathname.split('/').filter(Boolean);
  const breadcrumbs = segments.map((segment, index) => ({
    label: formatSegment(segment),
    href: '/' + segments.slice(0, index + 1).join('/'),
    isLast: index === segments.length - 1,
  }));

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const { data: notificationsData } = useQuery({
    queryKey: ['notifications', 'topnav'],
    queryFn: async () => {
      const res = await notificationsApi.getNotifications({ limit: 5 });
      const list: Notification[] =
        res?.data?.notifications || res?.notifications || res?.data || [];
      return Array.isArray(list) ? list : [];
    },
    enabled: !!user,
    staleTime: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationsApi.markAllAsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications marked as read');
    },
    onError: () => {
      toast.error('Failed to mark notifications as read');
    },
  });

  const notifications = (notificationsData || []).slice(0, 5);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const basePath = isClientRoute ? '/client-posts' : '/posts';
    router.push(`${basePath}?search=${encodeURIComponent(trimmed)}`);
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const roleLabel = user?.role ? ROLE_LABELS[user.role] : 'Member';

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Mobile Menu Button + Desktop Expand Sidebar Button + Breadcrumb Trail */}
      <div className="flex min-w-0 items-center gap-2.5">
        {onOpenMobileMenu && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </Button>
        )}

        {sidebarCollapsed && onToggleSidebar && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleSidebar}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="hidden text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
          >
            <PanelLeftOpen className="h-5 w-5" />
          </Button>
        )}

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <Link
            href={homeHref}
            aria-label="Workspace home"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200/80 bg-slate-50/80 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <Home className="h-3.5 w-3.5" />
          </Link>

          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />

          {breadcrumbs.length === 0 ? (
            <span className="truncate font-semibold tracking-tight text-slate-900">
              Dashboard
            </span>
          ) : (
            breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.href}>
                {idx > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                )}
                {crumb.isLast ? (
                  <span className="truncate font-semibold tracking-tight text-slate-900">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="truncate font-medium text-slate-500 transition-colors hover:text-slate-900"
                  >
                    {crumb.label}
                  </Link>
                )}
              </React.Fragment>
            ))
          )}
        </nav>
      </div>

      {/* Center: Command-style Search Input */}
      <form
        onSubmit={handleSearchSubmit}
        className="hidden max-w-md flex-1 items-center md:flex"
      >
        <div className="relative flex w-full items-center rounded-lg border border-slate-200/80 bg-slate-100/70 transition-all duration-150 hover:bg-slate-100 focus-within:border-blue-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20">
          <Search className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts, clients, campaigns..."
            className="h-9 w-full bg-transparent px-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="pointer-events-none mr-2 hidden shrink-0 select-none items-center gap-0.5 rounded border border-slate-200/90 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 shadow-2xs sm:inline-flex">
            ⌘K
          </kbd>
        </div>
      </form>

      {/* Right: Worker Header Timer, Notifications & User Profile Pill */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Notifications Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Notifications"
                className="relative h-9 w-9 rounded-lg border border-transparent text-slate-600 transition-all duration-150 hover:border-slate-200/70 hover:bg-slate-100/80 hover:text-slate-900"
              />
            }
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="tabular-nums absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="w-80 rounded-xl border border-slate-200/90 bg-white p-0 shadow-xl shadow-slate-900/5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="tabular-nums bg-blue-50 px-1.5 py-0 text-[11px] font-medium text-blue-700"
                  >
                    {unreadCount} new
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllReadMutation.mutate()}
                    disabled={unreadCount === 0 || markAllReadMutation.isPending}
                    className="text-xs font-medium text-blue-600 transition-colors hover:text-blue-700 disabled:cursor-not-allowed disabled:text-slate-400"
                  >
                    {markAllReadMutation.isPending ? 'Marking...' : 'Mark all as read'}
                  </button>
                )}
                <Link
                  href={notificationsHref}
                  className="text-xs font-medium text-slate-500 transition-colors hover:text-blue-600"
                >
                  Manage
                </Link>
              </div>
            </div>

            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm font-medium text-slate-600">
                    You&apos;re all caught up
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    New approvals and comments will appear here.
                  </p>
                </div>
              ) : (
                notifications.map((notification) => (
                  <DropdownMenuItem
                    key={notification._id}
                    onClick={() => {
                      if (!notification.isRead) {
                        markReadMutation.mutate(notification._id);
                      }
                      const relatedPostId =
                        typeof notification.relatedPostId === 'object' &&
                        notification.relatedPostId !== null
                          ? (notification.relatedPostId as { _id?: string })._id
                          : notification.relatedPostId;

                      if (notification.type === 'work_submitted' && !isClientRoute) {
                        router.push('/monitoring?status=submitted');
                      } else if (relatedPostId) {
                        const base = isClientRoute ? '/client-posts' : '/posts';
                        router.push(`${base}/${relatedPostId}`);
                      }
                    }}
                    className={cn(
                      'flex cursor-pointer flex-col items-start gap-1 rounded-none px-4 py-3 transition-colors focus:bg-slate-50',
                      !notification.isRead && 'bg-blue-50/35'
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="line-clamp-1 text-xs font-semibold text-slate-900">
                        {notification.title}
                      </span>
                      {!notification.isRead && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                      )}
                    </div>
                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {notification.message}
                    </p>
                  </DropdownMenuItem>
                ))
              )}
            </div>

            <div className="border-t border-slate-100 p-1.5">
              <Link
                href={notificationsHref}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50/80"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                View All Activity
              </Link>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="hidden h-5 w-px bg-slate-200/80 sm:block" aria-hidden="true" />

        {/* User Profile Pill Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="flex h-9 items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 pl-1.5 pr-2.5 shadow-2xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50"
              />
            }
          >
            <Avatar className="h-6 w-6 ring-1 ring-slate-200/80">
              <AvatarImage src={resolveAvatarUrl(user?.avatar)} alt={user?.name || 'User'} />
              <AvatarFallback className="bg-blue-100 text-[10px] font-semibold text-blue-700">
                {getInitials(user?.name)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-[116px] truncate text-xs font-medium text-slate-700 sm:inline-block">
              {user?.name || 'Account'}
            </span>
            <span className="hidden rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 md:inline-flex">
              {roleLabel}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="w-60 rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-xl shadow-slate-900/5"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-2.5 py-2">
                <div className="flex flex-col space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {user?.name || 'KVT Planner User'}
                    </p>
                    <span className="shrink-0 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                      {roleLabel}
                    </span>
                  </div>
                  <p className="truncate text-xs font-normal text-slate-500">
                    {user?.email || ''}
                  </p>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>

            <DropdownMenuSeparator className="my-1 bg-slate-100" />

            <DropdownMenuItem
              onClick={() => router.push(settingsHref)}
              className="cursor-pointer rounded-lg px-2.5 py-2 text-sm text-slate-700 focus:bg-slate-100/80"
            >
              <UserIcon className="h-4 w-4 text-slate-500" />
              Profile
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => router.push(settingsHref)}
              className="cursor-pointer rounded-lg px-2.5 py-2 text-sm text-slate-700 focus:bg-slate-100/80"
            >
              <Settings className="h-4 w-4 text-slate-500" />
              Settings
            </DropdownMenuItem>

            <DropdownMenuSeparator className="my-1 bg-slate-100" />

            <DropdownMenuItem
              variant="destructive"
              onClick={handleLogout}
              className="cursor-pointer rounded-lg px-2.5 py-2 text-sm text-red-600 focus:bg-red-50 focus:text-red-700"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

export default TopNav;
