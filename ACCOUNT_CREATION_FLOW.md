# SINAG account creation

## Separate App Admin and School Admin web apps

- **App Admins** use a Django superuser account in `sinag_appadmin` (http://localhost:3001) to register schools and send School Admin invitations.
- **School Admins** sign in to `sinag_admin` (http://localhost:3000) and use **Manage Users** to create students and teachers within their own school.
- Each portal has its own login and session storage. Backend login endpoints reject the other account type. School Admins cannot send invitations.
- There is no public admin Register button. Admin setup is accessible only through a valid invitation link.
- Student public registration is disabled, including direct API requests. Old registration screen links redirect to login.

## School administrator invitation

1. App Admins enter school name, code, region, and the confirmed official school email.
2. The system creates the school if needed and emails a single-use link valid for 48 hours.
3. The representative opens the link, enters first and last names, and chooses and confirms a password. School and email cannot be changed.
4. Account creation and invitation consumption happen together in a database transaction. Expired, used, and replaced invitations cannot create another account.
5. The administrator signs in using their email and chosen password. School admins are not superusers and cannot issue invitations.

Sending another invitation for the same school and email invalidates the earlier one. Failed email delivery rolls back the invitation and any newly created school.

## Students

Required: 12-digit LRN, first name, last name, and valid email. LRNs retain leading zeros. Existing LRNs and emails are rejected.

- Username: `LRN-012345678795`
- Temporary password: `sinag@8795`
- The administrator receives credentials after creation and distributes them. No student credentials are emailed.
- First login requires a different private password before accessing learning resources.
- Existing accounts remain usable; they are not overwritten or automatically renamed.

## Student CSV import

Download a blank template from **Manage Users > Bulk Import (CSV)**. Headers, in order:

```csv
lrn,first_name,last_name,email
012345678795,Ana,Dela Cruz,ana@example.com
```

Save as CSV UTF-8. Format the LRN column as Text in Excel before entering values. Limit: 1,000 students and 2 MB per upload. Names with commas must be quoted using normal CSV quoting.

Preview displays students or row-specific errors. Creation revalidates every row; any invalid row prevents the entire import. Duplicate accounts are not overwritten. After creation, download the credentials CSV before leaving the page. Generated passwords are not available through user listing/detail APIs.

## Teachers

School admins create teachers individually using first name, last name, and required email. Existing teacher behavior is retained: a generated `edu-` username and surname-based temporary password are emailed to the teacher, with a required first-login password change. The bulk template is specifically for students.

## Local setup

- Apply migrations: from `sinag_backend`, run `venv\Scripts\python.exe manage.py migrate`.
- Set `ADMIN_WEB_URL` to the **School Admin** web app URL (invitation destination); the default is `http://localhost:3000`. Match your Vite port.
- Configure the existing SMTP email settings for admin invitations and teacher credential emails.
- Bootstrap trusted App Admins with `venv\Scripts\python.exe manage.py createsuperuser`. School Admins should be invited through `sinag_appadmin`.
- Sign out and back in for existing sessions to receive the new onboarding permission claim.

Tests: `venv\Scripts\python.exe manage.py test admin_engine.tests_accounts api.tests_security --noinput`.

### Start the portals

Run `npm install` once and `npm run dev` in each folder: `sinag_appadmin` for port 3001, and `sinag_admin` for port 3000. Both use the same Django backend on port 8000. Neither portal provides public registration.
