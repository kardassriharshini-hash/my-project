import React, { useEffect, useState } from 'react';
import { PhoneCall } from 'lucide-react';
import { CallDirection, CallStatus } from '../../types';
import { api, ApiError } from '../../lib/api';
import { CALL_STATUS_OPTIONS, getNowTimeInputValue, getTodayInputValue, toTelHref } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { Button, inputClassName, labelClassName, Modal } from '../ui/Primitives';

interface CallOutcomeModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  customer: { id: string; fullName: string; primaryMobile: string; customerCode?: string } | null;
  completeReminderId?: string | null;
}

export const CallOutcomeModal: React.FC<CallOutcomeModalProps> = ({
  open,
  onClose,
  onSaved,
  customer,
  completeReminderId,
}) => {
  const toast = useToast();
  const [callDate, setCallDate] = useState(getTodayInputValue());
  const [callTime, setCallTime] = useState(getNowTimeInputValue());
  const [durationMinutes, setDurationMinutes] = useState('');
  const [direction, setDirection] = useState<CallDirection>('OUTBOUND');
  const [callStatus, setCallStatus] = useState<CallStatus>('BUY');
  const [callNotes, setCallNotes] = useState('');
  const [scheduleNext, setScheduleNext] = useState(true);
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [nextFollowUpTime, setNextFollowUpTime] = useState('10:00');
  const [nextFollowUpReason, setNextFollowUpReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCallDate(getTodayInputValue());
    setCallTime(getNowTimeInputValue());
    setDurationMinutes('');
    setDirection('OUTBOUND');
    setCallStatus('CALLBACK_REQUESTED');
    setCallNotes('');
    setScheduleNext(true);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    setNextFollowUpDate(tomorrow.toISOString().slice(0, 10));
    setNextFollowUpTime('10:30');
    setNextFollowUpReason('');
  }, [open, customer?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setSubmitting(true);
    try {
      const durationSeconds =
        durationMinutes.trim() !== '' && !Number.isNaN(Number(durationMinutes))
          ? Math.round(Number(durationMinutes) * 60)
          : null;

      await api.post('/calls', {
        customerId: customer.id,
        callDate,
        callTime,
        callDurationSeconds: durationSeconds,
        callDirection: direction,
        callStatus,
        callNotes: callNotes.trim() || null,
        completeReminderId: completeReminderId || null,
        ...(scheduleNext && nextFollowUpDate
          ? {
              nextFollowUpDate,
              nextFollowUpTime,
              nextFollowUpReason: nextFollowUpReason.trim() || undefined,
            }
          : {}),
      });

      toast.success('Call outcome saved', `Updated ${customer.fullName} as ${callStatus.replace(/_/g, ' ')}.`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error('Failed to log call', err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record Call Outcome"
      subtitle={customer ? `${customer.fullName} • ${customer.primaryMobile}` : ''}
      maxWidth="max-w-xl"
    >
      {customer && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950/40">
            <div>
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">Click-to-Call</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{customer.primaryMobile}</p>
            </div>
            <a
              href={toTelHref(customer.primaryMobile)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <PhoneCall className="h-3.5 w-3.5" /> Dial Now
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClassName}>Call Date</label>
              <input type="date" className={inputClassName} required value={callDate} onChange={(e) => setCallDate(e.target.value)} />
            </div>
            <div>
              <label className={labelClassName}>Call Time</label>
              <input type="time" className={inputClassName} required value={callTime} onChange={(e) => setCallTime(e.target.value)} />
            </div>
            <div>
              <label className={labelClassName}>Direction</label>
              <select className={inputClassName} value={direction} onChange={(e) => setDirection(e.target.value as CallDirection)}>
                <option value="OUTBOUND">Outbound</option>
                <option value="INBOUND">Inbound</option>
              </select>
            </div>
            <div>
              <label className={labelClassName}>Duration (minutes, optional)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                className={inputClassName}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder="Leave blank if untracked"
              />
            </div>
          </div>

          <div>
            <label className={labelClassName}>Call Status *</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CALL_STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setCallStatus(opt.value);
                    if (opt.value === 'NOT_INTERESTED') setScheduleNext(false);
                  }}
                  className={`text-left rounded-lg border px-3 py-2 transition-all ${
                    callStatus === opt.value
                      ? 'border-blue-600 bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-100 dark:border-blue-500 ring-1 ring-blue-500'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-navy-800'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{opt.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelClassName}>Call Notes</label>
            <textarea
              rows={3}
              className={inputClassName}
              value={callNotes}
              onChange={(e) => setCallNotes(e.target.value)}
              placeholder="Summary of what the customer discussed (kept private from Admin reports)"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-navy-950/60 space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleNext}
                onChange={(e) => setScheduleNext(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Schedule next follow-up reminder
            </label>
            {scheduleNext && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClassName}>Next Date</label>
                  <input type="date" className={inputClassName} required={scheduleNext} value={nextFollowUpDate} onChange={(e) => setNextFollowUpDate(e.target.value)} />
                </div>
                <div>
                  <label className={labelClassName}>Next Time</label>
                  <input type="time" className={inputClassName} required={scheduleNext} value={nextFollowUpTime} onChange={(e) => setNextFollowUpTime(e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClassName}>Follow-up Reason</label>
                  <input
                    className={inputClassName}
                    value={nextFollowUpReason}
                    onChange={(e) => setNextFollowUpReason(e.target.value)}
                    placeholder="e.g. Confirm site visit timing"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="navy" loading={submitting}>
              Save Call Record
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
