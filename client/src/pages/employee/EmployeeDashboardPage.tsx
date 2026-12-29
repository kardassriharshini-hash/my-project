import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  PhoneCall,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Customer, ReminderRecord } from '../../types';
import { api } from '../../lib/api';
import { formatTime12h, getReminderStatusMeta, getStatusMeta, toTelHref } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, EmptyState, PageLoader, StatCard } from '../../components/ui/Primitives';
import { CustomerFormModal } from '../../components/customers/CustomerFormModal';
import { CallOutcomeModal } from '../../components/customers/CallOutcomeModal';
import { ScheduleReminderModal } from '../../components/customers/ScheduleReminderModal';

interface EmployeeDashData {
  metrics: {
    totalCustomers: number;
    todayCalls: number;
    todayFollowUps: number;
    pendingReminders: number;
    overdueReminders: number;
    completedCalls: number;
    interestedCustomers: number;
  };
  todayFollowUps: ReminderRecord[];
  overdueFollowUps: ReminderRecord[];
}

export const EmployeeDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<EmployeeDashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [callTarget, setCallTarget] = useState<{ customer: ReminderRecord['customer']; reminderId: string } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<ReminderRecord | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<EmployeeDashData>('/analytics/employee-dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <PageLoader label="Loading your dashboard..." />;
  if (!data) return null;
  const m = data.metrics;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Hello, {user?.fullName}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Stay on top of today's follow-up calls and pending customer reminders.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/import')}>
            <FileSpreadsheet className="h-4 w-4" /> Import Excel
          </Button>
          <Button variant="navy" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Customer
          </Button>
        </div>
      </div>

      {/* Overdue Alert Banner */}
      {m.overdueReminders > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 dark:border-red-800 dark:bg-red-950/50">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-900 dark:text-red-200">
                You have {m.overdueReminders} overdue follow-up reminder{m.overdueReminders > 1 ? 's' : ''}
              </p>
              <p className="text-xs text-red-700 dark:text-red-300">
                Call or reschedule them now. Missed reminders stay recorded in history.
              </p>
            </div>
          </div>
          <Button variant="danger" size="sm" onClick={() => navigate('/reminders?view=overdue')}>
            View Overdue
          </Button>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="My Total Customers"
          value={m.totalCustomers}
          icon={<Users className="h-5 w-5" />}
          accent="navy"
          onClick={() => navigate('/customers')}
        />
        <StatCard
          title="Today's Follow-ups"
          value={m.todayFollowUps}
          subtitle="Scheduled for today"
          icon={<CalendarClock className="h-5 w-5" />}
          accent="blue"
          onClick={() => navigate('/reminders?view=today')}
        />
        <StatCard
          title="Overdue Reminders"
          value={m.overdueReminders}
          subtitle="Action required"
          icon={<AlertTriangle className="h-5 w-5" />}
          accent="red"
          onClick={() => navigate('/reminders?view=overdue')}
        />
        <StatCard
          title="Interested Customers"
          value={m.interestedCustomers}
          subtitle="BUY & Converted leads"
          icon={<TrendingUp className="h-5 w-5" />}
          accent="green"
          onClick={() => navigate('/customers?status=BUY')}
        />
        <StatCard
          title="Today's Calls"
          value={m.todayCalls}
          icon={<PhoneCall className="h-5 w-5" />}
          accent="blue"
          onClick={() => navigate('/calls')}
        />
        <StatCard
          title="Pending Reminders"
          value={m.pendingReminders}
          icon={<Clock className="h-5 w-5" />}
          accent="orange"
          onClick={() => navigate('/reminders?view=pending')}
        />
        <StatCard
          title="Completed Calls"
          value={m.completedCalls}
          subtitle="All-time logged calls"
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="green"
          onClick={() => navigate('/calls')}
        />
        <StatCard
          title="AI Suggestions"
          value="Open"
          subtitle="View priority insights"
          icon={<Sparkles className="h-5 w-5" />}
          accent="navy"
          onClick={() => navigate('/ai-insights')}
        />
      </div>

      {/* Today's Follow-ups Section */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Today's Follow-ups</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Quickly dial customers, record outcomes, add notes, or reschedule.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate('/reminders')}>
            All Reminders
          </Button>
        </div>

        {data.todayFollowUps.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-7 w-7" />}
            title="No follow-ups scheduled for today"
            description="Schedule reminders from customer profiles or after completing a call so you never miss a customer."
            action={
              <Button variant="outline" size="sm" onClick={() => navigate('/customers')}>
                Go to My Customers
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.todayFollowUps.map((r) => {
              const remMeta = getReminderStatusMeta(r.status);
              const custMeta = getStatusMeta(r.customer.status);
              return (
                <div
                  key={r.id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-navy-800/40"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{r.customer.fullName}</span>
                      <Badge className={remMeta.className}>{remMeta.label}</Badge>
                      <Badge className={custMeta.className}>{custMeta.label}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <a
                        href={toTelHref(r.customer.primaryMobile)}
                        className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {r.customer.primaryMobile}
                      </a>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {formatTime12h(r.scheduledTime)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 truncate max-w-md">{r.reason}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/customers/${r.customer.id}`)}>
                      <Eye className="h-3.5 w-3.5" /> View
                    </Button>
                    <a
                      href={toTelHref(r.customer.primaryMobile)}
                      onClick={() => setCallTarget({ customer: r.customer, reminderId: r.id })}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <PhoneCall className="h-3.5 w-3.5" /> Call
                    </a>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCallTarget({ customer: r.customer, reminderId: r.id })}
                    >
                      Update Status & Notes
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setRescheduleTarget(r)}>
                      Reschedule
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <CustomerFormModal open={addOpen} onClose={() => setAddOpen(false)} onSaved={() => void load()} />
      <CallOutcomeModal
        open={Boolean(callTarget)}
        onClose={() => setCallTarget(null)}
        onSaved={() => void load()}
        customer={callTarget?.customer ?? null}
        completeReminderId={callTarget?.reminderId ?? null}
      />
      <ScheduleReminderModal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        onSaved={() => void load()}
        customer={rescheduleTarget?.customer ?? null}
        rescheduleReminderId={rescheduleTarget?.id ?? null}
        initialReason={rescheduleTarget?.reason}
      />
    </div>
  );
};
