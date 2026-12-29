'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { EmployeeDetail, User } from '@/types';
import { ROLE_LABELS } from './teamHelpers';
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
import { Textarea } from '@/components/ui/textarea';

interface EditEmployeeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: EmployeeDetail | null;
  teamMembers: User[];
  isPending: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
}

function toDateInputValue(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function EditEmployeeDialog({
  open,
  onOpenChange,
  member,
  teamMembers,
  isPending,
  onSubmit,
}: EditEmployeeDialogProps) {
  const [salutation, setSalutation] = useState('Mr');
  const [name, setName] = useState('');
  const [profession, setProfession] = useState('');
  const [department, setDepartment] = useState('');
  const [gender, setGender] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [country, setCountry] = useState('India');
  const [reportingTo, setReportingTo] = useState('none');
  const [skills, setSkills] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [bio, setBio] = useState('');

  useEffect(() => {
    if (!member) return;
    setSalutation(member.salutation || 'Mr');
    setName(member.name || '');
    setProfession(member.profession || '');
    setDepartment(member.department || '');
    setGender(member.gender || '');
    setDateOfBirth(toDateInputValue(member.dateOfBirth));
    setJoiningDate(toDateInputValue(member.joiningDate || member.createdAt));
    setPhone(member.phone || '');
    setLocation(member.location || '');
    setCountry(member.country || 'India');
    const repId =
      member.reportingTo && typeof member.reportingTo === 'object'
        ? member.reportingTo._id
        : typeof member.reportingTo === 'string'
          ? member.reportingTo
          : 'none';
    setReportingTo(repId || 'none');
    setSkills(member.skills || '');
    setPortfolioUrl(member.portfolioUrl || '');
    setHourlyRate(
      member.hourlyRate !== undefined && member.hourlyRate !== null
        ? String(member.hourlyRate)
        : ''
    );
    setBio(member.bio || '');
  }, [member, open]);

  const managerOptions = teamMembers.filter((u) => u._id !== member?._id);

  const selectedManager = managerOptions.find((u) => u._id === reportingTo);
  const selectedManagerLabel =
    reportingTo === 'none'
      ? 'No Manager Assigned'
      : selectedManager
        ? `${selectedManager.name} (${selectedManager.profession || ROLE_LABELS[selectedManager.role] || selectedManager.role})`
        : member?.reportingTo && typeof member.reportingTo === 'object' && member.reportingTo._id === reportingTo
          ? `${member.reportingTo.name} (${member.reportingTo.profession || ROLE_LABELS[member.reportingTo.role] || member.reportingTo.role})`
          : 'No Manager Assigned';

  const genderLabel =
    !gender || gender === 'unspecified' ? 'Not specified' : gender;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      salutation: salutation.trim(),
      name: name.trim(),
      profession: profession.trim(),
      department: department.trim(),
      gender: gender === 'unspecified' ? '' : gender,
      dateOfBirth: dateOfBirth || null,
      joiningDate: joiningDate || null,
      phone: phone.trim(),
      location: location.trim(),
      country: country.trim(),
      reportingTo: reportingTo === 'none' ? null : reportingTo,
      skills: skills.trim(),
      portfolioUrl: portfolioUrl.trim(),
      hourlyRate: hourlyRate.trim() === '' ? 0 : Math.max(0, Number(hourlyRate) || 0),
      bio: bio.trim(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-[#e1e6dc] bg-[#fefffb] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-[#1d2d22]">Edit Employee Profile</DialogTitle>
          <DialogDescription className="text-[#546359]">
            Update profile details, department, and reporting hierarchy for{' '}
            {member?.name || 'this employee'}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="emp-salutation">Salutation</Label>
              <Select value={salutation} onValueChange={(v) => setSalutation(v || 'Mr')}>
                <SelectTrigger id="emp-salutation" className="w-full border-[#e1e6dc]">
                  <SelectValue>{salutation || 'Mr'}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mr">Mr</SelectItem>
                  <SelectItem value="Ms">Ms</SelectItem>
                  <SelectItem value="Mrs">Mrs</SelectItem>
                  <SelectItem value="Dr">Dr</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-9">
              <Label htmlFor="emp-name">Full Name</Label>
              <Input
                id="emp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="border-[#e1e6dc]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emp-profession">Designation / Profession</Label>
              <Input
                id="emp-profession"
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                placeholder="e.g. Video Editor, Developer"
                className="border-[#e1e6dc]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-department">Department</Label>
              <Input
                id="emp-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Creative, Tech, SMM"
                className="border-[#e1e6dc]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="emp-gender">Gender</Label>
              <Select
                value={gender || 'unspecified'}
                onValueChange={(v) => setGender(v || 'unspecified')}
              >
                <SelectTrigger id="emp-gender" className="w-full border-[#e1e6dc]">
                  <SelectValue>{genderLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unspecified">Not specified</SelectItem>
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-dob">Date of Birth</Label>
              <Input
                id="emp-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="border-[#e1e6dc]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-joining">Joining Date</Label>
              <Input
                id="emp-joining"
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="border-[#e1e6dc]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="emp-phone">Phone</Label>
              <Input
                id="emp-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="border-[#e1e6dc]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-location">Location</Label>
              <Input
                id="emp-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City / Remote"
                className="border-[#e1e6dc]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-country">Country</Label>
              <Input
                id="emp-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="India"
                className="border-[#e1e6dc]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emp-reporting">Reporting To</Label>
              <Select
                value={reportingTo}
                onValueChange={(v) => setReportingTo(v || 'none')}
              >
                <SelectTrigger id="emp-reporting" className="w-full border-[#e1e6dc]">
                  <SelectValue className="truncate">{selectedManagerLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent className="max-h-64 w-[var(--anchor-width)] max-w-[90vw]">
                  <SelectItem value="none">No Manager Assigned</SelectItem>
                  {managerOptions.map((u) => (
                    <SelectItem key={u._id} value={u._id} className="truncate">
                      <span className="truncate">
                        {u.name} ({u.profession || ROLE_LABELS[u.role] || u.role})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-portfolio">Portfolio / LinkedIn URL</Label>
              <Input
                id="emp-portfolio"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className="border-[#e1e6dc]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emp-hourly-rate">Hourly Rate (₹ / hr)</Label>
              <Input
                id="emp-hourly-rate"
                type="number"
                min="0"
                step="0.01"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="e.g. 150"
                className="border-[#e1e6dc]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-skills">Skills</Label>
              <Input
                id="emp-skills"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="Premiere Pro, After Effects, Motion Graphics..."
                className="border-[#e1e6dc]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-bio">Bio</Label>
            <Textarea
              id="emp-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short summary about the employee..."
              className="border-[#e1e6dc]"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="border-[#e1e6dc]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending || !name.trim()}
              className="bg-[#244530] text-white hover:bg-[#1d2d22]"
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
