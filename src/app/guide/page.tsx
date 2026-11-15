'use client';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeading, WorkflowSteps } from '@/components/workspace/WorkspaceUI';

const guides = [
  ['Set up your team', 'Administrator or HR', ['Add employee', 'Upload required documents', 'Create or link login'], 'Keep employee details and login access separate. Use Users & access to assign a role, reset a password, or deactivate an account.'],
  ['Record a working day', 'Supervisor or employee', ['Select employee', 'Capture a live photo', 'Confirm check-in or check-out'], 'Supervisors can record attendance for their team. The Attendance review page is for exceptions that need attention.'],
  ['Manage a project', 'Administrator or project manager', ['Create customer', 'Create project', 'Record progress and expenses'], 'Open a project to update progress, add daily costs, and review its budget. Customer accounts can see only their linked projects.'],
  ['Pay your team', 'Administrator, HR or payroll team', ['Record advances', 'Calculate and review payroll', 'Approve and record payment'], 'Open a pay period to see employee payslips and payment history. Recorded advances are included in payroll recovery; recording a payment does not send money through a bank.'],
  ['Follow up a website enquiry', 'Administrator', ['Read enquiry', 'Contact the visitor', 'Update status and notes'], 'The Website enquiries inbox keeps the project brief and your follow-up history together. Internal notes are not emailed to the visitor.'],
];
export default function GuidePage() {
  return <AppShell><PageHeading eyebrow="A simple way to work" title="How to use Daksina" description="Start with the task you need to complete. Your role determines which pages and actions are available." /><div className="grid gap-5 xl:grid-cols-2">{guides.map(([title, role, steps, description]) => <section key={String(title)} className="workspace-panel p-6"><p className="workspace-eyebrow">{role}</p><h2 className="mb-4 text-lg font-semibold">{title}</h2><WorkflowSteps steps={steps as string[]} /><p className="text-sm leading-7 text-zinc-500">{description}</p></section>)}</div></AppShell>;
}
