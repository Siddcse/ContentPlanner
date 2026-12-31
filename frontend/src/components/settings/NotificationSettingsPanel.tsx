'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Bell, CheckCircle2, Eye, EyeOff, Info, Loader2, Save, Send } from 'lucide-react';
import { agencyApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/utils/cn';

const EVENT_ITEMS = [
  { key: 'taskAssigned', label: 'New Task Assigned' },
  { key: 'taskCompleted', label: 'Task Completed' },
  { key: 'taskStatusUpdated', label: 'Task Status Updated' },
  { key: 'taskOverdue', label: 'Overdue Task Reminder' },
  { key: 'contentSubmitted', label: 'Content Submitted for Review' },
  { key: 'contentApproved', label: 'Content Approved / Rejected' },
  { key: 'commentReply', label: 'Discussion / Comment Reply' },
  { key: 'memberInvited', label: 'New Member / Client Invited' },
] as const;

type ChannelTab = 'email' | 'slack' | 'push' | 'pusher';

export function NotificationSettingsPanel() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [channelTab, setChannelTab] = useState<ChannelTab>('email');

  // Email SMTP state
  const [mailFromName, setMailFromName] = useState('');
  const [mailFromEmail, setMailFromEmail] = useState('');
  const [enableQueue, setEnableQueue] = useState(false);
  const [driver, setDriver] = useState<'smtp' | 'mail'>('smtp');
  const [host, setHost] = useState('smtp.gmail.com');
  const [port, setPort] = useState(465);
  const [encryption, setEncryption] = useState<'ssl' | 'tls' | 'none'>('ssl');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [testRecipient, setTestRecipient] = useState('');

  // Slack state
  const [slackEnabled, setSlackEnabled] = useState(false);
  const [slackWebhook, setSlackWebhook] = useState('');
  const [slackChannel, setSlackChannel] = useState('');

  // Push state
  const [pushEnabled, setPushEnabled] = useState(false);
  const [oneSignalAppId, setOneSignalAppId] = useState('');
  const [oneSignalRestApiKey, setOneSignalRestApiKey] = useState('');

  // Pusher state
  const [pusherEnabled, setPusherEnabled] = useState(false);
  const [pusherAppId, setPusherAppId] = useState('');
  const [pusherKey, setPusherKey] = useState('');
  const [pusherSecret, setPusherSecret] = useState('');
  const [pusherCluster, setPusherCluster] = useState('ap2');

  // Events
  const [events, setEvents] = useState<Record<string, boolean>>({
    taskAssigned: true,
    taskCompleted: true,
    taskStatusUpdated: true,
    taskOverdue: true,
    contentSubmitted: true,
    contentApproved: true,
    commentReply: true,
    memberInvited: true,
  });

  const query = useQuery({
    queryKey: ['settings', 'notifications'],
    queryFn: () => agencyApi.getNotificationSettings(),
  });

  useEffect(() => {
    const d = query.data?.data;
    if (!d) return;
    if (d.email) {
      setMailFromName(d.email.mailFromName || '');
      setMailFromEmail(d.email.mailFromEmail || '');
      setEnableQueue(Boolean(d.email.enableQueue));
      setDriver(d.email.driver || 'smtp');
      setHost(d.email.host || 'smtp.gmail.com');
      setPort(d.email.port || 465);
      setEncryption(d.email.encryption || 'ssl');
      setUsername(d.email.username || '');
    }
    if (d.slack) {
      setSlackEnabled(Boolean(d.slack.enabled));
      setSlackChannel(d.slack.channel || '');
    }
    if (d.push) {
      setPushEnabled(Boolean(d.push.enabled));
      setOneSignalAppId(d.push.oneSignalAppId || '');
    }
    if (d.pusher) {
      setPusherEnabled(Boolean(d.pusher.enabled));
      setPusherAppId(d.pusher.appId || '');
      setPusherKey(d.pusher.key || '');
      setPusherCluster(d.pusher.cluster || 'ap2');
    }
    if (d.events) {
      setEvents(d.events);
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      agencyApi.updateNotificationSettings({
        email: {
          mailFromName,
          mailFromEmail,
          enableQueue,
          driver,
          host,
          port,
          encryption,
          username,
          ...(password.trim() ? { password: password.trim() } : {}),
        },
        slack: {
          enabled: slackEnabled,
          channel: slackChannel,
          ...(slackWebhook.trim() ? { webhookUrl: slackWebhook.trim() } : {}),
        },
        push: {
          enabled: pushEnabled,
          oneSignalAppId,
          ...(oneSignalRestApiKey.trim()
            ? { oneSignalRestApiKey: oneSignalRestApiKey.trim() }
            : {}),
        },
        pusher: {
          enabled: pusherEnabled,
          appId: pusherAppId,
          key: pusherKey,
          cluster: pusherCluster,
          ...(pusherSecret.trim() ? { secret: pusherSecret.trim() } : {}),
        },
        events,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'notifications'] });
      setPassword('');
      setSlackWebhook('');
      setOneSignalRestApiKey('');
      setPusherSecret('');
      const lastErr = res?.data?.email?.lastError;
      if (lastErr) {
        toast.error(`Saved, but SMTP check failed: ${lastErr}`);
      } else {
        toast.success('Notification settings saved');
      }
    },
    onError: () => toast.error('Failed to save notification settings'),
  });

  const testEmailMutation = useMutation({
    mutationFn: () =>
      agencyApi.sendTestNotificationEmail(testRecipient.trim() || currentUser?.email),
    onSuccess: () => toast.success('Test email sent successfully'),
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data
          ?.error ||
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to send test email';
      toast.error(msg);
    },
  });

  const testSlackMutation = useMutation({
    mutationFn: () => agencyApi.sendTestSlackNotification(),
    onSuccess: () => toast.success('Test Slack message sent'),
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data
          ?.error || 'Failed to send Slack test';
      toast.error(msg);
    },
  });

  if (query.isLoading) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }

  const data = query.data?.data;
  const emailOk = Boolean(data?.email?.verifiedAt && !data?.email?.lastError);
  const slackOk = Boolean(data?.slack?.enabled && data?.slack?.hasWebhook);
  const pushOk = Boolean(data?.push?.enabled && data?.push?.oneSignalAppId);
  const pusherOk = Boolean(data?.pusher?.enabled && data?.pusher?.appId && data?.pusher?.key);

  const allEventsChecked = EVENT_ITEMS.every((item) => Boolean(events[item.key]));

  const toggleAllEvents = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    EVENT_ITEMS.forEach((item) => {
      next[item.key] = checked;
    });
    setEvents(next);
  };

  return (
    <div className="overflow-hidden rounded-[12px] border border-[#e5e7eb] bg-white">
      {/* Top Channel Tabs with Status Dots */}
      <div className="flex h-[52px] items-center gap-6 overflow-x-auto border-b border-[#e5e7eb] px-6">
        {(
          [
            { id: 'email', label: 'Email', activeDot: emailOk },
            { id: 'slack', label: 'Slack', activeDot: slackOk },
            { id: 'push', label: 'Push Notification', activeDot: pushOk },
            { id: 'pusher', label: 'Pusher', activeDot: pusherOk },
          ] as const
        ).map((tab) => {
          const isActive = channelTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChannelTab(tab.id)}
              className={cn(
                'relative flex h-[52px] shrink-0 items-center gap-2 px-0.5 text-[14px] transition-colors',
                isActive
                  ? 'font-semibold text-[#166534]'
                  : 'font-medium text-[#4e5e54] hover:text-[#1d2d22]'
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full',
                  tab.activeDot ? 'bg-emerald-500' : 'bg-rose-500'
                )}
              />
              {isActive && (
                <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#16a34a]" />
              )}
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 p-6 lg:grid-cols-[1fr_290px]">
        {/* Left Form Area */}
        <div className="space-y-5">
          {channelTab === 'email' && (
            <>
              {emailOk ? (
                <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Your SMTP details are correct</span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                  <Info className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    {data?.email?.lastError ||
                      'Configure your SMTP details below and save to verify email delivery.'}
                  </span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">
                    Mail From Name <span className="text-rose-600">*</span>
                  </Label>
                  <Input
                    placeholder="Enter sender name"
                    value={mailFromName}
                    onChange={(e) => setMailFromName(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">
                    Mail From Email <span className="text-rose-600">*</span>
                  </Label>
                  <Input
                    type="email"
                    autoComplete="off"
                    placeholder="Enter the email"
                    value={mailFromEmail}
                    onChange={(e) => setMailFromEmail(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">
                    Enable Email Queue
                  </Label>
                  <Select
                    value={enableQueue ? 'yes' : 'no'}
                    onValueChange={(v) => setEnableQueue(v === 'yes')}
                  >
                    <SelectTrigger className="h-[40px] w-full rounded-[10px] border-[#e5e7eb]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="no">No</SelectItem>
                      <SelectItem value="yes">Yes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">Mail Driver</Label>
                  <div className="flex h-[40px] items-center gap-5 px-1">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#1d2d22]">
                      <input
                        type="radio"
                        checked={driver === 'mail'}
                        onChange={() => setDriver('mail')}
                        className="h-4 w-4 accent-[#244530]"
                      />
                      Mail
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#1d2d22]">
                      <input
                        type="radio"
                        checked={driver === 'smtp'}
                        onChange={() => setDriver('smtp')}
                        className="h-4 w-4 accent-[#244530]"
                      />
                      SMTP
                    </label>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-[#1d2d22]">
                  Mail Host <span className="text-rose-600">*</span>
                </Label>
                <Input
                  placeholder="smtp.gmail.com"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">
                    Mail Port <span className="text-rose-600">*</span>
                  </Label>
                  <Input
                    type="number"
                    placeholder="465"
                    value={port}
                    onChange={(e) => setPort(Number(e.target.value) || 465)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">Mail Encryption</Label>
                  <Select
                    value={encryption}
                    onValueChange={(v) => v && setEncryption(v as 'ssl' | 'tls' | 'none')}
                  >
                    <SelectTrigger className="h-[40px] w-full rounded-[10px] border-[#e5e7eb]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ssl">ssl</SelectItem>
                      <SelectItem value="tls">tls</SelectItem>
                      <SelectItem value="none">none</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">
                    Mail Username <span className="text-rose-600">*</span>
                  </Label>
                  <Input
                    autoComplete="off"
                    placeholder="Enter the email"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">Mail Password</Label>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder={
                        data?.email?.hasPassword
                          ? data.email.passwordMasked || 'Saved (leave blank to keep)'
                          : 'Enter the password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-[40px] rounded-[10px] border-[#e5e7eb] pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-[#647367] hover:text-[#1d2d22]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                  className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save
                </Button>
                <div className="flex items-center gap-2">
                  <Input
                    type="email"
                    placeholder={currentUser?.email || 'Test email address'}
                    value={testRecipient}
                    onChange={(e) => setTestRecipient(e.target.value)}
                    className="h-9 w-52 rounded-lg border-[#e5e7eb] text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={testEmailMutation.isPending}
                    onClick={() => testEmailMutation.mutate()}
                    className="gap-1.5 border-[#e5e7eb] text-xs"
                  >
                    {testEmailMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Send Test Email
                  </Button>
                </div>
              </div>
            </>
          )}

          {channelTab === 'slack' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-[#e5e7eb] bg-[#f8faf9] px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[#1d2d22]">Enable Slack Notifications</p>
                  <p className="text-[11px] text-[#546359]">
                    Send workspace task & approval alerts to a Slack channel via Incoming Webhook.
                  </p>
                </div>
                <Switch checked={slackEnabled} onCheckedChange={setSlackEnabled} />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-[#1d2d22]">Slack Webhook URL</Label>
                <Input
                  type="password"
                  placeholder={
                    data?.slack?.hasWebhook
                      ? data.slack.webhookUrlMasked || 'Saved (leave blank to keep)'
                      : 'https://hooks.slack.com/services/...'
                  }
                  value={slackWebhook}
                  onChange={(e) => setSlackWebhook(e.target.value)}
                  className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-[#1d2d22]">
                  Default Channel (optional)
                </Label>
                <Input
                  placeholder="#kvt-updates"
                  value={slackChannel}
                  onChange={(e) => setSlackChannel(e.target.value)}
                  className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                  className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={testSlackMutation.isPending}
                  onClick={() => testSlackMutation.mutate()}
                  className="gap-1.5 border-[#e5e7eb] text-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send Test Slack
                </Button>
              </div>
            </div>
          )}

          {channelTab === 'push' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-[#e5e7eb] bg-[#f8faf9] px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[#1d2d22]">Enable Push Notifications</p>
                  <p className="text-[11px] text-[#546359]">
                    Configure OneSignal / browser push credentials for instant alerts.
                  </p>
                </div>
                <Switch checked={pushEnabled} onCheckedChange={setPushEnabled} />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-[#1d2d22]">OneSignal App ID</Label>
                <Input
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  value={oneSignalAppId}
                  onChange={(e) => setOneSignalAppId(e.target.value)}
                  className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-[#1d2d22]">
                  OneSignal REST API Key
                </Label>
                <Input
                  type="password"
                  placeholder={
                    data?.push?.hasRestApiKey
                      ? data.push.oneSignalRestApiKeyMasked || 'Saved (leave blank to keep)'
                      : 'Enter REST API key'
                  }
                  value={oneSignalRestApiKey}
                  onChange={(e) => setOneSignalRestApiKey(e.target.value)}
                  className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                />
              </div>

              <Button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
              >
                <Save className="h-4 w-4" />
                Save
              </Button>
            </div>
          )}

          {channelTab === 'pusher' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-800">
                <Bell className="h-4 w-4 shrink-0 text-sky-600" />
                <span>
                  Built-in Socket.IO real-time notifications are already active. Configure Pusher
                  below if you want external Pusher channels enabled.
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#e5e7eb] bg-[#f8faf9] px-4 py-3">
                <span className="text-xs font-semibold text-[#1d2d22]">Enable Pusher</span>
                <Switch checked={pusherEnabled} onCheckedChange={setPusherEnabled} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">Pusher App ID</Label>
                  <Input
                    value={pusherAppId}
                    onChange={(e) => setPusherAppId(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">Pusher Key</Label>
                  <Input
                    value={pusherKey}
                    onChange={(e) => setPusherKey(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">Pusher Secret</Label>
                  <Input
                    type="password"
                    placeholder={
                      data?.pusher?.hasSecret
                        ? data.pusher.secretMasked || 'Saved (leave blank to keep)'
                        : 'Enter Pusher secret'
                    }
                    value={pusherSecret}
                    onChange={(e) => setPusherSecret(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-[#1d2d22]">Pusher Cluster</Label>
                  <Input
                    placeholder="ap2"
                    value={pusherCluster}
                    onChange={(e) => setPusherCluster(e.target.value)}
                    className="h-[40px] rounded-[10px] border-[#e5e7eb]"
                  />
                </div>
              </div>

              <Button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="gap-1.5 bg-[#244530] text-white hover:bg-[#1d2d22]"
              >
                <Save className="h-4 w-4" />
                Save
              </Button>
            </div>
          )}
        </div>

        {/* Right Event Checkboxes Column */}
        <div className="rounded-xl border border-[#e5e7eb] bg-[#f8faf9]/60 p-4">
          <h3 className="text-sm font-semibold text-[#1d2d22]">Email Notification Settings</h3>
          <div className="mt-4 space-y-3">
            <label className="flex cursor-pointer items-center gap-2.5 border-b border-[#e5e7eb] pb-2.5 text-xs font-semibold text-[#1d2d22]">
              <input
                type="checkbox"
                checked={allEventsChecked}
                onChange={(e) => toggleAllEvents(e.target.checked)}
                className="h-4 w-4 rounded border-[#c4cfc0] accent-[#244530]"
              />
              Select All
            </label>

            {EVENT_ITEMS.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center gap-2.5 text-xs text-[#4e5e54] hover:text-[#1d2d22]"
              >
                <input
                  type="checkbox"
                  checked={Boolean(events[item.key])}
                  onChange={(e) =>
                    setEvents((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-[#c4cfc0] accent-[#244530]"
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
