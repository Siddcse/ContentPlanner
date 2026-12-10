'use client';

import Link from 'next/link';
import { BarChart3, Calendar, PenSquare, Share2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { isManager } from '@/utils/permissions';
import { cn } from '@/utils/cn';

const ACTIONS = [
  {
    label: 'New Content Plan',
    href: '/posts/new',
    icon: PenSquare,
    primary: true,
  },
  {
    label: 'Content Calendar',
    href: '/calendar',
    icon: Calendar,
    primary: false,
  },
  {
    label: 'Platforms',
    href: '/platforms',
    icon: Share2,
    primary: false,
    hideForManager: true,
  },
  {
    label: 'Reports & Analytics',
    href: '/reports',
    icon: BarChart3,
    primary: false,
  },
];

export function QuickActions() {
  const userRole = useAuthStore((state) => state.user?.role);
  const visibleActions = ACTIONS.filter(
    (action) => !(action.hideForManager && isManager(userRole))
  );

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {visibleActions.map((action) => {
        const Icon = action.icon;
        return (
          <Link
            key={action.href}
            href={action.href}
            className={cn(
              'group inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30',
              action.primary
                ? 'bg-blue-600 text-white shadow-xs shadow-blue-600/20 hover:bg-blue-700 hover:shadow-sm'
                : 'border border-slate-200/90 bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 hover:bg-slate-50/80 hover:text-slate-900'
            )}
          >
            <span
              className={cn(
                'flex h-5 w-5 items-center justify-center rounded-md transition-colors',
                action.primary
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-100 text-slate-600 group-hover:bg-blue-50 group-hover:text-blue-600'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span>{action.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
