'use client';

import { useAuthStore } from '@/store/authStore';
import { EmployeeProfileView } from '@/components/team/EmployeeProfileView';

export default function MyProfilePage() {
  const user = useAuthStore((state) => state.user);
  const employeeId = user?.publicId || user?._id || '';

  return <EmployeeProfileView employeeId={employeeId} isSelfProfileRoute />;
}
