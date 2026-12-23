'use client';

import { useRouter } from 'next/navigation';
import { ClientFormView } from '@/components/clients/ClientFormView';

export default function NewClientWorkspacePage() {
  const router = useRouter();

  return (
    <ClientFormView
      backHref="/clients"
      backLabel="Back to Clients"
      onSuccess={(saved) =>
        router.push(saved ? `/clients/${saved.publicId || saved._id}` : '/clients')
      }
      onCancel={() => router.push('/clients')}
    />
  );
}
