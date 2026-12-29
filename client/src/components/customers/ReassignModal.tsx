import React, { useEffect, useState } from 'react';
import { EmployeeSummary } from '../../types';
import { api, ApiError } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { Button, inputClassName, labelClassName, Modal } from '../ui/Primitives';

interface ReassignModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  customerIds: string[];
  label?: string;
}

export const ReassignModal: React.FC<ReassignModalProps> = ({ open, onClose, onSaved, customerIds, label }) => {
  const toast = useToast();
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [toEmployeeId, setToEmployeeId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason('');
    api
      .get<{ employees: EmployeeSummary[] }>('/assignments/workloads')
      .then((d) => {
        setEmployees(d.employees);
        if (d.employees[0]) setToEmployeeId(d.employees[0].id);
      })
      .catch(() => {});
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toEmployeeId || customerIds.length === 0) return;
    setSubmitting(true);
    try {
      await api.post('/assignments/manual', {
        customerIds,
        toEmployeeId,
        reason: reason.trim() || 'Reassigned by Admin',
      });
      toast.success('Customer(s) reassigned', `${customerIds.length} record(s) updated with assignment history.`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error('Reassignment failed', err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign / Reassign Customers"
      subtitle={label || `${customerIds.length} selected customer(s)`}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelClassName}>Select Active Employee *</label>
          <select className={inputClassName} required value={toEmployeeId} onChange={(e) => setToEmployeeId(e.target.value)}>
            <option value="" disabled>Choose an employee</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName} ({e.employeeCode}) — {e.totalCustomers ?? 0} assigned
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClassName}>Reason (optional)</label>
          <input className={inputClassName} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Workload balancing" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="navy" loading={submitting} disabled={!toEmployeeId}>
            Confirm Assignment
          </Button>
        </div>
      </form>
    </Modal>
  );
};
