import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, ApiError, downloadFile } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, EmptyState, PageLoader } from '../../components/ui/Primitives';

interface PerfRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  department: string;
  isActive: boolean;
  assignedCustomers: number;
  totalCalls: number;
  completedFollowUps: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
  buyCustomers: number;
  convertedCustomers: number;
  holdCustomers: number;
  conversionRate: number;
}

interface TrendPoint {
  date: string;
  totalCalls: number;
  buyCalls: number;
  holdCalls: number;
  completedFollowUps: number;
  overdueFollowUps: number;
}

export const ReportsPage: React.FC = () => {
  const toast = useToast();
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [employees, setEmployees] = useState<PerfRow[]>([]);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, t] = await Promise.all([
        api.get<{ employees: PerfRow[] }>(`/analytics/employee-performance?range=${range}`),
        api.get<{ series: TrendPoint[] }>(`/analytics/trends?range=${range}`),
      ]);
      setEmployees(p.employees);
      setTrends(t.series);
    } catch (err) {
      toast.error('Failed to load reports', err instanceof ApiError ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [range, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExport = async (format: 'xlsx' | 'csv') => {
    try {
      await downloadFile(
        `/analytics/export-performance?range=${range}&format=${format}`,
        `employee-performance-${range}.${format}`
      );
      toast.success('Report downloaded');
    } catch (err) {
      toast.error('Export failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Performance Reports & Analytics</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Daily, weekly, and monthly employee comparison and conversion trends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 dark:bg-navy-900 p-1 rounded-lg">
            {(['daily', 'weekly', 'monthly'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                  range === r
                    ? 'bg-white text-navy-900 shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => void handleExport('csv')}>
            <Download className="h-4 w-4" /> CSV
          </Button>
          <Button variant="navy" size="sm" onClick={() => void handleExport('xlsx')}>
            <Download className="h-4 w-4" /> Excel
          </Button>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Generating reports..." />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Employee Comparison (Calls & Follow-ups)</h2>
              {employees.length === 0 ? (
                <EmptyState icon={<Download className="h-6 w-6" />} title="No data yet" description="Create employees to compare performance." />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={employees}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b826" />
                      <XAxis dataKey="fullName" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="totalCalls" name="Calls" fill="#1d4475" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="completedFollowUps" name="Completed" fill="#16a34a" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="overdueFollowUps" name="Overdue" fill="#dc2626" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Conversion & Call Trend ({range})</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b826" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="totalCalls" name="Total Calls" stroke="#2563eb" strokeWidth={2} />
                    <Line type="monotone" dataKey="buyCalls" name="BUY Outcomes" stroke="#16a34a" strokeWidth={2} />
                    <Line type="monotone" dataKey="holdCalls" name="HOLD Outcomes" stroke="#ea580c" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Detailed Employee Metrics ({range})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-navy-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3 text-right">Assigned</th>
                    <th className="px-4 py-3 text-right">Calls</th>
                    <th className="px-4 py-3 text-right">Completed</th>
                    <th className="px-4 py-3 text-right">Pending</th>
                    <th className="px-4 py-3 text-right">Overdue</th>
                    <th className="px-4 py-3 text-right">BUY</th>
                    <th className="px-4 py-3 text-right">Converted</th>
                    <th className="px-4 py-3 text-right">HOLD</th>
                    <th className="px-4 py-3 text-right">Conv. Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {employees.map((r) => (
                    <tr key={r.employeeId} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{r.fullName}</p>
                        <p className="text-xs text-slate-500">{r.employeeCode} • {r.department}</p>
                      </td>
                      <td className="px-4 py-3 text-right">{r.assignedCustomers}</td>
                      <td className="px-4 py-3 text-right font-semibold">{r.totalCalls}</td>
                      <td className="px-4 py-3 text-right text-emerald-600 font-semibold">{r.completedFollowUps}</td>
                      <td className="px-4 py-3 text-right text-blue-600 font-semibold">{r.pendingFollowUps}</td>
                      <td className="px-4 py-3 text-right">
                        {r.overdueFollowUps > 0 ? (
                          <Badge className="bg-red-50 text-red-700 border-red-200">{r.overdueFollowUps}</Badge>
                        ) : (
                          0
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700 font-semibold">{r.buyCustomers}</td>
                      <td className="px-4 py-3 text-right font-semibold">{r.convertedCustomers}</td>
                      <td className="px-4 py-3 text-right text-amber-600 font-semibold">{r.holdCustomers}</td>
                      <td className="px-4 py-3 text-right font-bold">{r.conversionRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
