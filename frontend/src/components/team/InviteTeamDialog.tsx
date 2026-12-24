'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Briefcase, Eye, EyeOff, Loader2, Lock, Mail, Phone, User, UserCheck, UserPlus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { isSuperAdmin } from '@/utils/permissions';

const PROFESSION_PRESETS = [
  'Video Editor',
  'Graphic Designer',
  'Content Writer',
  'Social Media Manager',
  'SMM / SME',
  'Copywriter',
  'Motion Designer',
  'Strategist',
];

const inviteTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters'),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address'),
  role: z.enum(['agency_admin', 'manager', 'editor_designer', 'team_member']),
  profession: z
    .string()
    .trim()
    .min(2, 'Please enter or select a profession (e.g. Video Editor)'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters'),
  phone: z.string().trim().optional(),
});

type InviteTeamFormValues = z.infer<typeof inviteTeamSchema>;

interface InviteTeamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: 'invite' | 'manual';
}

export function InviteTeamDialog({
  open,
  onOpenChange,
  initialMode = 'invite',
}: InviteTeamDialogProps) {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const canInviteAdmin = isSuperAdmin(currentUser?.role);
  const [mode, setMode] = useState<'invite' | 'manual'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<InviteTeamFormValues>({
    resolver: zodResolver(inviteTeamSchema),
    defaultValues: {
      name: '',
      email: '',
      role: 'editor_designer',
      profession: '',
      password: '',
      phone: '',
    },
  });

  const currentProfession = watch('profession');
  const isManual = mode === 'manual';

  const inviteMutation = useMutation({
    mutationFn: (data: InviteTeamFormValues) =>
      authApi.inviteTeamMember({ ...data, mode }),
    onSuccess: (_res, variables) => {
      queryClient.invalidateQueries({ queryKey: ['team'] });
      toast.success(
        isManual
          ? `Added ${variables.name} to the team`
          : `Invited ${variables.name} to the team`
      );
      reset();
      setShowPassword(false);
      onOpenChange(false);
    },
    onError: (error: unknown) => {
      const err = error as {
        response?: { data?: { error?: string; message?: string } };
        message?: string;
      };
      const message =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        (isManual ? 'Failed to add employee' : 'Failed to invite team member');
      toast.error(message);
    },
  });

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && !inviteMutation.isPending) {
      reset();
      setShowPassword(false);
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = (values: InviteTeamFormValues) => {
    inviteMutation.mutate(values);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md border-[#e1e6dc] bg-[#fefffb]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7f0e3] text-[#244530]">
              {isManual ? <UserCheck className="h-4.5 w-4.5" /> : <UserPlus className="h-4.5 w-4.5" />}
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-[#1d2d22]">
                {isManual ? 'Add Employee Manually' : 'Invite Team Member'}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#546359]">
                {isManual
                  ? 'Create an active employee account directly without sending an invite email.'
                  : 'Send an email invitation with a temporary password.'}
              </DialogDescription>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-1">
            <button
              type="button"
              onClick={() => setMode('invite')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                !isManual
                  ? 'bg-[#fefffb] text-[#1d2d22] shadow-2xs'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              }`}
            >
              Invite via Email
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                isManual
                  ? 'bg-[#fefffb] text-[#1d2d22] shadow-2xs'
                  : 'text-[#546359] hover:text-[#1d2d22]'
              }`}
            >
              Add Manually
            </button>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="invite-role" className="text-xs font-medium text-slate-700">
              Access Role
            </Label>
            <select
              id="invite-role"
              {...register('role')}
              className="h-9 w-full rounded-md border border-[#e1e6dc] bg-[#fefffb] px-3 text-sm text-slate-800 outline-none focus:border-[#244530]"
            >
              <option value="editor_designer">Editor / Designer (Tasks & Workspace)</option>
              <option value="team_member">Employee (Tasks & Workspace)</option>
              <option value="manager">Manager — SMM / SME (Assigned Clients & Team)</option>
              {canInviteAdmin && (
                <option value="agency_admin">Admin (Operations Head)</option>
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-name" className="text-xs font-medium text-slate-700">
              Full Name
            </Label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="invite-name"
                placeholder="e.g. Alex Rivera"
                className="pl-8.5 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
                aria-invalid={!!errors.name}
                disabled={inviteMutation.isPending}
                {...register('name')}
              />
            </div>
            {errors.name && (
              <p className="text-xs text-rose-600">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-email" className="text-xs font-medium text-slate-700">
              Work Email
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="invite-email"
                type="email"
                placeholder="alex@agency.com"
                className="pl-8.5 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
                aria-invalid={!!errors.email}
                disabled={inviteMutation.isPending}
                {...register('email')}
              />
            </div>
            {errors.email && (
              <p className="text-xs text-rose-600">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="invite-profession" className="text-xs font-medium text-slate-700">
              Profession / Specialty
            </Label>
            <div className="relative">
              <Briefcase className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="invite-profession"
                placeholder="e.g. Video Editor, Graphic Designer..."
                className="pl-8.5 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
                aria-invalid={!!errors.profession}
                disabled={inviteMutation.isPending}
                {...register('profession')}
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PROFESSION_PRESETS.map((preset) => {
                const selected = currentProfession === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={inviteMutation.isPending}
                    onClick={() =>
                      setValue('profession', preset, { shouldValidate: true })
                    }
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      selected
                        ? 'border-blue-600 bg-[#e7f0e3] text-[#244530]'
                        : 'border-[#e1e6dc] bg-[#f7f9f3] text-[#546359] hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            {errors.profession && (
              <p className="text-xs text-rose-600">{errors.profession.message}</p>
            )}
          </div>

          {isManual && (
            <div className="space-y-1.5">
              <Label htmlFor="invite-phone" className="text-xs font-medium text-slate-700">
                Phone Number <span className="text-slate-400">(Optional)</span>
              </Label>
              <div className="relative">
                <Phone className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="invite-phone"
                  placeholder="e.g. +91 98765 43210"
                  className="pl-8.5 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
                  disabled={inviteMutation.isPending}
                  {...register('phone')}
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="invite-password" className="text-xs font-medium text-slate-700">
              {isManual ? 'Account Password' : 'Temporary Password'}
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="invite-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Minimum 6 characters"
                className="pl-8.5 pr-9 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
                aria-invalid={!!errors.password}
                disabled={inviteMutation.isPending}
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-[#546359]"
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password ? (
              <p className="text-xs text-rose-600">{errors.password.message}</p>
            ) : (
              <p className="text-[11px] text-slate-400">
                Share this temporary password with the member so they can sign in.
              </p>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleClose(false)}
              disabled={inviteMutation.isPending}
              className="border-[#e1e6dc] text-slate-700 hover:bg-[#f7f9f3]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={inviteMutation.isPending}
              className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              {inviteMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  {isManual ? 'Adding Employee...' : 'Sending Invite...'}
                </>
              ) : (
                <>
                  {isManual ? (
                    <UserCheck className="mr-1.5 h-4 w-4" />
                  ) : (
                    <UserPlus className="mr-1.5 h-4 w-4" />
                  )}
                  {isManual ? 'Add Employee' : 'Send Invite'}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
