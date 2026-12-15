'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { authApi } from '@/services/api';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from 'cn';

const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

const INPUT_CLASS =
  'h-12 rounded-[11px] border-[#d5ded1] bg-[#f7f9f3] px-4 text-[15px] text-[#1d2d22] placeholder:text-[#647367] focus:bg-[#fefffb] focus:border-[#244530] focus:ring-2 focus:ring-[#244530]/15 focus-visible:bg-[#fefffb] focus-visible:border-[#244530] focus-visible:ring-2 focus-visible:ring-[#244530]/15';

export default function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    try {
      const response = await authApi.forgotPassword({ email: values.email });
      const token =
        response?.data?.resetToken ||
        response?.resetToken ||
        response?.data?.token ||
        response?.token ||
        null;

      setDevToken(token);
      setSubmittedEmail(values.email);
      toast.success('Password reset instructions sent');
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { error?: string; message?: string } };
      };
      const message =
        axiosErr?.response?.data?.error ||
        axiosErr?.response?.data?.message ||
        'Unable to process password reset request';
      toast.error(message);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-7 space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-[#1d2d22] sm:text-[34px]">
          Reset your password
        </h1>
        <p className="text-[15px] text-[#546359]">
          {submittedEmail
            ? 'Check your inbox for your recovery link and next steps.'
            : 'Enter the email associated with your workspace and we will send a reset link.'}
        </p>
      </div>

      {submittedEmail ? (
        <div className="space-y-5 rounded-[14px] border border-[#e1e6dc] bg-[#f7f9f3] p-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] ring-1 ring-[#244530]/15">
              <CheckCircle2 className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#1d2d22]">
                Reset instructions sent
              </h2>
              <p className="text-xs text-[#546359]">
                Sent to <span className="font-medium text-[#1d2d22]">{submittedEmail}</span>
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#546359]">
            If an account exists for{' '}
            <span className="font-medium text-[#1d2d22]">{submittedEmail}</span>,
            we&apos;ve sent password reset instructions. Check your spam folder if
            you don&apos;t see it within a few minutes.
          </p>

          {devToken && (
            <div className="rounded-lg border border-dashed border-[#244530]/30 bg-[#e7f0e3]/60 p-3.5 text-left text-xs">
              <p className="font-semibold text-[#244530]">
                Development Reset Link
              </p>
              <p className="mt-1 text-[#546359]">
                A reset token was returned in the response:
              </p>
              <Link
                href={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className={cn(
                  buttonVariants({ variant: 'lime', size: 'sm' }),
                  'mt-2.5 h-9 w-full rounded-lg'
                )}
              >
                Continue to Reset Password
              </Link>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            className="h-11 w-full rounded-[11px] border-[#d5ded1] bg-[#fefffb] font-semibold text-[#244530] hover:bg-[#eef2e8]"
            onClick={() => {
              setSubmittedEmail(null);
              setDevToken(null);
            }}
          >
            <Mail className="mr-2 size-4" />
            Try a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-semibold text-[#1d2d22]">
              Email address
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="you@agency.com"
              autoComplete="email"
              aria-invalid={!!errors.email}
              className={INPUT_CLASS}
              {...register('email')}
            />
            {errors.email && (
              <p className="text-xs font-medium text-destructive">
                {errors.email.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="lime"
            className="h-[52px] w-full rounded-[11px] text-[15px]"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Sending instructions...
              </>
            ) : (
              <>
                <span>Send Reset Instructions</span>
                <ArrowRight className="ml-1.5 size-4" />
              </>
            )}
          </Button>
        </form>
      )}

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
