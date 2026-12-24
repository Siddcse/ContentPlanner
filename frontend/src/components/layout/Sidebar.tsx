'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Share2,
  CalendarDays,
  FileText,
  UserPlus,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Activity,
  Briefcase,
  Building2,
  ClipboardCheck,
  CheckSquare,
  PenSquare,
  TrendingUp,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderKanban,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { UserRole } from '@/types';
import { getRoleLabel } from '@/utils/permissions';
import { useAuthStore } from '@/store/authStore';
import { useAgencyFeatures } from '@/hooks/useAgencyFeatures';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { resolveAvatarUrl } from '@/lib/avatar';
import { KvtLogo } from '@/components/common/KvtLogo';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
  children?: SidebarNavItem[];
}

const DEFAULT_NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  {
    label: 'Works',
    href: '/workspace',
    icon: Briefcase,
    roles: ['super_admin', 'agency_admin', 'manager', 'editor_designer', 'team_member'],
    children: [
      { label: 'My Works', href: '/workspace', icon: Briefcase },
      { label: 'Projects', href: '/works/projects', icon: FolderKanban },
      { label: 'Task', href: '/works/tasks', icon: CheckSquare },
      { label: 'Timesheet', href: '/works/timesheet', icon: Clock },
    ],
  },
  {
    label: 'Work Monitoring',
    href: '/monitoring',
    icon: ClipboardCheck,
    roles: ['super_admin', 'agency_admin', 'manager'],
  },
  {
    label: 'Client-wise Progress',
    href: '/client-progress',
    icon: Building2,
    roles: ['super_admin', 'agency_admin'],
  },
  {
    label: 'Employees Progression',
    href: '/employee-progress',
    icon: TrendingUp,
    roles: ['super_admin', 'agency_admin'],
  },
  {
    label: 'Live Timeline',
    href: '/live-timeline',
    icon: Activity,
    roles: ['super_admin', 'agency_admin', 'manager'],
  },
  {
    label: 'Task Approvals',
    href: '/task-approvals',
    icon: CheckSquare,
    roles: ['super_admin', 'agency_admin', 'manager'],
  },
  {
    label: 'Clients',
    href: '/clients',
    icon: Users,
    roles: ['super_admin', 'agency_admin', 'manager'],
  },
  { label: 'Content Plans', href: '/posts', icon: FileText },
  {
    label: 'Platforms',
    href: '/platforms',
    icon: Share2,
    roles: ['super_admin', 'agency_admin'],
  },
  {
    label: 'Reports',
    href: '/reports',
    icon: BarChart3,
    roles: ['super_admin', 'agency_admin', 'manager', 'editor_designer', 'team_member'],
    children: [
      {
        label: 'Reports & Analytics',
        href: '/reports',
        icon: BarChart3,
        roles: ['super_admin', 'agency_admin', 'manager'],
      },
      { label: 'Task Report', href: '/reports/tasks', icon: CheckSquare },
      { label: 'Timelog Report', href: '/reports/timelogs', icon: Clock },
    ],
  },
  {
    label: 'Employees',
    href: '/team',
    icon: UserPlus,
    roles: ['super_admin', 'agency_admin', 'manager'],
  },
  { label: 'Settings', href: '/settings', icon: Settings },
];

const NAV_GROUP_BY_HREF: Record<string, string> = {
  '/dashboard': 'Overview',
  '/workspace': 'Overview',
  '/monitoring': 'Overview',
  '/client-progress': 'Overview',
  '/employee-progress': 'Overview',
  '/live-timeline': 'Overview',
  '/task-approvals': 'Overview',
  '/clients': 'Overview',
  '/client-dashboard': 'Overview',
  '/client-projects': 'Works',
  '/client-posts': 'Works',
  '/client-timesheet': 'Works',
  '/calendar': 'Content Planning',
  '/posts': 'Content Planning',
  '/platforms': 'Content Planning',
  '/client-calendar': 'Content Planning',
  '/client-posts/new': 'Content Planning',
  '/reports': 'Analytics & Team',
  '/team': 'Analytics & Team',
  '/settings': 'Analytics & Team',
  '/client-settings': 'Analytics & Team',
};

const GROUP_ORDER = ['Overview', 'Works', 'Content Planning', 'Analytics & Team'];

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
  brandTitle = 'KVT Planner',
  brandSubtitle,
}: SidebarProps) {
  const pathname = usePathname();
  const currentUser = useAuthStore((state) => state.user);
  const { taskApprovalEnabled, managerLiveTimelineEnabled } = useAgencyFeatures();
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key?.toLowerCase() === 'b' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        if (onToggleCollapse) {
          onToggleCollapse();
        } else {
          setInternalCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onToggleCollapse]);

  const visibleItems = useMemo(
    () =>
      items
        .filter((item) => {
          if (item.href === '/task-approvals' && !taskApprovalEnabled) {
            return false;
          }
          if (
            item.href === '/live-timeline' &&
            userRole === 'manager' &&
            !managerLiveTimelineEnabled
          ) {
            return false;
          }
          if (!item.roles) return true;
          return item.roles.includes(userRole);
        })
        .map((item) => {
          if (!item.children) return item;
          const filteredChildren = item.children.filter(
            (child) => !child.roles || child.roles.includes(userRole)
          );
          return {
            ...item,
            href:
              filteredChildren.length > 0 &&
              !filteredChildren.some((c) => c.href === item.href)
                ? filteredChildren[0].href
                : item.href,
            children: filteredChildren,
          };
        }),
    [items, userRole, taskApprovalEnabled, managerLiveTimelineEnabled]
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
    if (href === '/client-posts' && pathname === '/client-posts/new') return false;
    if (href === '/reports') return false;
    if (href !== '/dashboard' && href !== '/client-dashboard') {
      return pathname.startsWith(`${href}/`);
    }
    return false;
  };

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const updates: Record<string, boolean> = {};
    for (const item of visibleItems) {
      if (item.children?.some((child) => isActiveRoute(child.href))) {
        updates[item.label] = true;
      }
    }
    if (Object.keys(updates).length > 0) {
      setOpenGroups((prev) => ({ ...prev, ...updates }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, visibleItems]);

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const sidebarContent = (isMobileDrawer = false) => {
    const compact = !isMobileDrawer && isCollapsed;

    return (
      <div className="flex h-full flex-col border-r border-[#e1e6dc] bg-[#fefffb] transition-all duration-200">
        {/* Top Brand Section */}
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-[#e1e6dc] px-4',
            compact ? 'justify-center px-2' : 'justify-between'
          )}
        >
          <Link
            href={isTeal ? '/client-dashboard' : '/dashboard'}
            onClick={onCloseMobile}
            className={cn(
              'group flex items-center gap-2 overflow-hidden rounded-lg focus:outline-none',
              compact && 'justify-center'
            )}
          >
            <KvtLogo className="h-9 w-9 transition-transform duration-200 group-hover:scale-[1.03]" />

            {!compact && (
              <div className="flex min-w-0 flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-bold tracking-tight text-[#1d2d22]">
                    {brandTitle}
                  </span>
                  {isTeal && (
                    <span className="inline-flex shrink-0 items-center rounded-md bg-[#e7f0e3] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#244530] ring-1 ring-inset ring-[#d5ded1]">
                      WORKSPACE
                    </span>
                  )}
                </div>
                {brandSubtitle && (
                  <span className="truncate text-[11px] font-medium text-[#546359]">
                    {brandSubtitle}
                  </span>
                )}
              </div>
            )}
          </Link>

          {!isMobileDrawer && !compact && (
            <button
              type="button"
              onClick={handleToggle}
              aria-label="Collapse sidebar"
              title="Collapse sidebar (Ctrl+B)"
              className="rounded-lg p-1.5 text-[#546359] transition-colors hover:bg-[#eef2e8] hover:text-[#1d2d22]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}

          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-[#546359] transition-colors hover:bg-[#eef2e8] hover:text-[#1d2d22]"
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
                  <div className="mx-2 mb-3 border-t border-[#e1e6dc]" />
                )
              ) : (
                <div className="mb-1.5 px-3">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#647367]">
                    {groupName}
                  </span>
                </div>
              )}

              <div className="space-y-0.5">
                {groupName === 'Content Planning' && userRole !== 'client' && (() => {
                  const newPlanActive = pathname === '/posts/new';
                  const newPlanLink = (
                    <Link
                      href="/posts/new"
                      onClick={onCloseMobile}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-all duration-150',
                        compact && 'mx-auto h-10 w-10 justify-center px-0 py-0',
                        newPlanActive
                          ? 'bg-[#e7f0e3] font-semibold text-[#244530] shadow-[inset_0_0_0_1px_rgba(36,69,48,0.12)]'
                          : 'font-medium text-[#546359] hover:bg-[#f1f4ea] hover:text-[#1d2d22]'
                      )}
                    >
                      {newPlanActive && !compact && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#244530]"
                        />
                      )}
                      <PenSquare
                        className={cn(
                          'h-[18px] w-[18px] shrink-0 transition-colors duration-150',
                          newPlanActive
                            ? 'text-[#244530]'
                            : 'text-[#647367] group-hover:text-[#1d2d22]'
                        )}
                      />
                      {!compact && <span className="truncate">New Content Plan</span>}
                    </Link>
                  );

                  if (compact) {
                    return (
                      <Tooltip>
                        <TooltipTrigger render={newPlanLink} />
                        <TooltipContent side="right" sideOffset={10}>
                          New Content Plan
                        </TooltipContent>
                      </Tooltip>
                    );
                  }

                  return newPlanLink;
                })()}
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const hasChildren = Boolean(item.children && item.children.length > 0);
                  const childActive =
                    hasChildren &&
                    item.children!.some((child) => isActiveRoute(child.href));
                  const active = hasChildren ? childActive : isActiveRoute(item.href);

                  if (hasChildren && !compact) {
                    const isOpen = Boolean(openGroups[item.label] ?? childActive);
                    return (
                      <div key={item.label} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => toggleGroup(item.label)}
                          aria-expanded={isOpen}
                          className={cn(
                            'group relative flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13.5px] transition-all duration-150',
                            childActive
                              ? 'bg-[#f1f4ea] font-semibold text-[#244530]'
                              : 'font-medium text-[#546359] hover:bg-[#f1f4ea] hover:text-[#1d2d22]'
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <Icon
                              className={cn(
                                'h-[18px] w-[18px] shrink-0 transition-colors duration-150',
                                childActive
                                  ? 'text-[#244530]'
                                  : 'text-[#647367] group-hover:text-[#1d2d22]'
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-[#647367]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#647367]" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="ml-4 space-y-0.5 border-l border-[#d5ded1] pl-3 pt-0.5">
                            {item.children!.map((child) => {
                              const subActive = isActiveRoute(child.href);
                              return (
                                <Link
                                  key={child.href}
                                  href={child.href}
                                  onClick={onCloseMobile}
                                  className={cn(
                                    'relative flex items-center rounded-lg px-3 py-1.5 text-[13px] transition-all duration-150',
                                    subActive
                                      ? 'bg-[#e7f0e3] font-semibold text-[#244530] shadow-[inset_0_0_0_1px_rgba(36,69,48,0.12)]'
                                      : 'font-medium text-[#546359] hover:bg-[#f1f4ea] hover:text-[#1d2d22]'
                                  )}
                                >
                                  {subActive && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#244530]"
                                    />
                                  )}
                                  <span className="truncate">{child.label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const linkNode = (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onCloseMobile}
                      className={cn(
                        'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-all duration-150',
                        compact && 'mx-auto h-10 w-10 justify-center px-0 py-0',
                        active
                          ? 'bg-[#e7f0e3] font-semibold text-[#244530] shadow-[inset_0_0_0_1px_rgba(36,69,48,0.12)]'
                          : 'font-medium text-[#546359] hover:bg-[#f1f4ea] hover:text-[#1d2d22]'
                      )}
                    >
                      {/* Crisp 3px left pill indicator */}
                      {active && !compact && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#244530]"
                        />
                      )}
                      <Icon
                        className={cn(
                          'h-[18px] w-[18px] shrink-0 transition-colors duration-150',
                          active
                            ? 'text-[#244530]'
                            : 'text-[#647367] group-hover:text-[#1d2d22]'
                        )}
                      />
                      {!compact && <span className="truncate">{item.label}</span>}
                    </Link>
                  );

                  if (compact) {
                    return (
                      <Tooltip key={item.href}>
                        <TooltipTrigger render={linkNode} />
                        <TooltipContent side="right" sideOffset={10}>
                          {item.label}
                        </TooltipContent>
                      </Tooltip>
                    );
                  }

                  return linkNode;
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sticky Sidebar Footer */}
        <div
          className={cn(
            'shrink-0 border-t border-[#e1e6dc] p-2.5',
            compact ? 'flex flex-col items-center gap-2' : 'flex items-center justify-between gap-2'
          )}
        >
          {currentUser && (
            <div
              className={cn(
                'flex min-w-0 items-center gap-2.5',
                compact && 'justify-center'
              )}
              title={compact ? `${currentUser.name} (${currentUser.role})` : undefined}
            >
              <Avatar className="h-8 w-8 shrink-0 rounded-lg border border-[#d5ded1]">
                <AvatarImage
                  src={resolveAvatarUrl(currentUser.avatar) || undefined}
                  alt={currentUser.name || 'User'}
                  className="object-cover"
                />
                <AvatarFallback className="rounded-lg bg-[#244530] text-xs font-bold text-[#fefffb]">
                  {currentUser.name
                    ?.split(' ')
                    .filter(Boolean)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2) || 'U'}
                </AvatarFallback>
              </Avatar>
              {!compact && (
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#1d2d22]">
                    {currentUser.name}
                  </p>
                  <p className="truncate text-[10px] text-[#546359]">
                    {getRoleLabel(currentUser.role)}
                  </p>
                </div>
              )}
            </div>
          )}

          {!isMobileDrawer && compact && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={handleToggle}
                    aria-label="Expand sidebar"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#546359] transition-colors hover:bg-[#eef2e8] hover:text-[#1d2d22]"
                  >
                    <PanelLeftOpen className="h-4 w-4" />
                  </button>
                }
              />
              <TooltipContent side="right" sideOffset={10}>
                Expand sidebar (Ctrl+B)
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
    );
  };

  return (
    <TooltipProvider delay={150}>
      {/* Desktop Fixed Icon-Collapsible Sidebar */}
      <aside
        data-state={isCollapsed ? 'collapsed' : 'expanded'}
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 ease-linear lg:block',
          isCollapsed ? 'w-[72px]' : 'w-[256px]'
        )}
      >
        {sidebarContent(false)}
        {/* Subtle clickable SidebarRail on right edge */}
        <button
          type="button"
          onClick={handleToggle}
          aria-label="Toggle Sidebar"
          title="Toggle Sidebar (Ctrl+B)"
          className="absolute inset-y-0 -right-1.5 z-20 hidden w-3 cursor-ew-resize bg-transparent transition-colors hover:bg-[#244530]/15 lg:block"
        />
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
    </TooltipProvider>
  );
}

export default Sidebar;
