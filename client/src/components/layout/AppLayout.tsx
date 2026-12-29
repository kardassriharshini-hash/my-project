import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BellRing,
  CalendarDays,
  CheckCheck,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PhoneCall,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useNotifications } from '../../context/NotificationContext';
import { formatDateTime } from '../../lib/format';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

export const AppLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { notifications, unreadCount, permission, enableBrowserNotifications, markAsRead, markAllAsRead } =
    useNotifications();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  const navItems: NavItem[] = isAdmin
    ? [
        { to: '/admin', label: 'Admin Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
        { to: '/admin/employees', label: 'Employees', icon: <Users className="h-4 w-4" /> },
        { to: '/admin/approvals', label: 'Approvals', icon: <UserCheck className="h-4 w-4" /> },
        { to: '/admin/assignments', label: 'Lead Assignment', icon: <UserCog className="h-4 w-4" /> },
        { to: '/customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
        { to: '/import', label: 'Excel / CSV Import', icon: <FileSpreadsheet className="h-4 w-4" /> },
        { to: '/calls', label: 'Call Logs', icon: <PhoneCall className="h-4 w-4" /> },
        { to: '/reminders', label: 'Reminders', icon: <BellRing className="h-4 w-4" /> },
        { to: '/calendar', label: 'Calendar', icon: <CalendarDays className="h-4 w-4" /> },
        { to: '/admin/reports', label: 'Performance Reports', icon: <BarChart3 className="h-4 w-4" /> },
        { to: '/ai-insights', label: 'AI Insights', icon: <Sparkles className="h-4 w-4" /> },
        { to: '/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
      ]
    : [
        { to: '/dashboard', label: 'My Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
        { to: '/customers', label: 'My Customers', icon: <Users className="h-4 w-4" /> },
        { to: '/import', label: 'Excel / CSV Import', icon: <FileSpreadsheet className="h-4 w-4" /> },
        { to: '/calls', label: 'Call History', icon: <PhoneCall className="h-4 w-4" /> },
        { to: '/reminders', label: 'Smart Reminders', icon: <BellRing className="h-4 w-4" /> },
        { to: '/calendar', label: 'Calendar', icon: <CalendarDays className="h-4 w-4" /> },
        { to: '/ai-insights', label: 'AI Suggestions', icon: <Sparkles className="h-4 w-4" /> },
        { to: '/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
      ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200 dark:bg-navy-950">
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-900/40">
            <PhoneCall className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold tracking-wide text-white leading-tight">CALL REMINDER</h1>
            <p className="text-[10px] text-blue-300/90 font-medium">Real Estate CRM</p>
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`
            }
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-500/20 text-blue-300 font-bold text-sm shrink-0">
            {user?.fullName?.slice(0, 1).toUpperCase() || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{user?.fullName}</p>
            <p className="text-[11px] text-blue-300 flex items-center gap-1">
              {isAdmin && <ShieldCheck className="h-3 w-3" />}
              {isAdmin ? 'Admin' : user?.employeeCode || 'Employee'}
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-red-500/15 hover:text-red-300 hover:border-red-400/30 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#071222]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur dark:border-slate-800 dark:bg-navy-900/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Never Miss a Call. Never Forget a Customer.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {permission === 'default' && (
              <button
                onClick={enableBrowserNotifications}
                className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/70 dark:text-blue-300 dark:hover:bg-blue-900/60 transition-colors"
              >
                <BellRing className="h-3.5 w-3.5" />
                Enable Alerts
              </button>
            )}

            <button
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5" />}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white shadow">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 z-40 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-navy-900 overflow-hidden animate-slide-up">
                    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        Notifications ({unreadCount})
                      </span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllAsRead}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                        >
                          <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              if (!n.isRead) void markAsRead(n.id);
                              setNotifOpen(false);
                              if (n.linkUrl) navigate(n.linkUrl);
                            }}
                            className={`w-full text-left px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-navy-800/70 ${
                              !n.isRead ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 dark:text-white">{n.title}</p>
                              {!n.isRead && <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0 mt-1" />}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{n.message}</p>
                            <p className="mt-1 text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
