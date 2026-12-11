'use client';

import { cn } from '@/utils/cn';

interface KvtLogoProps {
  className?: string;
}

export function KvtLogo({ className }: KvtLogoProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-7 w-7 shrink-0', className)}
      aria-label="KVT Planner logo"
    >
      <defs>
        <linearGradient id="kvt-bar-grad" x1="20" y1="12" x2="45" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="55%" stopColor="#0369A1" />
          <stop offset="100%" stopColor="#003EB3" />
        </linearGradient>
        <linearGradient id="kvt-arm-grad" x1="86" y1="14" x2="26" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="45%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0047AB" />
        </linearGradient>
        <linearGradient id="kvt-tri-grad" x1="65" y1="50" x2="88" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#003EB3" />
        </linearGradient>
      </defs>

      {/* Left vertical rounded bar with curved notch */}
      <path
        d="M22 24C22 14.5 34.5 11.5 40.5 19.2L53.5 36.2C56.8 40.5 56.2 46.7 52.1 50.2L39.8 60.8C32.8 66.8 22 61.9 22 52.7V24Z"
        fill="url(#kvt-bar-grad)"
      />
      <path
        d="M22 46C22 56.5 31.8 62.5 40.2 57.4L44 55V77C44 84.7 37.7 91 30 91C25.6 91 22 87.4 22 83V46Z"
        fill="url(#kvt-bar-grad)"
      />

      {/* Diagonal ribbon arm */}
      <path
        d="M84.8 16.5C88.9 20.6 88.8 27.3 84.6 31.3L42.8 71.1C34.2 79.3 22 73.2 22 61.3V53.5C22 61.5 31.5 65.7 37.5 60.4L70.1 20.1C73.9 15.4 80.7 12.4 84.8 16.5Z"
        fill="url(#kvt-arm-grad)"
      />

      {/* Bottom-right rounded triangle */}
      <path
        d="M62.5 56.8C65.8 52.6 72.2 52.7 75.4 57L87.8 73.7C91.5 78.7 87.9 85.8 81.7 85.8H56.1C49.9 85.8 46.3 78.7 50 73.7L62.5 56.8Z"
        fill="url(#kvt-tri-grad)"
      />
    </svg>
  );
}
