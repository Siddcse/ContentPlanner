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
      <DialogContent className="border-[#e1e6dc] bg-[#fefffb] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-[#1d2d22]">
            Assign Work to {member?.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#546359]">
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
            className="border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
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
              className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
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
      <DialogContent className="border-[#e1e6dc] bg-[#fefffb] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-[#1d2d22]">
            Update Current Work
          </DialogTitle>
          <DialogDescription className="text-xs text-[#546359]">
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
            className="border-[#e1e6dc] focus-visible:border-[#244530] focus-visible:ring-[#244530]/15"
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
              className="bg-[#ddf78c] font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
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
            <span className="font-semibold text-[#1d2d22]">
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
