'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { KvtLogo } from '@/components/common/KvtLogo';

export interface AuthLayoutProps {
  children: React.ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-12">
      {/* Left Classic Editorial Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0B0F19] p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        {/* Subtle architectural grid & soft ambient glow */}
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(148, 163, 184, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.08) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage:
              'radial-gradient(ellipse 80% 70% at 30% 35%, #000 35%, transparent 100%)',
          }}
        />
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-blue-600/15 blur-[120px]" />

        {/* Brand Mark */}
        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-3 transition-opacity hover:opacity-90"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-white/15">
              <KvtLogo className="size-6" />
            </span>
            <span className="text-base font-semibold tracking-tight text-white">
              KVT Planner
            </span>
          </Link>
        </div>

        {/* Classic Editorial Statement */}
        <div className="relative z-10 my-auto max-w-md space-y-5 py-12">
          <h1 className="text-3xl font-semibold leading-[1.18] tracking-tight text-white xl:text-[2.15rem]">
            Plan, approve, and publish client content with clarity.
          </h1>
          <p className="text-[15px] leading-relaxed text-slate-400">
            A dedicated workspace for agencies and their clients—bringing
            content calendars, production workflows, and sign-offs into one
            place.
          </p>
        </div>

        {/* Quiet Bottom Pillars */}
        <div className="relative z-10 border-t border-white/10 pt-6">
          <div className="grid grid-cols-3 gap-4 text-xs">
            <div>
              <p className="font-medium text-slate-200">Content Plans</p>
              <p className="mt-1 text-slate-500">Calendar &amp; scheduling</p>
            </div>
            <div>
              <p className="font-medium text-slate-200">Approvals</p>
              <p className="mt-1 text-slate-500">Direct client sign-off</p>
            </div>
            <div>
              <p className="font-medium text-slate-200">Workspaces</p>
              <p className="mt-1 text-slate-500">Isolated per client</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Crisp Form Panel */}
      <main className="relative flex flex-col justify-between bg-white px-6 py-6 sm:px-10 sm:py-8 lg:col-span-7 lg:px-14">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 lg:invisible lg:pointer-events-none"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
              <KvtLogo className="size-6" />
            </span>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              KVT Planner
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to home</span>
          </Link>
        </div>

        {/* Centered Form Container */}
        <div className="mx-auto my-auto w-full max-w-[400px] py-10">
          {children}
        </div>

        {/* Subtle Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-5 text-xs text-slate-400">
          <span>&copy; 2026 KVT Planner</span>
          <span>Multi-tenant agency workspace</span>
        </div>
      </main>
    </div>
  );
}

export default AuthLayout;
