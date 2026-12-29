import React, { useCallback, useEffect, useState } from 'react';
import { Check, UserCheck, X } from 'lucide-react';
import { RegistrationRequest } from '../../types';
import { api, ApiError } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, EmptyState, inputClassName, Modal, PageLoader } from '../../components/ui/Primitives';

export const ApprovalsPage: React.FC = () => {
  const toast = useToast();
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<RegistrationRequest | null>(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{ registrations: RegistrationRequest[] }>(`/admin/registrations?status=${filter}`);
      setRequests(data.registrations);
    } catch (err) {
      toast.error('Failed to load requests', err instanceof ApiError ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [filter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleApprove = async (req: RegistrationRequest) => {
    setBusyId(req.id);
    try {
      const res = await api.post<{ message: string }>(`/admin/registrations/${req.id}/approve`);
      toast.success('Approved', res.message);
      void load();
    } catch (err) {
      toast.error('Approval failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      await api.post(`/admin/registrations/${rejectTarget.id}/reject`, { reason });
      toast.success('Registration rejected', rejectTarget.fullName);
      setRejectTarget(null);
      setReason('');
      void load();
    } catch (err) {
      toast.error('Rejection failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Employee Registration Approvals</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Review self-registered employee requests before granting CRM access.
          </p>
        </div>
        <div className="flex gap-1.5 bg-slate-100 dark:bg-navy-900 p-1 rounded-lg">
          {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                filter === tab
                  ? 'bg-white text-navy-900 shadow-sm dark:bg-blue-600 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <PageLoader label="Loading registration requests..." />
        ) : requests.length === 0 ? (
          <EmptyState
            icon={<UserCheck className="h-7 w-7" />}
            title={`No ${filter.toLowerCase()} registration requests`}
            description="New self-registered employees will appear here for Admin review."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {requests.map((r) => (
              <div key={r.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{r.fullName}</h3>
                    <Badge
                      className={
                        r.status === 'APPROVED'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : r.status === 'REJECTED'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-orange-50 text-orange-700 border-orange-200'
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {r.email} • {r.phone} • {r.department} ({r.designation})
                  </p>
                  <p className="text-[11px] text-slate-400">Requested: {formatDateTime(r.createdAt)}</p>
                  {r.rejectionReason && <p className="text-xs text-red-600 dark:text-red-400">Reason: {r.rejectionReason}</p>}
                </div>

                {r.status === 'PENDING' && (
                  <div className="flex gap-2 shrink-0">
                    <Button
                      variant="success"
                      size="sm"
                      loading={busyId === r.id}
                      onClick={() => void handleApprove(r)}
                    >
                      <Check className="h-4 w-4" /> Approve
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRejectTarget(r);
                        setReason('');
                      }}
                    >
                      <X className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.fullName}?`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">Optionally provide a reason for rejecting this request.</p>
          <input
            className={inputClassName}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Unknown applicant"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={Boolean(busyId)} onClick={() => void handleReject()}>Reject Request</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
