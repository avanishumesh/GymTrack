# GymTrack v1 — Final Checklist

Verification date: **31 December 2026**
Environment: Windows, Node.js 24.19.0, npm 12.x, local Supabase stack (CLI 3.8.0, API
`http://127.0.0.1:54321`, Postgres in Docker), production build served with
`npm run start` at `http://localhost:3000`.

**Verdicts:** `PASS` = verified here with the evidence cited; `FAIL` = requirement not
met; `NOT VERIFIED` = depends on a hosted/external service that was not available in
this environment (setup steps are documented in `README.md`).

## Result summary

| Verdict | Count |
| --- | --- |
| PASS | 88 |
| FAIL | 0 |
| NOT VERIFIED | 3 |

All in-scope application, database, security, design and export requirements passed
local verification. The three `NOT VERIFIED` items are hosted deployment steps
(Supabase dashboard/SMTP, GitHub, Vercel) — see §12.

Browser checks were run against the production build using the in-app browser for
end-to-end flows and headless Chrome (Playwright) for viewport, timezone and download
automation. Verification scripts and screenshots were kept outside the repository in
the session's temporary workspace; every test result quoted below comes from those
runs. The local database ends in a clean test state (4 allowlisted users, no formula
test rows); test data was never committed and no credentials are stored in this file.

---

## 1. Deliverables and workflow

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| D1 | `PLAN.md` produced first, covering architecture, schema, RLS, phases and resolved gaps | PASS | `PLAN.md` (342 lines) with architecture, routes, schema, RLS, validation, UI, export, file tree, build gates and numbered assumptions; written before implementation. |
| D2 | Deliver code, SQL, `.env.example`, `README.md`, `PLAN.md`, checklist | PASS | Repository contains the Next.js app under `src/`, migration `supabase/migrations/20261231000000_init.sql`, `supabase/config.jsonc`, email templates, `.env.example`, `README.md`, `PLAN.md`, this `CHECKLIST.md`. |
| D3 | Build in 5 phases (auth/DB/RLS → exercises → logger → history → export) with typecheck, lint and build after each phase | PASS | Phases completed in order in the build session; `npm run typecheck`, `npm run lint` and `npm run build` were run and passed after each phase before the next began. Final tree re-checked in §11. |
| D4 | Deliver a completed checklist with PASS/FAIL/NOT VERIFIED and evidence | PASS | This file. |
| D5 | Do not build out-of-scope features (emailing exports, charts, offline sync, native app, admin panel, sharing, extras) | PASS | Scope audit in U9: no chart, sharing, sync, native, admin or email-export code or routes exist. |

## 2. Stack and tooling

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| S1 | Next.js App Router + TypeScript + Tailwind | PASS | `package.json`: `next 16.5.3`, `react 19.3.1`, `tailwindcss 4.3.3`, `typescript ^5`; routes in `src/app/**`; build route table lists 13 entries (including icon and not-found) plus Proxy. |
| S2 | Supabase Postgres + Auth via `@supabase/ssr`, RLS, allowlist auth hook | PASS | `package.json`: `@supabase/ssr ^0.12.7`, `@supabase/supabase-js ^2.121.0`; local Supabase stack running; migration applies schema, RLS and hook; hook active locally (W1–W3). |
| S3 | Zod validation and ExcelJS export | PASS | `package.json`: `zod ^4.6.7`, `exceljs ^4.4.0`; shared schemas in `src/lib/validation.ts`; workbook builder in `src/lib/export.ts`. |
| S4 | Supabase CLI configuration for local development | PASS | `supabase/config.jsonc` sets project id `gymtrack`, site URL, redirect URLs, confirmation enabled, the two email templates and `auth.hook.before_user_created` → `pg-functions://postgres/public/hook_restrict_signup_to_allowlist`. Local stack reached API/Studio/Mailpit as documented in `README.md`. |

## 3. Authentication

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| A1 | Sign up with email and password | PASS | Bob (`bob@gymtrack.test`, allowlisted) signed up in the UI → confirmation notice; password min 8 characters enforced client-side (short password error), server-side (Zod) and by local Supabase (`minimum_password_length: 8`). |
| A2 | Email confirmation via email link | PASS | Mailpit captured “Confirm your GymTrack email” with `/auth/confirm?token_hash=...&type=email&next=%2Fexercises`; following it confirmed Bob, created a session and landed on `/exercises` with the empty state. |
| A3 | Login | PASS | Empty submit → “Enter your email address.”; wrong password → “Incorrect email or password.”; Carol and Bob (after password reset) logged in successfully in the UI. |
| A4 | Logout | PASS | Header **Log out** calls the logout action, ends the session and returns to `/login`; afterwards `/exercises` redirects to `/login` and `/api/export` returns 401. |
| A5 | Forgot password | PASS | Invalid email → “Enter a valid email address.”; unknown address → neutral notice and no Mailpit email; Bob’s request delivered “Reset your GymTrack password” with a `/auth/confirm?...&type=recovery&next=%2Freset-password` link. |
| A6 | Reset password | PASS | Recovery link opened `/reset-password`; mismatched passwords → “Passwords do not match.”; 7-character password → “Password must be at least 8 characters.”; valid update signed Bob out and redirected to `/login?reset=1` with “Password updated. Log in with your new password.”; the old password was rejected (“Incorrect email or password.”) and the new password logged in. |
| A7 | Cookie-based sessions refreshed in `src/proxy.ts` using `@supabase/ssr` | PASS | `src/proxy.ts` → `src/lib/supabase/proxy.ts`: `createServerClient` with `getAll`/`setAll`, `auth.getClaims()` on every matched request, refreshed cookies and cache headers copied onto the response/redirect; matcher excludes Next.js static assets and common public image files. Signed-in sessions persisted across requests and redirects in browser and Playwright runs. Note: automatic refresh at access-token expiry was not accelerated with a clock test. |
| A8 | Logged-out visitors can only see auth pages | PASS | Signed-out `/`, `/exercises`, `/exercises/<id>` → `/login`; `/api/export` → 401 JSON `{"error":"Unauthorized"}`; `/auth/confirm` with a bad/absent token → `/auth/auth-error`. Fresh HTTP checks on the final build: `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/auth-error` → 200; `/exercises` → 307 to `/login`; `/api/export` → 401. `/reset-password` without a session shows the expired-link notice. |
| A9 | Auth entry pages redirect signed-in users to the app | PASS | Signed-in `/login`, `/signup` and `/` redirect to `/exercises` (in-app browser). `/forgot-password` uses the same `AUTH_ENTRY_PATHS` guard in `src/lib/supabase/proxy.ts`. |
| A10 | Auth screens: login, signup, forgot password, reset password, auth error | PASS | `src/app/(auth)/**` and `src/app/auth/auth-error`, with forms in `src/components/auth/**`; all rendered and exercised. |

## 4. Allowlist

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| W1 | Allowlist enforced server-side before a user can be created | PASS | Public `hook_restrict_signup_to_allowlist(event jsonb)` in the migration: `security invoker`, `set search_path = ''`, trims/lowercases the email, looks up `public.allowed_emails`, returns `{}` or a 403 error object. Local `config.jsonc` enables it as the Before User Created hook; `pg_proc` shows `prosecdef = false`, `proconfig = {search_path=""}`; execute revoked from `public`/`anon`/`authenticated`, granted to `supabase_auth_admin`. Allowlisted signups succeed (Bob, A2). |
| W2 | Non-allowlisted signup rejected through the app | PASS | Signup with `mallory@example.com` showed “This email is not on the GymTrack allowlist.” and created no user. |
| W3 | Direct signup API calls rejected too | PASS | Raw `POST http://127.0.0.1:54321/auth/v1/signup` with the publishable key for `mallory.qa2@gymtrack.test` returned HTTP 403 `{"code":403,"error_code":"unknown","msg":"This email is not on the GymTrack allowlist."}`; `select count(*) from auth.users where email='mallory.qa2@gymtrack.test'` returned 0. |
| W4 | Users cannot read or edit `allowed_emails` | PASS | Migration revokes all privileges from `public`, `anon`, `authenticated` and grants only `SELECT` to `supabase_auth_admin`; RLS enabled; the single policy is `to supabase_auth_admin`. `api-tests.mjs`: anon SELECT → 401; authenticated SELECT/INSERT/UPDATE/DELETE → 403 (`42501`). Grants query shows no `anon`/`authenticated` privileges on the table. |
| W5 | No admin panel; allowlist managed in Supabase; no seeded rows/accounts | PASS | No admin routes or components exist; `supabase/seed.sql` is comments only; allowlist entries are inserted via Studio/SQL as documented in `README.md`. |

## 5. Security and data integrity

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| SEC1 | Server-side `getClaims()` on every read and write | PASS | `src/lib/auth.ts` `getAuthUser()` calls `supabase.auth.getClaims()` (never `getSession()`/`getUser()`); `requireUser()` wraps it. Used by the root redirect page, `(app)/layout.tsx`, all three exercise pages, `/reset-password`, the export route, all exercise and set Server Actions, and `updatePasswordAction` (which re-checks the recovery session with `getClaims()`). The remaining auth actions call Supabase Auth directly (`signUp`, `signInWithPassword`, `resetPasswordForEmail`, `signOut`). Proxy also calls `getClaims()`; no other session API appears in `src/`. |
| SEC2 | RLS enabled on every table | PASS | Live query: `allowed_emails`, `exercises`, `sets` all `relrowsecurity = true`; 9 policies total (1 + 4 + 4). |
| SEC3 | Own-data-only access | PASS | Policies scope `exercises` and `sets` to `authenticated` with `user_id = (select auth.uid())` in `USING` and `WITH CHECK`. `api-tests.mjs` 42/42: Dave reading Carol’s exercise returns 0 rows; Dave rename/delete of Carol’s exercise returns 0 rows; Dave delete/update of Carol’s set returns 0 rows; inserts with another `user_id` → 403 `42501`. UI: Bob gets 404 for Carol’s logger and history URLs and sees an empty picker. |
| SEC4 | A set must reference an exercise owned by the same user | PASS | Composite FK `(exercise_id, user_id) → exercises(id, user_id)` in the migration plus RLS. REST: Dave inserting a set on Carol’s exercise → 409 `23503`; Carol inserting on Dave’s exercise → 409 `23503`. Server Action direct test: cross-user save/update/delete rejected (“Exercise not found.” / “Set not found.”). |
| SEC5 | Direct deletion cannot silently destroy history | PASS | Removing an exercise only updates `archived = true`; `sets` FK is `ON DELETE RESTRICT`. REST: hard `DELETE` of an exercise that has sets → 409 `23503`. |
| SEC6 | Weight ≥ 0 validated on client, server and database | PASS | Client: logger rejects empty, non-numeric, negative, more than 2 decimals and `> 99999.99` before any request; comma decimal `62,5` normalised to `62.5`. Server: `weightSchema` in Zod (0–99999.99, max 2 decimals) and action tests reject `-1`, `1.234`, `100000`. DB: `sets_weight_check` rejects the same values via REST (`api-tests`: -1 → `23514`, 12.345 → `23514`, 100000 → `23514`, `'abc'` → `22P02`); boundary 0 and 99999.99 accepted. |
| SEC7 | Reps must be a positive whole number on client, server and database | PASS | Client rejects empty, `0`, `2.5`, `-2`, `abc`, `100001` with `aria-invalid="true"`. Server direct calls reject `0`, `2.5`, `100001`. DB: `sets_reps_check` (`reps > 0 and reps <= 100000`); REST rejects 0, -5, 100001 → `23514`, 1.5 → `22P02`; boundary 1 and 100000 accepted. |
| SEC8 | Exercise names and muscle groups validated at every layer | PASS | Name trimmed 1–60 chars; group must be one of the 9 built-in groups; active duplicates rejected case-insensitively. Client: blank add/rename and duplicate errors. Server Action tests: blank name and invalid group rejected. DB: `23514` for bad group, untrimmed, 61-char and empty names; `23505` for duplicate active name (case-insensitive); archived name reuse allowed. |
| SEC9 | Server never trusts client user id, email or timestamps | PASS | Every action scopes queries with `eq("user_id", auth.user.id)` and RLS; `user_id` comes from verified claims; `logged_at` is only ever the DB default `clock_timestamp()` (insert objects contain only user_id, exercise_id, weight, reps); weights/reps are numbers from Zod. |
| SEC10 | Only Supabase URL and publishable key in env/browser | PASS | `.env.local` has exactly `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (local publishable key only). `src/` reads only those two `NEXT_PUBLIC_*` vars (plus `NODE_ENV` for the request origin); no service-role/secret key exists anywhere in the repo or app code. |
| SEC11 | No secrets in Git; `.env.example` is a safe template | PASS | `.gitignore` has `.env*` and `!.env.example`; verified in a throwaway Git repo that `.env.local` is ignored and `.env.example` is not. Scan of all 62 repo-candidate files found no publishable key value, JWT, test passwords or SMTP secrets; sensitive-looking words (`service_role`, `sb_secret_`, `postgres:postgres`) appear only in documentation warnings/descriptions (including this checklist) and Supabase’s default config comment. `.env.example` contains placeholder values and warnings only. The repository has no Git history/commits yet. |
| SEC12 | Formula-safe Excel text | PASS | `sanitizeSpreadsheetText` in `src/lib/export.ts` prefixes `'` when text starts (after any leading whitespace) with `=`, `+`, `-`, `@`, tab or CR, and strips XML-invalid control characters; only strings/numbers are written. Verified end-to-end in X9. |
| SEC13 | Direct Server Action abuse blocked | PASS | `action-tests.mjs` 12/12 calling real action IDs over HTTP: no session → 307 `/login`, no DB write; archived exercise rejected for its owner (“This exercise has been removed and can’t log new sets.”); cross-user save/update/delete rejected; invalid weight/reps rejected before touching the DB; valid save/update/delete works. |
| SEC14 | Safe email-link redirects and neutral auth responses | PASS | `/auth/confirm` only accepts `type` `email`/`recovery` and a `next` resolving to `/exercises` or `/reset-password` on an internal origin. Fresh HTTP checks: `/auth/confirm?next=//evil.example`, `?next=https://evil.example` and `?code=bogus-code&next=https://evil.example` all redirected (307) to the internal `/auth/auth-error`, never externally. Forgot-password always shows the same neutral notice; login failures are generic. |

## 6. Exercise flow

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| E1 | Upper body → Back, Chest, Shoulders, Arms, Abs | PASS | Picker on Carol’s account showed exactly these groups under **Upper body**; `src/lib/muscles.ts` and the DB CHECK list the same five. |
| E2 | Lower body → Quads, Hamstrings, Glutes, Calves | PASS | Picker showed exactly these four groups under **Lower body**; same source and CHECK constraint. |
| E3 | Flow: category → muscle group → exercise → set logger | PASS | UI navigation Upper body → Chest → **Bench press** opened `/exercises/<id>` logger; lower-body group flow follows the same component. |
| E4 | No preloaded exercises | PASS | `supabase/seed.sql` is empty by design; Bob (new account) landed on the empty picker state; Carol’s picker started empty after her test data was wiped. |
| E5 | Add exercises per user | PASS | Added “Bench press” and “Incline press” in the picker; blank name → “Enter an exercise name.”; duplicate active name → friendly error; user_id is enforced by default/RLS. |
| E6 | Rename exercises | PASS | Renamed “Incline press” → “Incline dumbbell press”; blank and duplicate rename errors shown; DB/SERVER tests cover invalid names and cross-user rename protection. |
| E7 | Remove exercises with an explicit prompt | PASS | Remove shows an inline confirmation (“history is kept”); Cancel leaves the exercise untouched; confirming archives it. |
| E8 | Removing never silently deletes history; removed exercises hidden from logging but history preserved and reachable | PASS | Archive only sets `archived = true` (no DELETE; FK `ON DELETE RESTRICT`). UI: removed exercise disappeared from active list and moved to “Removed exercises (1)” at the picker root; its history link worked; opening its logger URL redirected to `/exercises/<id>/history`; archived history sets were editable and deletable; archived notice shown with no “Log sets” link. Server Action rejects new sets for archived exercises even for their owner (SEC13). Export includes archived exercises (X6). |
| E9 | A removed name can be reused | PASS | Re-adding “Incline dumbbell press” created a new active exercise while the archived one stayed in the removed list. REST test also confirmed archived + active duplicate succeeds, while two active duplicates fail with `23505`. |
| E10 | Accounts cannot see or change each other’s exercises | PASS | UI: Bob’s picker empty, Bob gets 404 on Carol’s logger/history URLs. REST: 42/42 checks. Actions: cross-user save/update/delete rejected. |

## 7. Set logger

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| L1 | Rows auto-numbered | PASS | Logger rows display `1`, `2`, … in order; server-confirmed save returned two sets. |
| L2 | `+ Add set` adds a row prefilled with the previous weight | PASS | Entered `60 × 8` in row 1, tapped `+ Add set`: row 2 appeared numbered `2` with weight `60`; after editing weight to `62.5` and saving, the next draft row `1` was prefilled `62.5`. Initial row of a returning exercise is prefilled from the last set of the last session. |
| L3 | Deleting a row renumbers the remaining rows | PASS | With three rows, deleting row 2 renumbered the former row 3 to `2`. |
| L4 | Timestamps assigned automatically by the database | PASS | `sets.logged_at timestamptz not null default clock_timestamp()`; client payload has no timestamp field. DB inspection after a UI save showed `…327444+00` and `…329268+00` for the two rows; bulk REST insert produced strictly increasing microsecond timestamps. |
| L5 | Last session shown | PASS | First visit showed the empty last-session state; after saving, card showed `Today · Thu, 31 Dec 2026` with `60 kg × 8 · 62.5 kg × 6`; later sessions showed the latest day/sets (e.g. London: `65 kg × 7`; Honolulu: `57.5 kg × 5 · 65 kg × 7`). |
| L6 | Numeric keypads and large buttons | PASS | Weight inputs use `inputMode="decimal"` and reps `inputMode="numeric"`, with `enterKeyHint="next"`/`"done"`; all measured buttons, inputs and large link-buttons were ≥ 44px tall in the responsive audit; add/save are large full-width buttons and each row’s remove (`×`) button is 48px tall. |
| L7 | `Saved` shown only after the database confirms | PASS | `Saved` appears only on an `ok: true` action result (after the multi-row INSERT returns the saved rows). In the simulated network failure, no `Saved` text appeared; after a real save, the action returned both rows and the UI showed `Saved`. |
| L8 | Failed save keeps the draft and allows retry | PASS | Overriding `window.fetch` to reject the action request produced “Could not reach the server. Your draft was kept — check your connection and try again.”, kept both rows and inputs intact, showed no `Saved`, and the database was unchanged. Restoring `fetch` and tapping Save again returned `Saved`, persisted the two sets and reset the draft to one row prefilled `62.5`. |
| L9 | Client-side weight validation and decimal-comma input | PASS | Empty, non-numeric, negative, 3-decimal and too-high weight values are rejected inline with `aria-invalid="true"`; `62,5` was accepted and normalised to `62.5`. |
| L10 | Client-side reps validation | PASS | Empty, `0`, `2.5`, `-2`, `abc` and `100001` rejected inline with `aria-invalid="true"`; whole positive reps accepted. |
| L11 | Save is atomic and guarded on the server | PASS | `saveSetsAction` validates with Zod, checks session, confirms the exercise belongs to the user and is not archived, then performs one multi-row insert; any error returns `ok: false` with a draft-preserving message. Server messages for direct invalid input are the Zod messages, so client and server wording differs slightly while both reject the same inputs. |

## 8. History

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| H1 | History per exercise | PASS | `/exercises/<id>/history` shows only that exercise’s sets, with its title and subtitle. |
| H2 | Grouped by local calendar day, newest first | PASS | Today’s and yesterday’s sets appeared as `Today · Thu, 31 Dec 2026` above `Yesterday · Wed, 30 Dec 2026`; inserted older-day rows confirmed ordering. |
| H3 | All sets shown as weight × reps with set numbers | PASS | Day cards list `#1 57.5 kg × 5`, `#1 65 kg × 7`, etc., chronological within the day. |
| H4 | Total volume per day, derived | PASS | Volumes recalculated after every edit/delete: 455 kg (65×7), 287.5 kg (57.5×5), 830 kg after edit, 742.5 kg (57.5×5 + 65×7) when both sets shared a local day in Honolulu/Tokyo. Volume is computed from raw sets (`groupSetsByLocalDay`), not stored. |
| H5 | Edit sets inline | PASS | Editing Today #1 from `60 × 8` to `65 × 7` saved and updated the row and volume to 830 kg; entering reps `0` showed a validation error first and did not save. Edit works on archived exercises too (`20×12` → `22.5×12`, volume 270 kg). |
| H6 | Delete sets with confirmation and renumbering | PASS | Deleting Today #2 after Cancel was a no-op, then confirmed deletion updated volume to 455 kg; deleting yesterday’s #1 (`55×10`) left `57.5×5` renumbered `#1` with volume 287.5 kg; deleting the archived exercise’s only set produced the empty state. |
| H7 | Local-day grouping respects the browser timezone | PASS | Same data rendered in three Playwright contexts: Europe/London → two day cards (31 Dec and 30 Dec); Pacific/Honolulu → one `Today · Wed, 30 Dec 2026` card with `#1 57.5×5`, `#2 65×7`, volume 742.5 kg; Asia/Tokyo → one `Today · Thu, 31 Dec 2026` card with `#1 57.5×5`, `#2 65×7`, volume 742.5 kg. |
| H8 | Sets less than a millisecond apart keep their order | PASS | `microsecond-test.mjs` (2/2): two sets at `08:00:00.992768Z` (11×1) and `.993081Z` (22×2) render as `#1 11 kg × 1`, `#2 22 kg × 2`, volume `55 kg`, and export in the same order. Ordering uses `timestampToMicros` instead of millisecond-truncating `Date.parse`. |
| H9 | Stacked phone cards, no sideways scrolling | PASS | Day/set cards stack in one column at 320px, 390px and 1440px; responsive audit found `scrollWidth == innerWidth` and zero out-of-viewport elements on history pages at all three widths. |

## 9. Excel export

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| X1 | One-click **Download Excel** button | PASS | Button lives on the picker header (`src/components/exercises/download-excel-button.tsx`), rendered as a download link to `/api/export?tz=<browser IANA zone>`. Present in the signed-in UI and absent when signed out (no app pages rendered). |
| X2 | Export contains only the signed-in user’s data | PASS | Route calls `getAuthUser()` (401 JSON when absent), queries sets/exercises filtered by `auth.user.id`, and RLS backs it up. Export tests: 401 without cookie and with an invalid cookie; Carol’s workbook contained no `Dave Curl`; Dave’s workbook had only his set; fresh user Bob’s export was header-only (status 200, `rowCount 1`, no Carol/Dave names). |
| X3 | One row per set | PASS | Export test seeded 9 sets across five exercises for Carol → workbook had exactly 9 data rows; Dave’s 1 set → 1 row; Carol’s live click download → 2 rows for her 2 sets. |
| X4 | Columns: Date, Time, Category, Muscle group, Exercise, Set number, Weight, Reps | PASS | Header asserted exactly `Date, Time, Category, Muscle group, Exercise, Set number, Weight (kg), Reps` on a single `Sets` sheet. |
| X5 | Set numbers and volume derived, never stored | PASS | `sets` has only `id, user_id, exercise_id, weight, reps, logged_at` (live information_schema query; zero columns named set_number/volume/position/total_volume). Export computes numbers per exercise/local day and renumbered after a middle set was deleted (00:20 became `#1`); history computes volume from raw sets. |
| X6 | Archived (removed) exercises are included | PASS | An archived exercise with a set appeared in the export with correct category, group, weight and reps; removing never removes history. |
| X7 | Dates/times in the user’s local timezone; safe fallback | PASS | Export tests: London vs Tokyo (16:00Z/23:30Z roll to 31 Dec, numbering 1..4, filename `2026-12-31`) vs Honolulu (local date 30 Dec, filename `…2026-12-30.xlsx`); invalid `tz` and missing `tz` both equal UTC output. Browser download used `tz=Europe%2FLondon`. |
| X8 | Numeric cells for set number, weight and reps | PASS | Export tests assert every set-number/weight/reps cell is a number, including `0`, `99999.99`, `20.25`, `100000`; ExcelJS reads them back as numbers. |
| X9 | Formula-safe text cells, no formulas | PASS | Exercises named `=1+1` (archived), `+SUM(A1)`, `-2+3`, `@cmd` exported as literal text prefixed with `'`; the raw XLSX XML contains zero `<f>` elements and shared strings hold `&apos;=1+1`, `&apos;@cmd`, etc. Unit logic also handles leading whitespace, tabs and CRs and strips XML-invalid control characters. |
| X10 | Correct response headers and filename | PASS | Export tests assert `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="gymtrack-export-YYYY-MM-DD.xlsx"` (date in the requested timezone), and `Cache-Control: no-store`. |
| X11 | Download works from a real click in the browser | PASS | Playwright (390×844, Europe/London, Carol signed in) clicked **Download Excel**; a real `download` event fired with suggested filename `gymtrack-export-2026-12-31.xlsx`; the saved 6,871-byte ZIP was opened with ExcelJS and held Carol’s two sets (`2026-12-30 18:05 Bench press #1 57.5×5`; `2026-12-31 09:44 Bench press #1 65×7`). Re-run successfully after the final production build. |

## 10. Design

| ID | Requirement | Result | Evidence |
| --- | --- | --- | --- |
| U1 | All colours defined in one place with exact palette | PASS | `src/app/globals.css` `:root` defines `--background #11100e`, `--card #1a1916`, `--ink #ede8df`, `--muted #a09b92`, `--line #38352f`, mapped into Tailwind via `@theme inline`; components use only `bg-background`, `bg-card`, `text-ink`, `text-muted`, `border-line`. |
| U2 | Hyper-simple dark warm-black design, no gradients, no shadows | PASS | Responsive audit on 33 page/viewport combinations: no element had a gradient `backgroundImage`, `boxShadow` or `textShadow`; body background computed `rgb(17, 16, 14)`, cards `rgb(26, 25, 22)` with `1px rgb(56, 53, 47)` border and flat 16px radius. |
| U3 | IBM Plex Mono | PASS | Loaded via `next/font/google` in `src/app/layout.tsx`, exposed as `--font-plex-mono` and set as body font; audit confirmed `document.fonts` reports the face loaded and computed body font is `"IBM Plex Mono", "IBM Plex Mono Fallback"` on every audited page. |
| U4 | Palette colours only (text `#EDE8DF`, muted `#A09B92`, background `#11100E`, cards `#1A1916`, lines `#38352F`) | PASS | Audit collected computed colours (text, backgrounds, borders, outlines) on all 33 page/viewport runs and found only the five palette RGB values; zero unexpected colours. |
| U5 | Set logger follows the provided reference layout | PASS | Visual review of 320/390/1440 screenshots: exercise title, `GymTrack · <muscle group>` subtitle, compact last-session card, card of numbered rows with weight/reps inputs and remove control, outlined `+ Add set`, solid `Save` button with `Saved` status, back navigation. All numbers shown were real test data, not the reference’s sample values. (Visual comparison, not a pixel-diff.) |
| U6 | Phone-first and comfortable on desktop; no sideways scrolling | PASS | `responsive-qa.mjs` 33/33: 5 auth pages + 6 signed-in routes at 320×568, 390×844 and 1440×900; `document.scrollWidth == innerWidth`, zero elements extending past the viewport, text wraps. |
| U7 | Large, thumb-friendly controls | PASS | Audit measured the interactive controls (buttons, inputs and large link-buttons styled with min-height utilities) across all 33 page/viewport runs: every measured control was at least 44px tall (zero short controls); inputs and buttons use generous padding; numeric inputs request the numeric keypad (L6). |
| U8 | Auth pages use a compact centred card | PASS | Screenshots of `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/auth-error` show a centred card with brand, title, muted helper text, fields, solid main button and secondary links; no overflow at 320px. |
| U9 | Out-of-scope features absent | PASS | The route table contains only the auth, picker, logger, history and export routes (plus icon, not-found and Proxy); no charts, email-sending export, offline sync/service worker, native wrapper, sharing links, admin panel or extra feature code exists in `src/` or dependencies. |

## 11. Automated and manual verification runs

| Check | Result | What it covered |
| --- | --- | --- |
| `npm run typecheck` | PASS | `next typegen` + `tsc --noEmit`, no errors (final tree). |
| `npm run lint` | PASS | `eslint .`, no warnings/errors (final tree). |
| `npm run build` | PASS | Next 16.5.3 production build with Turbopack: compiled, TypeScript passed, pages generated 13/13; route table lists `/`, `/_not-found`, `/api/export`, `/auth/auth-error`, `/auth/confirm`, `/exercises`, `/exercises/[id]`, `/exercises/[id]/history`, `/forgot-password`, `/icon.svg`, `/login`, `/reset-password`, `/signup`, plus Proxy (Middleware). |
| `npm audit --audit-level=low` | PASS | `found 0 vulnerabilities` (ExcelJS transitive packages pinned via `overrides`). |
| `api-tests.mjs` (REST/RLS, two users + anon) | PASS 42/42 | Account login; anon denied on exercises/allowed_emails/hook; exercise CRUD constraints and RLS; archived-name reuse; cross-user isolation; automatic timestamp; range constraints for weight/reps; composite-FK rejection; bulk-insert strictly increasing timestamps; FK restrict on hard delete; allowlist table denied to authenticated. Two initial failures were corrected test-harness assumptions, not app defects (millisecond `Date.parse` truncation and assuming Dave had no sets of his own). |
| `action-tests.mjs` (Server Actions direct over HTTP) | PASS 12/12 | Unauthenticated rejected (307 `/login`, no DB change); archived exercise rejected for its owner; cross-user save/update/delete rejected; invalid weight (`-1`, `1.234`, `100000`) and reps (`0`, `2.5`, `100001`) rejected; valid save/update/delete works; invalid muscle group and blank exercise names rejected. |
| `export-tests.mjs` | PASS 27/27 | 401s, headers, single `Sets` sheet, spec columns, 9 rows/one per set, local-day numbering, Lower body/Quads mapping, numeric cells, formula prefixes, zero formulas in XML, archived and boundary/decimals included, isolation, London/Tokyo/Honolulu/invalid/missing timezone, renumbering after delete; XLSX XML inspected directly. |
| `microsecond-test.mjs` | PASS 2/2 | Sub-millisecond set ordering in both export and history UI (Dave only, rows cleaned up afterwards). |
| `download-click-test.mjs` | PASS 1/1 | Real browser click on **Download Excel** after the final build: download event, filename, valid XLSX, expected rows. |
| `bob-export-check.mjs` | PASS | Bob’s authenticated export: 200, worksheet `rowCount 1` (header only), no Carol/Dave data. |
| `responsive-qa.mjs` (headless Chrome) | PASS 33/33 | 11 routes × 3 viewports: overflow, out-of-viewport elements, palette-only colours, font loaded, no gradients/shadows, 44px controls, card styling. Screenshots visually reviewed. |
| Timezone UI checks (Playwright contexts) | PASS | Europe/London, Pacific/Honolulu, Asia/Tokyo: day headings, ordering, numbering, volume and last-session card adapted to browser timezone. |
| In-app browser end-to-end flows | PASS | Auth (signup/confirm/login/logout/forgot/reset), allowlist rejection, picker (add/rename/remove/reuse, removed list), logger (validation, add/delete, failure/retry, Saved), history (edit/delete/renumber/volume, archived), signed-out/signed-in route guards, cross-user 404s. |
| Live DB / RLS / hook queries | PASS | All 3 tables RLS on; 9 policies; grants as designed; hook `security invoker` with empty `search_path`; public schema usage only needed by `supabase_auth_admin`; `sets` has 6 columns and no stored set number/volume. |
| Secret scan and ignore check | PASS | 62 repo-candidate files scanned; no key/JWT/test-password/SMTP secret values — sensitive words appear only in documentation warnings/descriptions; `.env.local` has only the two public values and is ignored by the verified `.gitignore` rule. |

## 12. Not verified (hosted / external steps)

These items need accounts and services outside this environment. Everything that can
be prepared locally is present, and exact steps are in `README.md`.

| ID | Item | Result | Why / what is needed |
| --- | --- | --- | --- |
| N1 | Hosted Supabase project configuration: create project, apply migration, insert allowlist rows, enable the Before User Created hook, configure custom SMTP, paste the two email templates, set site/redirect URLs | NOT VERIFIED | No hosted Supabase project or credentials were available. Local equivalents (same migration, hook, templates and flows) passed; dashboard steps are documented in `README.md` §2. |
| N2 | Real email delivery through a custom SMTP provider to a real inbox | NOT VERIFIED | No SMTP provider credentials were available. Confirmation and recovery emails were delivered and followed via local Mailpit, and the token-hash templates were exercised end-to-end. |
| N3 | Push to GitHub, deploy on Vercel, and run live smoke tests against the hosted URL | NOT VERIFIED | Repository has no Git remote and no Vercel account/credentials were available. The production build passed locally; publishing and environment-variable steps are documented in `README.md` §3. |

### Verification scope notes

- Phone checks used Chromium at phone viewports (320×568, 390×844), not a physical
  handset or Safari/iOS; keypad attributes were verified in the DOM rather than by
  tapping a real on-screen keyboard.
- Access-token expiry/refresh was verified by code inspection and normal session
  persistence, not by advancing the clock past `jwt_expiry`.
- `PLAN.md` §9 records the resolved spec gaps (remove = archive, session = local day,
  numeric limits, sign-out after reset, timezone fallback, no extra features).
