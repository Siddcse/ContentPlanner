'use client';

import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Info, Loader2 } from 'lucide-react';
import { socialAccountsApi } from '@/services/api';
import type { Platform, SocialAccount } from '@/types';
import { PLATFORMS } from '@/utils/constants';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { extractErrorMessage } from './clientHelpers';

const socialAccountSchema = z.object({
  platform: z.enum([
    'instagram',
    'facebook',
    'linkedin',
    'twitter',
    'pinterest',
    'youtube',
  ]),
  accountName: z.string().trim().min(2, 'Account name is required'),
  username: z.string().trim().optional(),
  profileImage: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          new URL(val);
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Please enter a valid image URL (e.g. https://...)' }
    )
    .optional(),
});

type SocialAccountFormValues = z.infer<typeof socialAccountSchema>;

export interface SocialAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  account?: SocialAccount | null;
}

export function SocialAccountDialog({
  open,
  onOpenChange,
  clientId,
  account,
}: SocialAccountDialogProps) {
  const isEditing = Boolean(account?._id);
  const queryClient = useQueryClient();

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SocialAccountFormValues>({
    resolver: zodResolver(socialAccountSchema),
    defaultValues: {
      platform: 'instagram',
      accountName: '',
      username: '',
      profileImage: '',
    },
  });

  useEffect(() => {
    if (!open) return;

    if (account) {
      reset({
        platform: account.platform === 'other' ? 'instagram' : account.platform,
        accountName: account.accountName ?? '',
        username: account.username ?? '',
        profileImage: account.profileImage ?? '',
      });
    } else {
      reset({
        platform: 'instagram',
        accountName: '',
        username: '',
        profileImage: '',
      });
    }
  }, [open, account, reset]);

  const onSubmit = async (values: SocialAccountFormValues) => {
    try {
      if (isEditing && account?._id) {
        await socialAccountsApi.updateAccount(account._id, {
          accountName: values.accountName.trim(),
          username: values.username?.trim() || undefined,
          profileImage: values.profileImage?.trim() || undefined,
        });
        toast.success('Social account updated');
      } else {
        await socialAccountsApi.createAccount({
          clientId,
          platform: values.platform as Platform,
          accountName: values.accountName.trim(),
          username: values.username?.trim() || undefined,
          profileImage: values.profileImage?.trim() || undefined,
        });
        toast.success('Social account registered (Manual Metadata)');
      }

      await queryClient.invalidateQueries({
        queryKey: ['social-accounts', clientId],
      });
      onOpenChange(false);
    } catch (err) {
      toast.error(
        extractErrorMessage(
          err,
          isEditing
            ? 'Failed to update social account'
            : 'Failed to add social account'
        )
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 sm:max-w-md">
        <DialogHeader className="border-b border-[#e1e6dc] px-6 py-5">
          <DialogTitle className="text-lg font-semibold text-[#1d2d22]">
            {isEditing ? 'Edit Social Account' : 'Add Social Account'}
          </DialogTitle>
          <DialogDescription className="text-sm text-[#546359]">
            Register social channel metadata for planning and simulated publishing.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 px-6 py-5">
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Saved as <strong>Manual Metadata (OAuth Pending)</strong>. Direct OAuth
              publishing tokens are not connected yet.
            </span>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-700">
              Platform <span className="text-rose-500">*</span>
            </Label>
            <Controller
              name="platform"
              control={control}
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(val) =>
                    field.onChange((val as Platform) ?? 'instagram')
                  }
                  disabled={isEditing}
                >
                  <SelectTrigger className="h-10 w-full border-[#e1e6dc] bg-[#fefffb]">
                    <SelectValue placeholder="Select platform" />
                  </SelectTrigger>
                  <SelectContent>
                    {PLATFORMS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {isEditing && (
              <p className="text-[11px] text-[#546359]">
                Platform cannot be changed after registration.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sa-name" className="text-xs font-medium text-slate-700">
              Account Name <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="sa-name"
              placeholder="e.g. Lumina Skincare Official"
              className="h-10 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
              {...register('accountName')}
            />
            {errors.accountName && (
              <p className="text-xs text-rose-600">{errors.accountName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sa-username" className="text-xs font-medium text-slate-700">
              Username / Handle
            </Label>
            <Input
              id="sa-username"
              placeholder="e.g. @luminaskincare"
              className="h-10 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
              {...register('username')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sa-image" className="text-xs font-medium text-slate-700">
              Profile Image URL
            </Label>
            <Input
              id="sa-image"
              placeholder="https://example.com/avatar.jpg"
              className="h-10 border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
              {...register('profileImage')}
            />
            {errors.profileImage && (
              <p className="text-xs text-rose-600">{errors.profileImage.message}</p>
            )}
          </div>

          <DialogFooter className="-mx-6 -mb-5 border-t border-[#e1e6dc] bg-[#f7f9f3] px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="border-[#e1e6dc] bg-[#fefffb]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Save Changes' : 'Add Account'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
