import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BellRing, CalendarClock, CheckCircle2, Clock, PhoneCall } from 'lucide-react';
import { ReminderRecord } from '../../types';
import { api, ApiError } from '../../lib/api';
import { formatTime12h, getReminderStatusMeta, toTelHref } from '../../lib/format';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, EmptyState, PageLoader } from '../../components/ui/Primitives';
import { CallOutcomeModal } from '../../components/customers/CallOutcomeModal';
import { ScheduleReminderModal } from '../../components/customers/ScheduleReminderModal';

type ViewTab = 'today' | 'overdue' | 'pending' | 'upcoming' | 'completed' | 'rescheduled';

export const RemindersPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const { permission, enableBrowserNotifications } = useNotifications();

  const initialView = (searchParams.get('view') as ViewTab) || 'today';
  const [view, setView] = useState<ViewTab>(initialView);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [counts, setCounts] = useState({ today: 0, upcoming: 0, pending: 0, completed: 0, overdue: 0 });
  const [loading, setLoading] = useState(true);

  const [callTarget, setCallTarget] = useState<ReminderRecord | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<ReminderRecord | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{
        reminders: ReminderRecord[];
        counts: typeof counts;
      }>(`/reminders?view=${view}`);
      setReminders(data.reminders);
      setCounts(data.counts);
    } catch (err) {
      toast.error('Failed to load reminders', err instanceof ApiError ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [view, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleComplete = async (id: string) => {
    try {
      await api.post(`/reminders/${id}/complete`);
      toast.success('Reminder marked completed');
      void load();
    } catch (err) {
      toast.error('Failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  const tabs: Array<{ id: ViewTab; label: string; count?: number; danger?: boolean }> = [
    { id: 'today', label: 'Today', count: counts.today },
    { id: 'overdue', label: 'Overdue', count: counts.overdue, danger: counts.overdue > 0 },
    { id: 'pending', label: 'Pending', count: counts.pending },
    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { id: 'completed', label: 'Completed', count: counts.completed },
    { id: 'rescheduled', label: 'History (Rescheduled)' },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Smart Reminder System</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Database-backed follow-up schedules. Overdue reminders are preserved in history and never overwritten.
          </p>
        </div>
        {permission === 'default' && (
          <Button variant="primary" size="sm" onClick={() => void enableBrowserNotifications()}>
            <BellRing className="h-4 w-4" /> Enable Browser Notifications
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setView(tab.id)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all ${
              view === tab.id
                ? 'border-navy-800 bg-navy-800 text-white dark:bg-blue-600 dark:border-blue-600'
                : tab.danger
                ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-navy-900 dark:text-slate-200'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  view === tab.id
                    ? 'bg-white/20 text-white'
                    : tab.danger
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-navy-800 dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <PageLoader label="Loading reminders..." />
        ) : reminders.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-7 w-7" />}
            title={`No ${view} reminders`}
            description="Schedule reminders from customer profiles or after logging a call outcome."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reminders.map((r) => {
              const rm = getReminderStatusMeta(r.status);
              return (
                <div
                  key={r.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-navy-800/40"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => navigate(`/customers/${r.customer.id}`)}
                        className="font-bold text-slate-900 dark:text-white hover:text-blue-600"
                      >
                        {r.customer.fullName}
                      </button>
                      <Badge className={rm.className}>{rm.label}</Badge>
                      <span className="text-xs text-slate-400">{r.customer.customerCode}</span>
                      {r.employee?.user.fullName && (
                        <span className="text-xs text-slate-500">• {r.employee.user.fullName}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <a
                        href={toTelHref(r.customer.primaryMobile)}
                        className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {r.customer.primaryMobile}
                      </a>
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {r.scheduledDate} at {formatTime12h(r.scheduledTime)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200">{r.reason}</p>
                    {r.notes && <p className="text-xs text-slate-500">{r.notes}</p>}
                  </div>

                  {(r.status === 'PENDING' || r.status === 'OVERDUE') && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={toTelHref(r.customer.primaryMobile)}
                        onClick={() => setCallTarget(r)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        <PhoneCall className="h-3.5 w-3.5" /> Call & Log
                      </a>
                      <Button variant="outline" size="sm" onClick={() => void handleComplete(r.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setRescheduleTarget(r)}>
                        Reschedule
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <CallOutcomeModal
        open={Boolean(callTarget)}
        onClose={() => setCallTarget(null)}
        onSaved={() => void load()}
        customer={callTarget?.customer ?? null}
        completeReminderId={callTarget?.id ?? null}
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
