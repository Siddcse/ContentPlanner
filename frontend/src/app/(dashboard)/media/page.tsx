'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Building2,
  Check,
  Copy,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { clientsApi, mediaApi } from '@/services/api';
import type { ApiResponse, Client, Media } from '@/types';
import { cn } from '@/utils/cn';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
const ACCEPTED_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'video/mp4': ['.mp4'],
};

type PopulatedClientRef = {
  _id: string;
  name: string;
  companyName?: string;
};

type MediaItem = Omit<Media, 'clientId'> & {
  clientId?: string | PopulatedClientRef;
};

function isVideoMedia(media: MediaItem): boolean {
  return media.fileType?.toLowerCase().startsWith('video/');
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadDate(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return '—';
  }
}

export default function MediaPage() {
  const queryClient = useQueryClient();
  const uploadZoneRef = useRef<HTMLDivElement>(null);

  const [showUploadZone, setShowUploadZone] = useState(true);
  const [uploadClientId, setUploadClientId] = useState<string>('none');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingCount, setUploadingCount] = useState(0);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<MediaItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);

  // Fetch clients for dropdowns
  const { data: clientsRes } = useQuery<ApiResponse<Client[]>>({
    queryKey: ['clients', 'media-filter'],
    queryFn: () => clientsApi.getClients({ limit: 100 }),
  });
  const clients = useMemo(() => clientsRes?.data ?? [], [clientsRes]);

  const clientNameMap = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c._id, c.name));
    return map;
  }, [clients]);

  const getClientName = useCallback(
    (clientRef?: string | PopulatedClientRef): string | null => {
      if (!clientRef) return null;
      if (typeof clientRef === 'object') {
        return clientRef.name || clientRef.companyName || null;
      }
      return clientNameMap.get(clientRef) ?? null;
    },
    [clientNameMap]
  );

  // Fetch media list
  const mediaParams = useMemo(() => {
    const params: Record<string, unknown> = { limit: 100 };
    if (search.trim()) params.search = search.trim();
    if (typeFilter !== 'all') params.type = typeFilter;
    if (clientFilter !== 'all') params.clientId = clientFilter;
    return params;
  }, [search, typeFilter, clientFilter]);

  const { data: mediaRes, isLoading } = useQuery<ApiResponse<MediaItem[]>>({
    queryKey: ['media', mediaParams],
    queryFn: () => mediaApi.getMedia(mediaParams),
  });

  const mediaItems = useMemo(() => mediaRes?.data ?? [], [mediaRes]);
  const totalCount = mediaRes?.pagination?.total ?? mediaItems.length;

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      setUploadingCount(files.length);
      const results: MediaItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const formData = new FormData();
        formData.append('file', files[i]);
        if (uploadClientId && uploadClientId !== 'none') {
          formData.append('clientId', uploadClientId);
        }
        const res: ApiResponse<MediaItem> = await mediaApi.uploadMedia(formData);
        if (res.data) {
          results.push(res.data);
        }
        setUploadProgress(Math.round(((i + 1) / files.length) * 100));
      }
      return results;
    },
    onSuccess: (uploaded) => {
      queryClient.invalidateQueries({ queryKey: ['media'] });
      toast.success(
        uploaded.length === 1
          ? 'Creative uploaded successfully'
          : `${uploaded.length} creatives uploaded successfully`
      );
      setUploadProgress(0);
      setUploadingCount(0);
    },
    onError: (err: unknown) => {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to upload creative';
      toast.error(message);
      setUploadProgress(0);
      setUploadingCount(0);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => mediaApi.deleteMedia(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['media'] });
      toast.success('Media deleted successfully');
      setDeleteTarget(null);
    },
    onError: (err: unknown) => {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to delete media';
      toast.error(message);
    },
  });

  const onDrop = useCallback(
    (acceptedFiles: File[], rejections: FileRejection[]) => {
      if (rejections.length > 0) {
        const firstError = rejections[0].errors[0];
        toast.error(
          firstError?.code === 'file-too-large'
            ? 'One or more files exceed the 50MB limit'
            : firstError?.message || 'Unsupported file type'
        );
      }
      if (acceptedFiles.length > 0) {
        setUploadProgress(10);
        uploadMutation.mutate(acceptedFiles);
      }
    },
    [uploadMutation]
  );

  const { getRootProps, getInputProps, isDragActive, open: openFileDialog } =
    useDropzone({
      onDrop,
      accept: ACCEPTED_TYPES,
      maxSize: MAX_FILE_SIZE,
      multiple: true,
      disabled: uploadMutation.isPending,
    });

  const handleCopyUrl = async (item: MediaItem) => {
    try {
      await navigator.clipboard.writeText(item.cloudinaryUrl);
      setCopiedId(item._id);
      toast.success('URL copied to clipboard');
      setTimeout(() => {
        setCopiedId((prev) => (prev === item._id ? null : prev));
      }, 2000);
    } catch {
      toast.error('Could not copy URL');
    }
  };

  const handleUploadButtonClick = () => {
    setShowUploadZone(true);
    setTimeout(() => {
      uploadZoneRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
      openFileDialog();
    }, 50);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Media Library
              </h1>
              <Badge
                variant="secondary"
                className="bg-blue-50 text-blue-700 border border-blue-200 font-semibold"
              >
                {totalCount}
              </Badge>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Manage and organize creative assets for your agency clients.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowUploadZone((prev) => !prev)}
            className="border-slate-200 text-slate-700"
          >
            {showUploadZone ? 'Hide Uploader' : 'Show Uploader'}
          </Button>
          <Button
            type="button"
            onClick={handleUploadButtonClick}
            className="bg-blue-600 hover:bg-blue-700 text-white gap-2"
          >
            <UploadCloud className="h-4 w-4" />
            Upload Creative
          </Button>
        </div>
      </div>

      {/* Drag-and-Drop Upload Zone */}
      {showUploadZone && (
        <Card
          ref={uploadZoneRef}
          className="border-slate-200 shadow-xs bg-white"
        >
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Upload Creatives
                </h2>
                <p className="text-xs text-slate-500">
                  Optionally assign uploaded files to a client workspace.
                </p>
              </div>
              <div className="w-full sm:w-64">
                <Select
                  value={uploadClientId}
                  onValueChange={(val) => setUploadClientId(val ?? 'none')}
                >
                  <SelectTrigger className="w-full border-slate-200 bg-white">
                    <SelectValue placeholder="Assign to client (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific client</SelectItem>
                    {clients.map((client) => (
                      <SelectItem key={client._id} value={client._id}>
                        {client.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div
              {...getRootProps()}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors cursor-pointer',
                isDragActive
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-slate-50',
                uploadMutation.isPending && 'opacity-60 cursor-not-allowed'
              )}
            >
              <input {...getInputProps()} />
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 mb-3">
                {uploadMutation.isPending ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <UploadCloud className="h-6 w-6" />
                )}
              </div>
              <p className="text-sm font-semibold text-slate-800">
                {isDragActive
                  ? 'Drop files to upload'
                  : 'Drag & drop images or videos here, or click to select'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                JPG, JPEG, PNG, WEBP, or MP4 • Max 50MB per file • Multiple
                files supported
              </p>

              {uploadMutation.isPending && (
                <div className="w-full max-w-md mt-4 space-y-1.5">
                  <Progress value={uploadProgress} className="h-2" />
                  <p className="text-xs font-medium text-slate-600">
                    Uploading {uploadingCount}{' '}
                    {uploadingCount === 1 ? 'file' : 'files'}...{' '}
                    {uploadProgress}%
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by filename..."
            className="pl-9 pr-8 border-slate-200 focus-visible:ring-blue-600"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Type Filter */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { value: 'all', label: 'All' },
                { value: 'image', label: 'Images' },
                { value: 'video', label: 'Videos' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setTypeFilter(option.value)}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer',
                  typeFilter === option.value
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          {/* Client Filter */}
          <div className="w-48">
            <Select
              value={clientFilter}
              onValueChange={(val) => setClientFilter(val ?? 'all')}
            >
              <SelectTrigger className="w-full border-slate-200 bg-white">
                <SelectValue placeholder="All Clients" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Clients</SelectItem>
                {clients.map((client) => (
                  <SelectItem key={client._id} value={client._id}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Gallery Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Card key={idx} className="overflow-hidden border-slate-200">
              <Skeleton className="aspect-video w-full" />
              <CardContent className="p-4 space-y-2.5">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <div className="flex justify-between pt-2">
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="h-8 w-8" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : mediaItems.length === 0 ? (
        <Card className="border-dashed border-slate-300 bg-slate-50/50">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 mb-4">
              <ImageIcon className="h-7 w-7" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              No creatives found
            </h3>
            <p className="text-sm text-slate-500 max-w-sm mt-1">
              {search || typeFilter !== 'all' || clientFilter !== 'all'
                ? 'No media matches your current filters. Try clearing or adjusting your search.'
                : 'Upload your first image or video creative to start building your agency media library.'}
            </p>
            {(search || typeFilter !== 'all' || clientFilter !== 'all') && (
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setSearch('');
                  setTypeFilter('all');
                  setClientFilter('all');
                }}
              >
                Reset Filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {mediaItems.map((item) => {
            const isVideo = isVideoMedia(item);
            const clientName = getClientName(item.clientId);
            const isCopied = copiedId === item._id;

            return (
              <Card
                key={item._id}
                className="group overflow-hidden border-slate-200 bg-white shadow-xs hover:shadow-md transition-shadow flex flex-col"
              >
                {/* Thumbnail */}
                <button
                  type="button"
                  onClick={() => setPreviewMedia(item)}
                  className="relative aspect-video w-full bg-slate-100 overflow-hidden cursor-pointer focus:outline-none"
                >
                  {isVideo ? (
                    <>
                      <video
                        src={item.cloudinaryUrl}
                        className="h-full w-full object-cover"
                        muted
                        playsInline
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/25 group-hover:bg-slate-950/40 transition-colors">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-blue-600 shadow-sm">
                          <Play className="h-5 w-5 fill-current ml-0.5" />
                        </div>
                      </div>
                    </>
                  ) : (
                    <img
                      src={item.thumbnailUrl || item.cloudinaryUrl}
                      alt={item.fileName}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}

                  <div className="absolute top-2.5 left-2.5">
                    <Badge
                      variant="secondary"
                      className="bg-slate-900/75 text-white border-0 text-[11px] gap-1"
                    >
                      {isVideo ? (
                        <Film className="h-3 w-3" />
                      ) : (
                        <ImageIcon className="h-3 w-3" />
                      )}
                      {isVideo ? 'Video' : 'Image'}
                    </Badge>
                  </div>
                </button>

                {/* Metadata & Actions */}
                <CardContent className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <p
                      className="text-sm font-semibold text-slate-900 truncate"
                      title={item.fileName}
                    >
                      {item.fileName}
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{formatFileSize(item.fileSize)}</span>
                      <span>{formatUploadDate(item.createdAt)}</span>
                    </div>
                    {clientName && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 pt-0.5">
                        <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{clientName}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyUrl(item)}
                      className="flex-1 gap-1.5 text-xs border-slate-200 text-slate-700 hover:text-blue-600"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy URL
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDeleteTarget(item)}
                      className="text-slate-400 hover:text-red-600 hover:bg-red-50"
                      aria-label={`Delete ${item.fileName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      <Dialog
        open={Boolean(previewMedia)}
        onOpenChange={(open) => {
          if (!open) setPreviewMedia(null);
        }}
      >
        <DialogContent className="sm:max-w-3xl p-6">
          <DialogHeader>
            <DialogTitle className="truncate pr-6 text-slate-900">
              {previewMedia?.fileName}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {previewMedia
                ? `${formatFileSize(previewMedia.fileSize)} • Uploaded ${formatUploadDate(previewMedia.createdAt)}`
                : ''}
            </DialogDescription>
          </DialogHeader>

          {previewMedia && (
            <div className="mt-2 rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center max-h-[65vh]">
              {isVideoMedia(previewMedia) ? (
                <video
                  src={previewMedia.cloudinaryUrl}
                  controls
                  autoPlay
                  className="max-h-[65vh] w-full object-contain"
                />
              ) : (
                <img
                  src={previewMedia.cloudinaryUrl}
                  alt={previewMedia.fileName}
                  className="max-h-[65vh] w-full object-contain"
                />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Creative</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{' '}
              <span className="font-medium text-slate-900">
                {deleteTarget?.fileName}
              </span>
              ? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deleteTarget) {
                  deleteMutation.mutate(deleteTarget._id);
                }
              }}
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
