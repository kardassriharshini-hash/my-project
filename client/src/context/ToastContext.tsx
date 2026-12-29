import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextValue {
  showToast: (type: ToastType, title: string, message?: string) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);
let nextToastId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastType, title: string, message?: string) => {
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message }]);
      setTimeout(() => remove(id), 4500);
    },
    [remove]
  );

  const value: ToastContextValue = {
    showToast,
    success: (t, m) => showToast('success', t, m),
    error: (t, m) => showToast('error', t, m),
    warning: (t, m) => showToast('warning', t, m),
    info: (t, m) => showToast('info', t, m),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 w-full max-w-sm px-4 sm:px-0 pointer-events-none">
        {toasts.map((t) => {
          const styles = {
            success: 'bg-white dark:bg-navy-900 border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-slate-100',
            error: 'bg-white dark:bg-navy-900 border-red-200 dark:border-red-800 text-slate-900 dark:text-slate-100',
            warning: 'bg-white dark:bg-navy-900 border-orange-200 dark:border-orange-800 text-slate-900 dark:text-slate-100',
            info: 'bg-white dark:bg-navy-900 border-blue-200 dark:border-blue-800 text-slate-900 dark:text-slate-100',
          }[t.type];
          const Icon = {
            success: <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />,
            error: <XCircle className="h-5 w-5 text-red-600 shrink-0" />,
            warning: <AlertTriangle className="h-5 w-5 text-orange-500 shrink-0" />,
            info: <Info className="h-5 w-5 text-blue-600 shrink-0" />,
          }[t.type];

          return (
            <div
              key={t.id}
              className={`pointer-events-auto animate-slide-up flex items-start gap-3 rounded-xl border p-3.5 shadow-card ${styles}`}
            >
              {Icon}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.message && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 break-words">{t.message}</p>}
              </div>
              <button
                onClick={() => remove(t.id)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Close notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
