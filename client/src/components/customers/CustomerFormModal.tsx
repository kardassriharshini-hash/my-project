import React, { useEffect, useState } from 'react';
import { Customer, CustomerPriority, CustomerStatus, EmployeeSummary } from '../../types';
import { api, ApiError } from '../../lib/api';
import { PROPERTY_TYPES } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, inputClassName, labelClassName, Modal } from '../ui/Primitives';

interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
  customer?: Customer | null;
}

export const CustomerFormModal: React.FC<CustomerFormModalProps> = ({ open, onClose, onSaved, customer }) => {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const isEdit = Boolean(customer);

  const [fullName, setFullName] = useState('');
  const [primaryMobile, setPrimaryMobile] = useState('');
  const [altMobile, setAltMobile] = useState('');
  const [interestedPropertyType, setInterestedPropertyType] = useState('Apartment');
  const [propertyLocation, setPropertyLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [requirements, setRequirements] = useState('');
  const [priority, setPriority] = useState<CustomerPriority>('MEDIUM');
  const [status, setStatus] = useState<CustomerStatus>('NEW');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState('');
  const [autoAssign, setAutoAssign] = useState(false);
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [nextFollowUpTime, setNextFollowUpTime] = useState('10:00');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (customer) {
      setFullName(customer.fullName || '');
      setPrimaryMobile(customer.primaryMobile || '');
      setAltMobile(customer.altMobile || '');
      setInterestedPropertyType(customer.interestedPropertyType || 'Apartment');
      setPropertyLocation(customer.propertyLocation || '');
      setBudget(customer.budgetLabel || (customer.budgetAmount ? String(customer.budgetAmount) : ''));
      setRequirements(customer.requirements || '');
      setPriority(customer.priority || 'MEDIUM');
      setStatus(customer.status || 'NEW');
      setAssignedEmployeeId(customer.assignedEmployeeId || '');
      setAutoAssign(false);
      setNextFollowUpDate(customer.nextFollowUpDate ? customer.nextFollowUpDate.slice(0, 10) : '');
      setNextFollowUpTime(customer.nextFollowUpTime || '10:00');
      setAdditionalNotes(customer.additionalNotes || '');
    } else {
      setFullName('');
      setPrimaryMobile('');
      setAltMobile('');
      setInterestedPropertyType('Apartment');
      setPropertyLocation('');
      setBudget('');
      setRequirements('');
      setPriority('MEDIUM');
      setStatus('NEW');
      setAssignedEmployeeId('');
      setAutoAssign(isAdmin);
      setNextFollowUpDate('');
      setNextFollowUpTime('10:00');
      setAdditionalNotes('');
    }

    if (isAdmin && !isEdit) {
      api
        .get<{ employees: EmployeeSummary[] }>('/assignments/workloads')
        .then((d) => setEmployees(d.employees))
        .catch(() => {});
    }
  }, [open, customer, isAdmin, isEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const payload = {
        fullName,
        primaryMobile,
        altMobile: altMobile || null,
        interestedPropertyType: interestedPropertyType || null,
        propertyLocation: propertyLocation || null,
        budget: budget || null,
        requirements: requirements || null,
        priority,
        status,
        ...(!isAdmin ? { additionalNotes: additionalNotes || null } : {}),
        ...(nextFollowUpDate ? { nextFollowUpDate, nextFollowUpTime } : { nextFollowUpDate: null }),
        ...(!isEdit && isAdmin
          ? autoAssign
            ? { autoAssign: true }
            : { assignedEmployeeId: assignedEmployeeId || null }
          : {}),
      };

      const res = isEdit
        ? await api.patch<{ message: string; customer: Customer }>(`/customers/${customer!.id}`, payload)
        : await api.post<{ message: string; customer: Customer }>('/customers', payload);

      toast.success(isEdit ? 'Customer updated' : 'Customer added', res.message);
      onSaved(res.customer);
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not save customer.';
      setErrorMsg(msg);
      toast.error('Save failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${customer?.customerCode}` : 'Add New Customer'}
      subtitle={isEdit ? 'Update customer profile and preferences' : 'Customer ID is generated automatically with duplicate mobile protection'}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClassName}>Full Name *</label>
            <input className={inputClassName} required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Rajesh Sharma" />
          </div>
          <div>
            <label className={labelClassName}>Primary Mobile Number *</label>
            <input className={inputClassName} required value={primaryMobile} onChange={(e) => setPrimaryMobile(e.target.value)} placeholder="10-digit mobile number" />
          </div>
          <div>
            <label className={labelClassName}>Alternative Mobile</label>
            <input className={inputClassName} value={altMobile} onChange={(e) => setAltMobile(e.target.value)} placeholder="Optional secondary number" />
          </div>
          <div>
            <label className={labelClassName}>Interested Property Type</label>
            <select className={inputClassName} value={interestedPropertyType} onChange={(e) => setInterestedPropertyType(e.target.value)}>
              {PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClassName}>Property Location</label>
            <input className={inputClassName} value={propertyLocation} onChange={(e) => setPropertyLocation(e.target.value)} placeholder="e.g. Jubilee Hills / Whitefield" />
          </div>
          <div>
            <label className={labelClassName}>Customer Budget</label>
            <input className={inputClassName} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 85 Lakh or 1.5 Cr" />
          </div>
          <div>
            <label className={labelClassName}>Customer Priority</label>
            <select className={inputClassName} value={priority} onChange={(e) => setPriority(e.target.value as CustomerPriority)}>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW</option>
            </select>
          </div>
          <div>
            <label className={labelClassName}>Customer Status</label>
            <select className={inputClassName} value={status} onChange={(e) => setStatus(e.target.value as CustomerStatus)}>
              <option value="NEW">NEW</option>
              <option value="BUY">BUY (Interested)</option>
              <option value="HOLD">HOLD (Needs time)</option>
              <option value="CALLBACK_REQUESTED">Callback Requested</option>
              <option value="NO_RESPONSE">No Response</option>
              <option value="NOT_INTERESTED">Not Interested</option>
              <option value="CONVERTED">Converted</option>
            </select>
          </div>
          <div>
            <label className={labelClassName}>Next Follow-up Date</label>
            <input type="date" className={inputClassName} value={nextFollowUpDate} onChange={(e) => setNextFollowUpDate(e.target.value)} />
          </div>
          <div>
            <label className={labelClassName}>Next Follow-up Time</label>
            <input type="time" className={inputClassName} value={nextFollowUpTime} onChange={(e) => setNextFollowUpTime(e.target.value)} />
          </div>
        </div>

        {isAdmin && !isEdit && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-navy-950/60 space-y-2.5">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input type="checkbox" checked={autoAssign} onChange={(e) => setAutoAssign(e.target.checked)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500" />
              Auto-assign to active employee with lowest workload
            </label>
            {!autoAssign && (
              <div>
                <label className={labelClassName}>Assign Employee (Manual)</label>
                <select className={inputClassName} value={assignedEmployeeId} onChange={(e) => setAssignedEmployeeId(e.target.value)}>
                  <option value="">Leave unassigned</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode}) — {emp.totalCustomers ?? 0} customers
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div>
          <label className={labelClassName}>Customer Requirements</label>
          <textarea
            rows={2}
            className={inputClassName}
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            placeholder="e.g. 3 BHK east-facing, gated community, parking"
          />
        </div>

        {!isAdmin && (
          <div>
            <label className={labelClassName}>Additional Notes (Private)</label>
            <textarea
              rows={2}
              className={inputClassName}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="Personal follow-up notes for this customer"
            />
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="navy" loading={submitting}>
            {isEdit ? 'Save Changes' : 'Create Customer'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
