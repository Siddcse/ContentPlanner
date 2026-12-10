'use client';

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
import type { TeamMember } from './teamHelpers';

interface AssignWorkDialogProps {
  member: TeamMember | null;
  value: string;
  isPending: boolean;
  onChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (memberId: string, assignedWork: string) => void;
}

export function AssignWorkDialog({
  member,
  value,
  isPending,
  onChange,
  onClose,
  onSubmit,
}: AssignWorkDialogProps) {
  return (
    <Dialog
      open={!!member}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="border-slate-200 bg-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-slate-900">
            Assign Work to {member?.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Assign a task or work instruction for this team member (e.g.
            &quot;Edit 2 reels for Jho&quot;).
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!member) return;
            onSubmit(member._id, value);
          }}
          className="space-y-4"
        >
          <Input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="e.g. Jho company ki reel video edit karni hai"
            disabled={isPending}
            className="border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {isPending ? 'Assigning...' : 'Assign Work'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditCurrentWorkDialogProps {
  member: TeamMember | null;
  value: string;
  isPending: boolean;
  onChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (memberId: string, currentWork: string) => void;
}

export function EditCurrentWorkDialog({
  member,
  value,
  isPending,
  onChange,
  onClose,
  onSubmit,
}: EditCurrentWorkDialogProps) {
  return (
    <Dialog
      open={!!member}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="border-slate-200 bg-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-slate-900">
            Update Current Work
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Write what you are currently working on so your admin can see your
            progress.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!member) return;
            onSubmit(member._id, value);
          }}
          className="space-y-4"
        >
          <Input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="e.g. Video edit kar raha hu for Jho"
            disabled={isPending}
            className="border-slate-200 focus-visible:border-blue-500 focus-visible:ring-blue-500/20"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {isPending ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface RemoveMemberDialogProps {
  member: TeamMember | null;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (member: TeamMember) => void;
}

export function RemoveMemberDialog({
  member,
  isPending,
  onClose,
  onConfirm,
}: RemoveMemberDialogProps) {
  return (
    <AlertDialog
      open={!!member}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove team member?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently remove{' '}
            <span className="font-semibold text-slate-900">
              {member?.name}
            </span>{' '}
            from your agency and unassign them from all clients. This action
            cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(e) => {
              e.preventDefault();
              if (member) {
                onConfirm(member);
              }
            }}
            className="bg-rose-600 text-white hover:bg-rose-700"
          >
            {isPending ? 'Removing...' : 'Remove Member'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
