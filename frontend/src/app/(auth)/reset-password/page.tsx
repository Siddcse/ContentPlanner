'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { authApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Reset token is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

const INPUT_CLASS =
  'h-12 rounded-[11px] border-[#d5ded1] bg-[#f7f9f3] px-4 text-[15px] text-[#1d2d22] placeholder:text-[#647367] focus:bg-[#fefffb] focus:border-[#244530] focus:ring-2 focus:ring-[#244530]/15 focus-visible:bg-[#fefffb] focus-visible:border-[#244530] focus-visible:ring-2 focus-visible:ring-[#244530]/15';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: initialToken,
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    try {
      await authApi.resetPassword(values.token.trim(), {
        password: values.password,
      });
      toast.success('Password reset successfully. Please sign in.');
      router.push('/login');
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { error?: string; message?: string } };
      };
      const message =
        axiosErr?.response?.data?.error ||
        axiosErr?.response?.data?.message ||
        'Failed to reset password. The token may be invalid or expired.';
      toast.error(message);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-7 space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-[#1d2d22] sm:text-[34px]">
          Set a new password
        </h1>
        <p className="text-[15px] text-[#546359]">
          Choose a strong password to regain access to your workspace.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {!initialToken && (
          <div className="space-y-2">
            <Label htmlFor="token" className="text-sm font-semibold text-[#1d2d22]">
              Reset Token
            </Label>
            <Input
              id="token"
              type="text"
              placeholder="Paste your password reset token"
              aria-invalid={!!errors.token}
              className={INPUT_CLASS}
              {...register('token')}
            />
            {errors.token && (
              <p className="text-xs font-medium text-destructive">
                {errors.token.message}
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="password" className="text-sm font-semibold text-[#1d2d22]">
            New Password
          </Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Minimum 6 characters"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              className={`${INPUT_CLASS} pr-10`}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-3.5 flex items-center text-[#647367] transition-colors hover:text-[#1d2d22]"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs font-medium text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="confirmPassword"
            className="text-sm font-semibold text-[#1d2d22]"
          >
            Confirm New Password
          </Label>
          <Input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            placeholder="Re-enter your new password"
            autoComplete="new-password"
            aria-invalid={!!errors.confirmPassword}
            className={INPUT_CLASS}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <p className="text-xs font-medium text-destructive">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="lime"
          className="mt-1 h-[52px] w-full rounded-[11px] text-[15px]"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Resetting password...
            </>
          ) : (
            <>
              <span>Reset Password</span>
              <ArrowRight className="ml-1.5 size-4" />
            </>
          )}
        </Button>
      </form>

      <div className="mt-7 border-t border-[#e1e6dc] pt-6 text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#244530] transition-colors hover:underline"
        >
          <ArrowLeft className="size-4" />
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16">
          <Loader2 className="size-6 animate-spin text-[#244530]" />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
