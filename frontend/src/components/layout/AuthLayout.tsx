'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Sparkles,
  Users,
} from 'lucide-react';

const FEATURE_HIGHLIGHTS = [
  {
    icon: CalendarDays,
    title: 'Visual Content Calendar',
    description: 'Plan and schedule multi-channel campaigns in one shared view.',
  },
  {
    icon: CheckCircle2,
    title: 'One-Click Client Approvals',
    description: 'Collect structured feedback and sign-offs without email chains.',
  },
  {
    icon: Users,
    title: 'Multi-Client Workspaces',
    description: 'Keep every brand, asset library, and permission cleanly isolated.',
  },
];

const CLIENT_AVATARS = [
  { initials: 'AM', bg: 'bg-blue-500/90' },
  { initials: 'SK', bg: 'bg-cyan-500/90' },
  { initials: 'JR', bg: 'bg-emerald-500/90' },
];

export interface AuthLayoutProps {
  children: React.ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-12">
      {/* Left Obsidian Branding Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0B0F19] p-10 text-white lg:col-span-5 lg:flex xl:col-span-5 xl:p-12">
        {/* Dot-grid background pattern */}
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              'radial-gradient(rgba(148, 163, 184, 0.24) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            maskImage:
              'radial-gradient(ellipse 85% 85% at 50% 45%, #000 55%, transparent 100%)',
          }}
        />

        {/* Subtle radial indigo / violet glows */}
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-blue-600/25 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-cyan-600/20 blur-[110px]" />

        {/* Top Logo + Editorial Headline */}
        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-3 transition-opacity hover:opacity-90"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-950/60 ring-1 ring-white/20">
              <Layers className="size-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-white">
              SocialFlow
            </span>
          </Link>

          <div className="mt-10 space-y-3.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/25 bg-blue-500/10 px-3 py-1 text-[11px] font-medium tracking-wide text-blue-200">
              <Sparkles className="size-3 text-blue-300" />
              <span>AGENCY CONTENT OPERATIONS</span>
            </div>

            <h1 className="text-3xl font-semibold leading-[1.15] tracking-tight text-white xl:text-[2rem]">
              Plan, approve, and publish client content at scale.
            </h1>

            <p className="max-w-md text-sm leading-relaxed text-slate-400">
              Replace scattered spreadsheets and endless email threads with a
              single high-trust workspace built for agencies and their clients.
            </p>
          </div>
        </div>

        {/* Glassmorphic Live-Preview Workflow Card */}
        <div className="relative z-10 my-8">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-black/50 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-blue-400" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Client Approval Flow
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                Approved
                <Check className="size-3 stroke-[2.5]" />
              </span>
            </div>

            <div className="mt-4 rounded-xl border border-white/[0.07] bg-slate-950/50 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">
                    Q4 Product Launch · Instagram Reel
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    &ldquo;Final cut and caption look sharp — ready for Thursday&apos;s drop.&rdquo;
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                  9:16 Reel
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/[0.07] pt-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex -space-x-2">
                    {CLIENT_AVATARS.map((avatar) => (
                      <span
                        key={avatar.initials}
                        className={`flex size-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-[#0B0F19] ${avatar.bg}`}
                      >
                        {avatar.initials}
                      </span>
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Signed off by Acme Studio
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300 tabular-nums">
                  <Clock className="size-3 text-blue-400" />
                  <span>Thu, 10:00 AM</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Feature Highlights */}
        <div className="relative z-10 space-y-3.5 border-t border-white/10 pt-6">
          {FEATURE_HIGHLIGHTS.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="flex items-start gap-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-blue-300">
                  <Icon className="size-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold tracking-tight text-slate-100">
                    {feature.title}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    {feature.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Right Crisp Form Panel */}
      <main className="relative flex flex-col justify-between bg-white px-6 py-6 sm:px-10 sm:py-8 lg:col-span-7 lg:px-14 xl:col-span-7">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 lg:invisible lg:pointer-events-none"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-slate-950 text-white shadow-sm ring-1 ring-slate-900/10">
              <Layers className="size-4 text-blue-400" />
            </span>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              SocialFlow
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
        <div className="mx-auto my-auto w-full max-w-[420px] py-10">
          {children}
        </div>

        {/* Subtle Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-5 text-xs text-slate-400">
          <span>&copy; 2026 SocialFlow</span>
          <span>Multi-tenant agency workspace</span>
        </div>
      </main>
    </div>
  );
}

export default AuthLayout;
