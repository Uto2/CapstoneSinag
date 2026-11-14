# Onboarding and User Directory verification

## Approved shared rollout follow-up — 14 November 2026

The shared database was missing migration 0049. A newly provisioned teacher’s emailed password matched the stored hash, but token construction failed when Django loaded the missing `SCHOOLS.division` field. The teacher app’s generic error incorrectly described this server failure as a credential mismatch.

With explicit approval, the public schema was backed up to `D:/Sinag/dist/backups/supabase-public-before-0049-20261113T170917Z.dump`. Its archive listing was verified before migration. Migration 0049 was applied, and school/user/invitation counts were preserved. The adjacent receipt records backup size, SHA-256 and count verification. This is archive validation, without a restore rehearsal.

The running backend returned HTTP 200 for the reported teacher’s login with the emailed credential. Its token identified a teacher requiring first-password setup. The verification session was immediately logged out. Actual password change and device acceptance remain for the account owner. Mobile login error handling now distinguishes server failures, credentials, connectivity, rate limits and access failures. The earlier isolated-test and rollout notes below describe the state before this approved shared follow-up.

## Delivered behavior

- Teacher sign-in accepts the six-digit teacher ID, prefixed username and registered email. Leading zeros survive lookup. Welcome-email credentials are exercised by backend tests.
- First-password forms show Django validation reasons. Student and teacher screens retrieve the configured requirements. School Admin activation shows requirements, password visibility, matching feedback and length guidance.
- Unenrolled students can open Home, choose Skip for now and join later. Home exposes Join, Math Studio and profile and avoids class-specific reads when the session confirms zero enrollment. Session restoration refreshes claims online to pick up enrollment changes.
- School application collects representative first and last names and separate region and division. The shared searchable lists use the published DepEd directory, including its Negros Island Region section. Typing unlisted offices is allowed and flagged for review. Recognized divisions from another region are rejected.
- Applications now use a database model. App Admin can correct location details during review. Application-linked invitations carry approved school ID and location into activation. Changing these details requires a corrected invitation. Activation and review share a consistent lock order. Dismissing an application expires its outstanding invitations.
- New invitations require a six-digit school ID and a division. Older invitations and existing school codes remain readable. Historical full names and combined location text are preserved during import for explicit review.
- User Directory offers a styled Excel workbook with Roster and Instructions sheets. Import preserves text LRNs with leading zeros and exact twelve-digit numeric cells. Formulas, malformed files, oversized archives, duplicate identities and rounded scientific-notation strings are rejected. Preview and creation use the same validation and creation remains atomic. CSV remains available.

## Local preparation completed

Migration `0049_school_onboarding_details` was rehearsed on disposable SQLite/PostgreSQL databases and applied to `sinag_backend/dist/local-preview.sqlite3`. A SQLite backup was created under `output/local-preview-before-onboarding-*.sqlite3`. One retained legacy application was dry-run and imported into local preview. The source JSON file was preserved.

The runtime dependencies added to requirements are `openpyxl==3.1.5` and `defusedxml==0.7.1`. The local virtual environment also needed a repair of its incomplete optional NumPy installation. Beautiful Soup was used to extract the official directory snapshot during development.

## Deployment sequence for the configured application database

1. Back up the target database using the existing SINAG backup procedure and preserve the legacy `.school_applications.json` file.
2. Install the updated backend requirements.
3. Apply migration 0049 to the intended database.
4. Run `manage.py import_school_applications` against that same target. This is a dry run. Reconcile the retained-file count and investigate conflicts before proceeding.
5. Run `manage.py import_school_applications --apply`. Run it a second time and verify it reports existing entries. Names that cannot be reliably split and legacy combined location text require App Admin review.
6. Restart Django and both Vite development servers, or deploy fresh portal builds. Deploy an updated mobile build to receive mobile UI changes.
7. Test the journeys below using the intended environment. An SMTP transport acceptance and delivery to the recipient inbox are separate checks.

Commands without `--settings=backend_core.local_preview_settings` follow the configured application database. Select the intended target deliberately. Shared Supabase rollout is still an operational step.

## Manual checks

1. Apply from App Admin. Enter a six-digit school ID, split representative names, a region and a division. Type to filter the choices. Change region and confirm division clears. Submit one manual office and verify the review flag.
2. Review in App Admin. Correct historical location text if needed, approve and open the invitation from the test inbox. Confirm all approved school details appear. Try a rejected password, then complete activation. Reopening the same invitation must fail.
3. In School Admin User Directory, download the Excel template. Add two fictional students, including an LRN beginning with zero. Preview, create and verify both identifiers. Repeat with a formula and a literal scientific-notation LRN to confirm rejection.
4. Create a teacher. Use the newest welcome email in the mobile app. Test full username, teacher ID and email. Complete password change, sign out and sign in with the new password.
5. Create a student, change password, skip joining and reopen Home. Join later with a valid code. Restart online and confirm the joined class appears. Switch to another account and check that class data stays with its owner.
6. Check searchable fields using keyboard navigation and password feedback with Android TalkBack. Check the final mobile layouts on the installed build. Automated checks do not establish device acceptance.

## Directory provenance

The snapshot was retrieved on 14 November 2026 from the official directory. It contains 18 region sections and the division entries published under each. This records the source’s assignments, which may include legacy listings during regional reorganizations. Typed exceptions support offices requiring review. This implementation does not certify the directory independently of DepEd. [Official source](https://www.deped.gov.ph/contact-us/regional-division-offices-directory/)

## Verification boundaries

- Full isolated SQLite regression suite passed, 508 tests, with 14 environment-specific skips.
- PostgreSQL onboarding/account suite passed, 21 tests, with migration 0049 applied on the disposable database.
- The additional PostgreSQL simultaneous activation test passed, returning one successful activation and one rejection and creating exactly one school and one administrator.
- Both web production builds and both mobile TypeScript checks passed. Student Home/auth-storage and School Admin API/account-isolation checks passed.
- Test isolation fixes make remembered-session tests independent of the developer’s enabled Turnstile configuration and clear the email-flow test cache before each case. Real Turnstile-specific tests retain their own configuration. The full HTTP adapter test ran outside the sandbox because sandbox loopback access was denied.

Backend tests use in-memory SQLite or a dedicated temporary PostgreSQL cluster on loopback port 55439. Mail tests use local memory capture. No real invitation emails were sent during this verification. Shared database migration, physical Android acceptance and recipient-inbox checks remain deployment/manual acceptance work.
