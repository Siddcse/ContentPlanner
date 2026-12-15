'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { FolderOpen, HardDrive, Link2, Loader2 } from 'lucide-react';
import type { PostMediaItem } from '@/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface GoogleDriveUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (items: PostMediaItem[]) => void;
}

interface GooglePickerDoc {
  id: string;
  name?: string;
  mimeType?: string;
  url?: string;
}

interface GooglePickerResponse {
  action: string;
  docs?: GooglePickerDoc[];
}

declare global {
  interface Window {
    gapi?: {
      load: (api: string, callback: () => void) => void;
    };
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
      picker?: {
        Action: { PICKED: string; CANCEL: string };
        Feature: { MULTISELECT_ENABLED: string };
        ViewId: { DOCS: string };
        DocsView: new (viewId?: string) => {
          setIncludeFolders: (include: boolean) => unknown;
          setMimeTypes: (mimeTypes: string) => unknown;
        };
        PickerBuilder: new () => {
          addView: (view: unknown) => unknown;
          enableFeature: (feature: string) => unknown;
          setOAuthToken: (token: string) => unknown;
          setDeveloperKey: (key: string) => unknown;
          setCallback: (cb: (data: GooglePickerResponse) => void) => unknown;
          build: () => { setVisible: (visible: boolean) => void };
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
const GOOGLE_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_API_KEY || '';
const HAS_PICKER_CONFIG = Boolean(GOOGLE_CLIENT_ID && GOOGLE_API_KEY);

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

function extractDriveFileId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (
      !parsed.hostname.includes('drive.google.com') &&
      !parsed.hostname.includes('docs.google.com')
    ) {
      return null;
    }
    const pathMatch = parsed.pathname.match(/\/(?:file\/d|d)\/([a-zA-Z0-9_-]+)/);
    if (pathMatch?.[1]) return pathMatch[1];
    const idParam = parsed.searchParams.get('id');
    if (idParam) return idParam;
    return null;
  } catch {
    return null;
  }
}

export function GoogleDriveUploadDialog({
  open,
  onOpenChange,
  onSelect,
}: GoogleDriveUploadDialogProps) {
  const [driveUrl, setDriveUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [pickerLoading, setPickerLoading] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setDriveUrl('');
      setMediaType('image');
      setPickerLoading(false);
    }
    onOpenChange(nextOpen);
  };

  const handleOpenPicker = async () => {
    if (!HAS_PICKER_CONFIG) {
      toast.error(
        'Google Drive Picker requires NEXT_PUBLIC_GOOGLE_CLIENT_ID and NEXT_PUBLIC_GOOGLE_API_KEY.'
      );
      return;
    }

    setPickerLoading(true);
    try {
      await Promise.all([
        loadScript('https://apis.google.com/js/api.js'),
        loadScript('https://accounts.google.com/gsi/client'),
      ]);

      await new Promise<void>((resolve, reject) => {
        if (!window.gapi) {
          reject(new Error('Google API failed to initialize'));
          return;
        }
        window.gapi.load('picker', () => resolve());
      });

      const tokenClient = window.google?.accounts?.oauth2?.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'https://www.googleapis.com/auth/drive.readonly',
        callback: (tokenResp) => {
          if (tokenResp.error || !tokenResp.access_token) {
            setPickerLoading(false);
            toast.error('Google Drive authorization was cancelled or failed');
            return;
          }

          const pickerApi = window.google?.picker;
          if (!pickerApi) {
            setPickerLoading(false);
            toast.error('Google Picker could not be loaded');
            return;
          }

          const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
          view.setIncludeFolders(true);
          view.setMimeTypes(
            'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm'
          );

          const builder = new pickerApi.PickerBuilder() as {
            addView: (v: unknown) => typeof builder;
            enableFeature: (f: string) => typeof builder;
            setOAuthToken: (t: string) => typeof builder;
            setDeveloperKey: (k: string) => typeof builder;
            setCallback: (cb: (data: GooglePickerResponse) => void) => typeof builder;
            build: () => { setVisible: (visible: boolean) => void };
          };

          const picker = builder
            .addView(view)
            .enableFeature(pickerApi.Feature.MULTISELECT_ENABLED)
            .setOAuthToken(tokenResp.access_token)
            .setDeveloperKey(GOOGLE_API_KEY)
            .setCallback((data: GooglePickerResponse) => {
              if (data.action === pickerApi.Action.PICKED && data.docs?.length) {
                const items: PostMediaItem[] = data.docs.map((doc) => {
                  const isVideo = doc.mimeType?.toLowerCase().startsWith('video/');
                  return {
                    url: doc.url || `https://drive.google.com/file/d/${doc.id}/view`,
                    publicId: `gdrive:${doc.id}`,
                    type: isVideo ? 'video' : 'image',
                    thumbnail: `https://drive.google.com/thumbnail?id=${doc.id}&sz=w400`,
                  };
                });
                onSelect(items);
                toast.success(
                  items.length === 1
                    ? 'Google Drive file attached'
                    : `${items.length} Google Drive files attached`
                );
                onOpenChange(false);
              }
              setPickerLoading(false);
            })
            .build();

          picker.setVisible(true);
        },
      });

      if (!tokenClient) {
        throw new Error('Google OAuth client unavailable');
      }
      tokenClient.requestAccessToken({ prompt: '' });
    } catch (err) {
      setPickerLoading(false);
      toast.error(
        err instanceof Error ? err.message : 'Failed to open Google Drive Picker'
      );
    }
  };

  const handleAttachUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = driveUrl.trim();
    if (!trimmed) {
      toast.error('Please enter a Google Drive link');
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      toast.error('Please enter a valid URL');
      return;
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      toast.error('URL must start with http:// or https://');
      return;
    }

    const fileId = extractDriveFileId(trimmed);
    const item: PostMediaItem = {
      url: trimmed,
      publicId: fileId ? `gdrive:${fileId}` : undefined,
      type: mediaType,
      thumbnail: fileId
        ? `https://drive.google.com/thumbnail?id=${fileId}&sz=w400`
        : undefined,
    };

    onSelect([item]);
    toast.success('Google Drive file attached');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-[#1d2d22]">
            <HardDrive className="h-5 w-5 text-[#244530]" />
            Upload from Google Drive
          </DialogTitle>
          <DialogDescription className="text-sm text-[#546359]">
            Select files from Google Drive or paste a shareable Google Drive link.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="rounded-lg border border-[#e1e6dc] bg-[#f7f9f3] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Google Drive Picker
                </p>
                <p className="mt-0.5 text-xs text-[#546359]">
                  {HAS_PICKER_CONFIG
                    ? 'Browse and select images or videos directly from your Drive.'
                    : 'Paste a Drive link below, or configure Google API keys to browse.'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!HAS_PICKER_CONFIG || pickerLoading}
                onClick={handleOpenPicker}
                className="shrink-0 gap-1.5"
              >
                {pickerLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderOpen className="h-3.5 w-3.5" />
                )}
                Browse Drive
              </Button>
            </div>
          </div>

          <form onSubmit={handleAttachUrl} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="gdrive-url">Google Drive Share Link</Label>
              <div className="relative">
                <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="gdrive-url"
                  type="url"
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/.../view"
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gdrive-type">Media Type</Label>
              <Select
                value={mediaType}
                onValueChange={(val) =>
                  setMediaType((val as 'image' | 'video') || 'image')
                }
              >
                <SelectTrigger id="gdrive-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="image">Image</SelectItem>
                  <SelectItem value="video">Video</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
              >
                Attach File
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
