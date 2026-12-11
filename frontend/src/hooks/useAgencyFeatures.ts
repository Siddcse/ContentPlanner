'use client';

import { useQuery } from '@tanstack/react-query';
import { agencyApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';

export function useAgencyFeatures() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);

  const query = useQuery<{ taskApprovalEnabled: boolean }>({
    queryKey: ['agency', 'features'],
    queryFn: async () => {
      const res = await agencyApi.getFeatures();
      return res?.data ?? res ?? { taskApprovalEnabled: false };
    },
    enabled: Boolean(isAuthenticated && user?._id && user?.role !== 'client'),
    staleTime: 60_000,
  });

  return {
    taskApprovalEnabled: Boolean(query.data?.taskApprovalEnabled),
    isLoading: query.isLoading,
  };
}
