'use client';

import { cn } from '@/utils/cn';

interface KvtLogoProps {
  className?: string;
}

export function KvtLogo({ className }: KvtLogoProps) {
  return (
    <img
      src="/kvt-logo.png"
      alt="KVT Planner logo"
      className={cn('h-8 w-8 shrink-0 object-contain', className)}
    />
  );
}
