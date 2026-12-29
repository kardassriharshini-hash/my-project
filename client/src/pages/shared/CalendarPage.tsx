import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, PhoneCall } from 'lucide-react';
import { ReminderRecord } from '../../types';
import { api } from '../../lib/api';
import { formatTime12h, getReminderStatusMeta, getTodayInputValue, toTelHref } from '../../lib/format';
import { Badge, Button, Card, EmptyState, PageLoader } from '../../components/ui/Primitives';

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export const CalendarPage: React.FC = () => {
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(getTodayInputValue());
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const currentMonth = monthKey(cursor);
  const todayStr = getTodayInputValue();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{ reminders: ReminderRecord[] }>(`/calendar?month=${currentMonth}`);
      setReminders(data.reminders);
    } finally {
      setLoading(false);
    }
  }, [currentMonth]);

  useEffect(() => {
    void load();
  }, [load]);

  const byDate = useMemo(() => {
    const map = new Map<string, ReminderRecord[]>();
    for (const r of reminders) {
      const arr = map.get(r.scheduledDate) || [];
      arr.push(r);
      map.set(r.scheduledDate, arr);
    }
    return map;
  }, [reminders]);

  const days = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; day: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push({ dateStr: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        day: d,
      });
    }
    return cells;
  }, [cursor]);

  const selectedItems = byDate.get(selectedDate) || [];
  const monthLabel = cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Follow-up Calendar</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Select any date to view scheduled, completed, and overdue calls.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[140px] text-center text-sm font-bold text-slate-900 dark:text-white">{monthLabel}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const now = new Date();
              setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              setSelectedDate(getTodayInputValue());
            }}
          >
            Today
          </Button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
        {[
          { dot: 'bg-blue-500', label: 'Pending / Upcoming' },
          { dot: 'bg-emerald-500', label: 'Completed' },
          { dot: 'bg-red-500', label: 'Overdue' },
          { dot: 'bg-orange-500', label: 'Rescheduled' },
        ].map((l) => (
          <span key={l.label} className="inline-flex items-center gap-1.5 font-medium">
            <span className={`h-2.5 w-2.5 rounded-full ${l.dot}`} />
            {l.label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="p-4 xl:col-span-2">
          {loading ? (
            <PageLoader label="Loading calendar..." />
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400 mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {days.map((cell, idx) => {
                  if (!cell.dateStr) return <div key={idx} className="h-20 sm:h-24" />;
                  const items = byDate.get(cell.dateStr) || [];
                  const isToday = cell.dateStr === todayStr;
                  const isSelected = cell.dateStr === selectedDate;
                  return (
                    <button
                      key={cell.dateStr}
                      onClick={() => setSelectedDate(cell.dateStr!)}
                      className={`h-20 sm:h-24 rounded-xl border p-2 text-left flex flex-col justify-between transition-all ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 dark:border-blue-500 ring-1 ring-blue-500'
                          : isToday
                          ? 'border-navy-400 bg-navy-50/50 dark:bg-navy-800/40 dark:border-blue-700'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-navy-800/30'
                      }`}
                    >
                      <span
                        className={`text-xs font-bold ${
                          isToday ? 'text-blue-700 dark:text-blue-300' : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {items.length > 0 && (
                        <div className="space-y-1">
                          <div className="flex flex-wrap gap-1">
                            {items.slice(0, 6).map((item) => (
                              <span
                                key={item.id}
                                className={`h-2 w-2 rounded-full ${getReminderStatusMeta(item.status).dot}`}
                              />
                            ))}
                          </div>
                          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {items.length} call{items.length > 1 ? 's' : ''}
                          </p>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </Card>

        <Card className="p-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-3 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{selectedDate}</h2>
              <p className="text-xs text-slate-500">{selectedItems.length} scheduled follow-up(s)</p>
            </div>
            <CalendarDays className="h-5 w-5 text-blue-600" />
          </div>

          {selectedItems.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-6 w-6" />}
              title="No calls scheduled"
              description="Pick another highlighted day or schedule a reminder from a customer profile."
            />
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[520px] pr-1">
              {selectedItems.map((r) => {
                const rm = getReminderStatusMeta(r.status);
                return (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => navigate(`/customers/${r.customer.id}`)}
                        className="font-bold text-sm text-slate-900 dark:text-white hover:text-blue-600 truncate"
                      >
                        {r.customer.fullName}
                      </button>
                      <Badge className={rm.className}>{rm.label}</Badge>
                    </div>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {formatTime12h(r.scheduledTime)}
                      {r.employee?.user.fullName ? ` • ${r.employee.user.fullName}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{r.reason}</p>
                    <div className="pt-1 flex items-center justify-between">
                      <a
                        href={toTelHref(r.customer.primaryMobile)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                      >
                        <PhoneCall className="h-3.5 w-3.5" /> {r.customer.primaryMobile}
                      </a>
                      <button
                        onClick={() => navigate(`/customers/${r.customer.id}`)}
                        className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Profile →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
