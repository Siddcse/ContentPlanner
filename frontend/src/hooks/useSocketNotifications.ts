'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/authStore';
import type { Notification } from '@/types';

type NotificationPayload = Partial<Notification> & {
  title?: string;
  message?: string;
};

function getSocketBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) {
    return process.env.NEXT_PUBLIC_SOCKET_URL;
  }
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export function useSocketNotifications() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      return;
    }

    const baseUrl = getSocketBaseUrl();
    const token =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('socialflow_token')
        : null;
    const socket: Socket = io(baseUrl, {
      withCredentials: true,
      ...(token ? { auth: { token } } : {}),
      transports: ['websocket', 'polling'],
    });

    const handleNewNotification = (payload?: NotificationPayload) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast(payload?.title || 'New notification');
    };

    const handlePlannerActivity = () => {
      queryClient.invalidateQueries({ queryKey: ['work'] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    };

    const handlePresenceUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['work', 'monitoring'] });
    };

    socket.on('notification:new', handleNewNotification);
    socket.on('planner:activity', handlePlannerActivity);
    socket.on('presence:update', handlePresenceUpdate);

    return () => {
      socket.off('notification:new', handleNewNotification);
      socket.off('planner:activity', handlePlannerActivity);
      socket.off('presence:update', handlePresenceUpdate);
      socket.disconnect();
    };
  }, [isAuthenticated, user?._id, queryClient]);
}

export default useSocketNotifications;
