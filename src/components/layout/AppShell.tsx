'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Camera,
  Users,
  CalendarCheck,
  Banknote,
  Briefcase,
  ShieldAlert,
  LogOut,
  Menu,
  X,
  FileCheck,
  Building2,
  Clock,
  KeyRound,
  UserCog,
} from 'lucide-react';

interface AppShellProps {
  children: React.ReactNode;
}

interface UserProfile {
  userId: string;
  username: string;
  fullName: string;
  role: string;
  employeeCode?: string;
  assignedSite?: string;
  mustChangePassword: boolean;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => {
        if (!res.ok) {
          router.push('/login');
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data && data.authenticated) {
          setUser(data.user);
          if (data.user.mustChangePassword) setPasswordModalOpen(true);
        } else {
          router.push('/login');
        }
      })
      .catch(() => {
        router.push('/login');
      })
      .finally(() => setLoading(false));
  }, [router]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setChangingPassword(true);
    setPasswordError(null);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(passwordForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Password change failed.');
      setPasswordModalOpen(false);
      router.push('/login?passwordChanged=1');
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Password change failed.');
    } finally {
      setChangingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F8F9FA]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#BC2229] border-t-transparent" />
          <p className="text-sm font-semibold text-[#424143]">Loading Daksina Techno Fab Systems...</p>
        </div>
      </div>
    );
  }

  const role = user?.role || 'employee';

  // Role-filtered navigation links
  const navItems = [
    { label: 'Website Enquiries', href: '/admin/enquiries', icon: Briefcase, roles: ['owner_admin'] },
    {
      label: 'Financial Dashboard',
      href: '/dashboard',
      icon: LayoutDashboard,
      roles: ['owner_admin', 'accountant', 'project_manager'],
    },
    {
      label: 'Mark Attendance',
      href: '/attendance',
      icon: Camera,
      roles: ['owner_admin', 'supervisor', 'employee', 'hr_manager'],
    },
    {
      label: 'Attendance Review',
      href: '/attendance/review',
      icon: Clock,
      roles: ['owner_admin', 'supervisor', 'hr_manager'],
    },
    {
      label: 'Employees & Workforce',
      href: '/employees',
      icon: Users,
      roles: ['owner_admin', 'hr_manager', 'payroll_manager', 'project_manager', 'supervisor'],
    },
    {
      label: 'Leave Management',
      href: '/leaves',
      icon: CalendarCheck,
      roles: ['owner_admin', 'supervisor', 'hr_manager', 'project_manager', 'employee'],
    },
    {
      label: 'Payroll & Payslips',
      href: '/payroll',
      icon: Banknote,
      roles: ['owner_admin', 'payroll_manager', 'accountant', 'hr_manager', 'employee'],
    },
    {
      label: 'Customers & Clients',
      href: '/customers',
      icon: Building2,
      roles: ['owner_admin', 'project_manager', 'accountant'],
    },
    {
      label: 'Industrial Projects',
      href: '/projects',
      icon: Briefcase,
      roles: ['owner_admin', 'project_manager', 'accountant', 'customer_client'],
    },
    {
      label: 'Users & Roles',
      href: '/admin/users',
      icon: UserCog,
      roles: ['owner_admin'],
    },
    {
      label: 'Audit & 5-Yr Retention',
      href: '/audit',
      icon: ShieldAlert,
      roles: ['owner_admin'],
    },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(role));

  const roleLabels: Record<string, { label: string; color: string }> = {
    owner_admin: { label: 'Owner / Admin', color: 'bg-[#BC2229] text-white' },
    hr_manager: { label: 'HR Manager', color: 'bg-[#F89F35] text-black font-semibold' },
    payroll_manager: { label: 'Payroll Admin', color: 'bg-emerald-700 text-white' },
    project_manager: { label: 'Project Manager', color: 'bg-blue-700 text-white' },
    supervisor: { label: 'Supervisor', color: 'bg-amber-600 text-white' },
    accountant: { label: 'Accountant', color: 'bg-purple-700 text-white' },
    employee: { label: 'Frontline Worker', color: 'bg-gray-700 text-white' },
    customer_client: { label: 'Client / Customer', color: 'bg-indigo-700 text-white font-semibold' },
  };

  const currentRoleBadge = roleLabels[role] || { label: role, color: 'bg-gray-600 text-white' };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8F9FA]">
      {/* Sidebar Desktop */}
      <aside className="hidden w-72 flex-col bg-[#2A2A2B] text-white md:flex">
        {/* Brand Header */}
        <div className="flex h-20 items-center gap-3 border-b border-zinc-700 px-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white p-1 shadow">
            <img src="/branding/logo.svg" alt="Daksina Techno Fab" className="h-full w-full object-contain" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-black tracking-wider text-white">DAKSINA</span>
            <span className="text-xs font-semibold tracking-widest text-[#F89F35]">TECHNO FAB</span>
          </div>
        </div>

        {/* User Card */}
        <div className="border-b border-zinc-800 bg-[#222223] px-6 py-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white truncate">{user?.fullName}</span>
            <span className={`rounded px-2 py-0.5 text-xs font-medium ${currentRoleBadge.color}`}>
              {currentRoleBadge.label}
            </span>
          </div>
          {user?.employeeCode && (
            <p className="mt-1 text-xs text-zinc-400 font-mono">ID: {user.employeeCode}</p>
          )}
          {user?.assignedSite && (
            <p className="text-xs text-zinc-400">{user.assignedSite}</p>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#BC2229] text-white font-semibold shadow'
                    : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-zinc-400'}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Logout Button */}
        <div className="border-t border-zinc-800 p-4">
          <Link href="/" className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white"><Building2 className="h-5 w-5" /><span>Company Website</span></Link>
          <button
            onClick={() => setPasswordModalOpen(true)}
            className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white transition"
          >
            <KeyRound className="h-5 w-5" /><span>Change Password</span>
          </button>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-400 hover:bg-zinc-800 hover:text-red-400 transition"
          >
            <LogOut className="h-5 w-5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Navbar */}
        <header className="flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-white px-4 md:px-8 shadow-sm">
          <div className="flex items-center gap-3 md:hidden">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="rounded-md p-2 text-zinc-600 hover:bg-zinc-100"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
            <div className="flex items-center gap-2">
              <img src="/branding/logo.svg" alt="Daksina Logo" className="h-8 w-8" />
              <span className="font-bold text-[#424143] text-sm tracking-wide">DAKSINA TECHNO FAB</span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-zinc-500">
            <span className="font-medium text-zinc-700">Enterprise Operations System</span>
            <span>•</span>
            <span>Chennai Main Plant</span>
            <span>•</span>
            <span className="text-emerald-600 font-semibold">PostgreSQL Connected</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-xs font-bold text-[#424143]">{user?.fullName}</span>
              <span className="text-[10px] text-zinc-500 capitalize">{user?.role?.replace('_', ' ')}</span>
            </div>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="rounded-md border border-zinc-200 p-2 text-zinc-600 hover:bg-red-50 hover:text-red-600 transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative flex w-4/5 max-w-xs flex-col bg-[#2A2A2B] text-white p-4 z-10">
              <div className="flex items-center justify-between pb-4 border-b border-zinc-700">
                <div className="flex items-center gap-2">
                  <img src="/branding/logo.svg" alt="Daksina" className="h-8 w-8" />
                  <span className="font-bold text-sm">DAKSINA TECHNO FAB</span>
                </div>
                <button onClick={() => setMobileMenuOpen(false)}>
                  <X className="h-6 w-6 text-zinc-400" />
                </button>
              </div>

              <div className="py-3 border-b border-zinc-800">
                <p className="text-sm font-semibold">{user?.fullName}</p>
                <span className={`inline-block mt-1 rounded px-2 py-0.5 text-xs ${currentRoleBadge.color}`}>
                  {currentRoleBadge.label}
                </span>
              </div>

              <nav className="flex-1 space-y-1 overflow-y-auto py-4">
                {visibleNav.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium ${
                        isActive ? 'bg-[#BC2229] text-white' : 'text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <button
                onClick={() => { setPasswordModalOpen(true); setMobileMenuOpen(false); }}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:text-white"
              >
                <KeyRound className="h-5 w-5" />
                <span>Change Password</span>
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:text-red-400"
              >
                <LogOut className="h-5 w-5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}

        {/* Body Container */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>

      {passwordModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-black text-[#424143]">{user?.mustChangePassword ? 'Password Change Required' : 'Change Password'}</h2>
            <p className="mt-1 text-xs text-zinc-500">{user?.mustChangePassword ? 'Your temporary password must be replaced before continuing.' : 'Changing your password signs out every active session.'}</p>
            {passwordError && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{passwordError}</div>}
            <form onSubmit={handleChangePassword} className="mt-5 space-y-4 text-sm">
              <label className="block font-bold text-zinc-700">Current password<input required type="password" value={passwordForm.currentPassword} onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} className="mt-1 w-full rounded-lg border p-2.5 font-normal" /></label>
              <label className="block font-bold text-zinc-700">New password<input required minLength={12} type="password" value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} className="mt-1 w-full rounded-lg border p-2.5 font-normal" /></label>
              <label className="block font-bold text-zinc-700">Confirm new password<input required minLength={12} type="password" value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} className="mt-1 w-full rounded-lg border p-2.5 font-normal" /></label>
              <p className="text-xs text-zinc-500">Use at least 12 characters with uppercase, lowercase, number, and special characters.</p>
              <div className="flex justify-end gap-2 border-t pt-4">{!user?.mustChangePassword && <button type="button" onClick={() => { setPasswordModalOpen(false); setPasswordError(null); }} className="rounded-lg border px-4 py-2 font-semibold">Cancel</button>}<button disabled={changingPassword} className="rounded-lg bg-[#BC2229] px-4 py-2 font-bold text-white disabled:opacity-50">{changingPassword ? 'Changing...' : 'Change Password'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
