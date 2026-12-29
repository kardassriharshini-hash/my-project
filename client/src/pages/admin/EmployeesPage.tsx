import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Search, ShieldOff, UserCheck, Users } from 'lucide-react';
import { EmployeeSummary } from '../../types';
import { api, ApiError } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  inputClassName,
  labelClassName,
  Modal,
  PageLoader,
} from '../../components/ui/Primitives';

export const EmployeesPage: React.FC = () => {
  const toast = useToast();
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeSummary | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Sales');
  const [designation, setDesignation] = useState('Property Advisor');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const data = await api.get<{ employees: EmployeeSummary[] }>(`/admin/employees${qs}`);
      setEmployees(data.employees);
    } catch (err) {
      toast.error('Failed to load employees', err instanceof ApiError ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setDepartment('Sales');
    setDesignation('Property Advisor');
    setPassword('');
    setModalOpen(true);
  };

  const openEdit = (emp: EmployeeSummary) => {
    setEditing(emp);
    setFullName(emp.fullName);
    setEmail(emp.email);
    setPhone(emp.phone || '');
    setDepartment(emp.department);
    setDesignation(emp.designation || 'Property Advisor');
    setPassword('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) {
        await api.patch(`/admin/employees/${editing.id}`, {
          fullName,
          phone,
          department,
          designation,
          ...(password.trim() ? { newPassword: password } : {}),
        });
        toast.success('Employee updated', `${fullName} saved.`);
      } else {
        await api.post('/admin/employees', {
          fullName,
          email,
          phone,
          department,
          designation,
          password,
        });
        toast.success('Employee created', `${fullName} can now sign in.`);
      }
      setModalOpen(false);
      void load();
    } catch (err) {
      toast.error('Save failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (emp: EmployeeSummary) => {
    try {
      await api.patch(`/admin/employees/${emp.id}`, { isActive: !emp.isActive });
      toast.success(emp.isActive ? 'Employee deactivated' : 'Employee activated', emp.fullName);
      void load();
    } catch (err) {
      toast.error('Action failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Employee Account Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Create accounts, update profiles, reset passwords, or deactivate access.</p>
        </div>
        <Button variant="navy" size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Create Employee
        </Button>
      </div>

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className={`${inputClassName} pl-9`}
            placeholder="Search by name, email, code, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <PageLoader label="Loading employees..." />
        ) : employees.length === 0 ? (
          <EmptyState
            icon={<Users className="h-7 w-7" />}
            title="No employees found"
            description="Create your first employee account to start assigning customers and tracking calls."
            action={
              <Button variant="navy" size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create Employee
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-navy-950 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3 text-right">Customers</th>
                  <th className="px-4 py-3 text-right">Calls</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {employees.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{e.fullName}</p>
                      <p className="text-xs text-slate-500">{e.employeeCode}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="text-slate-700 dark:text-slate-200">{e.email}</p>
                      <p className="text-slate-500">{e.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-slate-800 dark:text-slate-200">{e.department}</p>
                      <p className="text-slate-500">{e.designation}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{e.customerCount ?? 0}</td>
                    <td className="px-4 py-3 text-right font-semibold">{e.callCount ?? 0}</td>
                    <td className="px-4 py-3">
                      {e.isActive ? (
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                          Active
                        </Badge>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                          Inactive
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(e)}>
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </Button>
                        <Button
                          variant={e.isActive ? 'outline' : 'success'}
                          size="sm"
                          onClick={() => void toggleActive(e)}
                        >
                          {e.isActive ? (
                            <>
                              <ShieldOff className="h-3.5 w-3.5" /> Deactivate
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" /> Activate
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.fullName}` : 'Create Employee Account'}
        subtitle={editing ? 'Leave password blank to keep current password' : 'Account is immediately active and ready for login'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className={labelClassName}>Full Name *</label>
              <input required className={inputClassName} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            {!editing && (
              <div>
                <label className={labelClassName}>Email *</label>
                <input type="email" required className={inputClassName} value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            )}
            <div className={editing ? 'sm:col-span-2' : ''}>
              <label className={labelClassName}>Mobile Number *</label>
              <input required className={inputClassName} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className={labelClassName}>Department</label>
              <input className={inputClassName} value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
            <div>
              <label className={labelClassName}>Designation</label>
              <input className={inputClassName} value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClassName}>{editing ? 'Reset Password (optional)' : 'Initial Password (min 8 chars) *'}</label>
              <input
                type="password"
                required={!editing}
                minLength={password ? 8 : undefined}
                className={inputClassName}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editing ? 'Leave blank to keep unchanged' : 'Create password'}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="navy" loading={submitting}>
              {editing ? 'Save Changes' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
