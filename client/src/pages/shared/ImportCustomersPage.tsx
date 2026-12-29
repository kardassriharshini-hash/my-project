import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { EmployeeSummary } from '../../types';
import { api, ApiError, downloadFile } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, inputClassName, labelClassName } from '../../components/ui/Primitives';

interface PreviewResponse {
  fileName: string;
  totalRows: number;
  headers: string[];
  suggestedMapping: Record<string, string>;
  sampleRows: Array<Record<string, unknown>>;
}

interface ValidationResponse {
  totalRows: number;
  validCount: number;
  duplicateInFileCount: number;
  duplicateInDbCount: number;
  invalidCount: number;
  issues: Array<{ rowNumber: number; name: string; mobile: string; reason: string }>;
  previewValid: Array<Record<string, string>>;
}

interface ConfirmResponse {
  message: string;
  summary: {
    totalRows: number;
    successCount: number;
    duplicateCount: number;
    invalidCount: number;
    failedCount: number;
  };
}

const CRM_FIELDS = [
  { key: 'fullName', label: 'Full Name *', required: true },
  { key: 'primaryMobile', label: 'Primary Mobile *', required: true },
  { key: 'altMobile', label: 'Alternative Mobile', required: false },
  { key: 'interestedPropertyType', label: 'Property Type', required: false },
  { key: 'propertyLocation', label: 'Location', required: false },
  { key: 'budget', label: 'Budget', required: false },
  { key: 'requirements', label: 'Requirements', required: false },
  { key: 'priority', label: 'Priority', required: false },
  { key: 'status', label: 'Status', required: false },
  { key: 'additionalNotes', label: 'Notes', required: false },
];

export const ImportCustomersPage: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [validation, setValidation] = useState<ValidationResponse | null>(null);
  const [summary, setSummary] = useState<ConfirmResponse['summary'] | null>(null);

  const [assignmentMode, setAssignmentMode] = useState<'auto' | 'employee' | 'unassigned'>(
    isAdmin ? 'auto' : 'unassigned'
  );
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      api
        .get<{ employees: EmployeeSummary[] }>('/assignments/workloads')
        .then((d) => {
          setEmployees(d.employees);
          if (d.employees[0]) setSelectedEmpId(d.employees[0].id);
        })
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleFileChange = async (selected: File | null) => {
    if (!selected) return;
    setFile(selected);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', selected);
      const res = await api.post<PreviewResponse>('/import/preview', fd);
      setPreview(res);
      setMapping(res.suggestedMapping || {});
      setStep(2);
      toast.info('File analyzed', `Detected ${res.totalRows} row(s) and ${res.headers.length} columns.`);
    } catch (err) {
      toast.error('Upload failed', err instanceof ApiError ? err.message : 'Invalid file.');
    } finally {
      setBusy(false);
    }
  };

  const handleValidate = async () => {
    if (!file) return;
    if (!mapping.fullName || !mapping.primaryMobile) {
      toast.warning('Missing mapping', 'Map both Full Name and Primary Mobile columns before continuing.');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mapping', JSON.stringify(mapping));
      const res = await api.post<ValidationResponse>('/import/validate', fd);
      setValidation(res);
      setStep(3);
    } catch (err) {
      toast.error('Validation failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mapping', JSON.stringify(mapping));
      fd.append('assignmentMode', isAdmin ? assignmentMode : 'self');
      if (isAdmin && assignmentMode === 'employee' && selectedEmpId) {
        fd.append('assignedEmployeeId', selectedEmpId);
      }
      const res = await api.post<ConfirmResponse>('/import/confirm', fd);
      setSummary(res.summary);
      setStep(4);
      toast.success('Import completed', res.message);
    } catch (err) {
      toast.error('Import failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setStep(1);
    setFile(null);
    setPreview(null);
    setMapping({});
    setValidation(null);
    setSummary(null);
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Bulk Excel & CSV Import</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Efficiently import thousands of customer records with column mapping, duplicate checks, and mobile validation.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void downloadFile('/import/template', 'call-reminder-import-template.xlsx')}
        >
          <Download className="h-4 w-4" /> Sample Template
        </Button>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { n: 1, label: 'Upload File' },
          { n: 2, label: 'Map Columns' },
          { n: 3, label: 'Validate & Preview' },
          { n: 4, label: 'Summary' },
        ].map((s) => (
          <div
            key={s.n}
            className={`rounded-lg border px-3 py-2 text-center text-xs font-semibold ${
              step === s.n
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-500'
                : step > s.n
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : 'border-slate-200 bg-white text-slate-400 dark:bg-navy-900 dark:border-slate-800'
            }`}
          >
            {s.n}. {s.label}
          </div>
        ))}
      </div>

      {step === 1 && (
        <Card className="p-10 text-center">
          <label className="cursor-pointer flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-500 dark:border-slate-700 rounded-2xl p-12 transition-colors">
            <div className="rounded-2xl bg-blue-50 p-4 text-blue-600 dark:bg-blue-950 dark:text-blue-400 mb-4">
              <FileSpreadsheet className="h-10 w-10" />
            </div>
            <p className="text-base font-bold text-slate-900 dark:text-white">
              Click to upload Excel (.xlsx, .xls) or CSV (.csv)
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Max file size: 15 MB. Duplicates are automatically detected.</p>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              disabled={busy}
              onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
            />
            {busy && <p className="mt-4 text-sm font-medium text-blue-600">Reading spreadsheet...</p>}
          </label>
        </Card>
      )}

      {step === 2 && preview && (
        <Card className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Map Spreadsheet Columns</h2>
              <p className="text-xs text-slate-500">
                File: <strong>{preview.fileName}</strong> • {preview.totalRows.toLocaleString()} row(s) detected
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={reset}>Choose another file</Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CRM_FIELDS.map((field) => (
              <div key={field.key}>
                <label className={labelClassName}>{field.label}</label>
                <select
                  className={inputClassName}
                  value={mapping[field.key] || ''}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))}
                >
                  <option value="">-- Do not import --</option>
                  {preview.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {isAdmin && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-navy-950/60 space-y-3">
              <p className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">Assignment Mode for Imported Leads</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'auto', label: 'Auto-distribute equally' },
                  { id: 'employee', label: 'Assign to one employee' },
                  { id: 'unassigned', label: 'Leave unassigned' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAssignmentMode(opt.id as typeof assignmentMode)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                      assignmentMode === opt.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 bg-white dark:bg-navy-900 dark:border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {assignmentMode === 'employee' && (
                <select className={inputClassName} value={selectedEmpId} onChange={(e) => setSelectedEmpId(e.target.value)}>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div>
            <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Raw File Preview (first 5 rows)</h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg dark:border-slate-800">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-navy-950">
                  <tr>
                    {preview.headers.slice(0, 6).map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {preview.sampleRows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      {preview.headers.slice(0, 6).map((h) => (
                        <td key={h} className="px-3 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {String(r[h] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={reset}>Cancel</Button>
            <Button variant="navy" loading={busy} onClick={() => void handleValidate()}>
              Validate Records <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && validation && (
        <Card className="p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 dark:bg-emerald-950/40 dark:border-emerald-800">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Ready to Import</p>
              <p className="text-2xl font-bold text-emerald-800 dark:text-emerald-200">{validation.validCount.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 dark:bg-amber-950/40 dark:border-amber-800">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">DB Duplicates</p>
              <p className="text-2xl font-bold text-amber-800 dark:text-amber-200">{validation.duplicateInDbCount.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-orange-50 border border-orange-200 p-4 dark:bg-orange-950/40 dark:border-orange-800">
              <p className="text-xs font-semibold text-orange-700 dark:text-orange-300">File Duplicates</p>
              <p className="text-2xl font-bold text-orange-800 dark:text-orange-200">{validation.duplicateInFileCount.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 dark:bg-red-950/40 dark:border-red-800">
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">Invalid Rows</p>
              <p className="text-2xl font-bold text-red-800 dark:text-red-200">{validation.invalidCount.toLocaleString()}</p>
            </div>
          </div>

          {validation.issues.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase text-red-600 dark:text-red-400 flex items-center gap-1.5 mb-2">
                <AlertTriangle className="h-4 w-4" /> Skipped / Invalid Records (showing up to 200)
              </h3>
              <div className="max-h-56 overflow-y-auto border border-red-200 rounded-lg dark:border-red-900/60">
                <table className="w-full text-xs text-left">
                  <thead className="bg-red-50 dark:bg-red-950/50">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Mobile</th>
                      <th className="px-3 py-2">Issue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-100 dark:divide-red-900/40">
                    {validation.issues.map((iss, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-1.5 font-mono">#{iss.rowNumber}</td>
                        <td className="px-3 py-1.5">{iss.name}</td>
                        <td className="px-3 py-1.5">{iss.mobile}</td>
                        <td className="px-3 py-1.5 text-red-700 dark:text-red-300">{iss.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {validation.previewValid.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Valid Records Sample</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg dark:border-slate-800">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-navy-950">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Mobile</th>
                      <th className="px-3 py-2">Property Type</th>
                      <th className="px-3 py-2">Location</th>
                      <th className="px-3 py-2">Budget</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {validation.previewValid.map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-medium">{row.fullName}</td>
                        <td className="px-3 py-2">{row.primaryMobile}</td>
                        <td className="px-3 py-2">{row.propertyType || '—'}</td>
                        <td className="px-3 py-2">{row.location || '—'}</td>
                        <td className="px-3 py-2">{row.budget || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(2)}>Back to Mapping</Button>
            <Button
              variant="success"
              loading={busy}
              disabled={validation.validCount === 0}
              onClick={() => void handleConfirm()}
            >
              <Upload className="h-4 w-4" /> Confirm Import ({validation.validCount.toLocaleString()} records)
            </Button>
          </div>
        </Card>
      )}

      {step === 4 && summary && (
        <Card className="p-10 text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Import Complete</h2>
          <div className="flex flex-wrap justify-center gap-3">
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 px-3 py-1 text-sm">
              Success: {summary.successCount.toLocaleString()}
            </Badge>
            <Badge className="bg-amber-50 text-amber-700 border-amber-200 px-3 py-1 text-sm">
              Duplicates Skipped: {summary.duplicateCount.toLocaleString()}
            </Badge>
            <Badge className="bg-red-50 text-red-700 border-red-200 px-3 py-1 text-sm">
              Invalid Skipped: {summary.invalidCount.toLocaleString()}
            </Badge>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <Button variant="outline" onClick={reset}>Import Another File</Button>
            <Button variant="navy" onClick={() => navigate('/customers')}>Go to Customers</Button>
          </div>
        </Card>
      )}
    </div>
  );
};
