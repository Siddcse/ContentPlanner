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
              'group inline-flex h-9 items-center gap-2 rounded-[9px] px-3.5 text-sm font-medium transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#244530]/25',
              action.primary
                ? 'bg-[#ddf78c] font-semibold text-[#1d2d22] shadow-2xs hover:bg-[#d2f074]'
                : 'border border-[#e1e6dc] bg-[#fefffb] text-[#1d2d22] shadow-[0_1px_2px_rgba(29,45,34,0.03)] hover:border-[#d5ded1] hover:bg-[#f7f9f3]'
            )}
          >
            <span
              className={cn(
                'flex h-5 w-5 items-center justify-center rounded-md transition-colors',
                action.primary
                  ? 'bg-[#1d2d22]/10 text-[#1d2d22]'
                  : 'bg-[#e7f0e3] text-[#244530] group-hover:bg-[#d5e6ce]'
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
