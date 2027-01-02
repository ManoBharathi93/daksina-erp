import { LayoutDashboard, Camera, Users, CalendarCheck, Banknote, Briefcase, ShieldCheck, Building2, Clock, UserCog, Inbox, BookOpen, ClipboardList, Receipt, Palette, Factory, Truck, Boxes } from 'lucide-react';

export const workspaceNavigation = [
  { group: 'Overview', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, roles: ['owner_admin', 'accountant', 'project_manager'] },
  { group: 'Workshop', label: 'Workshop records', href: '/operations/workshop', icon: Factory, roles: ['owner_admin', 'accountant'] },
  { group: 'Sites / Projects', label: 'Consumables', href: '/operations/consumables', icon: Boxes, roles: ['owner_admin', 'project_manager', 'supervisor', 'accountant'] },
  { group: 'Sites / Projects', label: 'Transportation', href: '/operations/transport', icon: Truck, roles: ['owner_admin', 'project_manager', 'supervisor', 'accountant'] },
  { group: 'Sites / Projects', label: 'Labour costs', href: '/labour-costs', icon: Receipt, roles: ['owner_admin', 'project_manager'] },
  { group: 'Projects & customers', label: 'Projects', href: '/projects', icon: Briefcase, roles: ['owner_admin', 'project_manager', 'accountant', 'customer_client'] },
  { group: 'Projects & customers', label: 'Daily tasks', href: '/project-tasks', icon: ClipboardList, roles: ['owner_admin', 'project_manager', 'supervisor'] },
  { group: 'Projects & customers', label: 'Daily reports', href: '/daily-reports', icon: ClipboardList, roles: ['owner_admin', 'project_manager', 'supervisor'] },
  { group: 'Projects & customers', label: 'Daily expenses', href: '/expenses', icon: Receipt, roles: ['owner_admin'] },
  { group: 'Projects & customers', label: 'Customers', href: '/customers', icon: Building2, roles: ['owner_admin', 'project_manager', 'accountant'] },
  { group: 'Projects & customers', label: 'Customer PO register', href: '/po-register', icon: ClipboardList, roles: ['owner_admin', 'project_manager', 'accountant'] },
  { group: 'Finance', label: 'Invoice register', href: '/invoice-register', icon: Receipt, roles: ['owner_admin', 'accountant'] },
  { group: 'Projects & customers', label: 'Website enquiries', href: '/admin/enquiries', icon: Inbox, roles: ['owner_admin'] },
  { group: 'People & pay', label: 'Employees', href: '/employees', icon: Users, roles: ['owner_admin', 'hr_manager', 'payroll_manager', 'project_manager', 'supervisor'] },
  { group: 'People & pay', label: 'Mark attendance', href: '/attendance', icon: Camera, roles: ['owner_admin', 'supervisor', 'employee', 'hr_manager', 'project_manager', 'payroll_manager'] },
  { group: 'People & pay', label: 'Attendance review', href: '/attendance/review', icon: Clock, roles: ['owner_admin', 'supervisor', 'hr_manager'] },
  { group: 'People & pay', label: 'Leave requests', href: '/leaves', icon: CalendarCheck, roles: ['owner_admin', 'supervisor', 'hr_manager', 'project_manager', 'payroll_manager', 'employee'] },
  { group: 'People & pay', label: 'Payroll & advances', href: '/payroll', icon: Banknote, roles: ['owner_admin', 'payroll_manager', 'accountant', 'hr_manager'] },
  { group: 'Administration', label: 'Users & access', href: '/admin/users', icon: UserCog, roles: ['owner_admin'] },
  { group: 'Administration', label: 'Role permissions', href: '/admin/role-permissions', icon: ShieldCheck, roles: ['owner_admin'] },
  { group: 'Administration', label: 'Homepage appearance', href: '/admin/homepage', icon: Palette, roles: ['owner_admin'] },
  { group: 'Administration', label: 'Audit history', href: '/audit', icon: ShieldCheck, roles: ['owner_admin'] },
  { group: 'Help', label: 'How to use Daksina TechnoFab Portal', href: '/guide', icon: BookOpen, roles: ['owner_admin', 'hr_manager', 'payroll_manager', 'accountant', 'supervisor', 'project_manager', 'employee', 'customer_client'] },
  { group: 'Account', label: 'Account recovery', href: '/account/security', icon: ShieldCheck, roles: ['owner_admin', 'hr_manager', 'payroll_manager', 'accountant', 'supervisor', 'project_manager', 'employee', 'customer_client'] },
];

export function currentNavigation(path: string) {
  return workspaceNavigation.filter(item => path === item.href || path.startsWith(item.href + '/')).sort((a, b) => b.href.length - a.href.length)[0];
}
