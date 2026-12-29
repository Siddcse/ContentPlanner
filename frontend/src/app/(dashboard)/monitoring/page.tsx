'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Radio,
} from 'lucide-react';
import { workApi } from '@/services/api';
import { resolveAvatarUrl } from '@/lib/avatar';
import { getInitials } from '@/components/clients/clientHelpers';
import { useAuthStore } from '@/store/authStore';
import { isManager } from '@/utils/permissions';
import { ManagerMonitoringView } from '@/components/monitoring/ManagerMonitoringView';
import type { User } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent } from '@/components/ui/tabs';

interface EmployeeStatRow {
  employee: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role' | 'avatar'>;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

interface ManagerStatRow {
  manager: Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role' | 'avatar'>;
  clientsCount: number;
  total: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

export default function MonitoringPage() {
  const currentUser = useAuthStore((state) => state.user);

  if (isManager(currentUser?.role)) {
    return <ManagerMonitoringView />;
  }

  return <AdminMonitoringPage />;
}

function AdminMonitoringPage() {
  const [activeTab, setActiveTab] = useState('managers');

  const monitoringQuery = useQuery({
    queryKey: ['work', 'monitoring'],
    queryFn: () => workApi.getMonitoring({ includeTasks: 'false' }),
  });

  const data = monitoringQuery.data?.data;
  const summary = data?.summary ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    submitted: 0,
    approved: 0,
    changesRequested: 0,
    rejected: 0,
    overdue: 0,
  };
  const employeeStats: EmployeeStatRow[] = data?.employeeStats ?? [];
  const managerStats: ManagerStatRow[] = data?.managerStats ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d5ded1] bg-[#e7f0e3] px-2.5 py-0.5 text-xs font-semibold text-[#244530]">
            <Activity className="h-3.5 w-3.5" />
            Admin Work Monitoring
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d2d22]">
            Employee Work &amp; Submission Review
          </h1>
          <p className="mt-1 text-sm text-[#546359]">
            Monitor live team timers, track deadlines, review employee submissions, and watch real-time plan changes.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
          Live Sync Active
        </span>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { label: 'Total', value: summary.total, cls: 'text-[#1d2d22]' },
          { label: 'Pending', value: summary.pending, cls: 'text-[#546359]' },
          { label: 'In Progress', value: summary.inProgress, cls: 'text-[#244530]' },
          { label: 'Submitted', value: summary.submitted, cls: 'text-amber-600' },
          { label: 'Changes Req.', value: summary.changesRequested, cls: 'text-orange-600' },
          { label: 'Approved', value: summary.approved, cls: 'text-emerald-600' },
          { label: 'Rejected', value: summary.rejected, cls: 'text-rose-700' },
          { label: 'Overdue', value: summary.overdue, cls: 'text-rose-600' },
        ].map((card) => (
          <Card
            key={card.label}
            className="gap-0 border-[#e1e6dc] py-0 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#d5ded1] hover:shadow-md"
          >
            <CardContent className="p-4">
              <p className="text-xs font-medium text-[#546359]">{card.label}</p>
              <p className={`mt-1 text-2xl font-bold ${card.cls}`}>{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="inline-flex max-w-full flex-wrap items-center gap-1 overflow-x-auto rounded-lg border border-[#e1e6dc] bg-[#fefffb] p-1 shadow-2xs">
          {[
            { value: 'managers', label: `Manager Audit (${managerStats.length})` },
            { value: 'employees', label: `Designer Progress (${employeeStats.length})` },
          ].map((tab) => {
            const active = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={`rounded-md px-3 py-1.5 text-xs transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[#ddf78c] font-semibold text-[#1d2d22] shadow-2xs'
                    : 'font-medium text-[#546359] hover:text-[#1d2d22]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Manager Audit Tab */}
        <TabsContent value="managers" className="space-y-4">
          {managerStats.length === 0 ? (
            <Card className="border-[#e1e6dc] bg-[#fefffb]">
              <CardContent className="py-12 text-center text-sm text-[#546359]">
                No managers found in this agency.
              </CardContent>
            </Card>
          ) : (
            <Card className="gap-0 overflow-hidden border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-xs text-[#546359]">
                    <tr>
                      <th className="px-4 py-3.5 font-semibold uppercase tracking-wider">Manager</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Clients</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Total Tasks</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">In Progress</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending Review</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Approved</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Rejected</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e6dc]">
                    {managerStats.map((row) => (
                      <tr key={row.manager._id} className="hover:bg-[#f7f9f3]/60">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10 shrink-0 border border-[#d5ded1]">
                              {resolveAvatarUrl(row.manager.avatar) && (
                                <AvatarImage
                                  src={resolveAvatarUrl(row.manager.avatar)}
                                  alt={row.manager.name}
                                />
                              )}
                              <AvatarFallback className="bg-[#e7f0e3] text-sm font-bold text-[#244530]">
                                {getInitials(row.manager.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-[15px] font-semibold text-[#1d2d22]">{row.manager.name}</p>
                              <p className="text-xs text-[#546359]">
                                {row.manager.profession || 'Manager (SMM / SME)'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-sm font-medium text-[#546359] tabular-nums">
                          {row.clientsCount}
                        </td>
                        <td className="px-3 py-3.5 text-sm font-bold text-[#1d2d22] tabular-nums">
                          {row.total}
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-[#e7f0e3] px-3 py-1 text-sm font-semibold text-[#244530] tabular-nums">
                            {row.inProgress}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 tabular-nums">
                            {row.submitted}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 tabular-nums">
                            {row.approved}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600 tabular-nums">
                            {row.rejected}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600 tabular-nums">
                            {row.overdue}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* Designer Progress Tab (same table layout as Manager Audit) */}
        <TabsContent value="employees" className="space-y-4">
          {employeeStats.length === 0 ? (
            <Card className="border-[#e1e6dc] bg-[#fefffb]">
              <CardContent className="py-12 text-center text-sm text-[#546359]">
                No employees found in this agency.
              </CardContent>
            </Card>
          ) : (
            <Card className="gap-0 overflow-hidden border-[#e1e6dc] bg-[#fefffb] py-0 shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e1e6dc] bg-[#f7f9f3] text-xs text-[#546359]">
                    <tr>
                      <th className="px-4 py-3.5 font-semibold uppercase tracking-wider">Designer / Employee</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Total Tasks</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">In Progress</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Pending Review</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Approved</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Rejected</th>
                      <th className="px-3 py-3.5 font-semibold uppercase tracking-wider">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e6dc]">
                    {employeeStats.map((row) => (
                      <tr key={row.employee._id} className="hover:bg-[#f7f9f3]/60">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10 shrink-0 border border-[#d5ded1]">
                              {resolveAvatarUrl(row.employee.avatar) && (
                                <AvatarImage
                                  src={resolveAvatarUrl(row.employee.avatar)}
                                  alt={row.employee.name}
                                />
                              )}
                              <AvatarFallback className="bg-[#e7f0e3] text-sm font-bold text-[#244530]">
                                {getInitials(row.employee.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-[15px] font-semibold text-[#1d2d22]">{row.employee.name}</p>
                              <p className="text-xs text-[#546359]">
                                {row.employee.profession || row.employee.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-sm font-medium text-[#546359] tabular-nums">
                          {row.pending}
                        </td>
                        <td className="px-3 py-3.5 text-sm font-bold text-[#1d2d22] tabular-nums">
                          {row.total}
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-[#e7f0e3] px-3 py-1 text-sm font-semibold text-[#244530] tabular-nums">
                            {row.inProgress}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 tabular-nums">
                            {row.submitted}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 tabular-nums">
                            {row.approved}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600 tabular-nums">
                            {row.rejected}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-600 tabular-nums">
                            {row.overdue}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

      </Tabs>
    </div>
  );
}
