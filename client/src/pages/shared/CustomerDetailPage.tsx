import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Lock,
  MapPin,
  PhoneCall,
  RefreshCw,
  Sparkles,
  UserCog,
} from 'lucide-react';
import { Customer, CustomerAiAnalysis, ReminderRecord } from '../../types';
import { api, ApiError } from '../../lib/api';
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatTime12h,
  getPriorityMeta,
  getReminderStatusMeta,
  getStatusMeta,
  toTelHref,
} from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, EmptyState, PageLoader } from '../../components/ui/Primitives';
import { CustomerFormModal } from '../../components/customers/CustomerFormModal';
import { CallOutcomeModal } from '../../components/customers/CallOutcomeModal';
import { ScheduleReminderModal } from '../../components/customers/ScheduleReminderModal';
import { ReassignModal } from '../../components/customers/ReassignModal';

export const CustomerDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [notesRedacted, setNotesRedacted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'calls' | 'reminders' | 'assignments'>('calls');

  const [analysis, setAnalysis] = useState<CustomerAiAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [applyingPriority, setApplyingPriority] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<ReminderRecord | null>(null);
  const [reassignOpen, setReassignOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await api.get<{ customer: Customer; notesRedactedForAdmin: boolean }>(`/customers/${id}`);
      setCustomer(data.customer);
      setNotesRedacted(data.notesRedactedForAdmin);
    } catch (err) {
      toast.error('Customer unavailable', err instanceof ApiError ? err.message : undefined);
      navigate('/customers');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAnalyze = async () => {
    if (!customer) return;
    setAnalyzing(true);
    try {
      const res = await api.post<{ analysis: CustomerAiAnalysis }>(`/ai/customers/${customer.id}/analyze`);
      setAnalysis(res.analysis);
      toast.success('AI analysis updated', `Engine: ${res.analysis.engine}`);
    } catch (err) {
      toast.error('Analysis failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplyPriority = async () => {
    if (!customer) return;
    setApplyingPriority(true);
    try {
      const res = await api.post<{ message: string; analysis: CustomerAiAnalysis }>(
        `/ai/customers/${customer.id}/apply-priority`
      );
      setAnalysis(res.analysis);
      toast.success('Priority updated', res.message);
      void load();
    } catch (err) {
      toast.error('Failed to apply priority', err instanceof ApiError ? err.message : undefined);
    } finally {
      setApplyingPriority(false);
    }
  };

  const handleCompleteReminder = async (remId: string) => {
    try {
      await api.post(`/reminders/${remId}/complete`);
      toast.success('Reminder completed');
      void load();
    } catch (err) {
      toast.error('Failed', err instanceof ApiError ? err.message : undefined);
    }
  };

  if (loading) return <PageLoader label="Loading customer profile..." />;
  if (!customer) return null;

  const st = getStatusMeta(customer.status);
  const pr = getPriorityMeta(customer.priority);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1.5">
          <button
            onClick={() => navigate('/customers')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{customer.fullName}</h1>
            <Badge className="bg-slate-100 text-slate-700 border-slate-200 dark:bg-navy-800 dark:text-slate-200 dark:border-slate-700">
              {customer.customerCode}
            </Badge>
            <Badge className={st.className}>{st.label}</Badge>
            <Badge className={pr.className}>{pr.label} PRIORITY</Badge>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
            <a href={toTelHref(customer.primaryMobile)} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
              {customer.primaryMobile}
            </a>
            {customer.altMobile && <span>Alt: {customer.altMobile}</span>}
            {customer.propertyLocation && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {customer.propertyLocation}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={toTelHref(customer.primaryMobile)}
            onClick={() => setCallOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 shadow-sm"
          >
            <PhoneCall className="h-4 w-4" /> Call Customer
          </a>
          <Button variant="primary" size="sm" onClick={() => setCallOpen(true)}>
            Log Call
          </Button>
          <Button variant="outline" size="sm" onClick={() => setReminderOpen(true)}>
            <BellRing className="h-4 w-4" /> Schedule Reminder
          </Button>
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={() => setReassignOpen(true)}>
              <UserCog className="h-4 w-4" /> Reassign
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
            <Edit3 className="h-4 w-4" /> Edit
          </Button>
        </div>
      </div>

      {/* Info + AI Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="p-5 xl:col-span-2 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Customer Profile & Requirements</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Property Type</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-white">{customer.interestedPropertyType || '—'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Location</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-white">{customer.propertyLocation || '—'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Budget</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-white">{customer.budgetLabel || '—'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Assigned Employee</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-white">
                {customer.assignedEmployee?.user.fullName || 'Unassigned'}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Last Contact</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-white">{formatDateTime(customer.lastContactDate)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Next Follow-up</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-white">
                {customer.nextFollowUpDate
                  ? `${formatDate(customer.nextFollowUpDate)} • ${formatTime12h(customer.nextFollowUpTime)}`
                  : 'Not scheduled'}
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">Requirements</p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                {customer.requirements || 'No specific requirements recorded.'}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1">
                Additional Notes {notesRedacted && <Lock className="h-3 w-3 text-slate-400" />}
              </p>
              {notesRedacted ? (
                <p className="mt-1 text-xs italic text-slate-500">
                  Private employee notes are hidden in Admin view to focus on business performance metrics.
                </p>
              ) : (
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                  {customer.additionalNotes || 'No notes added.'}
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* AI Analysis Card */}
        <Card className="p-5 border-t-4 border-t-blue-600 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">AI Interest Analysis</h2>
              </div>
              {analysis && (
                <Badge className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                  {analysis.engine}
                </Badge>
              )}
            </div>

            {analysis ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
                  <div>
                    <p className="text-slate-500">Interest Level</p>
                    <p className="text-base font-bold text-slate-900 dark:text-white">{analysis.interestLevel}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500">Lead Score</p>
                    <p className="text-2xl font-extrabold text-blue-600 dark:text-blue-400">{analysis.score}/100</p>
                  </div>
                </div>

                <div>
                  <p className="font-bold text-slate-800 dark:text-slate-100">Suggested Next Action</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">{analysis.suggestedAction}</p>
                  <p className="mt-1 text-blue-600 dark:text-blue-400 font-semibold">
                    Recommended window: {analysis.suggestedFollowUpWindow}
                  </p>
                </div>

                <div>
                  <p className="font-bold text-slate-800 dark:text-slate-100 mb-1">Evidence (from actual records)</p>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {analysis.evidence.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>

                {analysis.riskFlags.length > 0 && (
                  <div className="rounded-lg border border-orange-200 bg-orange-50 p-2.5 dark:border-orange-800 dark:bg-orange-950/40">
                    <p className="font-bold text-orange-800 dark:text-orange-300 flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5" /> Attention Flags
                    </p>
                    <ul className="mt-1 space-y-0.5 text-orange-700 dark:text-orange-200 list-disc pl-4">
                      {analysis.riskFlags.map((rf, i) => (
                        <li key={i}>{rf}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-600 dark:bg-navy-950 dark:text-slate-300 space-y-2">
                {customer.aiScore !== null && customer.aiScore !== undefined ? (
                  <>
                    <p>
                      Last score: <strong className="text-blue-600 dark:text-blue-400">{customer.aiScore}/100</strong> ({customer.aiInterestLevel})
                    </p>
                    <p>{customer.aiSummary}</p>
                  </>
                ) : (
                  <p>Run AI analysis to compute an explainable priority score, interest level, and next-action suggestion strictly from real CRM data.</p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="navy" size="sm" className="flex-1" loading={analyzing} onClick={handleAnalyze}>
              <RefreshCw className="h-3.5 w-3.5" /> Analyze Customer
            </Button>
            {analysis && analysis.recommendedPriority !== customer.priority && (
              <Button variant="outline" size="sm" loading={applyingPriority} onClick={handleApplyPriority}>
                Set {analysis.recommendedPriority}
              </Button>
            )}
          </div>
        </Card>
      </div>

      {/* History Tabs */}
      <Card className="overflow-hidden">
        <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {[
            { id: 'calls', label: `Call History (${customer.calls?.length || 0})` },
            { id: 'reminders', label: `Reminders History (${customer.reminders?.length || 0})` },
            { id: 'assignments', label: `Assignment History (${customer.assignments?.length || 0})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-5 py-3.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-4">
          {activeTab === 'calls' &&
            ((customer.calls?.length || 0) === 0 ? (
              <EmptyState
                icon={<PhoneCall className="h-6 w-6" />}
                title="No calls recorded yet"
                description="Click 'Log Call' after speaking with this customer to maintain complete call history."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {customer.calls!.map((call) => {
                  const cs = getStatusMeta(call.callStatus);
                  return (
                    <div key={call.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className={cs.className}>{cs.label}</Badge>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {formatDate(call.callDate)} at {formatTime12h(call.callTime)}
                          </span>
                          <span className="text-xs text-slate-500">
                            {call.callDirection} • Duration: {formatDuration(call.callDurationSeconds)}
                          </span>
                        </div>
                        {notesRedacted ? (
                          <p className="text-xs italic text-slate-400">Call notes are hidden in Admin view.</p>
                        ) : (
                          call.callNotes && <p className="text-sm text-slate-600 dark:text-slate-300">{call.callNotes}</p>
                        )}
                      </div>
                      <span className="text-xs text-slate-500 shrink-0">
                        By {call.employee?.user.fullName || '—'} ({call.source === 'MANUAL' ? 'Manual' : 'Telephony'})
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}

          {activeTab === 'reminders' &&
            ((customer.reminders?.length || 0) === 0 ? (
              <EmptyState
                icon={<CalendarClock className="h-6 w-6" />}
                title="No reminders scheduled"
                description="Schedule a follow-up reminder so you never forget this customer."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {customer.reminders!.map((r) => {
                  const rm = getReminderStatusMeta(r.status);
                  return (
                    <div key={r.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className={rm.className}>{rm.label}</Badge>
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {r.scheduledDate} at {formatTime12h(r.scheduledTime)}
                          </span>
                          {r.rescheduledFromId && (
                            <span className="text-[11px] text-orange-600 dark:text-orange-400 font-medium">
                              (Rescheduled follow-up)
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200">{r.reason}</p>
                        {!notesRedacted && r.notes && <p className="text-xs text-slate-500">{r.notes}</p>}
                      </div>
                      {(r.status === 'PENDING' || r.status === 'OVERDUE') && (
                        <div className="flex gap-2 shrink-0">
                          <Button variant="success" size="sm" onClick={() => void handleCompleteReminder(r.id)}>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setRescheduleTarget(r)}>
                            Reschedule
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

          {activeTab === 'assignments' &&
            ((customer.assignments?.length || 0) === 0 ? (
              <EmptyState
                icon={<UserCog className="h-6 w-6" />}
                title="No assignment history"
                description="Manual and automatic customer assignments will appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {customer.assignments!.map((a) => (
                  <div key={a.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {a.fromEmployee?.user.fullName ? `${a.fromEmployee.user.fullName} → ` : 'Assigned to '}
                        <strong>{a.toEmployee.user.fullName}</strong>
                      </p>
                      <p className="text-xs text-slate-500">
                        {a.method} assignment {a.reason ? `• ${a.reason}` : ''} {a.assignedBy ? `• by ${a.assignedBy.fullName}` : ''}
                      </p>
                    </div>
                    <span className="text-xs text-slate-400">{formatDateTime(a.assignedAt)}</span>
                  </div>
                ))}
              </div>
            ))}
        </div>
      </Card>

      <CustomerFormModal open={editOpen} onClose={() => setEditOpen(false)} onSaved={() => void load()} customer={customer} />
      <CallOutcomeModal open={callOpen} onClose={() => setCallOpen(false)} onSaved={() => void load()} customer={customer} />
      <ScheduleReminderModal
        open={reminderOpen || Boolean(rescheduleTarget)}
        onClose={() => {
          setReminderOpen(false);
          setRescheduleTarget(null);
        }}
        onSaved={() => void load()}
        customer={customer}
        rescheduleReminderId={rescheduleTarget?.id ?? null}
        initialReason={rescheduleTarget?.reason}
      />
      <ReassignModal
        open={reassignOpen}
        onClose={() => setReassignOpen(false)}
        onSaved={() => void load()}
        customerIds={[customer.id]}
        label={`Reassign ${customer.fullName}`}
      />
    </div>
  );
};
