'use client';

import { useState } from 'react';
import { FileText, Loader2, PhoneCall, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { User } from '@/types';

type EmergencyContact = NonNullable<User['emergencyContacts']>[number];
type UserDocument = NonNullable<User['documents']>[number];

interface EmergencyContactsPanelProps {
  contacts: EmergencyContact[];
  saving: boolean;
  onSave: (contacts: EmergencyContact[]) => void;
}

export function EmergencyContactsPanel({
  contacts,
  saving,
  onSave,
}: EmergencyContactsPanelProps) {
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    const next = [
      ...contacts,
      {
        name: name.trim(),
        relationship: relationship.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
      },
    ];
    onSave(next);
    setName('');
    setRelationship('');
    setPhone('');
    setEmail('');
    setAddress('');
  };

  return (
    <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
      <CardHeader>
        <CardTitle className="text-lg text-[#1d2d22]">Emergency Contacts</CardTitle>
        <CardDescription className="text-[#546359]">
          Add trusted emergency contacts for HR and workspace records.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handleAdd} className="grid gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/60 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label className="text-xs">Name *</Label>
            <Input
              placeholder="Contact name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Relationship</Label>
            <Input
              placeholder="Spouse / Parent"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Phone *</Label>
            <Input
              placeholder="+91 9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email</Label>
            <Input
              type="email"
              placeholder="email@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button
              type="submit"
              disabled={saving}
              className="w-full gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Contact
            </Button>
          </div>
        </form>

        {contacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d5ded1] py-10 text-center">
            <PhoneCall className="h-7 w-7 text-[#647367]" />
            <p className="mt-2 text-sm font-medium text-[#1d2d22]">No emergency contacts added</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#e1e6dc]">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f7f9f3]/70">
                  <TableHead className="text-xs">Name</TableHead>
                  <TableHead className="text-xs">Relationship</TableHead>
                  <TableHead className="text-xs">Phone</TableHead>
                  <TableHead className="text-xs">Email</TableHead>
                  <TableHead className="text-right text-xs">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.map((c, idx) => (
                  <TableRow key={c._id || `${c.name}-${idx}`} className="border-[#e1e6dc]">
                    <TableCell className="font-medium text-[#1d2d22]">{c.name}</TableCell>
                    <TableCell className="text-xs text-[#546359]">{c.relationship || '—'}</TableCell>
                    <TableCell className="text-xs text-[#1d2d22]">{c.phone}</TableCell>
                    <TableCell className="text-xs text-[#546359]">{c.email || '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onClick={() => onSave(contacts.filter((_, i) => i !== idx))}
                        className="h-7 px-2 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface DocumentsPanelProps {
  documents: UserDocument[];
  saving: boolean;
  onSave: (docs: UserDocument[]) => void;
}

export function DocumentsPanel({ documents, saving, onSave }: DocumentsPanelProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState('ID Proof');
  const [url, setUrl] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const next = [
      ...documents,
      {
        name: name.trim(),
        type: type.trim() || 'Document',
        url: url.trim(),
        uploadedAt: new Date().toISOString(),
      },
    ];
    onSave(next);
    setName('');
    setUrl('');
  };

  return (
    <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-xs">
      <CardHeader>
        <CardTitle className="text-lg text-[#1d2d22]">Documents</CardTitle>
        <CardDescription className="text-[#546359]">
          Store links or references to your ID proofs, contracts, and onboarding documents.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handleAdd} className="grid gap-3 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3]/60 p-4 sm:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Document Name *</Label>
            <Input
              placeholder="PAN Card / Offer Letter"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Category</Label>
            <Input
              placeholder="ID Proof / Contract"
              value={type}
              onChange={(e) => setType(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Document URL</Label>
            <Input
              placeholder="https://drive.google.com/..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button
              type="submit"
              disabled={saving}
              className="w-full gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Document
            </Button>
          </div>
        </form>

        {documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d5ded1] py-10 text-center">
            <FileText className="h-7 w-7 text-[#647367]" />
            <p className="mt-2 text-sm font-medium text-[#1d2d22]">No documents uploaded</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#e1e6dc]">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f7f9f3]/70">
                  <TableHead className="text-xs">Document</TableHead>
                  <TableHead className="text-xs">Category</TableHead>
                  <TableHead className="text-xs">Link</TableHead>
                  <TableHead className="text-right text-xs">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((doc, idx) => (
                  <TableRow key={doc._id || `${doc.name}-${idx}`} className="border-[#e1e6dc]">
                    <TableCell className="font-medium text-[#1d2d22]">{doc.name}</TableCell>
                    <TableCell className="text-xs text-[#546359]">{doc.type || 'Document'}</TableCell>
                    <TableCell className="text-xs">
                      {doc.url ? (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#244530] underline"
                        >
                          Open Link
                        </a>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onClick={() => onSave(documents.filter((_, i) => i !== idx))}
                        className="h-7 px-2 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
