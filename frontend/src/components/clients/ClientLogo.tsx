'use client';

import { useState, useSyncExternalStore } from 'react';
import { resolveMediaUrl } from '@/lib/avatar';
import { cn } from '@/utils/cn';
import { Switch } from '@/components/ui/switch';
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
        'flex shrink-0 items-center justify-center overflow-hidden border border-[#e1e6dc] bg-[#fefffb] p-0.5 shadow-2xs',
        sizeClassName,
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={displayName}
        loading="lazy"
        decoding="async"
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

const MANAGER_CLIENT_BADGE_STORAGE_KEY = 'socialflow_manager_show_client_badge';
const MANAGER_CLIENT_BADGE_EVENT = 'sf-manager-client-badge-change';

function subscribeManagerClientBadge(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === MANAGER_CLIENT_BADGE_STORAGE_KEY || e.key === null) callback();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(MANAGER_CLIENT_BADGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(MANAGER_CLIENT_BADGE_EVENT, callback);
  };
}

function getManagerClientBadgeSnapshot() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MANAGER_CLIENT_BADGE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getManagerClientBadgeServerSnapshot() {
  return false;
}

/**
 * Persisted toggle state for whether Managers also see the client name badge alongside uploaded logos.
 */
export function useManagerClientBadge(enabled: boolean) {
  const stored = useSyncExternalStore(
    subscribeManagerClientBadge,
    getManagerClientBadgeSnapshot,
    getManagerClientBadgeServerSnapshot
  );

  const setShowClientBadge = (next: boolean) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(MANAGER_CLIENT_BADGE_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage quota/privacy mode errors
    }
    window.dispatchEvent(new Event(MANAGER_CLIENT_BADGE_EVENT));
  };

  return [enabled ? stored : false, setShowClientBadge] as const;
}

/**
 * Manager-only switch to optionally show the client name badge alongside an uploaded client logo.
 */
export function ManagerClientBadgeToggle({
  checked,
  onCheckedChange,
  id = 'manager-client-badge-toggle',
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
}) {
  return (
    <label
      htmlFor={id}
      className="inline-flex h-8 cursor-pointer select-none items-center gap-2 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-2.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-[#f7f9f3]"
    >
      <Switch
        id={id}
        size="sm"
        checked={checked}
        onCheckedChange={(val) => onCheckedChange(val)}
        className="data-checked:bg-[#244530] data-unchecked:bg-[#d5ded1]"
      />
      <span>Show Client Badge</span>
    </label>
  );
}

export function ClientLogo({
  logo,
  name,
  color = '#244530',
  sizeClassName = 'h-11 w-11 rounded-xl',
  className,
  textClassName = 'text-sm',
}: ClientLogoProps) {
  const { getValidUrl, markFailed } = useFailedMediaUrls();
  const validSrc = getValidUrl(logo);
  const displayName = name || 'Client';
  const resolvedColor =
    !color || color.toUpperCase() === '#2563EB' ? '#244530' : color;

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
      style={{ backgroundColor: resolvedColor }}
    >
      {getInitials(displayName)}
    </div>
  );
}
