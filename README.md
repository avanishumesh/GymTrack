# GymTrack

GymTrack is a phone-first weight, set and rep logger. Pick a category → muscle
group → exercise, log sets with a numeric keypad, review history grouped by local
day, and download your own data as an Excel workbook.

The v1 scope is deliberately small: authentication, a per-user exercise picker,
the set logger, history and Excel export. There are no charts, no sharing, no
offline sync, no native app, no admin panel and no emailing of exports.

This README covers:

1. [Local setup with Supabase (Docker)](#1-local-setup-with-supabase-docker)
2. [Hosted Supabase setup (dashboard steps)](#2-hosted-supabase-setup-dashboard-steps)
3. [GitHub and Vercel deployment](#3-github-and-vercel-deployment)
4. [Environment variables](#4-environment-variables)
5. [Database, auth and security model](#5-database-auth-and-security-model)
6. [Scripts and project layout](#6-scripts-and-project-layout)
7. [Verification and limitations](#7-verification-and-limitations)

---

## 1. Local setup with Supabase (Docker)

This is the fastest way to run the whole app and is how it was verified.

### Prerequisites

- Node.js 24.19 (minimum 20.9) and npm
- Docker Desktop (for the local Supabase stack)
- The Supabase CLI. Commands below use `npx supabase`; the stack was verified
  with CLI 3.8.0. To pin that version use `npx supabase@3.8.0 ...`.

### Steps

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start the local Supabase stack**

   ```bash
   npx supabase start
   ```

   The first run pulls Docker images. It applies
   `supabase/migrations/20261231000000_init.sql` and the intentionally empty
   `supabase/seed.sql`. Local services:

   | Service | URL |
   | --- | --- |
   | API (Supabase URL) | `http://127.0.0.1:54321` |
   | Studio / SQL editor | `http://127.0.0.1:54323` |
   | Mailpit (catches all emails) | `http://127.0.0.1:54324` |
   | Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |

   Unlike a default Supabase init, `supabase/config.jsonc` already enables the
   **Before User Created** allowlist hook, requires email confirmation, and
   loads the two GymTrack email templates. Emails are captured by Mailpit, not
   sent anywhere.

3. **Create `.env.local`**

   Run `npx supabase status` and copy the **publishable key** shown there (some
   CLI versions label it "anon key"; never copy the secret/service_role key).

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...from_supabase_status...
   ```

   `.env.local` is gitignored. `.env.example` is the committed template and
   lists only these two public values.

4. **Allowlist your email locally**

   No allowlist rows or exercises are committed. Insert your email (trimmed,
   lowercase) through Studio at `http://127.0.0.1:54323`, or:

   ```bash
   docker exec supabase_db_gymtrack psql -U postgres -d postgres -c \
     "insert into public.allowed_emails (email) values ('you@example.com') on conflict (email) do nothing;"
   ```

   If Docker container discovery is unavailable, use `npx supabase db` or
   Studio's SQL editor with the same SQL.

5. **Run the app**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

6. **Test the email flows**

   - Sign up at `/signup` with an allowlisted email.
   - Open `http://127.0.0.1:54324` (Mailpit), open the confirmation email, and
     follow the link. It goes to `/auth/confirm?token_hash=...&type=email&next=%2Fexercises`,
     confirms the account, signs you in and lands on `/exercises`.
   - Signing up with an email that is **not** in `allowed_emails` shows
     "This email is not on the GymTrack allowlist." and creates no auth user.
     Calling `/auth/v1/signup` directly with the publishable key is rejected
     with HTTP 403 by the same database hook.
   - Use "Forgot password?" to request a reset email. The recovery link goes
     to `/auth/confirm?...&type=recovery&next=%2Freset-password`; after saving a
     new password you are signed out and redirected to `/login?reset=1`.

7. **Reset local data when needed**

   ```bash
   npx supabase db reset
   ```

   This re-applies the migration and empty seed. It removes local test users
   and allowlist rows too. Stop the stack with `npx supabase stop` (add
   `--no-backup` to discard local volumes).

Local-only notes:

- Local Supabase is configured in `supabase/config.jsonc` (JSON-with-comments
  format). It sets the site URL to `http://localhost:3000` and allows
  `http://localhost:3000/auth/confirm` as a redirect URL.
- The local hook function is `public.hook_restrict_signup_to_allowlist`, enabled
  under `auth.hook.before_user_created`.
- The local confirmation and recovery templates are in `supabase/templates/`.

---

## 2. Hosted Supabase setup (dashboard steps)

These steps are **not automatic** from this repository: the hosted project
needs the migration and dashboard settings applied once. Exact menu labels can
shift slightly in Supabase's dashboard; the setting names are stable.

1. **Create the project** in the Supabase dashboard and wait for it to become
   healthy. From **Project Settings → API Keys** (or Connect), copy the
   **Project URL** and the **Publishable key**. Do not use the secret key or
   `service_role` key in this app.

2. **Apply the database migration**

   Either paste the full contents of
   `supabase/migrations/20261231000000_init.sql` into the dashboard **SQL
   Editor** and run it, or link the CLI and push:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

   The migration creates `allowed_emails`, `exercises` and `sets`, enables RLS
   with own-data-only policies, creates the allowlist hook function and its
   grants. `supabase/seed.sql` is intentionally empty; there are no preloaded
   exercises.

3. **Add allowlisted emails** in SQL Editor (or Table Editor → `allowed_emails`):

   ```sql
   insert into public.allowed_emails (email)
   values ('you@example.com')
   on conflict (email) do nothing;
   ```

   Emails must be lowercase and trimmed; the table's CHECK constraint enforces
   it. `allowed_emails` has RLS enabled with no privileges for `anon` or
   `authenticated`, so the app and its users can never read or edit it. Manage
   it only in the dashboard.

4. **Enable the Before User Created hook**

   Go to **Authentication → Hooks** (or Auth Hooks), choose **Before User
   Created**, select the Postgres function
   `public.hook_restrict_signup_to_allowlist` in schema `public`, and enable
   it. The migration already revoked execute from `public`/`anon`/
   `authenticated` and granted it only to `supabase_auth_admin`.

   Verify the hook is active: sign up with a non-allowlisted address. The
   response must be HTTP 403 with "This email is not on the GymTrack
   allowlist." and no user should appear under Authentication → Users. If a
   user is created instead, the hook is not enabled.

5. **Configure custom SMTP**

   Go to **Authentication → Emails → SMTP Settings** and enable custom SMTP
   with your provider (host, port, username, password, sender email and sender
   name). Keep these credentials only in the Supabase dashboard — never in this
   repository, `.env.local`, or Vercel environment variables.

   Supabase Free-plan note: projects created on or after **3 June 2026** cannot
   edit email templates until custom SMTP is enabled. Configure SMTP before
   step 6. Supabase's built-in SMTP is rate-limited and not intended for
   production email delivery.

6. **Paste the email templates**

   Still under **Authentication → Emails**:

   - **Confirm signup**: subject `Confirm your GymTrack email`; paste the HTML
     from `supabase/templates/confirmation.html`.
   - **Reset password** (recovery): subject `Reset your GymTrack password`;
     paste the HTML from `supabase/templates/recovery.html`.

   Both templates deliberately build links of the form
   `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=...&next=...`, so the
   app's `/auth/confirm` Route Handler can verify the token in any browser and
   then redirect to the right internal page. Do not switch these to Supabase's
   default `{{ .ConfirmationURL }}` links: the default flow uses a different
   fragment/callback shape that `/auth/confirm` does not rely on.

7. **Set the site URL and redirect URLs**

   Go to **Authentication → URL Configuration**:

   - **Site URL**: `https://<your-production-domain>`
   - **Redirect URLs**: add `https://<your-production-domain>/auth/confirm`

   For local development against the same hosted project, also add
   `http://localhost:3000/auth/confirm`. If you test on changing Vercel preview
   URLs, add each `https://<preview>.vercel.app/auth/confirm` (or use the stable
   production domain). The app sends `emailRedirectTo` / `redirectTo` as
   `<origin>/auth/confirm`; Supabase's redirect allowlist is the final guard.

8. **Check the hosted auth settings**

   - Email provider enabled, "Confirm email" enabled.
   - Minimum password length 8 (matches the app's validation).
   - Anonymous sign-ins disabled.

After these steps, set the same two public variables in Vercel (next section)
and deploy.

---

## 3. GitHub and Vercel deployment

This repository was prepared locally and is not already pushed to GitHub or
deployed. To publish it:

1. **Review what will be committed**

   `.gitignore` excludes `node_modules`, `.next`, `.env*` (except
   `.env.example`), `supabase/.temp`, `supabase/.branches`, `*.tsbuildinfo` and
   `next-env.d.ts`. Confirm `.env.local` is not staged. If Git is not
   initialized yet:

   ```bash
   git init
   git add .
   git status
   git commit -m "Build GymTrack v1"
   ```

2. **Push to GitHub**

   Create an empty GitHub repository (for example `gymtrack`) and push:

   ```bash
   git branch -M main
   git remote add origin https://github.com/<you>/gymtrack.git
   git push -u origin main
   ```

3. **Import the repository into Vercel**

   - New Project → import the GitHub repository. Framework preset: Next.js.
     Build command `npm run build`; install command `npm install`.
   - Add environment variables for **Production**, **Preview** and
     **Development**:

     | Name | Value |
     | --- | --- |
     | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
     | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |

   - Do not add database passwords, Supabase secret/service_role keys, or SMTP
     credentials to Vercel. The app never needs them.
   - Deploy.

4. **Point Supabase at the deployed URL**

   In Supabase **Authentication → URL Configuration**, set the Site URL to the
   production Vercel URL and add
   `https://<your-production-domain>/auth/confirm` to Redirect URLs. Then test
   signup, confirmation, login, forgot password and reset password on the
   deployed site.

5. **Smoke-test after deploy**

   Use an allowlisted email to sign up, confirm via the real email, add an
   exercise, save sets, view history, and click **Download Excel** on a phone
   and on desktop.

---

## 4. Environment variables

Only two variables exist. Both are public (shipped to the browser by design):

| Variable | Where to find it | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project Settings → API / Connect | `http://127.0.0.1:54321` locally |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Project Settings → API Keys | Starts with `sb_publishable_`; safe in browser |

`NEXT_PUBLIC_*` values are embedded in client JavaScript, so never put a
Supabase secret key, `service_role` key, database password, or SMTP password in
them. The app creates its Supabase clients with only these two values and uses
the signed-in user's session plus RLS for data access.

`.env.example` documents the two names. Copy it to `.env.local` for local
development; `.env.local` is ignored by Git.

---

## 5. Database, auth and security model

- **Tables** (`supabase/migrations/20261231000000_init.sql`):
  - `allowed_emails (email pk, created_at)` — dashboard-managed signup allowlist.
  - `exercises (id, user_id, muscle_group, name, archived, created_at)` —
    muscle group is one of the 9 built-in groups (`Back`, `Chest`, `Shoulders`,
    `Arms`, `Abs`, `Quads`, `Hamstrings`, `Glutes`, `Calves`); category (Upper
    body / Lower body) is derived in the app, never stored. A partial unique
    index prevents duplicate active names per user; a removed name can be
    reused.
  - `sets (id, user_id, exercise_id, weight, reps, logged_at)` — one row per
    set. `logged_at` defaults to `clock_timestamp()` in the database and is
    never sent by the client. Set numbers and daily volume are derived, never
    stored. A composite foreign key `(exercise_id, user_id)` ensures a set can
    only reference an exercise owned by the same user, and `on delete restrict`
    prevents hard-deleting an exercise that has history.
- **Remove = archive.** Removing an exercise sets `archived = true`; it
  disappears from logging and active lists, stays under "Removed exercises"
  with links to its preserved history, is still editable/deletable in history
  and included in exports, and cannot receive new sets (checked in the UI,
  the Server Action and the page).
- **RLS on every table.** `exercises` and `sets` have four policies each
  (`select`, `insert`, `update`, `delete`) scoped to `auth.uid() = user_id` for
  `authenticated` only. `allowed_emails` has no grants for `anon` or
  `authenticated`; only `supabase_auth_admin` has `select` for the hook. `anon`
  has no table privileges.
- **Allowlist hook.** `public.hook_restrict_signup_to_allowlist` is a Before
  User Created auth hook (security invoker, empty `search_path`, execute only
  for `supabase_auth_admin`). It runs before a row is inserted into
  `auth.users`, so direct `/auth/v1/signup` calls are rejected too.
- **Session handling.** `src/proxy.ts` (Next.js 16 Proxy) refreshes Supabase
  cookies and does optimistic redirects. Every page, Server Action and the
  export Route Handler independently verifies the session with
  `supabase.auth.getClaims()`; data queries are also scoped by `user_id` and
  protected by RLS.
- **Validation.** Weight: `0` to `99999.99` kg with at most 2 decimals (a comma
  decimal separator is accepted and normalised). Reps: whole number `1` to
  `100000`. Names: trimmed, 1–60 characters. The same rules run in the browser
  (Zod), again in the Server Action (Zod), and as Postgres CHECK constraints.
- **Auth emails.** Links go through `/auth/confirm`, which verifies the
  `token_hash` with `verifyOtp` (or exchanges a PKCE `code`), validates that
  `next` is a safe internal path, and redirects. Confirmation lands on
  `/exercises`; recovery lands on `/reset-password`. Updating the password
  signs out the recovery session and redirects to `/login?reset=1`.
- **Excel export safety.** `GET /api/export` checks claims (401 JSON when
  signed out), reads only the current user's sets (including archived
  exercises), and returns a single `Sets` sheet with columns `Date`, `Time`,
  `Category`, `Muscle group`, `Exercise`, `Set number`, `Weight (kg)`, `Reps`.
  Text cells are prefixed with an apostrophe if they start with `=`, `+`, `-`,
  `@`, tab or carriage return (including after leading whitespace), invalid XML
  control characters are stripped, and only plain strings/numbers are written —
  no formulas. `Set number`, weight and reps are numeric cells. Date/time use
  the browser's IANA timezone passed as `?tz=`; missing/invalid timezones fall
  back to UTC. The filename is `gymtrack-export-YYYY-MM-DD.xlsx` in that local
  timezone.
- **Dependencies.** `package.json` overrides ExcelJS's transitive `unzipper`
  (0.12.5) and `uuid` (11.1.1) to clear known audit findings; `npm audit`
  reports 0 vulnerabilities. `next.config.ts` marks `exceljs` as a server
  external package so its Node-only code is loaded with native `require` under
  Turbopack.

---

## 6. Scripts and project layout

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | Next type generation + TypeScript check |
| `npm run lint` | ESLint |

Key files:

```text
PLAN.md                     Implementation plan and design decisions
CHECKLIST.md                Requirement-by-requirement verification with evidence
supabase/migrations/        Schema, RLS, grants and allowlist hook SQL
supabase/config.jsonc       Local Supabase stack, hook, templates and auth config
supabase/templates/         Confirmation and recovery email HTML
src/proxy.ts                Next 16 Proxy: session refresh + route guards
src/app/(auth)/             Login, signup, forgot password, reset password
src/app/auth/confirm/       Email token-hash confirmation Route Handler
src/app/(app)/exercises/    Picker, set logger, history pages
src/app/api/export/         Excel export Route Handler
src/lib/actions/            Server Actions (auth, exercises, sets)
src/lib/export.ts           ExcelJS workbook + formula-safe text sanitiser
src/lib/history.ts          Local-day grouping, derived numbers/volume
src/app/globals.css         The single place defining the colour palette
```

No preloaded exercises exist. No test users or allowlist rows are committed.

---

## 7. Verification and limitations

`CHECKLIST.md` records each requirement as PASS / FAIL / NOT VERIFIED with the
evidence. Summary of what was verified locally:

- `npm run typecheck`, `npm run lint`, `npm run build` and `npm audit` (0
  vulnerabilities).
- Local Supabase stack with the hook enabled: non-allowlisted UI and direct
  API signup rejected (403); allowlisted signup → Mailpit confirmation link →
  signed in; login, logout, forgot password, recovery link, password update,
  old-password rejection and new-password login.
- REST/RLS checks across two users (42/42 checks; verification scripts kept
  outside the repo): anon denied, own-data-only access, cross-user reads/writes
  rejected, composite-FK protection, DB range constraints, archived-name reuse,
  history-preserving remove, no access to `allowed_emails`.
- Server Action checks sent directly over HTTP (12/12): unauthenticated requests
  rejected, archived exercises rejected for their owner, cross-user
  saves/edits/deletes rejected, invalid weight/reps/name/muscle group rejected.
- Export end-to-end (27/27 checks): 401s, headers, sheet name, one row per set,
  derived numbering, numeric cells, formula-like names kept as text with a
  leading apostrophe, no `<f>` elements in the XLSX XML, archived exercises
  included, timezone-dependent dates/times/filenames (London, Tokyo, Honolulu,
  invalid/missing → UTC), isolation between users, empty export for a new user.
  A targeted 2/2 check confirms sets less than a millisecond apart keep their
  order in both the export and the history view, and a real browser click on
  **Download Excel** saved `gymtrack-export-2026-12-31.xlsx`.
- Browser flows on the production build: exercise add/rename/remove/reuse,
  removed-history link, logger validation, add-set prefill, row delete
  renumbering, failed-save draft retention and retry, `Saved` confirmation,
  last-session card, history day grouping/volume/edit/delete/renumbering,
  archived history edit/delete, and day grouping in London, Honolulu and Tokyo
  browser timezones.
- Responsive/design audit at 320px, 390px and 1440px across 33 page/viewport
  combinations: no horizontal overflow, no out-of-viewport elements, palette
  colours only, IBM Plex Mono loaded, no gradients/box-shadows/text-shadows,
  buttons/inputs meeting the 44px tap-target minimum.

Not verified here (hosted/external steps):

- Creating the hosted Supabase project and clicking through its dashboard
  (migration, allowlist, hook enablement, custom SMTP, templates, redirect
  URLs). The SQL, templates and exact steps are provided above.
- Delivering real email through a custom SMTP provider; only local Mailpit
  delivery, confirmation and recovery links were exercised.
- Pushing to GitHub or deploying to Vercel, and testing against the live
  `https://<project-ref>.supabase.co` project. The repository is ready for
  those steps.
