'use client';

import { use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { clientsApi } from '@/services/api';
import type { ClientWithPopulatedMembers } from '@/components/clients/clientHelpers';
import { ClientFormView } from '@/components/clients/ClientFormView';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function EditClientWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const { data: clientResponse, isLoading, isError } = useQuery({
    queryKey: ['client', id],
    queryFn: () => clientsApi.getClient(id),
    enabled: Boolean(id),
  });

  const client: ClientWithPopulatedMembers | undefined = clientResponse?.data;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Skeleton className="h-96 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
          <div className="space-y-6 lg:col-span-4">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !client) {
    return (
      <Card className="border-[#e1e6dc] bg-[#fefffb]">
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-semibold text-[#1d2d22]">
            Client workspace not found
          </h2>
          <Link href="/clients" className="mt-4">
            <Button variant="outline" className="border-[#e1e6dc]">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Clients
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const targetPath = `/clients/${client.publicId || client._id}`;

  return (
    <ClientFormView
      client={client}
      backHref={targetPath}
      backLabel={`Back to ${client.companyName || client.name}`}
      onSuccess={() => router.push(targetPath)}
      onCancel={() => router.push(targetPath)}
    />
  );
}
