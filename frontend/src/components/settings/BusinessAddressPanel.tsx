'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Info, Loader2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { agencyApi } from '@/services/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

export interface BusinessAddressItem {
  _id?: string;
  location: string;
  address: string;
  country: string;
  taxName?: string;
  isDefault?: boolean;
}

interface BusinessAddressPanelProps {
  addresses: BusinessAddressItem[];
  canEdit: boolean;
}

export function BusinessAddressPanel({ addresses, canEdit }: BusinessAddressPanelProps) {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('India');
  const [taxName, setTaxName] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const saveMutation = useMutation({
    mutationFn: (nextList: BusinessAddressItem[]) =>
      agencyApi.updateBusinessAddresses(nextList),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'agency'] });
      toast.success('Business addresses updated');
      setModalOpen(false);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update business addresses';
      toast.error(msg);
    },
  });

  const openAdd = () => {
    setEditIndex(null);
    setLocation('');
    setAddress('');
    setCountry('India');
    setTaxName('');
    setIsDefault(addresses.length === 0);
    setModalOpen(true);
  };

  const openEdit = (idx: number, item: BusinessAddressItem) => {
    setEditIndex(idx);
    setLocation(item.location);
    setAddress(item.address);
    setCountry(item.country || 'India');
    setTaxName(item.taxName || '');
    setIsDefault(Boolean(item.isDefault));
    setModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim() || !address.trim()) {
      toast.error('Location and address are required');
      return;
    }
    const nextItem: BusinessAddressItem = {
      ...(editIndex !== null && addresses[editIndex]?._id ? { _id: addresses[editIndex]._id } : {}),
      location: location.trim(),
      address: address.trim(),
      country: country.trim() || 'India',
      taxName: taxName.trim(),
      isDefault,
    };
    const nextList: BusinessAddressItem[] = addresses.map((a) => ({
      ...a,
      isDefault: isDefault ? false : Boolean(a.isDefault),
    }));
    if (editIndex !== null) {
      nextList[editIndex] = nextItem;
    } else {
      nextList.push(nextItem);
    }
    saveMutation.mutate(nextList);
  };

  const handleSetDefault = (idx: number) => {
    if (!canEdit || saveMutation.isPending) return;
    const nextList = addresses.map((item, i) => ({
      ...item,
      isDefault: i === idx,
    }));
    saveMutation.mutate(nextList);
  };

  const handleDelete = (idx: number) => {
    if (!canEdit || saveMutation.isPending) return;
    const nextList = addresses.filter((_, i) => i !== idx);
    if (nextList.length > 0 && !nextList.some((a) => a.isDefault)) {
      nextList[0] = { ...nextList[0], isDefault: true };
    }
    saveMutation.mutate(nextList);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-[#d5ded1] bg-[#f7f9f3] px-4 py-3 text-xs text-[#244530]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#244530]" />
        <p>
          Your default address is used on invoices and other company documents unless you select a
          different address.
        </p>
      </div>

      <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg text-[#1d2d22]">Saved Addresses</CardTitle>
            <CardDescription className="text-[#546359]">
              Select one address as the workspace default.
            </CardDescription>
          </div>
          {canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={openAdd}
              className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
            >
              <Plus className="h-4 w-4" />
              Add New Address
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {addresses.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d5ded1] bg-[#f7f9f3]/60 py-10 text-center">
              <MapPin className="h-8 w-8 text-[#647367]" />
              <p className="mt-2 text-sm font-medium text-[#1d2d22]">No business addresses yet</p>
              <p className="mt-1 text-xs text-[#546359]">
                Add your primary office or billing address to show on company documents.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#e1e6dc]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f7f9f3]/70">
                    <TableHead className="text-xs font-semibold text-[#546359]">Location</TableHead>
                    <TableHead className="text-xs font-semibold text-[#546359]">Address</TableHead>
                    <TableHead className="text-xs font-semibold text-[#546359]">Country</TableHead>
                    <TableHead className="text-xs font-semibold text-[#546359]">
                      Tax / GST Name
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#546359]">Default</TableHead>
                    {canEdit && (
                      <TableHead className="text-right text-xs font-semibold text-[#546359]">
                        Actions
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {addresses.map((item, idx) => (
                    <TableRow key={item._id || `${item.location}-${idx}`} className="border-[#e1e6dc]">
                      <TableCell className="font-medium text-[#1d2d22]">{item.location}</TableCell>
                      <TableCell className="max-w-xs text-xs text-[#546359]">
                        {item.address}
                      </TableCell>
                      <TableCell className="text-xs text-[#1d2d22]">
                        {item.country || 'India'}
                      </TableCell>
                      <TableCell className="text-xs text-[#546359]">
                        {item.taxName || '—'}
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          disabled={!canEdit || saveMutation.isPending}
                          onClick={() => handleSetDefault(idx)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1d2d22]"
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                              item.isDefault
                                ? 'border-[#244530] bg-[#244530]'
                                : 'border-[#c4cfc0] bg-white'
                            }`}
                          >
                            {item.isDefault && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                          {item.isDefault && (
                            <Badge className="border-[#c8dec0] bg-[#e7f0e3] text-[10px] text-[#244530]">
                              Default
                            </Badge>
                          )}
                        </button>
                      </TableCell>
                      {canEdit && (
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openEdit(idx, item)}
                              className="h-7 gap-1 px-2 text-xs text-[#546359]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={saveMutation.isPending}
                              onClick={() => handleDelete(idx)}
                              className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="w-[calc(100%-2rem)] border-[#e1e6dc] bg-[#fefffb] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-[#1d2d22]">
              {editIndex !== null ? 'Edit Business Address' : 'Add Business Address'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[#546359]">
              Office or billing address used for invoices and agency documents.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveModal} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="addr-location">Location Name</Label>
                <Input
                  id="addr-location"
                  placeholder="Mumbai HQ"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="addr-country">Country</Label>
                <Input
                  id="addr-country"
                  placeholder="India"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-full">Full Address</Label>
              <Textarea
                id="addr-full"
                rows={3}
                placeholder="18 Studio Lane, Andheri East, Mumbai 400069"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="addr-tax">Tax / GST Name</Label>
              <Input
                id="addr-tax"
                placeholder="KVT Planner"
                value={taxName}
                onChange={(e) => setTaxName(e.target.value)}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1d2d22]">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="h-4 w-4 rounded border-[#c4cfc0] accent-[#244530]"
              />
              Set as default workspace address
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                className="border-[#e1e6dc]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
              >
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Address
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
