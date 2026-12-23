'use client';

import { use } from 'react';
import { EmployeeProfileView } from '@/components/team/EmployeeProfileView';

export default function TeamMemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <EmployeeProfileView employeeId={id} />;
}
