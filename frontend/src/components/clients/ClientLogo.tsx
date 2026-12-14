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

/**
 * Renders an uploaded client logo image inside a bordered frame.
 */
export function UploadedClientLogo({
  src,
  name,
  sizeClassName = 'h-[46px] w-[46px] rounded-full',
  className,
  onError,
}: {
  src: string;
  name?: string | null;
  sizeClassName?: string;
  className?: string;
  onError?: () => void;
}) {
  const displayName = name || 'Client';

  return (
    <div
      title={displayName}
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white p-0.5 shadow-2xs',
        sizeClassName,
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={displayName}
        onError={onError}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

/**
 * Resolves media URLs while tracking any URLs that fail to load so views can fall back cleanly.
 */
export function useFailedMediaUrls() {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  const getValidUrl = (src?: string | null): string | undefined => {
    const resolved = resolveMediaUrl(src);
    if (!resolved || failedUrls[resolved]) return undefined;
    return resolved;
  };

  const markFailed = (src?: string | null) => {
    if (!src) return;
    setFailedUrls((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  return { getValidUrl, markFailed };
}

export function ClientLogo({
  logo,
  name,
  color = '#2563EB',
  sizeClassName = 'h-11 w-11 rounded-xl',
  className,
  textClassName = 'text-sm',
}: ClientLogoProps) {
  const { getValidUrl, markFailed } = useFailedMediaUrls();
  const validSrc = getValidUrl(logo);
  const displayName = name || 'Client';

  if (validSrc) {
    return (
      <UploadedClientLogo
        src={validSrc}
        name={displayName}
        sizeClassName={sizeClassName}
        className={className}
        onError={() => markFailed(validSrc)}
      />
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
