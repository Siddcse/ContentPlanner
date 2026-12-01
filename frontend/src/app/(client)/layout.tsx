import React from 'react';
import { ClientLayout } from '@/components/layout/ClientLayout';

export default function ClientGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ClientLayout>{children}</ClientLayout>;
}
