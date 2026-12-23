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
  workspace: 'My Works',
  works: 'Works',
  projects: 'Projects',
  tasks: 'Task',
  timesheet: 'Timesheet',
  clients: 'Clients',
  platforms: 'Platforms',
  calendar: 'Content Calendar',
  posts: 'Content Plans',
  team: 'Team',
  profile: 'My Profile',
  edit: 'Edit Workspace',
  reports: 'Reports & Analytics',
  settings: 'Settings',
  new: 'New Content Plan',
  'client-dashboard': 'Dashboard',
  'client-projects': 'Projects',
  'client-posts': 'Tasks',
  'client-timesheet': 'Timesheet',
  'client-calendar': 'Calendar',
  'client-settings': 'Settings',
};

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  agency_admin: 'Admin',
  manager: 'Manager (SMM / SME)',
  editor_designer: 'Editor / Designer',
  team_member: 'Editor / Designer',
  client: 'Client',
};

const DETAIL_PARENT_SEGMENTS = new Set([
  'client-progress',
  'employee-progress',
  'clients',
  'posts',
  'client-posts',
]);

function formatSegment(segment: string, prevSegment?: string): string {
  if (SEGMENT_LABELS[segment]) return SEGMENT_LABELS[segment];
  if (prevSegment && DETAIL_PARENT_SEGMENTS.has(prevSegment) && segment !== 'new') {
    return 'Details';
  }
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
    label: formatSegment(segment, index > 0 ? segments[index - 1] : undefined),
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
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#e1e6dc] bg-[#fefffb]/90 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Mobile Menu Button + Desktop Expand Sidebar Button + Breadcrumb Trail */}
      <div className="flex min-w-0 items-center gap-2.5">
        {onOpenMobileMenu && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="text-[#546359] hover:bg-[#eef2e8] lg:hidden"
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
            className="hidden text-[#546359] hover:bg-[#eef2e8] hover:text-[#1d2d22] lg:inline-flex"
          >
            <PanelLeftOpen className="h-5 w-5" />
          </Button>
        )}

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <Link
            href={homeHref}
            aria-label="Workspace home"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#e1e6dc] bg-[#f7f9f3] text-[#546359] transition-colors hover:bg-[#eef2e8] hover:text-[#1d2d22]"
          >
            <Home className="h-3.5 w-3.5" />
          </Link>

          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#9aa89d]" />

          {breadcrumbs.length === 0 ? (
            <span className="truncate font-semibold tracking-tight text-[#1d2d22]">
              Dashboard
            </span>
          ) : (
            breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.href}>
                {idx > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#9aa89d]" />
                )}
                {crumb.isLast ? (
                  <span className="truncate font-semibold tracking-tight text-[#1d2d22]">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="truncate font-medium text-[#546359] transition-colors hover:text-[#1d2d22]"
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
        <div className="relative flex w-full items-center rounded-lg border border-[#d5ded1] bg-[#f7f9f3] transition-all duration-150 hover:bg-[#f1f4ea] focus-within:border-[#244530] focus-within:bg-[#fefffb] focus-within:ring-2 focus-within:ring-[#244530]/15">
          <Search className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-[#647367]" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts, clients, campaigns..."
            className="h-9 w-full bg-transparent px-2.5 text-sm text-[#1d2d22] placeholder:text-[#647367] focus:outline-none"
          />
          <kbd className="pointer-events-none mr-2 hidden shrink-0 select-none items-center gap-0.5 rounded border border-[#d5ded1] bg-[#fefffb] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#546359] shadow-2xs sm:inline-flex">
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
                className="relative h-9 w-9 rounded-lg border border-transparent text-[#546359] transition-all duration-150 hover:border-[#e1e6dc] hover:bg-[#f7f9f3] hover:text-[#1d2d22]"
              />
            }
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="tabular-nums absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#244530] px-1 text-[10px] font-semibold leading-none text-[#fefffb] ring-2 ring-[#fefffb]">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="w-80 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-0 shadow-xl shadow-[#1d2d22]/5"
          >
            <div className="flex items-center justify-between border-b border-[#e1e6dc] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#1d2d22]">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="tabular-nums bg-[#e7f0e3] px-1.5 py-0 text-[11px] font-medium text-[#244530]"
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
                    className="text-xs font-medium text-[#244530] transition-colors hover:underline disabled:cursor-not-allowed disabled:text-[#8a998e]"
                  >
                    {markAllReadMutation.isPending ? 'Marking...' : 'Mark all as read'}
                  </button>
                )}
                <Link
                  href={notificationsHref}
                  className="text-xs font-medium text-[#546359] transition-colors hover:text-[#244530]"
                >
                  Manage
                </Link>
              </div>
            </div>

            <div className="max-h-72 divide-y divide-[#e1e6dc] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm font-medium text-[#546359]">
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
                      'flex cursor-pointer flex-col items-start gap-1 rounded-none px-4 py-3 transition-colors focus:bg-[#f7f9f3]',
                      !notification.isRead && 'bg-[#e7f0e3]/40'
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="line-clamp-1 text-xs font-semibold text-[#1d2d22]">
                        {notification.title}
                      </span>
                      {!notification.isRead && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#244530]" />
                      )}
                    </div>
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#546359]">
                      {notification.message}
                    </p>
                  </DropdownMenuItem>
                ))
              )}
            </div>

            <div className="border-t border-[#e1e6dc] p-1.5">
              <Link
                href={notificationsHref}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-[#244530] transition-colors hover:bg-[#e7f0e3]/70"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                View All Activity
              </Link>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="hidden h-5 w-px bg-[#e1e6dc] sm:block" aria-hidden="true" />

        {/* User Profile Pill Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="flex h-9 items-center gap-2 rounded-full border border-[#e1e6dc] bg-[#fefffb] pl-1.5 pr-2.5 shadow-2xs transition-all duration-150 hover:border-[#d5ded1] hover:bg-[#f7f9f3]"
              />
            }
          >
            <Avatar className="h-6 w-6 ring-1 ring-[#d5ded1]">
              <AvatarImage src={resolveAvatarUrl(user?.avatar)} alt={user?.name || 'User'} />
              <AvatarFallback className="bg-[#e7f0e3] text-[10px] font-semibold text-[#244530]">
                {getInitials(user?.name)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-[116px] truncate text-xs font-semibold text-[#1d2d22] sm:inline-block">
              {user?.name || 'Account'}
            </span>
            <span className="hidden rounded-full bg-[#f7f9f3] px-2 py-0.5 text-[10px] font-medium text-[#546359] md:inline-flex">
              {roleLabel}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[#546359]" />
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="w-60 rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-1.5 shadow-xl shadow-[#1d2d22]/5"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-2.5 py-2">
                <div className="flex flex-col space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-[#1d2d22]">
                      {user?.name || 'KVT Planner User'}
                    </p>
                    <span className="shrink-0 rounded-md bg-[#e7f0e3] px-1.5 py-0.5 text-[10px] font-medium text-[#244530]">
                      {roleLabel}
                    </span>
                  </div>
                  <p className="truncate text-xs font-normal text-[#546359]">
                    {user?.email || ''}
                  </p>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>

            <DropdownMenuSeparator className="my-1 bg-slate-100" />

            <DropdownMenuItem
              onClick={() => {
                if (user && user.role !== 'client') {
                  router.push('/profile');
                } else {
                  router.push(settingsHref);
                }
              }}
              className="cursor-pointer rounded-lg px-2.5 py-2 text-sm text-slate-700 focus:bg-slate-100/80"
            >
              <UserIcon className="h-4 w-4 text-[#546359]" />
              Profile
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => router.push(settingsHref)}
              className="cursor-pointer rounded-lg px-2.5 py-2 text-sm text-slate-700 focus:bg-slate-100/80"
            >
              <Settings className="h-4 w-4 text-[#546359]" />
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
