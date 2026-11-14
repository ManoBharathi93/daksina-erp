![1794667632301](image/RENDER-TRIAL/1794667632301.png)# Daksina 30-day evaluation

Deploy the entire Next.js app on Render. Vercel Hobby is limited to personal, non-commercial use and is not appropriate for this business ERP and lead website.

## Before publishing

Connect your Render account and a private GitHub repository containing application source. Do not upload `.env`, `data`, `backups`, `artifacts`, local database exports, credentials, or Windows-manager bundles. Use a fresh trial database; do not copy real employee identity documents or payroll data into an evaluation.

Import the root `render.yaml` as a Render Blueprint. It requests a free web service and free PostgreSQL database in Singapore. Review the dashboard cost summary before creating resources. No paid resource is requested by this file.

No external storage account or AWS keys are required for the trial. `STORAGE_PROVIDER=postgres` stores uploaded file bytes in the same database as ERP records, behind the existing authenticated download routes. The upload allowance is 100 MiB total, with a 10 MiB per-file limit; new writes also stop if the database reaches 800 MiB. A full database dump includes the uploaded files. This is intended for a small evaluation, not long-term production file storage. Do not switch an existing deployment from another provider without migrating its uploaded files.

Supply `INITIAL_ADMIN_PASSWORD_HASH`, generated locally using bcrypt at cost 12 from a unique strong temporary password. Never reuse the local demonstration password. The administrator username defaults to `admin`; share the temporary password privately. Startup creates the initial account only in an empty user table and never resets existing accounts. First login requires a new password. Use **User Administration** to create tester accounts with appropriate roles.

After deployment, set `PUBLIC_APP_ORIGIN` to the exact HTTPS Render URL and redeploy to update canonical metadata and trusted-origin configuration. Use the HTTPS URL for camera capture. Verify `/api/health`, login, attendance photo capture, document upload/download, enquiries, and role restrictions before inviting testers.

## Trial limits and closeout

Render free web services sleep after 15 idle minutes; the next visit may take about a minute to wake up. Uploaded files survive web-service sleep and redeploy because they are stored in PostgreSQL. Free PostgreSQL expires 30 days after creation and has no automatic backups. Plan the evaluation to finish and export the full database **by day 27**, before expiry. The database dump includes uploads; test restoration. Delete trial resources and test documents after handover, or explicitly approve paid hosting before continuing. This configuration does not automatically delete resources on day 30 and is not a production availability guarantee.

References: https://render.com/docs/free and https://vercel.com/docs/plans/hobby.

## Reading website enquiries

1. Sign in as administrator and choose **Website Enquiries** in the sidebar.
2. New submissions appear with status **New**. Refresh to see recent entries.
3. Search by name, company or email, or filter by status.
4. Select an enquiry to read the full project brief. Click its email address to reply using your email application.
5. Choose **Contacted**, **Quoted**, **Won** or **Closed**, add an internal note, and click **Save follow-up**.
6. The history records who made each update and when. Notes are not sent to visitors. This version does not send automatic email notifications: check the inbox regularly.
