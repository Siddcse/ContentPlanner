'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pause, Play, Square } from 'lucide-react';
import toast from 'react-hot-toast';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { isAdmin, isManagement } from '@/utils/permissions';
import { LiveTimer } from '@/components/timeline/LiveTimer';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';

interface TimerPostLike {
  _id: string;
  assignedTo?: string | { _id: string } | null;
  activeSessionStart?: string | null;
  totalWorkSeconds?: number;
  workSessions?: Array<{ status?: string }>;
  workStatus?: string;
}

interface PostTimerControlProps {
  post: TimerPostLike;
  className?: string;
}

/**
 * Reusable live timer + Start/Pause/Resume/Stop controls for a post/task.
 * Usable inside Content Plans, Calendar Day Drawer, and Post Detail modals.
 */
export function PostTimerControl({ post, className }: PostTimerControlProps) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);

  if (isAdmin(user?.role) || user?.role === 'client') {
    return null;
  }

  const assigneeId =
    typeof post.assignedTo === 'object' && post.assignedTo !== null
      ? post.assignedTo._id
      : post.assignedTo;

  const canControl =
    Boolean(user?._id) &&
    (isManagement(user?.role) ||
      (Boolean(assigneeId) && assigneeId === user?._id));

  const timerMutation = useMutation({
    mutationFn: (action: 'start' | 'pause' | 'resume' | 'stop') =>
      workApi.controlTimer(post._id, action),
    onSuccess: (_res, action) => {
      const msgMap: Record<'start' | 'pause' | 'resume' | 'stop', string> = {
        start: 'Work timer started',
        pause: 'Work timer paused',
        resume: 'Work timer resumed',
        stop: 'Work timer stopped',
      };
      toast.success(msgMap[action]);
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      queryClient.invalidateQueries({ queryKey: ['work'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Failed to control timer';
      toast.error(msg);
    },
  });

  const isRunning = Boolean(post.activeSessionStart);
  const sessions = post.workSessions || [];
  const lastSession = sessions[sessions.length - 1];
  const hasPrevious = sessions.length > 0 || (post.totalWorkSeconds || 0) > 0;
  const isPaused = !isRunning && lastSession?.status === 'paused';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] px-2.5 py-2',
        className
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#546359]">
          Work Timer
        </span>
        <LiveTimer
          baseSeconds={post.totalWorkSeconds || 0}
          activeSessionStart={post.activeSessionStart}
          variant="compact"
        />
      </div>

      {canControl && (
        <div className="flex items-center gap-1.5">
          {isRunning ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={timerMutation.isPending}
                onClick={() => timerMutation.mutate('pause')}
                title="Pause timer"
                className="h-7 gap-1 border-amber-200 bg-amber-50 px-2 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
              >
                <Pause className="h-3 w-3" />
                Pause
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={timerMutation.isPending}
                onClick={() => timerMutation.mutate('stop')}
                title="Stop timer"
                className="h-7 gap-1 border-rose-200 bg-rose-50 px-2 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
              >
                <Square className="h-3 w-3" />
                Stop
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={timerMutation.isPending}
                onClick={() =>
                  timerMutation.mutate(hasPrevious ? 'resume' : 'start')
                }
                title={hasPrevious ? 'Resume timer' : 'Start timer'}
                className="h-7 gap-1 border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
              >
                <Play className="h-3 w-3" />
                {hasPrevious ? 'Resume' : 'Start'}
              </Button>
              {isPaused && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={timerMutation.isPending}
                  onClick={() => timerMutation.mutate('stop')}
                  title="Stop timer"
                  className="h-7 px-2 text-[11px] font-medium text-rose-700 border-rose-200 bg-rose-50 hover:bg-rose-100"
                >
                  <Square className="h-3 w-3" />
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
