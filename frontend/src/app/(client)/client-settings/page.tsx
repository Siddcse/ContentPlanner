'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Shuffle,
  User as UserIcon,
} from 'lucide-react';
import { authApi, clientsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { ClientLogo } from '@/components/clients/ClientLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { PLATFORMS } from '@/utils/constants';

const PLATFORM_LABELS: Record<string, string> = Object.fromEntries(
  PLATFORMS.map((p) => [p.value, p.label])
);

const SALUTATIONS = ['Mr', 'Ms', 'Mrs', 'Dr'];
const COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'United Arab Emirates',
  'Canada',
  'Australia',
  'Singapore',
];
const PHONE_CODES = ['+91', '+1', '+44', '+971', '+61', '+65'];
const LANGUAGES = ['English', 'Hindi', 'Spanish', 'French', 'Arabic'];
const GENDERS = ['Male', 'Female', 'Other', 'Prefer not to say'];

function generateRandomPassword(length = 12): string {
  const chars =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export default function ClientSettingsPage() {
  const { user, getMe } = useAuthStore();

  const [salutation, setSalutation] = useState(user?.salutation || 'Mr');
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState<boolean>(
    user?.emailNotifications ?? true
  );
  const [googleCalendarEnabled, setGoogleCalendarEnabled] = useState<boolean>(
    user?.googleCalendarEnabled ?? false
  );
  const [country, setCountry] = useState(user?.country || 'India');
  const [phoneCode, setPhoneCode] = useState(user?.phoneCode || '+91');
  const [phone, setPhone] = useState(user?.phone || '');
  const [language, setLanguage] = useState(user?.language || 'English');
  const [gender, setGender] = useState(user?.gender || 'Male');
  const [address, setAddress] = useState(user?.address || '');

  useEffect(() => {
    if (!user) return;
    setSalutation(user.salutation || 'Mr');
    setName(user.name || '');
    setEmail(user.email || '');
    setEmailNotifications(user.emailNotifications ?? true);
    setGoogleCalendarEnabled(user.googleCalendarEnabled ?? false);
    setCountry(user.country || 'India');
    setPhoneCode(user.phoneCode || '+91');
    setPhone(user.phone || '');
    setLanguage(user.language || 'English');
    setGender(user.gender || 'Male');
    setAddress(user.address || '');
  }, [user]);

  const clientQuery = useQuery({
    queryKey: ['client', user?.clientId],
    queryFn: async () => {
      if (!user?.clientId) return null;
      const res = await clientsApi.getClient(user.clientId);
      return res?.data?.client || res?.client || res?.data || null;
    },
    enabled: !!user?.clientId,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      authApi.updateProfile({
        salutation,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        ...(password.trim() ? { password: password.trim() } : {}),
        emailNotifications,
        googleCalendarEnabled,
        country,
        phoneCode,
        phone: phone.trim(),
        language,
        gender,
        address: address.trim(),
      }),
    onSuccess: async () => {
      setPassword('');
      await getMe();
      toast.success('Profile settings saved');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      toast.error(err?.response?.data?.message || 'Failed to save settings');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter your name');
      return;
    }
    if (!email.trim()) {
      toast.error('Please enter your email');
      return;
    }
    if (password.trim() && password.trim().length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    saveMutation.mutate();
  };

  const client = clientQuery.data;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#e1e6dc] bg-[#fefffb] p-5 shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
        <h1 className="text-2xl font-bold tracking-tight text-[#1d2d22]">
          Settings & Brand Profile
        </h1>
        <p className="mt-1 text-sm text-[#546359]">
          Manage your profile details, preferences, and brand workspace information.
        </p>
      </div>

      <Tabs defaultValue="profile" className="space-y-4">
        <TabsList className="border border-[#e1e6dc] bg-[#fefffb]">
          <TabsTrigger value="profile" className="gap-1.5">
            <UserIcon className="h-4 w-4" />
            Profile & Security
          </TabsTrigger>
          <TabsTrigger value="brand" className="gap-1.5">
            <Building2 className="h-4 w-4" />
            Brand & Platforms
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card className="border-[#e1e6dc] bg-[#fefffb] shadow-[0_1px_2px_rgba(29,45,34,0.04)]">
            <CardHeader className="border-b border-[#e1e6dc] pb-4">
              <CardTitle className="text-base font-semibold text-[#1d2d22]">
                Profile Information
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Update your personal details, notification preferences, and password.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Row 1: Name, Email, Password */}
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="client-name" className="text-xs font-medium text-[#1d2d22]">
                      Your Name
                    </Label>
                    <div className="flex">
                      <Select
                        value={salutation}
                        onValueChange={(v) => v && setSalutation(v)}
                      >
                        <SelectTrigger className="h-9 w-[76px] rounded-r-none border-r-0 border-[#e1e6dc] bg-[#fefffb] text-sm">
                          <SelectValue>{salutation}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {SALUTATIONS.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        id="client-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter your name"
                        className="h-9 rounded-l-none border-[#e1e6dc] bg-[#fefffb]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="client-email" className="text-xs font-medium text-[#1d2d22]">
                      Your Email <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="client-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      required
                      className="h-9 border-[#e1e6dc] bg-[#fefffb] text-[#1d2d22]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="client-password" className="text-xs font-medium text-[#1d2d22]">
                      Your Password
                    </Label>
                    <div className="flex">
                      <Input
                        id="client-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="h-9 rounded-r-none border-[#e1e6dc] bg-[#fefffb]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => setShowPassword((prev) => !prev)}
                        title={showPassword ? 'Hide password' : 'Show password'}
                        className="h-9 w-9 rounded-none border-l-0 border-[#e1e6dc] bg-[#fefffb]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4 text-[#546359]" />
                        ) : (
                          <Eye className="h-4 w-4 text-[#546359]" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setPassword(generateRandomPassword());
                          setShowPassword(true);
                        }}
                        title="Generate random password"
                        className="h-9 w-9 rounded-l-none border-l-0 border-[#e1e6dc] bg-[#fefffb]"
                      >
                        <Shuffle className="h-4 w-4 text-[#546359]" />
                      </Button>
                    </div>
                    <p className="text-[11px] text-[#6f7e73]">
                      Leave blank to keep the current password.
                    </p>
                  </div>
                </div>

                {/* Row 2: Email Notifications, Google Calendar, Country */}
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-[#1d2d22]">
                      Receive email notifications?
                    </Label>
                    <div className="flex items-center gap-5 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#1d2d22]">
                        <input
                          type="radio"
                          name="emailNotifications"
                          checked={emailNotifications === true}
                          onChange={() => setEmailNotifications(true)}
                          className="h-4 w-4 accent-[#244530]"
                        />
                        Enable
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#1d2d22]">
                        <input
                          type="radio"
                          name="emailNotifications"
                          checked={emailNotifications === false}
                          onChange={() => setEmailNotifications(false)}
                          className="h-4 w-4 accent-[#244530]"
                        />
                        Disable
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-[#1d2d22]">
                      Enable Google Calendar
                    </Label>
                    <div className="flex items-center gap-5 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#1d2d22]">
                        <input
                          type="radio"
                          name="googleCalendarEnabled"
                          checked={googleCalendarEnabled === true}
                          onChange={() => setGoogleCalendarEnabled(true)}
                          className="h-4 w-4 accent-[#244530]"
                        />
                        Yes
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#1d2d22]">
                        <input
                          type="radio"
                          name="googleCalendarEnabled"
                          checked={googleCalendarEnabled === false}
                          onChange={() => setGoogleCalendarEnabled(false)}
                          className="h-4 w-4 accent-[#244530]"
                        />
                        No
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#1d2d22]">
                      Country
                    </Label>
                    <Select value={country} onValueChange={(v) => v && setCountry(v)}>
                      <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm">
                        <SelectValue>{country}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {COUNTRIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Row 3: Mobile, Language, Gender */}
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="client-phone" className="text-xs font-medium text-[#1d2d22]">
                      Mobile
                    </Label>
                    <div className="flex">
                      <Select
                        value={phoneCode}
                        onValueChange={(v) => v && setPhoneCode(v)}
                      >
                        <SelectTrigger className="h-9 w-[84px] rounded-r-none border-r-0 border-[#e1e6dc] bg-[#fefffb] text-sm">
                          <SelectValue>{phoneCode}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {PHONE_CODES.map((code) => (
                            <SelectItem key={code} value={code}>
                              {code}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        id="client-phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. 1234567890"
                        className="h-9 rounded-l-none border-[#e1e6dc] bg-[#fefffb]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#1d2d22]">
                      Change Language
                    </Label>
                    <Select value={language} onValueChange={(v) => v && setLanguage(v)}>
                      <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm">
                        <SelectValue>{language}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {LANGUAGES.map((lang) => (
                          <SelectItem key={lang} value={lang}>
                            {lang}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#1d2d22]">
                      Gender
                    </Label>
                    <Select value={gender} onValueChange={(v) => v && setGender(v)}>
                      <SelectTrigger className="h-9 w-full border-[#e1e6dc] bg-[#fefffb] text-sm">
                        <SelectValue>{gender || 'Select gender'}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {GENDERS.map((g) => (
                          <SelectItem key={g} value={g}>
                            {g}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Row 4: Address */}
                <div className="space-y-1.5">
                  <Label htmlFor="client-address" className="text-xs font-medium text-[#1d2d22]">
                    Your Address
                  </Label>
                  <Textarea
                    id="client-address"
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. 132, My Street, Kingston, New York 12401"
                    className="border-[#e1e6dc] bg-[#fefffb] text-sm"
                  />
                </div>

                <div className="pt-1">
                  <Button
                    type="submit"
                    disabled={saveMutation.isPending || !name.trim() || !email.trim()}
                    className="h-9 gap-2 bg-[#ddf78c] px-5 font-semibold text-[#1d2d22] hover:bg-[#d2f074]"
                  >
                    {saveMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    Save
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="brand">
          <Card className="border-[#e1e6dc] bg-[#fefffb]">
            <CardHeader>
              <CardTitle className="text-base font-semibold text-[#1d2d22]">
                Brand & Connected Platforms
              </CardTitle>
              <CardDescription className="text-xs text-[#546359]">
                Read-only overview of your brand profile configured by your agency.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center gap-4 rounded-xl border border-[#e1e6dc] bg-[#f7f9f3] p-4">
                <ClientLogo
                  name={client?.companyName || client?.name || 'Brand'}
                  logo={client?.logo}
                  sizeClassName="h-14 w-14 rounded-xl"
                />
                <div>
                  <h3 className="text-lg font-bold text-[#1d2d22]">
                    {client?.companyName || client?.name || 'Your Brand'}
                  </h3>
                  <p className="text-xs text-[#546359]">
                    {client?.industry || 'Social Media Workspace'}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#6f7e73]">
                  Active Platforms
                </p>
                {Array.isArray(client?.socialPlatforms) && client.socialPlatforms.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {client.socialPlatforms.map((platform: string) => (
                      <Badge
                        key={platform}
                        variant="outline"
                        className="border-[#d5ded1] bg-[#e7f0e3] px-3 py-1 text-xs font-medium text-[#244530]"
                      >
                        {PLATFORM_LABELS[platform] || platform}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#546359]">
                    Platforms are managed by your agency team.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
