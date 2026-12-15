'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MotionConfig, motion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileUp,
  MessageSquare,
  PenSquare,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { KvtLogo } from '@/components/common/KvtLogo';
import { useAuthStore } from '@/store/authStore';
import { buttonVariants } from '@/components/ui/button';
import { cn } from 'cn';

const CAPABILITIES = [
  {
    icon: Building2,
    badge: 'Multi-Tenant Isolation',
    title: 'Dedicated Client Workspaces',
    description:
      'Keep every brand isolated with its own content calendar, media vault, social channels, and role-scoped team permissions.',
    meta: 'Agency Admin · Team · Client Portal',
  },
  {
    icon: CalendarDays,
    badge: 'Visual Planning',
    title: 'Multi-Channel Content Calendar',
    description:
      'Draft platform-specific captions, attach approved creative assets, and schedule across Instagram, LinkedIn, X, Facebook, and YouTube.',
    meta: '6 Supported Social Channels',
  },
  {
    icon: CheckCircle2,
    badge: 'Zero Email Chaos',
    title: 'One-Click Client Approvals',
    description:
      'Invite clients into a calm, branded review portal where they can approve posts, request revisions, and leave threaded feedback.',
    meta: 'Full Approval Audit Trail',
  },
];

const LIFECYCLE_STEPS = [
  { step: '01', label: 'Onboard', sub: 'Add client & channels', icon: UserPlus },
  { step: '02', label: 'Create', sub: 'Draft tailored copy', icon: PenSquare },
  { step: '03', label: 'Upload', sub: 'Attach studio media', icon: FileUp },
  { step: '04', label: 'Approve', sub: 'One-click client sign-off', icon: CheckCircle2 },
  { step: '05', label: 'Schedule', sub: 'Lock calendar slots', icon: CalendarDays },
  { step: '06', label: 'Publish', sub: 'Ship on autopilot', icon: Send },
];

const CALENDAR_STRIP = [
  {
    day: 'Mon 21',
    platform: 'LinkedIn',
    title: 'Founder Q4 Vision',
    status: 'Published',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  },
  {
    day: 'Tue 22',
    platform: 'Instagram',
    title: 'Product Reel Teaser',
    status: 'Approved',
    dot: 'bg-blue-500',
    pill: 'bg-[#e7f0e3] text-[#244530] border-[#d5ded1]',
  },
  {
    day: 'Wed 23',
    platform: 'X / Twitter',
    title: 'Release Thread (8x)',
    status: 'Scheduled',
    dot: 'bg-sky-500',
    pill: 'bg-sky-50 text-sky-700 border-sky-200/80',
  },
  {
    day: 'Thu 24',
    platform: 'Instagram',
    title: 'Q4 Launch Carousel',
    status: 'Pending',
    dot: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-700 border-amber-200/80',
  },
  {
    day: 'Fri 25',
    platform: 'YouTube',
    title: 'Customer Case Study',
    status: 'Draft',
    dot: 'bg-slate-400',
    pill: 'bg-slate-100 text-slate-700 border-[#e1e6dc]',
  },
];

const FIGMA_EASE = [0.22, 1, 0.36, 1] as const;

function figmaReveal(y: number, delay: number, duration: number, inView = false) {
  const transition = { duration, delay, ease: FIGMA_EASE };
  return inView
    ? {
        initial: { opacity: 0.05, y },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.15 },
        transition,
      }
    : {
        initial: { opacity: 0.05, y },
        animate: { opacity: 1, y: 0 },
        transition,
      };
}

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();
  const [selectedDayIndex, setSelectedDayIndex] = useState(1);
  const [previewApproved, setPreviewApproved] = useState(true);

  useEffect(() => {
    if (isAuthenticated && user) {
      router.replace(user.role === 'client' ? '/client-dashboard' : '/dashboard');
    }
  }, [isAuthenticated, user, router]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#f7f8f4] text-[#1d2d22]">
      {/* Sticky Glassmorphic Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#e1e6dc] bg-[#fefffb]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <KvtLogo className="size-9" />
            <span className="text-[17px] font-bold tracking-tight text-[#1d2d22]">
              KVT Planner
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#546359] md:flex">
            <a href="#preview" className="transition-colors hover:text-[#1d2d22]">
              Product
            </a>
            <a href="#features" className="transition-colors hover:text-[#1d2d22]">
              Capabilities
            </a>
            <a href="#workflow" className="transition-colors hover:text-[#1d2d22]">
              Workflow
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'sm' }),
                'h-9 px-3.5 text-sm font-semibold text-[#1d2d22] hover:bg-[#eef2e8] hover:text-[#244530]'
              )}
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants({ variant: 'lime', size: 'sm' }),
                'h-9 rounded-[9px] px-4 text-sm'
              )}
            >
              Get Started
              <ArrowRight className="ml-1 size-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section with Subtle Grid Backdrop */}
        <section className="relative overflow-hidden border-b border-[#e1e6dc] bg-[#fefffb]">
          {/* Fine Architectural Grid */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(36, 69, 48, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(36, 69, 48, 0.04) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
              maskImage:
                'radial-gradient(ellipse 80% 70% at 50% 25%, #000 50%, transparent 100%)',
            }}
          />
          {/* Radial Forest Halo */}
          <div className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-[#ddf78c]/20 blur-[120px]" />

          <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pb-24 sm:pt-20">
            <div className="mx-auto max-w-3xl text-center">
              <motion.div
                {...figmaReveal(6, 0, 0.38)}
                className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-3.5 py-1.5 text-xs font-semibold text-[#244530]"
              >
                <Sparkles className="size-3.5 text-[#244530]" />
                <span>Built for Modern Marketing Agencies</span>
              </motion.div>

              <motion.h1
                {...figmaReveal(14, 0.08, 0.48)}
                className="text-4xl font-bold tracking-[-0.03em] text-[#1d2d22] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]"
              >
                Plan, approve, and publish client content{' '}
                <span className="text-[#244530]">
                  without the chaos
                </span>
              </motion.h1>

              <motion.p
                {...figmaReveal(10, 0.19, 0.46)}
                className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#546359] sm:text-lg"
              >
                KVT Planner brings your agency strategists, designers, and clients into one
                purpose-built operating system—from multi-channel drafting to one-click
                approvals and scheduled publishing.
              </motion.p>

              <motion.div
                {...figmaReveal(10, 0.3, 0.45)}
                className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
              >
                <Link
                  href="/register"
                  className={cn(
                    buttonVariants({ variant: 'lime', size: 'lg' }),
                    'h-11 w-full rounded-[10px] px-6 text-sm sm:w-auto'
                  )}
                >
                  Create Agency Workspace
                  <ArrowRight className="ml-1.5 size-4" />
                </Link>
                <Link
                  href="/login"
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'lg' }),
                    'h-11 w-full rounded-[10px] border-[#d5ded1] bg-[#fefffb] px-6 text-sm font-semibold text-[#1d2d22] hover:bg-[#f7f9f3] sm:w-auto'
                  )}
                >
                  Sign in to workspace
                </Link>
              </motion.div>
            </div>

            {/* Interactive-Style Product Preview Frame */}
            <motion.div
              id="preview"
              {...figmaReveal(22, 0.42, 0.68)}
              className="mx-auto mt-14 max-w-5xl scroll-mt-24"
            >
              <div className="overflow-hidden rounded-2xl border border-[#e1e6dc] bg-[#fefffb] shadow-[0_24px_70px_-18px_rgba(29,45,34,0.12)]">
                {/* Browser Chrome */}
                <div className="flex items-center justify-between border-b border-[#e1e6dc] bg-[#f7f9f3] px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-[#d5ded1]" />
                    <span className="size-2.5 rounded-full bg-[#d5ded1]" />
                    <span className="size-2.5 rounded-full bg-[#d5ded1]" />
                  </div>

                  <div className="hidden items-center gap-2 rounded-md border border-[#e1e6dc] bg-[#fefffb] px-3 py-1 text-[11px] font-medium text-[#546359] sm:flex">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    <span>app.socialflow.io/dashboard</span>
                  </div>

                  <span className="rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#244530]">
                    Agency Workspace
                  </span>
                </div>

                {/* Dashboard Mockup Body */}
                <div className="bg-[#f7f8f4] p-4 sm:p-6">
                  {/* KPI Row */}
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-3.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#546359]">
                        <span>Scheduled Posts</span>
                        <CalendarDays className="size-3.5 text-[#244530]" />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-xl font-bold tracking-tight text-[#1d2d22] tabular-nums">
                          48
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#244530]">
                          <TrendingUp className="size-3" />
                          +14%
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-3.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#546359]">
                        <span>Pending Approvals</span>
                        <Clock className="size-3.5 text-amber-600" />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-xl font-bold tracking-tight text-[#1d2d22] tabular-nums">
                          6
                        </span>
                        <span className="text-[11px] font-medium text-amber-700">
                          2 due today
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-3.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#546359]">
                        <span>Client Sign-Off Rate</span>
                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-xl font-bold tracking-tight text-[#1d2d22] tabular-nums">
                          98.4%
                        </span>
                        <span className="text-[11px] font-medium text-[#546359]">
                          Avg 2.1h
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-3.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#546359]">
                        <span>Active Client Brands</span>
                        <Building2 className="size-3.5 text-[#244530]" />
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-xl font-bold tracking-tight text-[#1d2d22] tabular-nums">
                          12
                        </span>
                        <span className="text-[11px] font-medium text-[#244530]">
                          All synced
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Calendar Strip + Client Approval Card */}
                  <div className="mt-4 grid gap-4 lg:grid-cols-12">
                    {/* Calendar Preview Strip */}
                    <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-4 shadow-2xs lg:col-span-7">
                      <div className="mb-3 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold text-[#1d2d22]">
                            Weekly Content Queue
                          </p>
                          <p className="text-[11px] text-[#546359]">
                            Click any slot to inspect scheduled campaign status
                          </p>
                        </div>
                        <span className="rounded-md bg-[#f7f9f3] px-2 py-1 text-[11px] font-medium text-[#546359]">
                          Oct 21 – Oct 25
                        </span>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-5">
                        {CALENDAR_STRIP.map((item, idx) => {
                          const active = selectedDayIndex === idx;
                          return (
                            <button
                              key={item.day}
                              type="button"
                              onClick={() => setSelectedDayIndex(idx)}
                              className={cn(
                                'flex flex-col items-start rounded-lg border p-2.5 text-left transition-all',
                                active
                                  ? 'border-[#244530]/40 bg-[#e7f0e3]/60 ring-2 ring-[#244530]/10'
                                  : 'border-[#e1e6dc] bg-[#f7f9f3] hover:border-[#244530]/30 hover:bg-[#fefffb]'
                              )}
                            >
                              <span className="text-[10px] font-medium text-[#546359] tabular-nums">
                                {item.day}
                              </span>
                              <span className="mt-1.5 text-[11px] font-semibold text-[#1d2d22] line-clamp-2">
                                {item.title}
                              </span>
                              <span className="mt-1 text-[10px] text-[#546359]">
                                {item.platform}
                              </span>
                              <span
                                className={cn(
                                  'mt-2.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                                  item.pill
                                )}
                              >
                                <span className={cn('size-1.5 rounded-full', item.dot)} />
                                {item.status}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Client Approval Card */}
                    <div className="flex flex-col justify-between rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-4 shadow-2xs lg:col-span-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="flex size-7 items-center justify-center rounded-lg bg-[#e7f0e3] text-xs font-semibold text-[#244530] ring-1 ring-[#d5ded1]">
                              AS
                            </span>
                            <div>
                              <p className="text-xs font-semibold text-[#1d2d22]">
                                Acme Studio · {CALENDAR_STRIP[selectedDayIndex].platform}
                              </p>
                              <p className="text-[11px] text-[#546359]">
                                {CALENDAR_STRIP[selectedDayIndex].title}
                              </p>
                            </div>
                          </div>

                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                              previewApproved
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                            )}
                          >
                            {previewApproved ? (
                              <>
                                Approved
                                <Check className="size-3 stroke-[2.5]" />
                              </>
                            ) : (
                              'In Review'
                            )}
                          </span>
                        </div>

                        <div className="mt-3 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#1d2d22]">
                            <MessageSquare className="size-3 text-[#244530]" />
                            <span>Client Feedback</span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#546359]">
                            &ldquo;Hook and CTA look great. Approved to lock this into the{' '}
                            {CALENDAR_STRIP[selectedDayIndex].day} slot.&rdquo;
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-[#e1e6dc] pt-3">
                        <span className="text-[11px] text-[#546359]">
                          Interactive approval preview
                        </span>
                        <button
                          type="button"
                          onClick={() => setPreviewApproved((prev) => !prev)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#d5ded1] bg-[#fefffb] px-2.5 py-1 text-[11px] font-medium text-[#1d2d22] shadow-2xs transition-colors hover:bg-[#f7f9f3]"
                        >
                          {previewApproved ? 'Reset Review' : 'Approve Post'}
                          <ChevronRight className="size-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 3-Column Capability Cards */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <motion.div {...figmaReveal(12, 0.08, 0.55, true)} className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#244530]">
              Platform Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1d2d22] sm:text-3xl">
              Everything an agency needs to ship social campaigns faster
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#546359] sm:text-base">
              Purpose-built workflows that keep internal production fast and external client
              reviews effortless.
            </p>
          </motion.div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {CAPABILITIES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  {...figmaReveal(16, 0.12 + idx * 0.09, 0.55, true)}
                  className="group flex flex-col justify-between rounded-2xl border border-[#e1e6dc] bg-[#fefffb] p-6 shadow-2xs transition-all hover:border-[#244530]/30 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex size-10 items-center justify-center rounded-xl border border-[#d5ded1] bg-[#e7f0e3] text-[#244530]">
                        <Icon className="size-5" />
                      </div>
                      <span className="rounded-full bg-[#f7f9f3] px-2.5 py-0.5 text-[11px] font-medium text-[#546359]">
                        {item.badge}
                      </span>
                    </div>

                    <h3 className="mt-5 text-base font-semibold tracking-tight text-[#1d2d22]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#546359]">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-[#e1e6dc] pt-4 text-xs font-medium text-[#546359]">
                    {item.meta}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 6-Step Lifecycle Bar */}
        <section
          id="workflow"
          className="border-y border-[#e1e6dc] bg-[#fefffb] py-20 scroll-mt-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div
              {...figmaReveal(10, 0.08, 0.49, true)}
              className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#244530]">
                  End-to-End Lifecycle
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1d2d22] sm:text-3xl">
                  From client onboarding to published post
                </h2>
              </div>
              <p className="max-w-md text-sm text-[#546359]">
                Every stage stays tracked in one unified pipeline so nothing stalls between
                drafts, feedback, and publishing.
              </p>
            </motion.div>

            <motion.div
              {...figmaReveal(14, 0.18, 0.55, true)}
              className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
            >
              {LIFECYCLE_STEPS.map((stage, index) => {
                const Icon = stage.icon;
                return (
                  <div
                    key={stage.label}
                    className="relative flex flex-col justify-between rounded-xl border border-[#e1e6dc] bg-[#f7f8f4] p-4 transition-colors hover:border-[#244530]/30 hover:bg-[#fefffb]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#244530] tabular-nums">
                        {stage.step}
                      </span>
                      <div className="flex size-7 items-center justify-center rounded-lg bg-[#fefffb] text-[#244530] shadow-2xs ring-1 ring-[#e1e6dc]">
                        <Icon className="size-3.5" />
                      </div>
                    </div>

                    <div className="mt-5">
                      <p className="text-sm font-semibold text-[#1d2d22]">{stage.label}</p>
                      <p className="mt-0.5 text-xs text-[#546359]">{stage.sub}</p>
                    </div>

                    {index < LIFECYCLE_STEPS.length - 1 && (
                      <div className="pointer-events-none absolute -right-2.5 top-1/2 z-10 hidden -translate-y-1/2 items-center justify-center rounded-full border border-[#e1e6dc] bg-[#fefffb] p-0.5 text-[#546359] lg:flex">
                        <ChevronRight className="size-3" />
                      </div>
                    )}
                  </div>
                );
              })}
            </motion.div>
          </div>
        </section>

        {/* Bottom CTA */}
        <motion.section
          {...figmaReveal(16, 0.12, 0.62, true)}
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6"
        >
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[#244530] px-6 py-10 text-[#fefffb] shadow-xl sm:flex-row sm:items-center sm:px-10">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight text-[#fefffb]">
                Ready to streamline your agency&apos;s content workflow?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#dae7d6]">
                Launch your multi-tenant workspace in seconds and invite your first client
                team today.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link
                href="/register"
                className={cn(
                  buttonVariants({ variant: 'lime', size: 'lg' }),
                  'h-11 rounded-[10px] px-5 text-sm'
                )}
              >
                Get Started
                <ArrowRight className="ml-1.5 size-4" />
              </Link>
              <Link
                href="/login"
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'lg' }),
                  'h-11 rounded-[10px] border-[#527159] bg-[#31533c] px-5 text-sm font-semibold text-[#fefffb] hover:bg-[#3b6348] hover:text-[#fefffb]'
                )}
              >
                Sign in
              </Link>
            </div>
          </div>
        </motion.section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#e1e6dc] bg-[#fefffb] py-7">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#546359] sm:flex-row sm:px-6">
          <div className="flex items-center gap-1.5">
            <KvtLogo className="size-5" />
            <span>&copy; 2026 KVT Planner. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-5 font-medium">
            <Link href="/login" className="transition-colors hover:text-[#1d2d22]">
              Sign in
            </Link>
            <Link href="/register" className="transition-colors hover:text-[#1d2d22]">
              Create Workspace
            </Link>
          </div>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}
