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
    <div className="flex min-h-screen flex-col bg-[#f7f8f4] p-3 sm:p-5 lg:flex-row lg:gap-6 lg:p-6">
      {/* Left Forest Editorial Panel */}
      <aside className="hidden flex-col justify-between overflow-hidden rounded-[28px] bg-[#244530] p-10 text-[#fefffb] lg:flex lg:w-[44%] lg:max-w-[704px] xl:p-14">
        {/* Brand Mark */}
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-3 transition-opacity hover:opacity-90"
          >
            <div className="flex size-10 items-center justify-center rounded-[9px] bg-[#fefffb]">
              <KvtLogo className="size-7" />
            </div>
            <span className="text-[21px] font-bold tracking-tight text-[#fefffb]">
              KVT Planner
            </span>
          </Link>
        </div>

        {/* Editorial Statement */}
        <div className="my-auto max-w-[570px] space-y-6 py-12">
          <div className="h-[5px] w-12 rounded-full bg-[#ddf78c]" />
          <h1 className="text-4xl font-bold leading-[1.15] tracking-tight text-[#fefffb] xl:text-[47px]">
            Plan, approve, and publish client content with clarity.
          </h1>
          <p className="text-[17px] leading-[1.6] text-[#dae7d6]">
            A dedicated workspace for agencies and their clients—bringing
            content calendars, production workflows, and sign-offs into one
            place.
          </p>
        </div>

        {/* Bottom Feature Cards */}
        <div className="border-t border-[#527159] pt-6">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-[12px] bg-[#31533c] px-3.5 py-3.5">
              <p className="text-sm font-semibold text-[#fefffb]">Content Plans</p>
              <p className="mt-1 text-xs text-[#dae7d6]">Calendar &amp; scheduling</p>
            </div>
            <div className="rounded-[12px] bg-[#31533c] px-3.5 py-3.5">
              <p className="text-sm font-semibold text-[#fefffb]">Approvals</p>
              <p className="mt-1 text-xs text-[#dae7d6]">Direct client sign-off</p>
            </div>
            <div className="rounded-[12px] bg-[#31533c] px-3.5 py-3.5">
              <p className="text-sm font-semibold text-[#fefffb]">Workspaces</p>
              <p className="mt-1 text-xs text-[#dae7d6]">Isolated per client</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Warm Cream Form Panel */}
      <main className="flex flex-1 flex-col justify-between bg-[#f7f8f4] px-3 py-3 sm:px-6 sm:py-5 lg:px-10 lg:py-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 lg:invisible lg:pointer-events-none"
          >
            <KvtLogo className="size-9" />
            <span className="text-base font-bold tracking-tight text-[#1d2d22]">
              KVT Planner
            </span>
          </Link>

          <Link
            href="/"
            className="group inline-flex items-center gap-2 rounded-full border border-[#d6ded1] bg-[#fefffb] px-4 py-2 text-[13px] font-medium text-[#1d2d22] shadow-xs transition-all duration-200 hover:border-[#244530]/35 hover:bg-white hover:text-[#244530] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#244530]/20"
          >
            <ArrowLeft className="size-3.5 text-[#546359] transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:text-[#244530]" />
            <span>Back to home</span>
          </Link>
        </div>

        {/* Centered Card Form Container */}
        <div className="mx-auto my-auto w-full max-w-[500px] py-6">
          <div className="rounded-[24px] border border-[#e1e6dc] bg-[#fefffb] p-7 sm:p-10">
            {children}
          </div>
        </div>

        {/* Subtle Footer */}
        <div className="flex items-center justify-between border-t border-[#e1e6dc] pt-5 text-xs font-medium text-[#546359]">
          <span>&copy; 2026 KVT Planner</span>
          <span>Multi-tenant agency workspace</span>
        </div>
      </main>
    </div>
  );
}

export default AuthLayout;
