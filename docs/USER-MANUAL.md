# Daksina ERP User Manual

Version: November 2026

This manual describes the features that exist in the current Daksina ERP build. It also states what the application does not yet provide, so users do not depend on unfinished functionality.

## 1. Open the application

1. Make sure Docker Desktop is running.
2. Open the ERP address supplied by the administrator. On the current office computer it is `http://127.0.0.1:3001`.
3. Sign in with the username and password supplied by the administrator.
4. Use **Sign out** when finished, especially on a shared computer.

Obtain your username and temporary password from the administrator. Credentials are deliberately not stored in this manual. Each person must use a separate account so the audit trail identifies the real actor.

The **Daksina Server Manager** is the Windows desktop control application. Release 0.3.1 is available as an installer and portable ZIP under `apps/server-manager/artifacts`. Its development preview at `http://127.0.0.1:1420` is not the ERP and cannot call Windows or Docker APIs. Always use the desktop window for setup and server controls.

### First-time server setup

1. Start Docker Desktop and wait until it reports that the engine is running.
2. Open **Daksina Server Manager** and wait for **Docker: Ready**.
3. Select **Begin First-Time Setup**.
4. Enter the company name, ERP port, administrator username, administrator full name, and a new administrator password. The password must contain at least 12 characters, an uppercase letter, a lowercase letter, and a digit.
5. Leave **Allow office-network access** off when only this computer should access the ERP. Enable it only on a trusted office network and after the administrator has reviewed the Windows firewall/network policy.
6. Leave **Start automatically when I sign in** on for an office server that should recover after a Windows restart.
7. Select **Complete Setup** and keep Docker Desktop running. The manager creates local secrets, prepares PostgreSQL, applies database migrations, and provisions the administrator.
8. If automatic start is enabled, wait for the status to become **Running**. Otherwise, select **Start Server**.
9. Select **Open ERP** and sign in with the administrator credentials created in step 4.

The setup password is not displayed later. Store it in the company's approved password manager. Do not reuse the demonstration password for real data.

## 2. Access by role

The menu and server permissions depend on the signed-in user's role.

| Role | Intended access |
| --- | --- |
| Owner / Administrator | All currently implemented ERP permissions, including user/role administration and audit access |
| HR Manager | Employees, attendance marking and review, leave decisions, payroll viewing and calculation |
| Payroll Manager | Employee viewing, attendance marking, leave requests, and the payroll lifecycle |
| Project Manager | Employee viewing, attendance, leave decisions, projects, expenses, and dashboard |
| Supervisor | Employee viewing, attendance marking/review, and leave decisions |
| Accountant | Dashboard, payroll viewing, salary payment recording, customers, projects, and expenses |
| Employee | Own attendance marking, leave requests, and own payroll information |
| Customer Client | Project access only |

Seeing a menu item does not automatically authorize every action. The API performs a second permission check. Employees are restricted to their own attendance and payslip records; sensitive employee documents have additional privacy rules.

## 3. What users can do

### Dashboard

- View financial and operational summary cards.
- Review project financial figures and recent activity available to the signed-in role.
- Use the dashboard as a summary; verify source transactions before making financial decisions.

### Employees

- Search and view the employee register.
- Create an employee record when authorized. Aadhaar Card and PAN Card uploads are mandatory; Driving Licence and ESPP are optional.
- Open an employee profile to view employment, salary, leave-allocation, and permitted document information.
- Upload PDF, JPEG, PNG, or WebP employee documents to private storage.
- Download documents when the signed-in role and document ownership rules permit it.
- Rely on the recorded SHA-256 integrity hash to detect later file changes.

The current interface does not edit or delete existing employee master records. Account access and roles are managed separately under **Users & Roles**.

### Users, roles, and passwords

- Only an owner/administrator can open **Users & Roles**.
- Create an internal or customer account and copy its one-time temporary credentials immediately.
- Assign or change a role and link the account to one employee or customer profile.
- Activate or deactivate an account. Deactivation blocks sign-in and revokes active sessions.
- Reset a password; the old password and all existing sessions stop working.
- Require the user to replace a temporary/reset password before any other API operation is allowed.
- Revoke active sessions without changing the password.
- Review user-administration events and their required reasons in the audit history.
- The signed-in administrator cannot demote/deactivate their own account, and the final active owner administrator is protected.

Every signed-in user can select **Change Password**. A successful change revokes all sessions and requires signing in again.

### Attendance

- Mark attendance only after taking a live photograph with the browser camera. Gallery/file upload is rejected by the server.
- Mark one's own attendance or, for authorized staff, choose an employee.
- Prevent a second entry for the same employee and date.
- Record location and photo metadata supplied to the form.
- Flag suspicious or missing image metadata for human review.
- For supervisors, HR, or administrators: filter the review queue, inspect evidence, and approve or reject an entry with a reason.
- When a supervisor, HR manager, or administrator selects another employee and captures the live photo, that entry is approved immediately and records the approving actor. It is not sent for routine administrator review.

Live camera capture requires HTTPS, except on `localhost`. Photo metadata checks are advisory. They are not facial recognition, identity proof, liveness detection, GPS attestation, or complete fraud prevention.

### Leave

- View leave balances and request history available to the user.
- Submit full-day or half-day leave with type, dates, and reason.
- Validate overlapping dates and available entitlement during the workflow.
- For authorized approvers: approve or reject a request; rejection requires a reason.
- Prevent a user from approving their own request.

There is no leave calendar, holiday administration screen, shift roster, or automatic email/SMS notification.

### Payroll

- Create a monthly payroll period.
- Calculate payslips for active employees from the stored salary and attendance data.
- Recalculate while the period is still at the appropriate stage.
- Move a run through `draft`, `calculated`, `reviewed`, `approved`, `paid`, and `closed` states according to permissions.
- View earnings, deductions, payable days, totals, and payment status.
- Open a printable payslip view.
- Record full or partial salary disbursement with date, payment mode, bank/cheque reference, and amount.
- Record daily, weekly, or one-time employee advances; edit or cancel an unrecovered advance; automatically recover outstanding advances in payroll without reducing net pay below zero.
- Review the payment-history ledger for each payroll period, including partial payments and advance recovery.
- Restrict an employee account to its own payslip data.

Recording a payment records the transaction in the ERP; it does not transfer money through a bank. The application does not file PF, ESI, TDS, GST, or other statutory returns, and it does not provide a signed PDF payslip or bank-upload file.

### Customers

- Search and view customer records.
- Create a customer with the available contact and tax/business fields.
- Use customers when creating projects.

The current interface does not edit, merge, archive, or delete customers, and it does not provide a customer communication history.

### Projects and costs

- Search, view, and create projects linked to customers.
- View status, dates, contract/budget figures, financial metrics, expenses, commitments, and labour information stored for a project.
- Record a daily project expense with a free-form category (for example material, site transport, food, or fuel), optional supplier, description, taxable amount, and GST amount.
- Record an approved budget revision with a mandatory justification and retain its history.
- Project managers and administrators can publish completion percentage, milestone, status, and a customer-visible progress note.
- Linked customer accounts can view only their own project status and progress timeline; internal costs, labour, profit, and expense ledgers are not returned to the customer API.

The current interface does not issue invoices, record customer receipts, upload expense evidence, manage purchase orders, schedule tasks, track inventory, or provide a project-edit/delete workflow.

### Audit and retention

- Administrators can inspect the audit trail for important operations.
- Records include actor/action context captured by implemented workflows.
- Retention and legal-hold rules exist to prevent unsafe application-level purging of protected records.

This is an internal audit aid, not a certification of legal, tax, labour, ISO, or regulatory compliance. There is no general audit export or legal-hold administration screen in the current UI.

## 4. What the application cannot currently do

- Server Manager can configure, start, stop, restart, open, back up, and restore its controlled local Docker deployment after first-time setup. It cannot download or apply application updates.
- It cannot detect Docker from the Server Manager browser preview; that check requires the native Tauri desktop program.
- It has no email-based forgotten-password recovery, automated account lockout/unlock screen, account deletion workflow, or enforced multi-factor-authentication lifecycle. Administrators can reset passwords and users can change their own passwords.
- It has no invoice, quotation, sales-order, receipt, purchase-order, stock, manufacturing, task scheduling, or CRM module.
- It does not send email, SMS, WhatsApp, push notifications, or approval reminders.
- It does not connect to banks or government portals and does not move money or submit statutory returns.
- It does not provide a supported offline mode or automatic conflict synchronization.
- It does not scan uploaded files for malware. Only allowed type/signature, size, authorization, private storage, and integrity controls are implemented.
- It does not provide automatic cloud backup or encrypted off-site backup. Its local restore workflow must still be tested regularly on an isolated machine.
- Public mode supplies an HTTPS reverse-proxy baseline, secure cookies, and login throttling, but it is not approval for unrestricted internet exposure. The administrator must still provide a domain, DNS, firewall/routing, monitoring, encrypted off-site backups, recovery testing, and a security/privacy review.
- It does not guarantee that every calculated amount is legally correct for a particular payroll or tax period. An authorized accountant/payroll professional must review results.

## 5. Recommended daily workflow

1. HR creates and verifies employee and salary records.
2. Employees or supervisors mark daily attendance with a newly captured live camera photo.
3. A supervisor reviews flagged or pending employee self-service entries. Attendance captured by a supervisor for another employee is approved immediately and remains auditable.
4. Employees submit leave; an independent authorized person approves or rejects it.
5. Project/accounting staff record daily project expenses and approved budget changes promptly; project managers publish customer progress updates.
6. Payroll staff create the month, calculate, review exceptions, obtain approval, record disbursements, and close the period.
7. The owner/administrator checks the audit trail and creates a verified Server Manager backup. Maintain a separate encrypted off-site copy as well.

## 6. Important operating rules

- Do not share accounts. Audit records are useful only when each person uses their own login.
- Confirm the employee, date, project, amount, and reference before submitting; most records intentionally have no delete button.
- Do not upload executable files or unrelated personal documents.
- Treat employee documents, attendance photos, bank information, salary data, and identity records as confidential.
- Do not close a payroll period until it has been reviewed and its payments reconciled.
- Do not treat a displayed success message as proof that money was transferred or a statutory filing was accepted.

## 7. Backup and recovery for administrators

Select **Create Backup** in Server Manager before maintenance and at the end of the administrator's backup schedule. Backups include the PostgreSQL database and the private Docker storage volume. Each backup manifest records SHA-256 checksums.

To restore, select **Restore Backup**, choose one of the backups enumerated by Server Manager, type `RESTORE`, and confirm. The manager verifies both checksums, creates a fresh safety backup, stops the application, restores database and private storage, and starts the application again. Do not close the manager or Docker Desktop during this operation.

A technical administrator should additionally maintain separate, encrypted off-site backups of:

- the PostgreSQL database;
- the private upload directory under `data`;
- the deployment configuration and secret inventory using an approved secret store;
- the exact application version and recovery instructions.

Test restoration on a separate machine or isolated environment. Never test a restore over the only live copy.

## 8. Troubleshooting

### The ERP does not open

- Confirm Docker Desktop is running.
- Confirm the PostgreSQL container is healthy.
- Confirm the ERP process is running and use the address supplied by the administrator.
- The current development address is `http://127.0.0.1:3001`; it is accessible only from this computer unless networking is deliberately configured.

### Server Manager says Docker check unavailable

If its address begins with `http://127.0.0.1:1420`, you are using the browser preview. Close that browser tab and open the installed **Daksina Server Manager** desktop application. If the desktop application still cannot detect Docker, start Docker Desktop, wait for the engine to become ready, then select **Refresh status**.

### A menu item is missing or an action is forbidden

This normally means the account's role does not have that permission. Ask the owner/administrator to confirm the intended role. Do not share an administrator login to bypass the restriction.

### An attendance entry is flagged

A supervisor should review the photo and operational context. Missing EXIF metadata can happen after an image is edited, compressed, downloaded from a messaging application, or captured by software that does not store EXIF; it is a warning, not proof of wrongdoing.

### Payroll values look wrong

Check the employee's active status, salary structure, attendance approvals, leave records, payroll month, and prior payments. Recalculate only while the workflow permits it, then have payroll/accounting staff review the result before approval.

## 9. Getting help

When reporting a problem, provide the page name, time, signed-in username (never the password), action attempted, and exact error message. Include a screenshot only after hiding salary, bank, identity, and other confidential information.
# Website enquiries

Administrators: open **Website Enquiries** in the sidebar to view requests sent
from the company homepage. Select an entry, read the project brief, and click
the visitor's email to reply. Update its status to Contacted, Quoted, Won or
Closed and select **Save follow-up**. Internal notes and history are visible
only to administrators and are not emailed to visitors. Refresh the list to
check for new enquiries; automatic email notifications are not enabled.

