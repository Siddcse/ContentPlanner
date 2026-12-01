'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Workflow,
  LayoutDashboard,
  Users,
  Share2,
  CalendarDays,
  FileText,
  UserPlus,
  BarChart3,
  Settings,
  PanelLeftClose,
  X,
  Briefcase,
  ClipboardCheck,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { UserRole } from '@/types';

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
}

const DEFAULT_NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'My Workspace', href: '/workspace', icon: Briefcase, roles: ['team_member', 'agency_admin'] },
  { label: 'Work Monitoring', href: '/monitoring', icon: ClipboardCheck, roles: ['agency_admin'] },
  { label: 'Clients', href: '/clients', icon: Users },
  { label: 'Content Plans', href: '/posts', icon: FileText },
  { label: 'Content Calendar', href: '/calendar', icon: CalendarDays },
  { label: 'Platforms', href: '/platforms', icon: Share2 },
  { label: 'Reports & Analytics', href: '/reports', icon: BarChart3 },
  { label: 'Team', href: '/team', icon: UserPlus },
  { label: 'Settings', href: '/settings', icon: Settings },
];

const NAV_GROUP_BY_HREF: Record<string, string> = {
  '/dashboard': 'Overview',
  '/workspace': 'Overview',
  '/monitoring': 'Overview',
  '/clients': 'Overview',
  '/client-dashboard': 'Overview',
  '/calendar': 'Content Planning',
  '/posts': 'Content Planning',
  '/platforms': 'Content Planning',
  '/client-posts': 'Content Planning',
  '/client-calendar': 'Content Planning',
  '/reports': 'Analytics & Team',
  '/team': 'Analytics & Team',
  '/settings': 'Analytics & Team',
};

const GROUP_ORDER = ['Overview', 'Content Planning', 'Analytics & Team'];

export interface SidebarProps {
  userRole?: UserRole;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  items?: SidebarNavItem[];
  accent?: 'indigo' | 'teal';
  brandTitle?: string;
  brandSubtitle?: string;
}

export function Sidebar({
  userRole = 'agency_admin',
  collapsed: controlledCollapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  items = DEFAULT_NAV_ITEMS,
  accent = 'indigo',
  brandTitle = 'SocialFlow',
  brandSubtitle,
}: SidebarProps) {
  const pathname = usePathname();
  const [internalCollapsed, setInternalCollapsed] = useState(false);

  const isCollapsed =
    controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;

  const handleToggle = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const visibleItems = useMemo(
    () =>
      items.filter((item) => {
        if (!item.roles) return true;
        return item.roles.includes(userRole);
      }),
    [items, userRole]
  );

  const groupedItems = useMemo(() => {
    const groups = new Map<string, SidebarNavItem[]>();

    for (const item of visibleItems) {
      const groupName = NAV_GROUP_BY_HREF[item.href] || 'Workspace';
      const existing = groups.get(groupName);
      if (existing) {
        existing.push(item);
      } else {
        groups.set(groupName, [item]);
      }
    }

    return Array.from(groups.entries()).sort(([a], [b]) => {
      const idxA = GROUP_ORDER.indexOf(a);
      const idxB = GROUP_ORDER.indexOf(b);
      if (idxA === -1 && idxB === -1) return 0;
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    });
  }, [visibleItems]);

  const isTeal = accent === 'teal';

  const isActiveRoute = (href: string) => {
    if (pathname === href) return true;
    if (href !== '/dashboard' && href !== '/client-dashboard') {
      return pathname.startsWith(`${href}/`);
    }
    return false;
  };

  const sidebarContent = (isMobileDrawer = false) => {
    const compact = !isMobileDrawer && isCollapsed;

    return (
      <div className="flex h-full flex-col border-r border-slate-200/80 bg-white/95 backdrop-blur-sm transition-all duration-200">
        {/* Top Brand Section */}
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-slate-200/80 px-4',
            compact ? 'justify-center px-2' : 'justify-between'
          )}
        >
          <Link
            href={isTeal ? '/client-dashboard' : '/dashboard'}
            onClick={onCloseMobile}
            className={cn(
              'group flex items-center gap-3 overflow-hidden rounded-lg focus:outline-none',
              compact && 'justify-center'
            )}
          >
            <div
              className={cn(
                'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ring-1 ring-inset ring-white/15 shadow-[0_2px_6px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.22)] transition-transform duration-200 group-hover:scale-[1.02]',
                isTeal
                  ? 'bg-gradient-to-br from-slate-900 via-teal-900 to-teal-600'
                  : 'bg-gradient-to-br from-slate-900 via-blue-950 to-blue-600'
              )}
            >
              <Workflow className="h-[18px] w-[18px]" />
            </div>

            {!compact && (
              <div className="flex min-w-0 flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-semibold tracking-tight text-slate-900">
                    {brandTitle}
                  </span>
                  {isTeal && (
                    <span className="inline-flex shrink-0 items-center rounded-md bg-teal-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-teal-700 ring-1 ring-inset ring-teal-600/20">
                      WORKSPACE
                    </span>
                  )}
                </div>
                {brandSubtitle && (
                  <span className="truncate text-[11px] font-medium text-slate-500">
                    {brandSubtitle}
                  </span>
                )}
              </div>
            )}
          </Link>

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={handleToggle}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}

          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3.5">
          {groupedItems.map(([groupName, groupItems], groupIndex) => (
            <div key={groupName} className={cn(groupIndex > 0 && 'mt-4')}>
              {compact ? (
                groupIndex > 0 && (
                  <div className="mx-2 mb-3 border-t border-slate-200/70" />
                )
              ) : (
                <div className="mb-1.5 px-3">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    {groupName}
                  </span>
                </div>
              )}

              <div className="space-y-0.5">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActiveRoute(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onCloseMobile}
                      title={compact ? item.label : undefined}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-all duration-150',
                        compact && 'justify-center px-2 py-2.5',
                        active
                          ? isTeal
                            ? 'bg-teal-50/90 font-medium text-teal-700 shadow-[inset_0_0_0_1px_rgba(13,148,136,0.16)]'
                            : 'bg-blue-50/90 font-medium text-blue-700 shadow-[inset_0_0_0_1px_rgba(29,78,216,0.14)]'
                          : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                      )}
                    >
                      {/* Crisp 3px left pill indicator */}
                      {active && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full',
                            isTeal ? 'bg-teal-600' : 'bg-blue-600'
                          )}
                        />
                      )}
                      <Icon
                        className={cn(
                          'h-[17px] w-[17px] shrink-0 transition-colors duration-150',
                          active
                            ? isTeal
                              ? 'text-teal-600'
                              : 'text-blue-600'
                            : 'text-slate-400 group-hover:text-slate-600'
                        )}
                      />
                      {!compact && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside
        aria-hidden={isCollapsed}
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden overflow-hidden transition-all duration-300 ease-in-out lg:block',
          isCollapsed
            ? 'pointer-events-none w-0 -translate-x-full opacity-0'
            : 'w-[256px] translate-x-0 opacity-100'
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[256px] shadow-xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}

export default Sidebar;
