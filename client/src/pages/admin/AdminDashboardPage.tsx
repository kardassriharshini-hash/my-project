import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  PhoneCall,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, EmptyState, PageLoader, StatCard } from '../../components/ui/Primitives';

interface AdminOverviewData {
  metrics: {
    totalEmployees: number;
    activeEmployees: number;
    pendingRegistrations: number;
    totalCustomers: number;
    unassignedCustomers: number;
    totalCalls: number;
    todayCalls: number;
    completedFollowUps: number;
    pendingFollowUps: number;
    overdueFollowUps: number;
    todayFollowUps: number;
    buyCustomers: number;
    convertedCustomers: number;
    holdCustomers: number;
    conversionRate: number;
  };
  customerStatusBreakdown: Array<{ status: string; count: number }>;
  callStatusBreakdown: Array<{ status: string; count: number }>;
}

interface EmployeePerfRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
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
  completedFollowUps: number;
  overdueFollowUps: number;
}

interface AiInsightSummary {
  dashboardInsights: Array<{ title: string; detail: string; tone: 'info' | 'success' | 'warning' | 'danger' }>;
}

const PIE_COLORS = ['#0f2544', '#16a34a', '#2563eb', '#ea580c', '#dc2626', '#64748b', '#0ea5e9'];

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [performance, setPerformance] = useState<EmployeePerfRow[]>([]);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [aiInsights, setAiInsights] = useState<AiInsightSummary['dashboardInsights']>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<AdminOverviewData>('/analytics/admin-overview'),
      api.get<{ employees: EmployeePerfRow[] }>('/analytics/employee-performance?range=all'),
      api.get<{ series: TrendPoint[] }>('/analytics/trends?range=weekly'),
      api.get<AiInsightSummary>('/ai/insights').catch(() => ({ dashboardInsights: [] })),
    ])
      .then(([ov, perf, tr, ai]) => {
        setOverview(ov);
        setPerformance(perf.employees);
        setTrends(tr.series);
        setAiInsights(ai.dashboardInsights || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoader label="Loading Admin dashboard..." />;
  const m = overview?.metrics;
  if (!m) return null;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Welcome back, {user?.fullName}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time business overview & employee performance metrics (individual call notes remain private).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {m.pendingRegistrations > 0 && (
            <Button variant="primary" size="sm" onClick={() => navigate('/admin/approvals')}>
              <UserCheck className="h-4 w-4" />
              {m.pendingRegistrations} Pending Approval{m.pendingRegistrations > 1 ? 's' : ''}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => navigate('/admin/reports')}>
            View Detailed Reports
          </Button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Total Employees"
          value={m.totalEmployees}
          subtitle={`${m.activeEmployees} active`}
          icon={<Users className="h-5 w-5" />}
          accent="navy"
          onClick={() => navigate('/admin/employees')}
        />
        <StatCard
          title="Total Customers"
          value={m.totalCustomers}
          subtitle={`${m.unassignedCustomers} unassigned`}
          icon={<Users className="h-5 w-5" />}
          accent="blue"
          onClick={() => navigate('/customers')}
        />
        <StatCard
          title="Total Calls Logged"
          value={m.totalCalls}
          subtitle={`${m.todayCalls} today`}
          icon={<PhoneCall className="h-5 w-5" />}
          accent="blue"
          onClick={() => navigate('/calls')}
        />
        <StatCard
          title="Conversion Rate"
          value={`${m.conversionRate}%`}
          subtitle={`${m.buyCustomers} BUY • ${m.convertedCustomers} Converted`}
          icon={<TrendingUp className="h-5 w-5" />}
          accent="green"
        />
        <StatCard
          title="Completed Follow-ups"
          value={m.completedFollowUps}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="green"
          onClick={() => navigate('/reminders')}
        />
        <StatCard
          title="Pending Follow-ups"
          value={m.pendingFollowUps}
          subtitle={`${m.todayFollowUps} scheduled today`}
          icon={<Clock className="h-5 w-5" />}
          accent="orange"
          onClick={() => navigate('/reminders')}
        />
        <StatCard
          title="Overdue Follow-ups"
          value={m.overdueFollowUps}
          subtitle="Included in performance reports"
          icon={<AlertTriangle className="h-5 w-5" />}
          accent="red"
          onClick={() => navigate('/reminders')}
        />
        <StatCard
          title="HOLD Customers"
          value={m.holdCustomers}
          subtitle="Needs nurturing"
          icon={<Clock className="h-5 w-5" />}
          accent="slate"
        />
      </div>

      {/* AI Business Insights */}
      {aiInsights.length > 0 && (
        <Card className="p-5 border-l-4 border-l-blue-600">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">AI Dashboard Insights</h2>
            </div>
            <button
              onClick={() => navigate('/ai-insights')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Open AI Center <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {aiInsights.map((ins, i) => {
              const toneClass = {
                info: 'bg-blue-50/70 border-blue-200 dark:bg-blue-950/40 dark:border-blue-800',
                success: 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800',
                warning: 'bg-amber-50/70 border-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
                danger: 'bg-red-50/70 border-red-200 dark:bg-red-950/40 dark:border-red-800',
              }[ins.tone];
              return (
                <div key={i} className={`rounded-xl border p-3.5 ${toneClass}`}>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{ins.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{ins.detail}</p>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">7-Day Activity & Follow-up Trend</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b826" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="totalCalls" name="Calls" fill="#1d4475" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completedFollowUps" name="Completed" fill="#16a34a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="overdueFollowUps" name="Overdue" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Customer Status Distribution</h2>
          {overview.customerStatusBreakdown.length === 0 ? (
            <EmptyState
              icon={<Users className="h-7 w-7" />}
              title="No customers yet"
              description="Add or import customers to view live status breakdown."
            />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overview.customerStatusBreakdown.map((s) => ({
                      name: s.status.replace(/_/g, ' '),
                      value: s.count,
                    }))}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={86}
                    paddingAngle={2}
                  >
                    {overview.customerStatusBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Employee Performance Table */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Employee Performance Summary</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Aggregated call and follow-up counts per employee</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate('/admin/reports')}>
            Export Report
          </Button>
        </div>

        {performance.length === 0 ? (
          <EmptyState
            icon={<Users className="h-7 w-7" />}
            title="No employees added yet"
            description="Create employee accounts or approve self-registration requests to track performance."
            action={
              <Button variant="navy" size="sm" onClick={() => navigate('/admin/employees')}>
                Manage Employees
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-navy-950 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3 text-right">Customers</th>
                  <th className="px-4 py-3 text-right">Calls</th>
                  <th className="px-4 py-3 text-right">Completed</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-4 py-3 text-right">Overdue</th>
                  <th className="px-4 py-3 text-right">BUY</th>
                  <th className="px-4 py-3 text-right">HOLD</th>
                  <th className="px-4 py-3 text-right">Conv. %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {performance.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{row.fullName}</p>
                      <p className="text-xs text-slate-500">{row.employeeCode}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{row.assignedCustomers}</td>
                    <td className="px-4 py-3 text-right font-medium">{row.totalCalls}</td>
                    <td className="px-4 py-3 text-right text-emerald-600 font-semibold">{row.completedFollowUps}</td>
                    <td className="px-4 py-3 text-right text-blue-600 font-semibold">{row.pendingFollowUps}</td>
                    <td className="px-4 py-3 text-right">
                      {row.overdueFollowUps > 0 ? (
                        <Badge className="bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800">
                          {row.overdueFollowUps}
                        </Badge>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400 font-semibold">{row.buyCustomers}</td>
                    <td className="px-4 py-3 text-right text-amber-600 font-semibold">{row.holdCustomers}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-white">{row.conversionRate}%</td>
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
