# SINAG App Admin

Separate web portal for App Admins to register schools and email School Admin invitations.

## Run

```powershell
cd sinag_appadmin
npm install
npm run dev
```

Open http://localhost:3001. Start the Django backend on port 8000. Sign in with an existing Django superuser account, or create one interactively using `manage.py createsuperuser` from the backend environment. No public registration is provided.

School Admins use the separate `sinag_admin` portal on port 3000. Invitation links point there via backend `ADMIN_WEB_URL`, not to this App Admin portal. SMTP configuration is required to deliver invitations.

App Admin sessions use their own session storage key. School Admin, teacher, and student accounts are rejected by the App Admin login API.

## Production

Run `npm run build` and serve `dist`. Route `/api` to Django on the same origin, or set `VITE_API_BASE_URL` at build time and configure backend CORS for this portal origin. `npm run preview` only previews built assets; it does not supply the development API proxy.
