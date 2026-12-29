import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, PhoneCall } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Button, inputClassName, labelClassName } from '../components/ui/Primitives';

export const RegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Sales');
  const [designation, setDesignation] = useState('Property Advisor');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      await api.post('/auth/register', {
        fullName,
        email,
        phone,
        department,
        designation,
        password,
      });
      setSubmitted(true);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8FAFC] dark:bg-[#071222]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-card dark:border-slate-800 dark:bg-navy-900">
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-800 text-white">
            <PhoneCall className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-navy-900 dark:text-white">CALL REMINDER</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Employee Registration Request</p>
          </div>
        </div>

        {submitted ? (
          <div className="text-center py-6 space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Registration Submitted</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Your request is now <strong>pending Admin approval</strong>. Once Abhi approves your account, you can sign in using your email and password.
            </p>
            <Link to="/login">
              <Button variant="navy" className="mt-2">Return to Sign In</Button>
            </Link>
          </div>
        ) : (
          <>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              Self-registered employee accounts require Admin approval before access is granted.
            </p>
            {errorMsg && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300">
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className={labelClassName}>Full Name *</label>
                  <input required className={inputClassName} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" />
                </div>
                <div>
                  <label className={labelClassName}>Email Address *</label>
                  <input type="email" required className={inputClassName} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
                </div>
                <div>
                  <label className={labelClassName}>Mobile Number *</label>
                  <input required className={inputClassName} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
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
                  <label className={labelClassName}>Password (min 8 characters) *</label>
                  <input type="password" required minLength={8} className={inputClassName} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a secure password" />
                </div>
              </div>
              <Button type="submit" variant="navy" size="lg" className="w-full" loading={loading}>
                Submit Registration Request
              </Button>
            </form>
            <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
              Already have an approved account?{' '}
              <Link to="/login" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
};
