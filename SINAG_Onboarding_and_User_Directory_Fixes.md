# SINAG onboarding and User Directory fixes

**Goal:** A school can apply, activate its administrator account, provision users individually or in bulk, and get a newly created teacher or student through first login. This is a proposed implementation and verification sequence. The reported teacher login failure still needs a confirmed cause.

## 1. Unblock teacher first login — highest priority

**Trace:** [account creation and mail](sinag_backend/admin_engine/views.py), [identifier resolution](sinag_backend/api/serializers.py), [teacher login](sinag_teacher/src/app/index.tsx), and the teacher routes in the student app.

- Reproduce using one disposable school and a newly provisioned teacher in the same isolated backend used by the mobile build. Follow the actual welcome email. Check creation, authentication, role/session initialization and first-password routing separately to locate the failing step. Record app version, backend target, response status and failing stage without collecting the password or token.
- The code creates a six-digit teacher ID and a username such as `edu-012345`. Bare-digit login currently looks up students. Verify the full username and registered email first. Check leading zeros, copied whitespace in the identifier, account state and backend mismatch before changing password generation. Preserve the password exactly as entered.
- Label the identifier consistently in the directory, welcome email and mobile login. If the UI offers Teacher ID as a login option, support exactly six digits through the teacher lookup; retain twelve-digit LRN lookup for students. Give network failures a connection message and credential failures a sign-in message.
- **Acceptance:** A fresh teacher can use the issued credentials, set a private password, enter the dashboard, sign out and return with the new password. The temporary password then fails. Repeat through both mobile teacher entry points. Confirm unrelated roles still cannot enter the administrator portals.

Teacher and student credential delivery was an explanation-only question. Existing behavior is teacher email delivery and school-admin distribution of student credentials. Include both in regression coverage.

## 2. Explain password requirements at first use

- Align School Admin invitation setup, student forced password change and teacher password change with the configured Django validators. The student screen currently checks six characters and replaces backend validation details with a generic error. The default backend minimum is eight and also checks common, entirely numeric and personally similar passwords. Verify the effective configuration during implementation.
- Show password visibility controls, matching confirmation and specific guidance as the user types. On the admin setup page include a strength indicator alongside the requirements. Distinguish a strength suggestion from a required rule. Show server rejection reasons beside the field in plain language and preserve entries on a recoverable error.
- **Acceptance:** Test short, numeric-only, common, personally similar, mismatched and valid passwords. A valid passphrase without punctuation is accepted when it meets the configured policy. Check keyboard input, paste and screen-reader feedback. The first-login restriction remains effective until the server accepts the new password.

## 3. Keep school identity consistent from application to activation

**Trace:** [App Admin application](sinag_appadmin/src/main.jsx), [onboarding API](sinag_backend/admin_engine/onboarding.py), [school model](sinag_backend/sinag_core/models.py), and [School Admin invitation form](sinag_admin/src/pages/AcceptInvitationPage.jsx).

1. **School ID.** Label both forms **DepEd School ID (6 digits)**. Explain that it is the permanent identifier assigned to the institution and can be found on its official school records. Validate exactly six digits as text on both client and server for new applications. Keep legacy school identifiers readable and flag nonconforming values for administrator review.
2. **Region and division.** Use two labeled searchable comboboxes backed by one shared, versioned directory of all official DepEd regions and Schools Division Offices. Record the official source and verification date. Typing should filter choices and allow a manual entry when the office is missing. Filter divisions by region, clear an incompatible selection if the region changes, and mark manual entries for review. Support keyboard, touch and screen readers.
3. **Representative.** On Apply Your School, collect **First name** and **Last name** separately. Preserve spaces, hyphens, apostrophes and compound names. Update the application detail and approval views. Preserve the other application fields and the original full name on legacy records rather than guessing how to split it.
4. **Persist approval.** Applications currently use a local JSON file capped at 100 entries, while invitations and schools use Django models. Introduce a durable application record linked to the invitation, with separate location and representative fields. Use an additive migration and an idempotent import of available records. Preserve ambiguous legacy location text for review. Test pending applications, existing schools and outstanding invitations on a copy before rollout.
5. **Gmail handoff.** Keep the invitation’s **Create Admin Account** link directed to the School Admin Studio activation page. Load approved school details from the validated invitation and prefill ID, region and division. Permit typed corrections through an explicit review path for material changes. Preserve email binding, expiry, single use and duplicate-school checks. Support older or directly issued invitations that lack an application snapshot.

**Acceptance:** Submit a school application, approve it in App Admin, open its email link in a new browser tab and activate the school admin. Confirm the same school ID and location appear in the final school record. Test official choices, typed exceptions, invalid region/division pairs, expired and reused links, duplicate codes, long names, and legacy records.

## 4. Make student bulk import reliable in Excel

**Trace:** [User Directory import UI](sinag_admin/src/components/StudentImport.jsx) and [backend bulk import](sinag_backend/admin_engine/views.py). The current template contains the four CSV headers, and the importer accepts only twelve literal LRN digits.

- Offer a formatted **Excel workbook** alongside the existing UTF-8 CSV option. Give the workbook a roster sheet, readable headers, frozen first row, column widths, a text-formatted LRN column and a separate instruction/example sheet. Keep sample learners outside the import range.
- Accept the workbook directly. Read only the designated sheet and columns, enforce file and row limits, and pass normalized records through the same preview/validation/atomic creation path as CSV. Preserve existing CSV headers and row-specific errors.
- Treat LRN as an identifier. Preserve leading zeros in text cells. For a numeric workbook cell, accept only an unambiguous exact twelve-digit integer. Reject formulas, fractional numbers, and CSV strings containing scientific notation. Never reconstruct missing digits from rounded text. On rejection, tell the user which row failed, to format the column as Text, and to re-enter the LRN from the official roster.
- **Acceptance:** Test an exact 12-digit LRN, leading zero, Excel numeric cell displayed in scientific notation, literal exponent text in CSV, duplicate LRN, Unicode names, invalid email and mixed valid/invalid rows. Verify that preview and creation agree and one bad row creates zero accounts. Keep the credentials export separate from the blank roster.

## 5. Give students without a class a usable Home screen

- After the required password change and sign-in, offer **Join a class** and **Skip for now**. Update the root route guard as well as the join screen so the student can return to Home. Base enrollment on server state; skipping must never fabricate an enrollment.
- Show **You haven’t joined a class yet** with a visible Join action. Allow profile and ungraded Math Studio. Use honest empty states for assignments, mastery and rankings. Avoid fetching class-only data or showing examples as the student's progress.
- **Acceptance:** A new student can skip, reopen the app, find Join later, enter a valid code and see the real class without signing out. Invalid codes leave the account usable. Check account switching, offline startup, and protected links to another class’s content.

## Resume manual testing

First retest the blocked teacher journey on the named build and backend. Then run one student manual creation through password change, skip and later join. Next verify workbook and CSV import with disposable learners. Finally exercise the school application and Gmail activation together after the location fields and migration are ready. Record the build, environment, expected outcome and actual result for each journey. Use disposable credentials and an authorized test inbox.

## Detailed implementation order

Implementation checkpoint, 14 November 2026

- Teacher login now resolves a six-digit teacher ID, including leading zeros, and case-insensitive prefixed teacher usernames. Tests cover issued welcome-email credentials and activation. The reported Android sign-in still requires a device retest.
- Student first-password setup displays server validation messages and connection failures. Shared teacher password setup displays all new-password rejection reasons. School Admin activation adds password visibility, matching feedback and length guidance. The length guidance is an estimate, and Django still validates the submitted password.
- Students without a class can reach Home, choose Skip on Join Class, and access Join, Math Studio and profile. Home skips class-specific reads when the current session explicitly confirms no enrollment. Successful joining updates current account state. Android acceptance and offline/account-switch navigation still need checking.
- LRN validation explains Text formatting and recovery from the original roster. Formatted Excel workbook download and direct import are implemented and verified, including leading-zero preservation, formulas, duplicates and atomic creation.
- School application storage, split names and the shared published region/division directory are implemented. Migration 0049 and legacy import were rehearsed on isolated databases. Local preview is migrated and its retained application imported. Shared database rollout and manual device/inbox acceptance remain operational work.
- Final receipts and rollout instructions are in [SINAG_Onboarding_Fixes_Verification.md](D:/Sinag/SINAG_Onboarding_Fixes_Verification.md).

| Work package | Start when | Evidence needed to close it |
| --- | --- | --- |
| A. Teacher first login | Start here. A teacher is blocked from testing. | The actual welcome message leads a newly created teacher through first sign-in, password change and a second sign-in on Android. |
| B. Password feedback | Start once the first-login endpoints and mobile routes have been traced in A. | The same rejected password produces an actionable explanation on each affected form. |
| C. School application and invitation | Directory verification can run alongside A. Complete the storage and API work before switching both websites. | An approved application can be followed by ID from submission through invitation to one school and one administrator. |
| D. Roster import | Independent of C. Reuse the existing student creation rules. | The school administrator can download, fill, preview and import a workbook in Excel, including an LRN starting with zero. |
| E. Student without a class | Implement alongside D once first-password routing is understood. | The same student can skip, reopen Home, join later and see real class content. |

### A. Find the teacher login failure before choosing the fix

1. Use one isolated backend, one disposable school administrator and an inbox the tester controls. Record the API host configured for the web directory and the mobile build. If they differ, point the test clients at the same isolated backend and create a fresh teacher there. This avoids resetting a working teacher in the wrong environment.
2. In **School Admin → User Directory → Manual Create Account**, create a teacher. Confirm the directory contains one teacher in that school. Check whether account creation succeeded and whether the mail transport accepted the message separately. Receipt in the inbox is a third observation.
3. Open the latest welcome message. Copy the entire username, including its prefix and any zero immediately after the hyphen. Enter the temporary password exactly as shown in the teacher sign-in flow. Record which screen appears. Use a local mail capture for automation and one test inbox for the manual check.
4. Identify the first failing boundary using the table below. Trace a sanitized status code, role and route. Keep passwords, authorization headers, email bodies and invitation URLs out of evidence.

| Observation | What to inspect | Decision |
| --- | --- | --- |
| No request reaches the expected backend | Mobile API base URL, connectivity and installed build | Correct the test configuration or connection message, then repeat with the same account. |
| Request reaches Django and credentials are rejected | Full username, unique registered email, first-login account status and whether the newest credential was used | On the disposable account, compare the credential in captured mail with Django’s password check locally. This separates an issuance error from identifier lookup. |
| Full username works and bare teacher ID fails | What the actual sign-in field promises, including placeholder, email and help text | Make the displayed username the primary instruction. If six-digit teacher ID is advertised, resolve it by role and length and test an ID beginning with zero. |
| Authentication succeeds but the app returns to login | Current-user fetch, restored role, session persistence and first-password redirect | Fix the failed step and add a regression for a newly provisioned pending teacher. |
| Password changes successfully but the dashboard never opens | Server first-login flag, refreshed user state and competing navigation effects | Update the session state from a confirmed response and route once. Test relaunch. |

5. Add a regression at the boundary that failed. Exercise mail rendered as HTML and plain text, invalid credentials, inactive accounts and student LRN login. Keep the school-admin and app-admin portal role checks and Turnstile coverage.
6. Repeat on Android with the role-based SINAG app. If the separate Teacher build is still distributed, repeat its sign-in path too. Capture the first-password screen and dashboard with identifying details hidden. A passing backend test alone does not close the reported phone issue.

**Delivery policy to explain during testing.** Manual provisioning explicitly emails teachers. For students, the creation response returns the temporary credential to the school administrator for distribution. Both roles currently require an email address. This explains the difference the tester saw. Changing who receives student credentials would be a separate product decision.

### B. Make password feedback match what the server accepts

1. Inventory the validators and response shapes for invitation acceptance and each first-password endpoint. Trace the student forced-change screen, the teacher route in the role-based app and the standalone Teacher screen. Check for mismatches in minimum length, validation using the account’s personal attributes, and handling of more than one validation message.
2. Agree on the contract. Django decides whether the password is accepted. Return field-specific errors for new password and confirmation, preserving any existing error summary older clients consume. Pass the pending user to validators that depend on username or other personal details. Check that a rejection leaves the invitation usable or the account in its first-login state.
3. Before typing, show the configured minimum and a short passphrase suggestion. While typing, show length progress and whether both fields match. On School Admin setup, include a text-labeled strength estimate. Keep the private password on the device for that estimate. Show or hide each field without clearing it.
4. On submit, display all applicable server reasons beside the field and focus the first invalid field. Examples include “Choose a less common password” and “Your password is too similar to your account details.” Only ask for a special character if the server actually requires one. Support paste and password managers.
5. Test in this order on each surface: short password, mismatched confirmation, server-only rejection, valid passphrase, then sign out and sign back in. Simulate a lost connection and confirm the form distinguishes a connection problem from a password rule. Check with keyboard navigation on web and TalkBack on Android.

### C. Carry the approved school details through both websites

**What the form should teach.** The DepEd School ID identifies the school and has six digits. A student’s LRN identifies a learner and has twelve. Region refers to the regional education office. Division refers to the Schools Division Office responsible for that school. Put the explanation beside the fields on both forms. [DepEd definition of the school ID](https://www.deped.gov.ph/wp-content/uploads/DepEd-Citizens-Charter-2023.pdf) · [DepEd regional and division directory](https://www.deped.gov.ph/contact-us/regional-division-offices-directory/)

| Field | Apply Your School | Set Up Your Admin Account |
| --- | --- | --- |
| Official school name and official email | Keep existing fields and validation. | Display the school and email bound to the invitation. |
| DepEd School ID | Six ASCII digits stored as text. Preserve the entered digits and show a specific error if the length is wrong. | Prefill the approved value. Send material corrections to App Admin for review. |
| DepEd region | Type to search the full verified list or explicitly enter an unlisted region. | Use the same list and display the approved selection or reviewed manual value. |
| Schools division | Select a region first. Search the divisions for that region or explicitly enter an unlisted office. | Use the same dependency and validation as the application. |
| Representative | Separate first and last name fields. Keep contact role and the other application inputs. | Preserve the representative in the application record. An invited administrator may be a different person. |
| Password and confirmation | Collected during activation only. | Apply package B and show field-level feedback before consuming the invitation. |

1. **Build the directory.** Start from the official national listing. Cross-check each region’s division list against its regional office, especially recently reorganized offices. Record source URL, verification date, region identifier, division identifier and official display names. A second reviewer checks coverage, duplicates, aliases and offices listed under two different parents. Document unresolved entries individually before describing the directory as complete.
2. **Define the two comboboxes.** Typing filters by name or alias. Arrow keys move through results, Enter selects, Escape closes and Tab advances. Distinguish typing a search from confirming a manual value. Changing region clears an incompatible division and asks the user to select again. Keep the user’s other entries. A manual office gets a visible review flag, without adding it to the official list.
3. **Persist the application.** Add a durable school application record with separate name and location fields, review state and an optional link to its invitation. Link approval to the application ID. Keep existing school name, code, region and invitation fields readable for current clients. Store historical combined text when an exact mapping is unavailable.
4. **Rehearse the import.** On an isolated copy, count available legacy JSON records. Dry-run classifications for imported, already imported, conflicting and requiring review. Run twice and reconcile counts. Preserve a representative’s full original name if it cannot be reliably split. A malformed file must produce a reported error. Historical records already absent from the capped file cannot be reconstructed from that file.
5. **Approve and send.** Have App Admin review code, region, division and any manual value before issuing the invite. Track which application the invitation represents. Repeated approval or retry after mail failure must have a defined outcome and produce at most one usable current invitation for that application. Show delivery failure and the available retry action.
6. **Open from Gmail.** The branded HTML button and the plain-text link should both reach the School Admin Studio activation route for the correct environment. Gmail or the device controls whether this appears in a new tab or an in-app browser. Opening or previewing the link must leave it usable. Verify the preview returns approved details without creating a school or a user.
7. **Activate.** Validate the token, expiry, approved identity, division pairing, duplicate school code and password on the server. Create the school and administrator and mark the invite used in one transaction. Test two near-simultaneous submissions and a retry after an interrupted response. For direct or older invitations, collect missing location fields explicitly and retain the original email binding.
8. **Roll out compatibly.** Deploy additive schema and compatible API first. Reconcile legacy records and switch writes to one authoritative store before enabling the new website forms. If a form release fails, revert the affected UI against the compatible API. Preserve applications received since cutover. Do not switch writes back to a stale JSON copy.

### D. Make an LRN survive the spreadsheet round trip

**What happened in the example.** Excel may display the numeric value `123123123123` as `1.23123E+11` when the column is narrow. The workbook can still contain the original integer. If the saved CSV literally contains `1.23123E+11`, that text expands to `123123000000`. SINAG cannot recover the original last six digits from that text. To diagnose a particular file, open the CSV in a text editor and inspect the LRN field.

1. In User Directory, offer **Download Excel template** as the primary action and **Download CSV template** beside it. CSV supports plain data. Use the workbook for header styling, widths, instructions and a frozen header row.
2. Give the workbook a **Roster** sheet with the existing columns in order: `lrn`, `first_name`, `last_name`, `email`. Preformat the LRN entry range as Text. On a separate **Instructions** sheet, show how to enter a leading zero, paste values, and replace a rounded identifier using the original roster. Keep the instruction sheet outside the import path.
3. Extend the existing two-step preview/create endpoint to detect the supported formats. Read the designated sheet, check required headers, keep original row numbers and use the existing limits of 1,000 rows and 2 MB unless measured workbook needs justify a documented adjustment. Bound decompressed workbook input as well. Reject unsupported files and formula cells with a readable error.
4. Send both formats through one validator. Preserve twelve literal ASCII digits. For numeric workbook cells, accept an exact twelve-digit whole number when the stored value is unambiguous. Reject shortened values, exponent strings and invented zero padding. Validate email, required names, duplicates within the file, and conflicts with existing accounts.
5. Show a preview without creating students. Changing the file invalidates the previous preview. Enable confirmation only for a valid current file and revalidate at creation because another administrator could have created a listed account in the meantime. One bad row rolls back the batch. A repeated click or retry must never create duplicate students.
6. Test using Excel itself. Save, close and reopen the workbook, then upload it. Repeat with a CSV containing the original digits and a CSV containing the literal rounded exponent. Verify both the preview and the resulting stored LRN. Test invalid rows near the end, blank lines, quoted CSV names, duplicate headers and the row limit. Keep real learner data out of fixtures and screenshots.

### E. Let an unenrolled student reach Home and join later

| Student state | Expected destination or action |
| --- | --- |
| Still required to set a password | First-password screen takes precedence over Home, Join and saved navigation. |
| Password changed, server confirms zero classes | Offer **Join a class** and **Skip for now**. Skipping opens Home with a visible Join action. |
| Returning student who skipped | Restore that account’s Home without repeatedly forcing the same prompt. |
| Enrollment unknown because the request failed | Show retry or the account’s last confirmed offline state. Avoid presenting a failed request as proof of zero classes. |
| Successfully joined | Refresh account and enrollment state. Load the assigned class and remove the no-class prompt. |

1. Trace [root navigation](sinag_student/src/app/_layout.tsx), [Join Class](sinag_student/src/app/join-class.tsx), first-password success and Home together. List every redirect based on `has_class`. A Skip button is insufficient if a different guard immediately sends the student back.
2. Keep Skip as a navigation preference scoped to the signed-in student. Authorize every class and assignment through real enrollment. A returning enrolled student follows their normal route even if a previous session recorded Skip.
3. Use the empty Home state to show a single prominent Join action and access to personal or ungraded features. An invalid invite code should leave Join editable. If joining succeeds but refreshing the dashboard fails, retry the read and avoid creating a second enrollment.
4. Use two isolated accounts, one enrolled and one unenrolled. Switch accounts on one device, restart offline, and return online. Check that the unenrolled student never sees the first student’s assignments or cached class details. Confirm the teacher role still opens its dashboard.

## Manual acceptance checklist for the tester

Use a disposable school, a tester-controlled inbox, one new teacher, one student created manually and a small roster of fictional students. Record the build and backend once. For each row record **Passed**, **Failed** or **Blocked**, the actual screen or message, and the first step that differed.

| ID | What to do | What counts as a pass |
| --- | --- | --- |
| T1 | Create a teacher, open the latest email, use the full issued username in the SINAG app. | The app opens first-password setup for that teacher. |
| T2 | Enter a rejected password, correct it, save, sign out and sign back in. | A useful reason appears, the replacement works and the old temporary password fails. |
| S1 | Create a student manually and sign in with the credential supplied to the administrator. | Student reaches password setup and sees the relevant rule when an entry is rejected. |
| S2 | Change the password, tap Skip, close and reopen, then join with a valid code. | Home is usable before enrollment and shows the actual class afterward. |
| D1 | Fill the workbook with two students, including an LRN beginning with zero. Preview and confirm. | Exact LRNs survive, preview creates zero users, confirmation creates two in the correct school. |
| D2 | Upload a CSV with a valid row followed by a rounded scientific-notation LRN. | SINAG identifies the failing row, explains how to fix it and creates zero accounts. |
| A1 | Apply with split representative names, select a region, select a division, then change region. | The old incompatible division clears. Other fields survive and the final choices appear in App Admin review. |
| A2 | Type an unlisted office, submit and review in App Admin. | The typed value is visible and flagged for review. It never silently becomes an official directory entry. |
| A3 | Approve, open the Gmail link, try a rejected password, then activate successfully. | The approved details carry through and exactly one school and one administrator are created. |
| A4 | Reopen the used invitation and separately try an expired invitation. | Each gives recovery guidance and creates zero additional accounts. |
| R1 | Repeat with an older invitation and an existing school with legacy location text on an isolated copy. | The record remains readable, missing details have a clear completion path and migration counts reconcile. |

## Release decision

Run the relevant Django auth, provisioning, onboarding and import tests on isolated SQLite. Exercise unique constraints, concurrent invitation acceptance, duplicate imports and migration rehearsal on isolated PostgreSQL. Build both web portals, type-check the affected mobile entry points and run the affected client suites. Use a real spreadsheet editor, a test inbox and Android for the manual checks above. These test different boundaries.

Ship each independent fix when its acceptance rows pass. Hold the school-data cutover if migration counts disagree or approved details are lost. Hold the bulk importer if a failed preview creates accounts or any LRN changes. Record unresolved cases with their test IDs so testing can resume at the exact step. Shared Supabase rollout is a later operation with its own backup and migration decision.
