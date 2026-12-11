'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { workspaceNavigation, currentNavigation } from './navigation';
import { usePathname, useRouter } from 'next/navigation';
import {
  LogOut,
  Menu,
  X,
  Building2,
  KeyRound,
  Eye,
  EyeOff,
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
  access?: Record<string, { read: boolean; create: boolean; update: boolean }>;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileMenuOpen(false); }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, []);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [visiblePasswords, setVisiblePasswords] = useState({ currentPassword: false, newPassword: false, confirmPassword: false });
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

  const canSee = (href: string) => {
    if (href === '/attendance') return role === 'employee' || !!user?.access?.attendance?.create;
    if (href === '/attendance/review') return !!user?.access?.attendance?.read;
    if (href === '/daily-reports') return !!user?.access?.daily_reports?.read;
    if (href === '/project-tasks') return !!user?.access?.project_tasks?.read;
    if (href === '/expenses') return !!user?.access?.daily_expenses?.read;
    return workspaceNavigation.find(item => item.href === href)?.roles.includes(role) || false;
  };
  const visibleNav = workspaceNavigation.filter(item => canSee(item.href) && item.label.toLowerCase().includes(navSearch.toLowerCase()));
  const currentPage = currentNavigation(pathname);
  const groups = [...new Set(visibleNav.map(item => item.group))];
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

  const navigation = <nav className="workspace-nav" aria-label="Workspace navigation">
    <label className="sr-only" htmlFor={mobileMenuOpen ? 'mobile-nav-search' : 'nav-search'}>Find a page</label>
    <input id={mobileMenuOpen ? 'mobile-nav-search' : 'nav-search'} value={navSearch} onChange={e => setNavSearch(e.target.value)} placeholder="Find a page…" />
    {groups.map(group => <section key={group}><h2>{group}</h2>{visibleNav.filter(item => item.group === group).map(item => {
      const Icon = item.icon;
      return <Link key={item.href} href={item.href} aria-current={currentPage?.href === item.href ? 'page' : undefined} onClick={() => { setMobileMenuOpen(false); setNavSearch(''); }}><Icon aria-hidden="true" /><span>{item.label}</span></Link>;
    })}</section>)}
    {visibleNav.length === 0 && <p className="p-4 text-xs text-zinc-300">No matching pages. Try another name.</p>}
  </nav>;
  const brand = <Link href={workspaceNavigation.find(item => canSee(item.href))?.href || '/guide'} className="workspace-brand"><img src="/branding/logo.svg" alt="" /><div><strong>DAKSINA</strong><span>TECHNO FAB · WORKSPACE</span></div></Link>;
  const footer = <div className="workspace-sidebar-footer"><Link href="/"><Building2 size={15} />Company website</Link><button onClick={() => { setPasswordModalOpen(true); setMobileMenuOpen(false); }}><KeyRound size={15} />Change password</button><button onClick={handleLogout}><LogOut size={15} />Sign out</button></div>;
  return (
    <div className="workspace flex h-dvh overflow-hidden">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:z-[120] focus:bg-white focus:p-4">Skip to page content</a>
      <aside className="workspace-sidebar hidden shrink-0 flex-col md:flex">
        {brand}
        {!mobileMenuOpen && navigation}
        {footer}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="workspace-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <button aria-label="Open navigation" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)} className="rounded-lg border p-2 md:hidden"><Menu size={20} /></button>
            <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">{currentPage?.group || 'Workspace'}</p><p className="mt-1 truncate text-sm font-semibold">{currentPage?.label || 'Daksina workspace'}</p></div>
          </div>
          <div className="flex items-center gap-5">
            <span className="hidden text-xs text-zinc-500 lg:block">{new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#f5e9e7] text-xs font-bold text-[#a4232b]">{user?.fullName?.split(' ').map(part => part[0]).slice(0, 2).join('')}</span><div className="hidden sm:block"><p className="max-w-48 truncate text-xs font-semibold">{user?.fullName}</p><p className="mt-1 text-[10px] text-zinc-500">{currentRoleBadge.label}</p></div></div>
          </div>
        </header>
        {mobileMenuOpen && <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button aria-label="Close navigation backdrop" className="absolute inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="workspace-sidebar relative z-10 flex h-full max-w-[85vw] flex-col">
            <div className="flex items-center justify-between">{brand}<button autoFocus aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} className="mr-3 p-2"><X size={20} /></button></div>
            {navigation}{footer}
          </aside>
        </div>}
        <main id="workspace-content" tabIndex={-1} className="workspace-content"><div>{children}</div></main>
      </div>

      {passwordModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-black text-[#424143]">{user?.mustChangePassword ? 'Password Change Required' : 'Change Password'}</h2>
            <p className="mt-1 text-xs text-zinc-500">{user?.mustChangePassword ? 'Your temporary password must be replaced before continuing.' : 'Changing your password signs out every active session.'}</p>
            {passwordError && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{passwordError}</div>}
            <form onSubmit={handleChangePassword} className="mt-5 space-y-4 text-sm">
              {([['currentPassword', 'Current password'], ['newPassword', 'New password'], ['confirmPassword', 'Confirm new password']] as const).map(([field, label]) => <div key={field}><label htmlFor={field} className="block font-bold text-zinc-700">{label}</label><div className="relative mt-1"><input id={field} required minLength={field === 'currentPassword' ? undefined : 12} type={visiblePasswords[field] ? 'text' : 'password'} value={passwordForm[field]} onChange={(e) => setPasswordForm({ ...passwordForm, [field]: e.target.value })} className="w-full rounded-lg border p-2.5 pr-12 font-normal" /><button type="button" aria-label={`${visiblePasswords[field] ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-pressed={visiblePasswords[field]} onClick={() => setVisiblePasswords(current => ({ ...current, [field]: !current[field] }))} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-zinc-500 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-red-600">{visiblePasswords[field] ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>)}
              <p className="text-xs text-zinc-500">Use at least 12 characters with uppercase, lowercase, number, and special characters.</p>
              <div className="flex justify-end gap-2 border-t pt-4">{!user?.mustChangePassword && <button type="button" onClick={() => { setPasswordModalOpen(false); setPasswordError(null); }} className="rounded-lg border px-4 py-2 font-semibold">Cancel</button>}<button disabled={changingPassword} className="rounded-lg bg-[#BC2229] px-4 py-2 font-bold text-white disabled:opacity-50">{changingPassword ? 'Changing...' : 'Change Password'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
