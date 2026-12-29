import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BellRing, Lock, Mail, PhoneCall, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import { Button, inputClassName, labelClassName } from '../components/ui/Primitives';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.fullName}`, 'Signed in to CALL REMINDER.');
      navigate(user.role === 'ADMIN' ? '/admin' : '/dashboard', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F8FAFC] dark:bg-[#071222]">
      {/* Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-navy-950 via-navy-900 to-blue-900 p-12 text-white relative overflow-hidden">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-blue-500/15 blur-3xl" />
        <div className="absolute -left-16 bottom-0 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 shadow-lg">
            <PhoneCall className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-wide">CALL REMINDER</h1>
            <p className="text-xs text-blue-200">Smart Real Estate CRM</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Never Miss a Call.<br />
            <span className="text-blue-300">Never Forget a Customer.</span>
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Built for high-volume real estate teams managing hundreds or thousands of customer calls, follow-up schedules, bulk Excel imports, and AI-backed lead prioritization.
          </p>
          <div className="space-y-3 pt-2">
            {[
              { icon: <BellRing className="h-4 w-4 text-blue-300" />, text: 'Smart database-backed reminders & overdue tracking' },
              { icon: <Sparkles className="h-4 w-4 text-emerald-300" />, text: 'Explainable AI lead prioritization & next-step suggestions' },
              { icon: <ShieldCheck className="h-4 w-4 text-amber-300" />, text: 'Role-based dashboards & Admin approval workflow' },
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-3 text-sm text-slate-200">
                <div className="rounded-lg bg-white/10 p-2">{f.icon}</div>
                <span>{f.text}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          CALL REMINDER — Enterprise Real Estate Follow-up Platform
        </p>
      </div>

      {/* Form Panel */}
      <div className="flex flex-col justify-center items-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8 justify-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-800 text-white">
              <PhoneCall className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-navy-900 dark:text-white">CALL REMINDER</h1>
              <p className="text-[11px] text-slate-500">Never Miss a Call. Never Forget a Customer.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-card dark:border-slate-800 dark:bg-navy-900">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Access your Admin or Employee workspace.</p>

            {errorMsg && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className={labelClassName}>Email Address</label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={`${inputClassName} pl-9`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClassName}>Password</label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`${inputClassName} pl-9`}
                  />
                </div>
              </div>

              <Button type="submit" variant="navy" size="lg" className="w-full" loading={loading}>
                Sign In to Workspace
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              New employee?{' '}
              <Link to="/register" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                Request account access
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
