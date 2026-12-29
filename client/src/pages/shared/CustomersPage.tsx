import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react';
import { Customer, EmployeeSummary, Pagination } from '../../types';
import { api, ApiError, downloadFile } from '../../lib/api';
import {
  formatDate,
  formatTime12h,
  getPriorityMeta,
  getStatusMeta,
  PROPERTY_TYPES,
  toTelHref,
} from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  inputClassName,
  PageLoader,
  PaginationBar,
} from '../../components/ui/Primitives';
import { CustomerFormModal } from '../../components/customers/CustomerFormModal';
import { CallOutcomeModal } from '../../components/customers/CallOutcomeModal';
import { ReassignModal } from '../../components/customers/ReassignModal';

export const CustomersPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAdmin = user?.role === 'ADMIN';

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [priority, setPriority] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [callTarget, setCallTarget] = useState<Customer | null>(null);
  const [reassignIds, setReassignIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('limit', '20');
      if (search.trim()) qs.set('search', search.trim());
      if (status) qs.set('status', status);
      if (priority) qs.set('priority', priority);
      if (propertyType) qs.set('propertyType', propertyType);
      if (isAdmin && employeeId) qs.set('employeeId', employeeId);
      if (followUp) qs.set('followUp', followUp);

      const data = await api.get<{ customers: Customer[]; pagination: Pagination }>(`/customers?${qs.toString()}`);
      setCustomers(data.customers);
      setPagination(data.pagination);
      setSelectedIds([]);
    } catch (err) {
      toast.error('Failed to load customers', err instanceof ApiError ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, priority, propertyType, isAdmin, employeeId, followUp, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchCustomers(), 220);
    return () => window.clearTimeout(timer);
  }, [fetchCustomers]);

  useEffect(() => {
    if (isAdmin) {
      api
        .get<{ employees: EmployeeSummary[] }>('/assignments/workloads')
        .then((d) => setEmployees(d.employees))
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/customers/${deleteTarget.id}`);
      toast.success('Customer deleted', `${deleteTarget.fullName} removed.`);
      setDeleteTarget(null);
      void fetchCustomers();
    } catch (err) {
      toast.error('Delete failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (format: 'xlsx' | 'csv') => {
    try {
      await downloadFile(`/customers/export?format=${format}`, `call-reminder-customers.${format}`);
      toast.success('Export ready', `Downloaded ${format.toUpperCase()} file.`);
    } catch (err) {
      toast.error('Export failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === customers.length) setSelectedIds([]);
    else setSelectedIds(customers.map((c) => c.id));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {isAdmin ? 'All Customers' : 'My Customers'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {pagination.total} customer record{pagination.total !== 1 ? 's' : ''} in database with duplicate mobile protection.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleExport('xlsx')}>
            <Download className="h-4 w-4" /> Export Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate('/import')}>
            <FileSpreadsheet className="h-4 w-4" /> Bulk Import
          </Button>
          <Button
            variant="navy"
            size="sm"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Add Customer
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className={`${inputClassName} pl-9`}
              placeholder="Search name, ID, mobile, location..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className={inputClassName}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="NEW">NEW</option>
            <option value="BUY">BUY</option>
            <option value="HOLD">HOLD</option>
            <option value="CALLBACK_REQUESTED">Callback Requested</option>
            <option value="NO_RESPONSE">No Response</option>
            <option value="NOT_INTERESTED">Not Interested</option>
            <option value="CONVERTED">Converted</option>
          </select>
          <select
            className={inputClassName}
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Priorities</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
          <select
            className={inputClassName}
            value={propertyType}
            onChange={(e) => {
              setPropertyType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Property Types</option>
            {PROPERTY_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          {isAdmin ? (
            <select
              className={inputClassName}
              value={employeeId}
              onChange={(e) => {
                setEmployeeId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Employees</option>
              <option value="unassigned">Unassigned Only</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName}</option>
              ))}
            </select>
          ) : (
            <select
              className={inputClassName}
              value={followUp}
              onChange={(e) => {
                setFollowUp(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any Follow-up</option>
              <option value="today">Due Today</option>
              <option value="overdue">Overdue Date</option>
              <option value="none">No Follow-up Set</option>
            </select>
          )}
        </div>

        {isAdmin && selectedIds.length > 0 && (
          <div className="mt-3 flex items-center justify-between rounded-lg bg-blue-50 px-3.5 py-2 dark:bg-blue-950/40">
            <span className="text-xs font-semibold text-blue-800 dark:text-blue-200">
              {selectedIds.length} customer(s) selected
            </span>
            <Button variant="primary" size="sm" onClick={() => setReassignIds(selectedIds)}>
              <UserCog className="h-3.5 w-3.5" /> Reassign Selected
            </Button>
          </div>
        )}
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <PageLoader label="Loading customers..." />
        ) : customers.length === 0 ? (
          <EmptyState
            icon={<Users className="h-7 w-7" />}
            title="No customers found"
            description="Try clearing filters, adding a new customer, or importing an Excel/CSV sheet."
            action={
              <Button variant="navy" size="sm" onClick={() => setFormOpen(true)}>
                <Plus className="h-4 w-4" /> Add Customer
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-navy-950 dark:text-slate-400">
                  <tr>
                    {isAdmin && (
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === customers.length && customers.length > 0}
                          onChange={toggleSelectAll}
                          className="rounded border-slate-300"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Mobile</th>
                    <th className="px-4 py-3">Property & Budget</th>
                    <th className="px-4 py-3">Status & Priority</th>
                    {isAdmin && <th className="px-4 py-3">Assigned To</th>}
                    <th className="px-4 py-3">Next Follow-up</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {customers.map((c) => {
                    const st = getStatusMeta(c.status);
                    const pr = getPriorityMeta(c.priority);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                        {isAdmin && (
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(c.id)}
                              onChange={() => toggleSelect(c.id)}
                              className="rounded border-slate-300"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <button
                            onClick={() => navigate(`/customers/${c.id}`)}
                            className="text-left group"
                          >
                            <p className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400">
                              {c.fullName}
                            </p>
                            <p className="text-xs text-slate-500">{c.customerCode}</p>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <a
                            href={toTelHref(c.primaryMobile)}
                            onClick={() => setCallTarget(c)}
                            className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <PhoneCall className="h-3.5 w-3.5" />
                            {c.primaryMobile}
                          </a>
                          {c.altMobile && <p className="text-[11px] text-slate-400">Alt: {c.altMobile}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-800 dark:text-slate-200 font-medium">
                            {c.interestedPropertyType || '—'} {c.propertyLocation ? `• ${c.propertyLocation}` : ''}
                          </p>
                          <p className="text-xs text-slate-500">{c.budgetLabel || 'Budget not specified'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Badge className={st.className}>{st.label}</Badge>
                            <Badge className={pr.className}>{pr.label}</Badge>
                          </div>
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-xs">
                            {c.assignedEmployee ? (
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {c.assignedEmployee.user.fullName}
                              </span>
                            ) : (
                              <span className="text-orange-600 font-semibold">Unassigned</span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {c.nextFollowUpDate ? (
                            <>
                              <p className="font-semibold">{formatDate(c.nextFollowUpDate)}</p>
                              <p className="text-slate-400">{formatTime12h(c.nextFollowUpTime)}</p>
                            </>
                          ) : (
                            <span className="text-slate-400">Not scheduled</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => navigate(`/customers/${c.id}`)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-navy-800"
                              title="View profile"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setCallTarget(c)}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                              title="Log call outcome"
                            >
                              <PhoneCall className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                setEditing(c);
                                setFormOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-navy-800"
                              title="Edit customer"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            {isAdmin && (
                              <button
                                onClick={() => setReassignIds([c.id])}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-navy-800"
                                title="Reassign"
                              >
                                <UserCog className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              onClick={() => setDeleteTarget(c)}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60"
                              title="Delete customer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={pagination.limit}
              onPageChange={(p) => setPage(p)}
            />
          </>
        )}
      </Card>

      <CustomerFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => void fetchCustomers()}
        customer={editing}
      />
      <CallOutcomeModal
        open={Boolean(callTarget)}
        onClose={() => setCallTarget(null)}
        onSaved={() => void fetchCustomers()}
        customer={callTarget}
      />
      <ReassignModal
        open={reassignIds.length > 0}
        onClose={() => setReassignIds([])}
        onSaved={() => void fetchCustomers()}
        customerIds={reassignIds}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer Record"
        message={`Are you sure you want to delete ${deleteTarget?.fullName} (${deleteTarget?.customerCode})? This also removes their linked call history and reminders.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
