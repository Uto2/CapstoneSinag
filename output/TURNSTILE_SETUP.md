# Turnstile local setup

Code is implemented; activation requires private keys. No production/database changes.

Run from PowerShell:

```powershell
cd D:\Sinag
powershell -NoProfile -ExecutionPolicy Bypass -File .\sinag_shared\setup-local-turnstile.ps1
```

Enter the Site Key, then the Secret Key at the hidden prompt. The script preserves
other settings and writes only Git-ignored environment files. It never prints the
secret. Use the local-development widget with localhost and 127.0.0.1 allowed.
Restart Django and both Vite servers. Existing production bundles must be rebuilt
with their matching environment; this local script does not deploy anything.

Verify each website in a signed-out browser:
1. Submit stays disabled until verification completes.
2. Correct credentials open the appropriate portal.
3. Incorrect credentials show an error and a fresh challenge is requested.
4. Block challenges.cloudflare.com temporarily: verification fails visibly with
   Retry, and login cannot proceed. Restore access and retry.
5. Close/reopen the App Admin sign-in modal: a fresh widget appears.
6. Student and teacher mobile accounts still log in normally.

Backend checks use Cloudflare Siteverify with an 8-second timeout, exact allowed
hostname and admin_login action checks. Admin accounts cannot bypass verification
through the general login endpoint. Existing authenticated sessions are not revoked.
Tokens are single-use; expired/replayed tokens are rejected by Siteverify.

Automated receipt: 9 targeted SQLite tests passed (Turnstile + separate admin login).
Both website builds passed. Live Cloudflare/browser verification awaits key setup.
No migrations required. CAPTCHA supplements rather than replaces login throttling.

For production use a separate widget, production hostnames and private deployment
secrets. Explicitly enable TURNSTILE_ENABLED and VITE_TURNSTILE_ENABLED; defaults
are disabled so installation without keys does not unexpectedly lock users out.
Never put TURNSTILE_SECRET_KEY in any VITE_ variable.
