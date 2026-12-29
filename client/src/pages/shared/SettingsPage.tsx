import React, { useState } from 'react';
import { BellRing, Lock, Moon, Sun, User as UserIcon } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, inputClassName, labelClassName } from '../../components/ui/Primitives';

export const SettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { permission, enableBrowserNotifications } = useNotifications();
  const toast = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.patch('/auth/profile', { fullName, phone });
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error('Update failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPass(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error('Password change failed', err instanceof ApiError ? err.message : undefined);
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Account & Preferences</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Manage your profile, password, theme, and reminder notifications.</p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <UserIcon className="h-4 w-4 text-blue-600" /> Profile Information
        </div>
        <form onSubmit={saveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClassName}>Full Name</label>
            <input required className={inputClassName} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <label className={labelClassName}>Mobile Number</label>
            <input className={inputClassName} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClassName}>Email (read-only)</label>
            <input disabled className={`${inputClassName} opacity-70`} value={user?.email || ''} />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" variant="navy" loading={savingProfile}>Save Profile</Button>
          </div>
        </form>
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Lock className="h-4 w-4 text-blue-600" /> Security & Password
        </div>
        <form onSubmit={savePassword} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClassName}>Current Password</label>
            <input type="password" required className={inputClassName} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div>
            <label className={labelClassName}>New Password (min 8 chars)</label>
            <input type="password" required minLength={8} className={inputClassName} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" variant="outline" loading={savingPass}>Update Password</Button>
          </div>
        </form>
      </Card>

      <Card className="p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {theme === 'dark' ? <Moon className="h-4 w-4 text-blue-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
              Appearance Mode
            </p>
            <p className="text-xs text-slate-500">Current theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</p>
          </div>
          <Button variant="outline" size="sm" onClick={toggleTheme}>
            Switch to {theme === 'dark' ? 'Light' : 'Dark'}
          </Button>
        </div>

        <div className="border-t border-slate-200 pt-5 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BellRing className="h-4 w-4 text-emerald-600" /> Browser Notifications
            </p>
            <p className="text-xs text-slate-500">Get native alerts when follow-ups are approaching, due, or overdue.</p>
          </div>
          {permission === 'granted' ? (
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">Enabled</Badge>
          ) : permission === 'denied' ? (
            <Badge className="bg-red-50 text-red-700 border-red-200">Blocked in browser</Badge>
          ) : permission === 'unsupported' ? (
            <Badge className="bg-slate-100 text-slate-600 border-slate-200">Unsupported</Badge>
          ) : (
            <Button variant="primary" size="sm" onClick={() => void enableBrowserNotifications()}>
              Enable Alerts
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};
