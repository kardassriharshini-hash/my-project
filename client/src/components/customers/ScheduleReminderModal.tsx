import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../../lib/api';
import { getTodayInputValue } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { Button, inputClassName, labelClassName, Modal } from '../ui/Primitives';

interface ScheduleReminderModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  customer: { id: string; fullName: string; primaryMobile?: string } | null;
  rescheduleReminderId?: string | null;
  initialReason?: string;
}

export const ScheduleReminderModal: React.FC<ScheduleReminderModalProps> = ({
  open,
  onClose,
  onSaved,
  customer,
  rescheduleReminderId,
  initialReason = '',
}) => {
  const toast = useToast();
  const [date, setDate] = useState(getTodayInputValue());
  const [time, setTime] = useState('11:00');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    setDate(tomorrow.toISOString().slice(0, 10));
    setTime('11:00');
    setReason(initialReason || '');
    setNotes('');
  }, [open, initialReason]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer && !rescheduleReminderId) return;
    setSubmitting(true);
    try {
      if (rescheduleReminderId) {
        await api.post(`/reminders/${rescheduleReminderId}/reschedule`, {
          newDate: date,
          newTime: time,
          reason: reason.trim() || undefined,
          notes: notes.trim() || undefined,
        });
        toast.success('Reminder rescheduled', 'Previous reminder history has been preserved.');
      } else {
        await api.post('/reminders', {
          customerId: customer!.id,
          scheduledDate: date,
          scheduledTime: time,
          reason: reason.trim(),
          notes: notes.trim() || null,
        });
        toast.success('Reminder scheduled', `Follow-up set for ${date} at ${time}.`);
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error('Action failed', err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={rescheduleReminderId ? 'Reschedule Follow-up Reminder' : 'Schedule Follow-up Reminder'}
      subtitle={customer ? `${customer.fullName}${customer.primaryMobile ? ` • ${customer.primaryMobile}` : ''}` : ''}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClassName}>Date *</label>
            <input type="date" required className={inputClassName} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className={labelClassName}>Time *</label>
            <input type="time" required className={inputClassName} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={labelClassName}>Follow-up Reason *</label>
          <input
            required={!rescheduleReminderId}
            className={inputClassName}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Site visit confirmation, share brochure"
          />
        </div>
        <div>
          <label className={labelClassName}>Additional Notes</label>
          <textarea
            rows={2}
            className={inputClassName}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional context"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="navy" loading={submitting}>
            {rescheduleReminderId ? 'Reschedule' : 'Schedule Reminder'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
