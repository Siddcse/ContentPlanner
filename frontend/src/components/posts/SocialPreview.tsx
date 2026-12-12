'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  Film,
  Globe,
  Heart,
  ImageIcon,
  MessageCircle,
  MoreHorizontal,
  Play,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { Client, Platform, PostMediaItem, PostType, SocialAccount } from '@/types';
import { PLATFORMS } from '@/utils/constants';
import { cn } from '@/utils/cn';
import { resolveMediaUrl } from '@/lib/avatar';

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

export interface SocialPreviewProps {
  platforms: Platform[];
  postType: PostType;
  title?: string;
  captions: Record<string, string>;
  hashtags: string[];
  media: PostMediaItem[];
  client?: Client | null;
  socialAccounts?: SocialAccount[];
  scheduledDate?: string;
  scheduledTime?: string;
  activePlatform?: Platform;
  onActivePlatformChange?: (platform: Platform) => void;
}

function getInitials(name?: string): string {
  if (!name) return 'SF';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isVideoItem(item?: PostMediaItem): boolean {
  if (!item) return false;
  if (item.type?.toLowerCase().includes('video')) return true;
  return /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(item.url ?? '');
}

function renderFormattedText(caption: string, hashtags: string[]) {
  const formattedTags = hashtags
    .map((h) => h.trim().replace(/^#+/, ''))
    .filter(Boolean)
    .map((h) => `#${h}`);

  const renderSegmentWithHashtags = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]+)/g);
    return parts.map((part, idx) =>
      part.startsWith('#') && part.length > 1 ? (
        <span key={idx} className="font-medium text-blue-600">
          {part}
        </span>
      ) : (
        <span key={idx}>{part}</span>
      )
    );
  };

  if (!caption.trim() && formattedTags.length === 0) {
    return (
      <span className="italic text-slate-400">
        Your caption and hashtags will preview here as you type...
      </span>
    );
  }

  return (
    <>
      {caption.trim() ? (
        <span className="whitespace-pre-wrap">{renderSegmentWithHashtags(caption)}</span>
      ) : null}
      {formattedTags.length > 0 && (
        <span className={cn(caption.trim() ? 'mt-1.5 block' : 'block', 'space-x-1.5')}>
          {formattedTags.map((tag) => (
            <span key={tag} className="inline-block font-medium text-blue-600">
              {tag}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

export function SocialPreview({
  platforms,
  postType,
  title,
  captions,
  hashtags,
  media,
  client,
  socialAccounts = [],
  scheduledDate,
  scheduledTime,
  activePlatform: controlledPlatform,
  onActivePlatformChange,
}: SocialPreviewProps) {
  const availablePlatforms: Platform[] =
    platforms.length > 0 ? platforms : ['instagram'];

  const [internalPlatform, setInternalPlatform] = useState<Platform>(
    availablePlatforms[0]
  );
  const [slideIndex, setSlideIndex] = useState(0);

  const activePlatform: Platform = useMemo(() => {
    if (controlledPlatform && availablePlatforms.includes(controlledPlatform)) {
      return controlledPlatform;
    }
    if (availablePlatforms.includes(internalPlatform)) {
      return internalPlatform;
    }
    return availablePlatforms[0];
  }, [controlledPlatform, internalPlatform, availablePlatforms]);

  useEffect(() => {
    if (slideIndex >= media.length && media.length > 0) {
      setSlideIndex(0);
    }
  }, [media.length, slideIndex]);

  const handlePlatformSelect = (p: Platform) => {
    setInternalPlatform(p);
    onActivePlatformChange?.(p);
  };

  const displayName =
    client?.companyName?.trim() || client?.name?.trim() || 'Client Brand';

  const matchedAccount = socialAccounts.find(
    (acc) => acc.platform === activePlatform
  );
  const fallbackHandle = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 20) || 'clientbrand';
  const handle = matchedAccount?.username
    ? matchedAccount.username.startsWith('@')
      ? matchedAccount.username
      : `@${matchedAccount.username}`
    : `@${fallbackHandle}`;
  const accountDisplayName = matchedAccount?.accountName || displayName;
  const avatarSrc = matchedAccount?.profileImage || resolveMediaUrl(client?.logo) || '';
  const brandAccent = client?.brandColors?.[0] || '#2563EB';

  const captionText =
    captions[activePlatform] ??
    captions._default ??
    Object.values(captions).find((c) => Boolean(c?.trim())) ??
    '';

  const currentMedia = media[slideIndex];
  const hasMultipleMedia = media.length > 1;
  const scheduleLabel = scheduledDate
    ? scheduledTime
      ? `${scheduledDate} · ${scheduledTime}`
      : scheduledDate
    : 'Just now · Preview';

  const renderMediaFrame = (aspectClass = 'aspect-square', roundedClass = '') => {
    if (postType === 'text' && media.length === 0) {
      return null;
    }

    if (media.length === 0) {
      return (
        <div
          className={cn(
            'flex flex-col items-center justify-center border-y border-slate-100 bg-slate-50/90 text-center',
            aspectClass,
            roundedClass
          )}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200/80">
            {postType === 'video' || postType === 'reel' ? (
              <Film className="h-5 w-5 text-slate-400" />
            ) : (
              <ImageIcon className="h-5 w-5 text-slate-400" />
            )}
          </div>
          <p className="mt-2.5 text-xs font-medium text-slate-500">
            No creative attached yet
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Upload media or choose from the library
          </p>
        </div>
      );
    }

    return (
      <div
        className={cn(
          'relative overflow-hidden bg-slate-950',
          aspectClass,
          roundedClass
        )}
      >
        {isVideoItem(currentMedia) ? (
          <video
            key={currentMedia.url}
            src={currentMedia.url}
            poster={currentMedia.thumbnail}
            controls
            className="h-full w-full object-contain"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={currentMedia.url || currentMedia.thumbnail}
            alt={title || 'Post creative preview'}
            className="h-full w-full object-cover"
          />
        )}

        {/* Carousel / Multi-media Badge & Navigation */}
        {hasMultipleMedia && (
          <>
            <div className="absolute top-2.5 right-2.5 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs tabular-nums">
              {slideIndex + 1} / {media.length}
            </div>

            <button
              type="button"
              onClick={() =>
                setSlideIndex((prev) => (prev - 1 + media.length) % media.length)
              }
              className="absolute top-1/2 left-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-sm transition hover:bg-white"
              aria-label="Previous media slide"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSlideIndex((prev) => (prev + 1) % media.length)}
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-sm transition hover:bg-white"
              aria-label="Next media slide"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-slate-900/45 px-2 py-1 backdrop-blur-xs">
              {media.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  className={cn(
                    'h-1.5 rounded-full transition-all',
                    idx === slideIndex ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55'
                  )}
                  aria-label={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>
          </>
        )}

        {(postType === 'reel' || postType === 'story') && !isVideoItem(currentMedia) && (
          <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-medium text-white uppercase backdrop-blur-xs">
            <Film className="h-3 w-3" />
            {postType}
          </div>
        )}
      </div>
    );
  };

  const renderClientAvatar = (sizeClass = 'size-9') => (
    <Avatar className={sizeClass}>
      {avatarSrc ? <AvatarImage src={avatarSrc} alt={accountDisplayName} /> : null}
      <AvatarFallback
        className="text-xs font-semibold text-white"
        style={{ backgroundColor: brandAccent }}
      >
        {getInitials(accountDisplayName)}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <div className="space-y-3">
      {/* Preview Header + Platform Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">
            Live Preview
          </span>
          <Badge
            variant="outline"
            className="border-slate-200 bg-slate-50 text-[10px] font-medium text-slate-500"
          >
            Mockup Preview
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {availablePlatforms.map((platform) => {
            const active = platform === activePlatform;
            return (
              <button
                key={platform}
                type="button"
                onClick={() => handlePlatformSelect(platform)}
                className={cn(
                  'rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                )}
              >
                {PLATFORM_LABELS[platform] ?? platform}
              </button>
            );
          })}
        </div>
      </div>

      {/* Platform-styled Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        {/* INSTAGRAM */}
        {activePlatform === 'instagram' && (
          <div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <div className="rounded-full bg-linear-to-tr from-amber-400 via-rose-500 to-purple-600 p-[2px]">
                  <div className="rounded-full bg-white p-[1.5px]">
                    {renderClientAvatar('size-8')}
                  </div>
                </div>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-slate-900">
                    {handle.replace(/^@/, '')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {accountDisplayName}
                  </p>
                </div>
              </div>
              <MoreHorizontal className="h-4 w-4 text-slate-500" />
            </div>

            {renderMediaFrame(
              postType === 'reel' || postType === 'story'
                ? 'aspect-[4/5]'
                : 'aspect-square'
            )}

            <div className="space-y-2 px-3.5 py-3">
              <div className="flex items-center justify-between text-slate-700">
                <div className="flex items-center gap-3.5">
                  <Heart className="h-5 w-5" />
                  <MessageCircle className="h-5 w-5" />
                  <Send className="h-5 w-5" />
                </div>
                <Bookmark className="h-5 w-5" />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-semibold text-slate-800">
                  Preview engagement
                </span>
                <span>Mockup</span>
              </div>

              <div className="text-xs leading-relaxed text-slate-800">
                <span className="mr-1.5 font-semibold text-slate-900">
                  {handle.replace(/^@/, '')}
                </span>
                {renderFormattedText(captionText, hashtags)}
              </div>
            </div>
          </div>
        )}

        {/* FACEBOOK */}
        {activePlatform === 'facebook' && (
          <div>
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-2.5">
                {renderClientAvatar('size-9')}
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {accountDisplayName}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-slate-500">
                    <span>{scheduleLabel}</span>
                    <span>·</span>
                    <Globe className="h-3 w-3" />
                  </p>
                </div>
              </div>
              <MoreHorizontal className="h-4 w-4 text-slate-500" />
            </div>

            <div className="px-4 pb-3 text-sm leading-relaxed text-slate-800">
              {renderFormattedText(captionText, hashtags)}
            </div>

            {renderMediaFrame('aspect-[16/10]')}

            <div className="border-t border-slate-100 px-3 py-2">
              <div className="grid grid-cols-3 gap-1 text-xs font-medium text-slate-600">
                <div className="flex items-center justify-center gap-1.5 rounded-md py-1.5 hover:bg-slate-50">
                  <ThumbsUp className="h-4 w-4" />
                  Like
                </div>
                <div className="flex items-center justify-center gap-1.5 rounded-md py-1.5 hover:bg-slate-50">
                  <MessageCircle className="h-4 w-4" />
                  Comment
                </div>
                <div className="flex items-center justify-center gap-1.5 rounded-md py-1.5 hover:bg-slate-50">
                  <Share2 className="h-4 w-4" />
                  Share
                </div>
              </div>
              <p className="mt-1 text-center text-[10px] text-slate-400">
                Preview engagement bar (mockup)
              </p>
            </div>
          </div>
        )}

        {/* LINKEDIN */}
        {activePlatform === 'linkedin' && (
          <div>
            <div className="flex items-start justify-between px-4 py-3">
              <div className="flex items-center gap-2.5">
                {renderClientAvatar('size-10')}
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {accountDisplayName}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {client?.industry || 'Company Page'} · {scheduleLabel}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-blue-600">
                + Follow
              </span>
            </div>

            <div className="px-4 pb-3 text-sm leading-relaxed text-slate-800">
              {renderFormattedText(captionText, hashtags)}
            </div>

            {renderMediaFrame('aspect-[16/10]')}

            <div className="border-t border-slate-100 px-3 py-2">
              <div className="grid grid-cols-4 gap-1 text-xs font-medium text-slate-600">
                <div className="flex items-center justify-center gap-1 rounded-md py-1.5">
                  <ThumbsUp className="h-3.5 w-3.5" />
                  Like
                </div>
                <div className="flex items-center justify-center gap-1 rounded-md py-1.5">
                  <MessageCircle className="h-3.5 w-3.5" />
                  Comment
                </div>
                <div className="flex items-center justify-center gap-1 rounded-md py-1.5">
                  <Repeat2 className="h-3.5 w-3.5" />
                  Repost
                </div>
                <div className="flex items-center justify-center gap-1 rounded-md py-1.5">
                  <Send className="h-3.5 w-3.5" />
                  Send
                </div>
              </div>
              <p className="mt-1 text-center text-[10px] text-slate-400">
                Preview engagement bar (mockup)
              </p>
            </div>
          </div>
        )}

        {/* X / TWITTER */}
        {activePlatform === 'twitter' && (
          <div className="p-4">
            <div className="flex gap-3">
              {renderClientAvatar('size-9')}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-slate-900">
                      {accountDisplayName}
                    </span>
                    <span className="truncate text-xs text-slate-500">
                      {handle}
                    </span>
                  </div>
                  <MoreHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
                </div>

                <div className="text-sm leading-relaxed text-slate-900">
                  {renderFormattedText(captionText, hashtags)}
                </div>

                {captionText.length > 280 && (
                  <p className="rounded-md bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-600">
                    Note: Caption exceeds X&apos;s 280-character limit.
                  </p>
                )}

                {media.length > 0 &&
                  renderMediaFrame(
                    'aspect-[16/9]',
                    'rounded-xl border border-slate-200'
                  )}

                <div className="flex items-center justify-between pt-1 text-slate-500">
                  <MessageCircle className="h-4 w-4" />
                  <Repeat2 className="h-4 w-4" />
                  <Heart className="h-4 w-4" />
                  <Eye className="h-4 w-4" />
                  <Bookmark className="h-4 w-4" />
                </div>
                <p className="text-[10px] text-slate-400">
                  Preview engagement bar (mockup)
                </p>
              </div>
            </div>
          </div>
        )}

        {/* PINTEREST */}
        {activePlatform === 'pinterest' && (
          <div className="p-3.5">
            <div className="relative overflow-hidden rounded-2xl">
              {renderMediaFrame('aspect-[3/4]', 'rounded-2xl')}
              <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
                Save
              </span>
            </div>
            <div className="mt-3 space-y-1.5 px-1">
              {title ? (
                <p className="text-sm font-semibold text-slate-900">{title}</p>
              ) : null}
              <div className="text-xs leading-relaxed text-slate-700">
                {renderFormattedText(captionText, hashtags)}
              </div>
              <div className="flex items-center gap-2 pt-1.5">
                {renderClientAvatar('size-6')}
                <span className="text-xs font-medium text-slate-700">
                  {accountDisplayName}
                </span>
                <span className="ml-auto text-[10px] text-slate-400">
                  Pin Preview
                </span>
              </div>
            </div>
          </div>
        )}

        {/* YOUTUBE */}
        {activePlatform === 'youtube' && (
          <div>
            <div className="relative">
              {renderMediaFrame('aspect-video')}
              {media.length > 0 && !isVideoItem(currentMedia) && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/20">
                  <div className="flex h-12 w-16 items-center justify-center rounded-xl bg-red-600 text-white shadow-lg">
                    <Play className="h-6 w-6 fill-white" />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5 p-4">
              <p className="text-sm font-semibold leading-snug text-slate-900">
                {title?.trim() || 'Untitled Video Post'}
              </p>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {renderClientAvatar('size-8')}
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {accountDisplayName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Preview Channel
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
                  Subscribe
                </span>
              </div>

              <div className="rounded-lg bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-700">
                {renderFormattedText(captionText, hashtags)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Schedule Summary Footer */}
      {(scheduledDate || scheduledTime) && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-600">
          <span>Target Schedule</span>
          <span className="font-medium text-slate-900 tabular-nums">
            {scheduledDate || 'No date'}
            {scheduledTime ? ` at ${scheduledTime}` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
