const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

/**
 * Stored avatars and client logos are served by the API under `/api/...`.
 * Resolve them against the API origin; external or blob URLs are returned unchanged.
 */
export function resolveAvatarUrl(src?: string | null): string | undefined {
  if (!src) return undefined;
  if (src.startsWith('/api/')) {
    try {
      return `${new URL(API_URL).origin}${src}`;
    } catch {
      return src;
    }
  }
  return src;
}

export const resolveMediaUrl = resolveAvatarUrl;
