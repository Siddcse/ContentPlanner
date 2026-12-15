'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const INPUT_CLASS =
  'h-12 rounded-[11px] border-[#d5ded1] bg-[#f7f9f3] px-4 text-[15px] text-[#1d2d22] placeholder:text-[#647367] focus:bg-[#fefffb] focus:border-[#244530] focus:ring-2 focus:ring-[#244530]/15 focus-visible:bg-[#fefffb] focus-visible:border-[#244530] focus-visible:ring-2 focus-visible:ring-[#244530]/15';

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    try {
      await login(values.email, values.password);
      const user = useAuthStore.getState().user;
      toast.success('Signed in successfully');
      router.push(user?.role === 'client' ? '/client-dashboard' : '/dashboard');
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { error?: string; message?: string } };
      };
      const message = !axiosErr?.response
        ? 'Unable to connect to the server. Please make sure the backend is running.'
        : axiosErr.response.data?.error ||
          axiosErr.response.data?.message ||
          'Invalid email or password';
      toast.error(message);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-7 space-y-2.5">
        <h1 className="text-3xl font-bold tracking-tight text-[#1d2d22] sm:text-[36px] sm:leading-[1.2]">
          Welcome back
        </h1>
        <p className="text-[15px] text-[#546359]">
          Sign in to your KVT Planner agency or client workspace.
        </p>
      </div>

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

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-sm font-semibold text-[#1d2d22]">
              Password
            </Label>
            <Link
              href="/forgot-password"
              className="text-[13px] font-semibold text-[#244530] transition-colors hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              className={`${INPUT_CLASS} pr-11`}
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

        <Button
          type="submit"
          variant="lime"
          className="h-[52px] w-full rounded-[11px] text-[15px]"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              <span>Sign in to workspace</span>
              <ArrowRight className="ml-1.5 size-4" />
            </>
          )}
        </Button>
      </form>

      <div className="relative my-7">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-[#e1e6dc]" />
        </div>
        <div className="relative flex justify-center text-[13px]">
          <span className="bg-[#fefffb] px-3 font-medium text-[#546359]">
            New to KVT Planner?
          </span>
        </div>
      </div>

      <p className="text-center text-sm text-[#546359]">
        Don&apos;t have an agency workspace?{' '}
        <Link
          href="/register"
          className="font-semibold text-[#244530] transition-colors hover:underline"
        >
          Create one for free
        </Link>
      </p>
    </div>
  );
}
