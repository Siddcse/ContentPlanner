'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Check,
  Copy,
  CopyCheck,
  Hash,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Platform } from '@/types';
import { PLATFORMS } from '@/utils/constants';
import { cn } from '@/utils/cn';

export const PLATFORM_CHAR_LIMITS: Record<Platform, number> = {
  twitter: 280,
  pinterest: 500,
  instagram: 2200,
  linkedin: 3000,
  youtube: 5000,
  facebook: 63206,
  other: 5000,
};

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const QUICK_EMOJIS = [
  '✨',
  '🚀',
  '🔥',
  '💡',
  '📣',
  '✅',
  '🎯',
  '📈',
  '👇',
  '🙌',
  '❤️',
  '⚡',
];

export interface CaptionEditorProps {
  platforms: Platform[];
  captions: Record<string, string>;
  onCaptionsChange: (captions: Record<string, string>) => void;
  hashtags: string[];
  onHashtagsChange: (hashtags: string[]) => void;
  activePlatform?: Platform;
  onActivePlatformChange?: (platform: Platform) => void;
  disabled?: boolean;
}

export function CaptionEditor({
  platforms,
  captions,
  onCaptionsChange,
  hashtags,
  onHashtagsChange,
  activePlatform: controlledPlatform,
  onActivePlatformChange,
  disabled = false,
}: CaptionEditorProps) {
  const [internalPlatform, setInternalPlatform] = useState<Platform>(
    platforms[0] ?? 'instagram'
  );
  const [hashtagInput, setHashtagInput] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const effectivePlatform: Platform = useMemo(() => {
    if (controlledPlatform && platforms.includes(controlledPlatform)) {
      return controlledPlatform;
    }
    if (platforms.includes(internalPlatform)) {
      return internalPlatform;
    }
    return platforms[0] ?? 'instagram';
  }, [controlledPlatform, internalPlatform, platforms]);

  useEffect(() => {
    if (platforms.length > 0 && !platforms.includes(internalPlatform)) {
      setInternalPlatform(platforms[0]);
    }
  }, [platforms, internalPlatform]);

  const setActiveTab = (platform: Platform) => {
    setInternalPlatform(platform);
    onActivePlatformChange?.(platform);
  };

  const currentCaption =
    platforms.length > 0
      ? captions[effectivePlatform] ?? ''
      : captions._default ?? '';

  const charLimit = PLATFORM_CHAR_LIMITS[effectivePlatform] ?? 2200;
  const charCount = currentCaption.length;
  const usageRatio = charLimit > 0 ? charCount / charLimit : 0;
  const isOverLimit = charCount > charLimit;
  const isApproachingLimit = !isOverLimit && usageRatio >= 0.85;

  const updateCurrentCaption = (nextText: string) => {
    if (platforms.length === 0) {
      onCaptionsChange({ ...captions, _default: nextText });
      return;
    }
    onCaptionsChange({
      ...captions,
      [effectivePlatform]: nextText,
    });
  };

  const handleInsertEmoji = (emoji: string) => {
    if (disabled) return;
    const el = textareaRef.current;
    if (!el) {
      updateCurrentCaption(`${currentCaption}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? currentCaption.length;
    const end = el.selectionEnd ?? currentCaption.length;
    const nextValue =
      currentCaption.slice(0, start) + emoji + currentCaption.slice(end);
    updateCurrentCaption(nextValue);

    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + emoji.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleCopyCaption = async () => {
    if (!currentCaption.trim()) {
      toast.error('Nothing to copy yet');
      return;
    }
    try {
      await navigator.clipboard.writeText(currentCaption);
      setCopiedCaption(true);
      toast.success('Caption copied to clipboard');
      setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      toast.error('Unable to access clipboard');
    }
  };

  const handleCopyToAllPlatforms = () => {
    if (platforms.length <= 1) return;
    const updated = { ...captions };
    for (const platform of platforms) {
      updated[platform] = currentCaption;
    }
    onCaptionsChange(updated);
    toast.success(`Copied caption to all ${platforms.length} selected platforms`);
  };

  const addHashtagsFromRaw = (raw: string) => {
    const tokens = raw
      .split(/[,\s]+/)
      .map((t) => t.trim().replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, ''))
      .filter(Boolean);

    if (tokens.length === 0) return;

    const existingLower = new Set(hashtags.map((h) => h.toLowerCase()));
    const nextTags = [...hashtags];
    for (const token of tokens) {
      if (!existingLower.has(token.toLowerCase())) {
        existingLower.add(token.toLowerCase());
        nextTags.push(token);
      }
    }
    onHashtagsChange(nextTags);
  };

  const handleHashtagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (hashtagInput.trim()) {
        addHashtagsFromRaw(hashtagInput);
        setHashtagInput('');
      }
    } else if (e.key === 'Backspace' && !hashtagInput && hashtags.length > 0) {
      onHashtagsChange(hashtags.slice(0, -1));
    }
  };

  const handleHashtagBlur = () => {
    if (hashtagInput.trim()) {
      addHashtagsFromRaw(hashtagInput);
      setHashtagInput('');
    }
  };

  const removeHashtag = (tagToRemove: string) => {
    onHashtagsChange(hashtags.filter((tag) => tag !== tagToRemove));
  };

  return (
    <div className="space-y-4">
      {/* Platform Tabs + Copy to All */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="text-sm font-medium text-slate-800">
            Post Caption
          </Label>
          {platforms.length > 1 && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={disabled}
              onClick={handleCopyToAllPlatforms}
              className="h-7 gap-1.5 border-[#d5ded1] bg-[#e7f0e3] px-2.5 text-xs font-medium text-[#244530] hover:bg-[#e7f0e3] hover:text-[#244530]"
            >
              <CopyCheck className="h-3.5 w-3.5" />
              Copy to all platforms
            </Button>
          )}
        </div>

        {platforms.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-1">
            {platforms.map((platform) => {
              const isActive = platform === effectivePlatform;
              const text = captions[platform] ?? '';
              const limit = PLATFORM_CHAR_LIMITS[platform] ?? 2200;
              const over = text.length > limit;
              const filled = text.trim().length > 0;

              return (
                <button
                  key={platform}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveTab(platform)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all',
                    isActive
                      ? 'bg-[#fefffb] text-[#244530] shadow-xs ring-1 ring-slate-200'
                      : 'text-[#546359] hover:bg-white/60 hover:text-[#1d2d22]'
                  )}
                >
                  <span>{PLATFORM_LABELS[platform] ?? platform}</span>
                  {over ? (
                    <span
                      title="Exceeds character limit"
                      className="h-1.5 w-1.5 rounded-full bg-rose-500"
                    />
                  ) : filled ? (
                    <span
                      title="Caption added"
                      className="h-1.5 w-1.5 rounded-full bg-[#244530]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#e1e6dc] bg-[#f7f9f3] px-3 py-2 text-xs text-[#546359]">
            Select one or more social platforms above to tailor platform-specific captions and character limits.
          </div>
        )}
      </div>

      {/* Caption Textarea */}
      <div className="overflow-hidden rounded-xl border border-[#e1e6dc] bg-[#fefffb] shadow-2xs transition-colors focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15">
        <Textarea
          ref={textareaRef}
          value={currentCaption}
          onChange={(e) => updateCurrentCaption(e.target.value)}
          disabled={disabled}
          rows={5}
          placeholder={
            platforms.length > 0
              ? `Write your ${PLATFORM_LABELS[effectivePlatform] ?? effectivePlatform} caption...`
              : 'Draft your caption here...'
          }
          className="min-h-[132px] resize-y rounded-none border-0 bg-transparent px-3.5 py-3 text-sm leading-relaxed text-[#1d2d22] placeholder:text-slate-400 focus-visible:ring-0"
        />

        {/* Quick Emoji Bar & Character Counter */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1e6dc] bg-[#f7f9f3] px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Sparkles className="h-3 w-3 text-[#244530]" />
            </span>
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                disabled={disabled}
                onClick={() => handleInsertEmoji(emoji)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-sm transition-colors hover:bg-slate-200/70 active:scale-95 disabled:opacity-50"
                title={`Insert ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled || !currentCaption.trim()}
              onClick={handleCopyCaption}
              className="h-6 gap-1 px-2 text-xs text-[#546359] hover:bg-slate-200/70 hover:text-[#1d2d22]"
            >
              {copiedCaption ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </>
              )}
            </Button>

            <div
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs tabular-nums',
                isOverLimit
                  ? 'bg-rose-50 font-semibold text-rose-600 ring-1 ring-rose-200'
                  : isApproachingLimit
                    ? 'bg-amber-50 font-medium text-amber-700 ring-1 ring-amber-200'
                    : 'text-[#546359]'
              )}
            >
              {isOverLimit && <AlertTriangle className="h-3 w-3" />}
              <span>
                {charCount.toLocaleString()} / {charLimit.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {isOverLimit && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Caption exceeds {PLATFORM_LABELS[effectivePlatform]}&apos;s{' '}
          {charLimit.toLocaleString()}-character limit by{' '}
          {(charCount - charLimit).toLocaleString()} characters.
        </p>
      )}

      {/* Hashtags Input */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label
            htmlFor="post-hashtags-input"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800"
          >
            <Hash className="h-3.5 w-3.5 text-[#244530]" />
            Hashtags
          </Label>
          <span className="text-xs text-slate-400">
            Press Enter or comma to add
          </span>
        </div>

        <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-2.5 shadow-2xs transition-colors focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15">
          {hashtags.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {hashtags.map((tag) => {
                const clean = tag.replace(/^#+/, '');
                return (
                  <Badge
                    key={tag}
                    variant="outline"
                    className="inline-flex items-center gap-1 rounded-full border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-medium text-[#244530]"
                  >
                    <span>#{clean}</span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => removeHashtag(tag)}
                      className="ml-0.5 rounded-full p-0.5 text-[#244530] transition-colors hover:bg-blue-200/70 hover:text-[#244530]"
                      aria-label={`Remove hashtag ${clean}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                );
              })}
            </div>
          )}

          <Input
            id="post-hashtags-input"
            type="text"
            value={hashtagInput}
            disabled={disabled}
            onChange={(e) => setHashtagInput(e.target.value)}
            onKeyDown={handleHashtagKeyDown}
            onBlur={handleHashtagBlur}
            placeholder={
              hashtags.length > 0
                ? 'Add another hashtag...'
                : 'e.g. marketing, productlaunch, saas'
            }
            className="h-7 border-0 bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
          />
        </div>
      </div>
    </div>
  );
}
