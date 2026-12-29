import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, PhoneCall, Search } from 'lucide-react';
import { CallRecord, EmployeeSummary, Pagination } from '../../types';
import { api, ApiError } from '../../lib/api';
import { formatDate, formatDuration, formatTime12h, getStatusMeta, toTelHref } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Card, EmptyState, inputClassName, PageLoader, PaginationBar } from '../../components/ui/Primitives';

export const CallsPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';

  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [notesRedacted, setNotesRedacted] = useState(false);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('limit', '20');
      if (search.trim()) qs.set('search', search.trim());
      if (status) qs.set('status', status);
      if (dateFilter) qs.set('date', dateFilter);
      if (isAdmin && employeeId) qs.set('employeeId', employeeId);

      const data = await api.get<{ calls: CallRecord[]; notesRedactedForAdmin: boolean; pagination: Pagination }>(
        `/calls?${qs.toString()}`
      );
      setCalls(data.calls);
      setNotesRedacted(data.notesRedactedForAdmin);
      setPagination(data.pagination);
    } catch (err) {
      toast.error('Failed to load call logs', err instanceof ApiError ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [page, search, status, dateFilter, isAdmin, employeeId, toast]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (isAdmin) {
      api
        .get<{ employees: EmployeeSummary[] }>('/assignments/workloads')
        .then((d) => setEmployees(d.employees))
        .catch(() => {});
    }
  }, [isAdmin]);

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          {isAdmin ? 'Call Activity Overview' : 'Call History & Outcomes'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {notesRedacted
            ? 'Showing call statuses, timing, and durations. Individual employee call notes remain private.'
            : 'All manual and telephony-synced customer call logs. Click any number to dial directly.'}
        </p>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className={`${inputClassName} pl-9`}
              placeholder="Search customer or mobile..."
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
            <option value="">All Call Outcomes</option>
            <option value="BUY">BUY</option>
            <option value="HOLD">HOLD</option>
            <option value="CALLBACK_REQUESTED">CALLBACK REQUESTED</option>
            <option value="NO_RESPONSE">NO RESPONSE</option>
            <option value="NOT_INTERESTED">NOT INTERESTED</option>
          </select>
          <input
            type="date"
            className={inputClassName}
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
          />
          {isAdmin && (
            <select
              className={inputClassName}
              value={employeeId}
              onChange={(e) => {
                setEmployeeId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName}</option>
              ))}
            </select>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <PageLoader label="Loading call logs..." />
        ) : calls.length === 0 ? (
          <EmptyState
            icon={<PhoneCall className="h-7 w-7" />}
            title="No call records found"
            description="Open a customer profile or Today's Follow-ups to dial and record real call outcomes."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-navy-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Direction & Duration</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {calls.map((c) => {
                    const st = getStatusMeta(c.callStatus);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/40">
                        <td className="px-4 py-3">
                          {c.customer ? (
                            <>
                              <button
                                onClick={() => navigate(`/customers/${c.customer!.id}`)}
                                className="font-semibold text-slate-900 dark:text-white hover:text-blue-600"
                              >
                                {c.customer.fullName}
                              </button>
                              <a
                                href={toTelHref(c.customer.primaryMobile)}
                                className="block text-xs text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {c.customer.primaryMobile}
                              </a>
                            </>
                          ) : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-200">
                          {c.employee?.user.fullName || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">{formatDate(c.callDate)}</p>
                          <p className="text-slate-500">{formatTime12h(c.callTime)}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          <p>{c.callDirection}</p>
                          <p className="text-slate-400">{formatDuration(c.callDurationSeconds)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={st.className}>{st.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                          {notesRedacted ? (
                            <span className="inline-flex items-center gap-1 italic text-slate-400">
                              <Lock className="h-3 w-3" /> Private
                            </span>
                          ) : (
                            c.callNotes || '—'
                          )}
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
    </div>
  );
};
