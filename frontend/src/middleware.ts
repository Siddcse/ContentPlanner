import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/workspace',
  '/clients',
  '/posts',
  '/calendar',
  '/platforms',
  '/media',
  '/approvals',
  '/publishing',
  '/reports',
  '/team',
  '/settings',
  '/monitoring',
  '/client-dashboard',
  '/client-posts',
  '/client-calendar',
  '/client-approvals',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const token = request.cookies.get('token')?.value;
  const hasSessionFlag = request.cookies.get('sf_auth')?.value === '1';
  if ((!token || token === 'none') && !hasSessionFlag) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/workspace/:path*',
    '/clients/:path*',
    '/posts/:path*',
    '/calendar/:path*',
    '/platforms/:path*',
    '/media/:path*',
    '/approvals/:path*',
    '/publishing/:path*',
    '/reports/:path*',
    '/team/:path*',
    '/settings/:path*',
    '/monitoring/:path*',
    '/client-dashboard/:path*',
    '/client-posts/:path*',
    '/client-calendar/:path*',
    '/client-approvals/:path*',
  ],
};
