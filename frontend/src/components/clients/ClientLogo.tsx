'use client';

import { useState } from 'react';
import { resolveMediaUrl } from '@/lib/avatar';
import { cn } from '@/utils/cn';
import { getInitials } from './clientHelpers';

interface ClientLogoProps {
  logo?: string | null;
  name?: string | null;
  color?: string;
  sizeClassName?: string;
  className?: string;
  textClassName?: string;
}

export function ClientLogo({
  logo,
  name,
  color = '#2563EB',
  sizeClassName = 'h-11 w-11 rounded-xl',
  className,
  textClassName = 'text-sm',
}: ClientLogoProps) {
  const resolvedSrc = resolveMediaUrl(logo);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(resolvedSrc && failedSrc !== resolvedSrc);
  const displayName = name || 'Client';

  if (showImage) {
    return (
      <div
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white p-0.5 shadow-2xs',
          sizeClassName,
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedSrc}
          alt={displayName}
          onError={() => setFailedSrc(resolvedSrc ?? null)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center font-bold text-white shadow-2xs',
        sizeClassName,
        textClassName,
        className
      )}
      style={{ backgroundColor: color }}
    >
      {getInitials(displayName)}
    </div>
  );
}
