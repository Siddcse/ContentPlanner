'use client';

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import {
  formatDurationHMS,
  getCurrentSessionSeconds,
  getTotalWorkSeconds,
} from '@/utils/timerHelpers';
import { cn } from '@/utils/cn';

interface LiveTimerProps {
  /** Accumulated seconds from completed/paused sessions. */
  baseSeconds?: number;
  /** ISO timestamp of the currently running session, if any. */
  activeSessionStart?: string | null;
  /** Visual variant: 'live' shows current + total, 'compact' shows single HH:MM:SS. */
  variant?: 'live' | 'compact';
  className?: string;
}

/**
 * Displays a live-ticking HH:MM:SS timer when a session is active,
 * or static formatted total duration when idle/paused.
 */
export function LiveTimer({
  baseSeconds = 0,
  activeSessionStart,
  variant = 'live',
  className,
}: LiveTimerProps) {
  const isRunning = Boolean(activeSessionStart);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, activeSessionStart]);

  const currentSessionSec = getCurrentSessionSeconds(activeSessionStart, nowMs);
  const totalSec = getTotalWorkSeconds(baseSeconds, activeSessionStart, nowMs);

  if (!isRunning && totalSec === 0) {
    return <span className={cn('text-xs text-slate-400', className)}>—</span>;
  }

  if (variant === 'compact') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums',
          isRunning ? 'text-emerald-700' : 'text-[#546359]',
          className
        )}
      >
        <Clock className={cn('h-3.5 w-3.5', isRunning && 'animate-pulse text-emerald-600')} />
        {formatDurationHMS(totalSec)}
      </span>
    );
  }

  return (
    <div className={cn('flex flex-col gap-0.5', className)}>
      <span
        className={cn(
          'inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums',
          isRunning
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-[#e1e6dc] bg-[#f7f9f3] text-[#546359]'
        )}
      >
        {isRunning ? (
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
        ) : (
          <Clock className="h-3 w-3 text-[#647367]" />
        )}
        {formatDurationHMS(isRunning ? currentSessionSec : totalSec)}
      </span>
      {isRunning && baseSeconds > 0 && (
        <span className="font-mono text-[10px] tabular-nums text-[#546359]">
          Total: {formatDurationHMS(totalSec)}
        </span>
      )}
    </div>
  );
}

interface AggregateLiveTimerProps {
  /** Base seconds summed across all tasks. */
  totalBaseSeconds: number;
  /** Active session start timestamps for all currently running tasks. */
  activeSessionStarts: string[];
  className?: string;
}

/**
 * Displays combined live-ticking total tracked time across multiple active timers.
 */
export function AggregateLiveTimer({
  totalBaseSeconds,
  activeSessionStarts,
  className,
}: AggregateLiveTimerProps) {
  const hasRunning = activeSessionStarts.length > 0;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!hasRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasRunning, activeSessionStarts.length]);

  const activeElapsed = activeSessionStarts.reduce(
    (sum, start) => sum + getCurrentSessionSeconds(start, nowMs),
    0
  );

  return (
    <span className={cn('font-mono tabular-nums', className)}>
      {formatDurationHMS(totalBaseSeconds + activeElapsed)}
    </span>
  );
}
