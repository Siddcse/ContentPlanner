'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Loader2, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { authApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { extractErrorMessage } from './clientHelpers';

const inviteClientSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Temporary password must be at least 6 characters'),
});

type InviteClientFormValues = z.infer<typeof inviteClientSchema>;

export interface InviteClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  clientName?: string;
  defaultEmail?: string;
}

export function InviteClientDialog({
  open,
  onOpenChange,
  clientId,
  clientName,
  defaultEmail,
}: InviteClientDialogProps) {
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteClientFormValues>({
    resolver: zodResolver(inviteClientSchema),
    defaultValues: {
      name: '',
      email: defaultEmail ?? '',
      password: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: '',
        email: defaultEmail ?? '',
        password: '',
      });
      setShowPassword(false);
    }
  }, [open, defaultEmail, reset]);

  const onSubmit = async (values: InviteClientFormValues) => {
    try {
      await authApi.inviteClient({
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        clientId,
      });

      toast.success(
        `Client portal account created for ${values.email.trim().toLowerCase()}`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to invite client user'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 sm:max-w-md">
        <DialogHeader className="border-b border-slate-100 px-6 py-5">
          <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-200/70">
            <UserPlus className="h-4 w-4" />
          </div>
          <DialogTitle className="text-lg font-semibold text-slate-900">
            Invite to Client Portal
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            {clientName
              ? `Grant ${clientName} isolated access to review posts, leave feedback, and approve schedules.`
              : 'Create Client Portal credentials scoped strictly to this client workspace.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 px-6 py-5">
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200/70 bg-blue-50/60 px-3 py-2.5 text-xs text-blue-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <span>
              This user will only see posts, calendar items, and approvals belonging to{' '}
              <strong className="font-semibold">{clientName || 'this client'}</strong>.
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-name" className="text-xs font-medium text-slate-700">
              Full Name <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="invite-name"
              placeholder="e.g. Jordan Taylor"
              className="h-10 border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
              {...register('name')}
            />
            {errors.name && (
              <p className="text-xs text-rose-600">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-email" className="text-xs font-medium text-slate-700">
              Email Address <span className="text-rose-500">*</span>
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="invite-email"
                type="email"
                placeholder="client@company.com"
                className="h-10 border-slate-200 pl-9 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('email')}
              />
            </div>
            {errors.email && (
              <p className="text-xs text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="invite-password"
              className="text-xs font-medium text-slate-700"
            >
              Temporary Password <span className="text-rose-500">*</span>
            </Label>
            <div className="relative">
              <Input
                id="invite-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Min. 6 characters"
                className="h-10 border-slate-200 pr-10 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-rose-600">{errors.password.message}</p>
            )}
          </div>

          <DialogFooter className="-mx-6 -mb-5 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="border-slate-200 bg-white"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send Portal Invite
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
