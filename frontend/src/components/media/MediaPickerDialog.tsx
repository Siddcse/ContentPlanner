'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Check,
  Film,
  Image as ImageIcon,
  Loader2,
  Search,
  UploadCloud,
} from 'lucide-react';
import { mediaApi } from '@/services/api';
import type { ApiResponse, Media } from '@/types';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/badge';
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
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
const ACCEPTED_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'video/mp4': ['.mp4'],
};

interface MediaPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId?: string;
  onSelect: (mediaItems: Media[]) => void;
  multiple?: boolean;
}

function isVideoMedia(media: Media): boolean {
  return media.fileType?.toLowerCase().startsWith('video/');
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaPickerDialog({
  open,
  onOpenChange,
  clientId,
  onSelect,
  multiple = false,
}: MediaPickerDialogProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'library' | 'upload'>('library');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    if (!open) {
      setSelectedIds([]);
      setSearch('');
      setTypeFilter('all');
      setActiveTab('library');
      setUploadProgress(0);
    }
  }, [open]);

  const queryParams = useMemo(() => {
    const params: Record<string, unknown> = { limit: 60 };
    if (clientId) params.clientId = clientId;
    if (typeFilter !== 'all') params.type = typeFilter;
    if (search.trim()) params.search = search.trim();
    return params;
  }, [clientId, typeFilter, search]);

  const { data, isLoading } = useQuery<ApiResponse<Media[]>>({
    queryKey: ['media', 'picker', queryParams],
    queryFn: () => mediaApi.getMedia(queryParams),
    enabled: open,
  });

  const mediaList = useMemo(() => data?.data ?? [], [data]);

  const uploadMutation = useMutation({
    mutationFn: async (files: File[]) => {
      const uploaded: Media[] = [];
      for (let i = 0; i < files.length; i++) {
        const formData = new FormData();
        formData.append('file', files[i]);
        if (clientId) {
          formData.append('clientId', clientId);
        }
        const res: ApiResponse<Media> = await mediaApi.uploadMedia(formData);
        if (res.data) {
          uploaded.push(res.data);
        }
        setUploadProgress(Math.round(((i + 1) / files.length) * 100));
      }
      return uploaded;
    },
    onSuccess: (uploadedItems) => {
      queryClient.invalidateQueries({ queryKey: ['media'] });
      toast.success(
        uploadedItems.length === 1
          ? 'Media uploaded successfully'
          : `${uploadedItems.length} files uploaded successfully`
      );
      if (uploadedItems.length > 0) {
        const newIds = uploadedItems.map((m) => m._id);
        setSelectedIds((prev) =>
          multiple ? Array.from(new Set([...prev, ...newIds])) : [newIds[0]]
        );
      }
      setActiveTab('library');
      setUploadProgress(0);
    },
    onError: (err: unknown) => {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error || 'Failed to upload media';
      toast.error(message);
      setUploadProgress(0);
    },
  });

  const onDrop = useCallback(
    (acceptedFiles: File[], rejections: FileRejection[]) => {
      if (rejections.length > 0) {
        const firstError = rejections[0].errors[0];
        toast.error(
          firstError?.code === 'file-too-large'
            ? 'File exceeds the 50MB size limit'
            : firstError?.message || 'Unsupported file type'
        );
      }
      if (acceptedFiles.length > 0) {
        const filesToUpload = multiple ? acceptedFiles : [acceptedFiles[0]];
        setUploadProgress(10);
        uploadMutation.mutate(filesToUpload);
      }
    },
    [multiple, uploadMutation]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_TYPES,
    maxSize: MAX_FILE_SIZE,
    multiple,
    disabled: uploadMutation.isPending,
  });

  const toggleSelect = (item: Media) => {
    setSelectedIds((prev) => {
      if (multiple) {
        return prev.includes(item._id)
          ? prev.filter((id) => id !== item._id)
          : [...prev, item._id];
      }
      return prev.includes(item._id) ? [] : [item._id];
    });
  };

  const handleAttach = () => {
    const selectedItems = mediaList.filter((m) => selectedIds.includes(m._id));
    if (selectedItems.length === 0) return;
    onSelect(selectedItems);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col gap-4 p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-[#1d2d22]">
            Select Media
          </DialogTitle>
          <DialogDescription className="text-sm text-[#546359]">
            Choose existing creatives from your library or upload new files.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as 'library' | 'upload')}
          className="flex-1 flex flex-col min-h-0"
        >
          <TabsList className="w-fit bg-slate-100">
            <TabsTrigger value="library">Media Library</TabsTrigger>
            <TabsTrigger value="upload">Upload New</TabsTrigger>
          </TabsList>

          <TabsContent
            value="library"
            className="flex-1 flex flex-col gap-4 min-h-0 mt-3"
          >
            {/* Filter Controls */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by filename..."
                  className="pl-9 border-[#e1e6dc] focus-visible:ring-blue-600"
                />
              </div>
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                {(['all', 'image', 'video'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTypeFilter(type)}
                    className={cn(
                      'px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer',
                      typeFilter === type
                        ? 'bg-[#fefffb] text-[#244530] shadow-xs'
                        : 'text-[#546359] hover:text-[#1d2d22]'
                    )}
                  >
                    {type === 'all' ? 'All' : `${type}s`}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid */}
            <div className="flex-1 overflow-y-auto min-h-[260px] max-h-[380px] pr-1">
              {isLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <Skeleton
                      key={idx}
                      className="aspect-square w-full rounded-lg"
                    />
                  ))}
                </div>
              ) : mediaList.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-60 text-center border border-dashed border-[#e1e6dc] rounded-xl bg-[#f7f9f3] p-6">
                  <ImageIcon className="h-10 w-10 text-slate-300 mb-2" />
                  <p className="text-sm font-medium text-slate-700">
                    No media found
                  </p>
                  <p className="text-xs text-[#546359] mt-1">
                    Try adjusting your search or upload a new creative.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setActiveTab('upload')}
                  >
                    Upload Creative
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {mediaList.map((item) => {
                    const isSelected = selectedIds.includes(item._id);
                    const isVideo = isVideoMedia(item);
                    return (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => toggleSelect(item)}
                        className={cn(
                          'group relative aspect-square rounded-lg overflow-hidden border bg-slate-100 text-left transition-all cursor-pointer focus:outline-none',
                          isSelected
                            ? 'ring-2 ring-blue-600 border-blue-600'
                            : 'border-[#e1e6dc] hover:border-blue-400'
                        )}
                      >
                        {isVideo ? (
                          <video
                            src={item.cloudinaryUrl}
                            className="h-full w-full object-cover"
                            muted
                            playsInline
                          />
                        ) : (
                          <img
                            src={item.thumbnailUrl || item.cloudinaryUrl}
                            alt={item.fileName}
                            className="h-full w-full object-cover"
                          />
                        )}

                        {/* Type Badge */}
                        <div className="absolute top-2 left-2">
                          <Badge
                            variant="secondary"
                            className="bg-slate-900/75 text-white border-0 text-[10px] px-1.5 py-0.5 gap-1"
                          >
                            {isVideo ? (
                              <Film className="h-3 w-3" />
                            ) : (
                              <ImageIcon className="h-3 w-3" />
                            )}
                            {isVideo ? 'Video' : 'Image'}
                          </Badge>
                        </div>

                        {/* Selection Checkmark */}
                        <div
                          className={cn(
                            'absolute top-2 right-2 h-6 w-6 rounded-full flex items-center justify-center transition-all',
                            isSelected
                              ? 'bg-[#244530] text-white shadow-sm'
                              : 'bg-white/85 text-transparent border border-[#e1e6dc] opacity-0 group-hover:opacity-100'
                          )}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </div>

                        {/* Filename Footer */}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent p-2 pt-5">
                          <p className="text-[11px] font-medium text-white truncate">
                            {item.fileName}
                          </p>
                          <p className="text-[10px] text-slate-300">
                            {formatFileSize(item.fileSize)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="upload" className="mt-3">
            <div
              {...getRootProps()}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer',
                isDragActive
                  ? 'border-blue-600 bg-[#e7f0e3]'
                  : 'border-[#e1e6dc] bg-[#f7f9f3] hover:border-blue-400 hover:bg-[#f7f9f3]',
                uploadMutation.isPending && 'opacity-60 cursor-not-allowed'
              )}
            >
              <input {...getInputProps()} />
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f0e3] text-[#244530] mb-3">
                {uploadMutation.isPending ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <UploadCloud className="h-6 w-6" />
                )}
              </div>
              <p className="text-sm font-semibold text-slate-800">
                {isDragActive
                  ? 'Drop your files here'
                  : 'Drag & drop creative files here, or click to browse'}
              </p>
              <p className="text-xs text-[#546359] mt-1">
                Supports JPG, JPEG, PNG, WEBP, MP4 up to 50MB
                {multiple ? ' (multiple files allowed)' : ''}
              </p>

              {uploadMutation.isPending && (
                <div className="w-full max-w-xs mt-5 space-y-1.5">
                  <Progress value={uploadProgress} className="h-2" />
                  <p className="text-xs text-[#546359]">
                    Uploading... {uploadProgress}%
                  </p>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex items-center justify-between sm:justify-between border-t border-[#e1e6dc] pt-4">
          <span className="text-xs text-[#546359]">
            {selectedIds.length} {selectedIds.length === 1 ? 'item' : 'items'}{' '}
            selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleAttach}
              className="bg-[#244530] hover:bg-[#1d3827] text-white"
            >
              Attach Selected
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
