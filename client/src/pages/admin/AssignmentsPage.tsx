import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Shuffle, UserCog, Users } from 'lucide-react';
import { AssignmentRecord, EmployeeSummary } from '../../types';
import { api, ApiError } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, EmptyState, PageLoader, StatCard } from '../../components/ui/Primitives';

export const AssignmentsPage: React.FC = () => {
  const toast = useToast();
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [history, setHistory] = useState<AssignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [distributing, setDistributing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [wl, hist] = await Promise.all([
        api.get<{ unassignedCount: number; employees: EmployeeSummary[] }>('/assignments/workloads'),
        api.get<{ history: AssignmentRecord[] }>('/assignments/history?limit=60'),
      ]);
      setUnassignedCount(wl.unassignedCount);
      setEmployees(wl.employees);
      setHistory(hist.history);
    } catch (err) {
      toast.error('Failed to load assignments', err instanceof ApiError ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAutoDistribute = async () => {
    setDistributing(true);
    try {
      const res = await api.post<{ message: string; assignedCount: number }>('/assignments/auto-distribute', {
        onlyUnassigned: true,
      });
      toast.success('Auto-distribution complete', res.message);
      void load();
    } catch (err) {
      toast.error('Distribution failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setDistributing(false);
    }
  };

  if (loading) return <PageLoader label="Loading assignment workloads..." />;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Customer Assignment & Distribution</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Balance leads equally across active employees with complete assignment audit history.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button
            variant="navy"
            size="sm"
            loading={distributing}
            disabled={unassignedCount === 0 || employees.length === 0}
            onClick={() => void handleAutoDistribute()}
          >
            <Shuffle className="h-4 w-4" /> Auto-Distribute Unassigned ({unassignedCount})
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Active Employees" value={employees.length} icon={<Users className="h-5 w-5" />} accent="navy" />
        <StatCard title="Unassigned Customers" value={unassignedCount} icon={<UserCog className="h-5 w-5" />} accent={unassignedCount > 0 ? 'orange' : 'green'} />
        <StatCard title="Recent Assignments" value={history.length} icon={<Shuffle className="h-5 w-5" />} accent="blue" />
      </div>

      <Card className="p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Current Employee Workloads</h2>
        {employees.length === 0 ? (
          <EmptyState icon={<Users className="h-7 w-7" />} title="No active employees" description="Activate or create employees before distributing customers." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {employees.map((e) => (
              <div key={e.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 bg-slate-50/50 dark:bg-navy-950/60">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{e.fullName}</p>
                    <p className="text-xs text-slate-500">{e.employeeCode} • {e.department}</p>
                  </div>
                  <Badge className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                    {e.totalCustomers ?? 0} leads
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-slate-500">Open reminders: <strong className="text-slate-700 dark:text-slate-200">{e.openReminders ?? 0}</strong></p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Assignment Audit History</h2>
        </div>
        {history.length === 0 ? (
          <EmptyState icon={<UserCog className="h-7 w-7" />} title="No assignment history yet" description="Assignments and reassignments are automatically logged here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-navy-950 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">From</th>
                  <th className="px-4 py-3">To</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40 text-xs">
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {h.customer?.fullName} <span className="text-slate-400 font-normal">({h.customer?.customerCode})</span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{h.fromEmployee?.user.fullName || 'Unassigned'}</td>
                    <td className="px-4 py-3 font-semibold text-blue-700 dark:text-blue-300">{h.toEmployee.user.fullName}</td>
                    <td className="px-4 py-3">
                      <Badge className={h.method === 'AUTO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-700 border-slate-200'}>
                        {h.method}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{h.reason || '—'}</td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{formatDateTime(h.assignedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
