'use client';

import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Square } from 'lucide-react';
import toast from 'react-hot-toast';
import { workApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { isAdmin } from '@/utils/permissions';
import type { Post, User } from '@/types';
import { LiveTimer } from '@/components/timeline/LiveTimer';
import { Button } from '@/components/ui/button';

type BannerTask = Omit<Post, 'assignedTo'> & {
  assignedTo?: string | Pick<User, '_id' | 'name'>;
};

/**
 * Displays the current user's active running work timer pill at the top of
 * Content Plans and Calendar pages for Managers and Editors/Designers.
 */
export function ActiveTimerBanner() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const enabled = Boolean(
    user?._id && !isAdmin(user?.role) && user?.role !== 'client'
  );

  const tasksQuery = useQuery({
    queryKey: ['work', 'my-tasks', 'active-timer-banner'],
    queryFn: () => workApi.getMyTasks({}),
    enabled,
    staleTime: 15000,
    refetchInterval: 30000,
  });

  const timerMutation = useMutation({
    mutationFn: ({
      postId,
      action,
    }: {
      postId: string;
      action: 'pause' | 'stop';
    }) => workApi.controlTimer(postId, action),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.action === 'pause' ? 'Work timer paused' : 'Work timer stopped'
      );
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Failed to update timer';
      toast.error(msg);
    },
  });

  const activeTask = useMemo(() => {
    if (!enabled || !user?._id) return undefined;
    const tasks: BannerTask[] = tasksQuery.data?.data?.tasks ?? [];
    return tasks.find((t) => {
      if (!t.activeSessionStart) return false;
      const assigneeId =
        typeof t.assignedTo === 'object' && t.assignedTo !== null
          ? t.assignedTo._id
          : t.assignedTo;
      return t.activeTimerUserId === user._id || assigneeId === user._id;
    });
  }, [enabled, user?._id, tasksQuery.data]);

  if (!enabled || !activeTask) {
    return null;
  }

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
      <div className="min-w-0">
        <p className="max-w-[160px] truncate font-semibold text-emerald-900">
          {activeTask.title}
        </p>
        <p className="text-[10px] text-emerald-700">Active Timer</p>
      </div>
      <LiveTimer
        baseSeconds={activeTask.totalWorkSeconds || 0}
        activeSessionStart={activeTask.activeSessionStart}
      />
      <div className="flex items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={timerMutation.isPending}
          onClick={() =>
            timerMutation.mutate({ postId: activeTask._id, action: 'pause' })
          }
          title="Pause timer"
          className="h-7 px-1.5 text-[11px] text-amber-800 border-amber-200 bg-amber-50 hover:bg-amber-100"
        >
          <Pause className="h-3 w-3" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={timerMutation.isPending}
          onClick={() =>
            timerMutation.mutate({ postId: activeTask._id, action: 'stop' })
          }
          title="Stop timer"
          className="h-7 px-1.5 text-[11px] text-rose-700 border-rose-200 bg-rose-50 hover:bg-rose-100"
        >
          <Square className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
