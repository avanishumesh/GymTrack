# GymTrack v1 — Plan

GymTrack is a responsive, phone-first web app for logging weights, sets and reps.
One person uses it now; the data model and allowlist allow a few more people later,
all on free tiers. This plan is the implementation map for the spec; where the spec
left a choice open, the assumption is listed at the end.

## 1. Architecture

- **Next.js 16.5.3 (App Router, `src/`), React 19.3.1, TypeScript, Tailwind CSS 4.3.3.**
- **Supabase**: Postgres, Auth via `@supabase/ssr` 0.12.7 (cookie-based sessions),
  Row Level Security on every table, and a "Before User Created" Postgres auth hook.
- **Zod 4.6.7** for shared validation rules; **ExcelJS 4.4.0** for `.xlsx` export.
  `package.json` overrides pin ExcelJS's transitive `unzipper` to 0.12.5 and `uuid`
  to 11.1.1 (so `npm audit` reports 0 vulnerabilities), and `next.config.ts` marks
  `exceljs` as a server external package so its Node-only loading path works under
  Turbopack.
- **Server-only data access**: pages, Server Actions and the export Route Handler use
  the Supabase server client. No table is queried from browser code. The only
  environment variables anywhere in the app are `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; no service-role key is used or shipped.
- **Sessions**: `src/proxy.ts` (Next.js 16's renamed middleware) calls
  `supabase.auth.getClaims()` to refresh/verify the session on every request and do
  optimistic redirects. Real authorization happens again in every page, Server
  Action and Route Handler via `getClaims()` (never `getSession()` on the server)
  plus RLS in the database.
- **Deployment**: GitHub repository → Vercel; Supabase hosts Postgres/Auth.

### Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public (redirect only) | Sends signed-in users to `/exercises`, others to `/login`. |
| `/login` | Public auth page | Email + password login; status notices. |
| `/signup` | Public auth page | Email + password sign-up; rejected by auth hook unless allowlisted. |
| `/forgot-password` | Public auth page | Requests a password-reset email. |
| `/reset-password` | Auth page (needs recovery session) | Sets a new password; without a session shows an expired-link notice. |
| `/auth/confirm` | Route Handler | Exchanges email `token_hash` (or PKCE `code`) for a cookie session and redirects safely. |
| `/auth/auth-error` | Public auth page | Generic "link invalid or expired" message. |
| `/exercises` | Signed-in only | Top-down picker: Upper/Lower → muscle group → exercise; add/rename/remove; removed list; Download Excel. |
| `/exercises/[id]` | Signed-in owner | Set logger for that exercise (archived exercises redirect to their history). |
| `/exercises/[id]/history` | Signed-in owner | Local-day grouped history with edit/delete. |
| `/api/export` | Signed-in owner | Streams the user's `.xlsx` workbook; returns 401 JSON when unauthenticated. |

Signed-out visitors can only reach the auth pages, `/auth/confirm`,
`/auth/auth-error` and static assets; everything else redirects to `/login`
(API paths return 401).

## 2. Database schema (Supabase Postgres)

Migration: `supabase/migrations/20261231000000_init.sql`.

### `public.allowed_emails`

| Column | Type | Notes |
| --- | --- | --- |
| `email` | `text primary key` | Stored lowercase/trimmed (`check (email = lower(btrim(email)))`). Managed only in Supabase. |
| `created_at` | `timestamptz not null default now()` | |

### `public.exercises`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid()` | |
| `user_id` | `uuid not null default auth.uid()` | `references auth.users(id) on delete cascade` |
| `muscle_group` | `text not null` | One of the 9 built-in groups (CHECK). Category is derived, never stored. |
| `name` | `text not null` | CHECK trimmed, 1–60 characters. |
| `archived` | `boolean not null default false` | Removal sets this to true. |
| `created_at` | `timestamptz not null default now()` | |

Constraints/indexes:
- `unique (id, user_id)` so `sets` can use a composite foreign key.
- Partial unique index `(user_id, lower(name)) where archived = false`: no duplicate
  active names per user; a removed name can be reused for a new exercise.
- Index on `(user_id, archived)`.

### `public.sets`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid()` | |
| `user_id` | `uuid not null default auth.uid()` | `references auth.users(id) on delete cascade` |
| `exercise_id` | `uuid not null` | Composite FK below. |
| `weight` | `numeric not null` | CHECK `weight >= 0`, `weight <= 99999.99`, `weight = round(weight, 2)` (no silent rounding; kg, up to 2 decimals). |
| `reps` | `integer not null` | CHECK `reps > 0`, `reps <= 100000` (positive whole number). |
| `logged_at` | `timestamptz not null default clock_timestamp()` | Set automatically by the database, never supplied by the app; one row per set. |

Constraints/indexes:
- `foreign key (exercise_id, user_id) references public.exercises(id, user_id) on delete restrict`.
  A set can only reference an exercise owned by the same user, and an exercise with
  history cannot be hard-deleted.
- Indexes: `(exercise_id, logged_at, id)`, `(user_id, logged_at)`.

Set numbers and volume are **derived, never stored**. For an exercise, sets are
grouped by the viewer's local calendar day (`logged_at`), ordered chronologically
(then by `id` for a stable tie-break), and numbered 1..n within that day. Volume is
`sum(weight * reps)` for the day. `clock_timestamp()` gives each row in a multi-row
insert its own timestamp so save order is preserved.

### Built-in categories and muscle groups

| Category | Muscle groups |
| --- | --- |
| Upper body | Back, Chest, Shoulders, Arms, Abs |
| Lower body | Quads, Hamstrings, Glutes, Calves |

Defined once in TypeScript (`src/lib/muscles.ts`) and enforced by a CHECK constraint
in SQL. No exercise rows are seeded.

### Sign-up allowlist enforcement

`public.hook_restrict_signup_to_allowlist(event jsonb) returns jsonb` is a Postgres
function for Supabase Auth's **Before User Created** hook. It lowercases/trims
`event->'user'->>'email'` and looks it up in `public.allowed_emails`. A match returns
`{}` (allow); anything else returns
`{"error":{"message":"This email is not on the GymTrack allowlist.","http_code":403}}`.
It uses `set search_path = ''`, invoker rights, and explicit grants only to
`supabase_auth_admin`; `anon`/`authenticated` cannot execute it. The hook is enabled
in `supabase/config.jsonc` for local runs and must be selected in Supabase Dashboard →
Authentication → Hooks for the hosted project (the README covers this exact step).
Because Supabase Auth calls the hook before inserting into `auth.users`, calling
`/auth/v1/signup` directly with the publishable key is rejected too.

## 3. Row Level Security and grants

RLS is enabled on **all three** tables.

| Table | `anon` | `authenticated` | `supabase_auth_admin` |
| --- | --- | --- | --- |
| `allowed_emails` | No privileges, no policies | No privileges, no policies | `SELECT` grant + RLS `SELECT` policy (used only by the allowlist hook) |
| `exercises` | No privileges | `SELECT/INSERT/UPDATE/DELETE` with `user_id = (select auth.uid())` in `USING` and `WITH CHECK` | None |
| `sets` | No privileges | `SELECT/INSERT/UPDATE/DELETE` with `user_id = (select auth.uid())` in `USING` and `WITH CHECK` | None |

- Policies are scoped `to authenticated`; no `anon` policies exist.
- `EXECUTE` on the hook function is revoked from `public`, `anon`, `authenticated`
  and granted only to `supabase_auth_admin`; `USAGE` on `public` is granted to
  `supabase_auth_admin` for the hook.
- The composite FK `(exercise_id, user_id)` is a second, database-level guarantee
  that a set cannot reference another user's exercise even if application code errs.
- The app never hard-deletes exercises: removal archives (`archived = true`), and
  `on delete restrict` makes it impossible to delete an exercise that has history.
- `supabase/seed.sql` is intentionally empty/minimal (no preloaded exercises, no
  allowlist entries committed). The owner inserts allowlisted emails via the
  Supabase SQL editor/Table Editor.

## 4. Validation and security details

- **Weight**: numeric, finite, `0 <= weight <= 99999.99`, at most 2 decimal places.
  Client accepts `.` or `,` as decimal separator and normalises to `.`.
- **Reps**: positive integer (`> 0`, `<= 100000`); raw input must be digits only.
- **Exercise name**: trimmed, 1–60 characters; duplicate active names rejected with a
  friendly message (Postgres unique violation `23505` is caught).
- **Validation layers**: Zod on the client (before calling a Server Action), the same
  Zod schemas again on the server inside every Server Action, and CHECK/FK/RLS
  constraints in Postgres. Auth forms use HTML constraints plus server-side Zod
  (email format, password min 8, matching confirm password on reset).
- **Server checks**: every page, Server Action and export handler calls
  `supabase.auth.getClaims()`; actions also scope every query by `user_id` and rely
  on RLS. No action trusts a user id, user email or timestamp from the client.
- **Auth email links**: `/auth/confirm` calls `verifyOtp({ type, token_hash })` (or
  `exchangeCodeForSession` for `code` links) and only redirects to an internal path
  (`next` validated: starts with `/`, not `//`, no backslash), defaulting by flow.
- **No secrets**: `.env.local` ignored; `.env.example` lists only the two public
  Supabase values. The SMTP password, database password and any Supabase secret key
  never enter this repo or the browser bundle.
- **Excel formula safety**: every text cell passes through a sanitiser that prefixes
  `'` when the value starts with `=`, `+`, `-`, `@`, tab or carriage return (ignoring
  leading whitespace). Only strings/numbers are written; no formula objects. Text
  columns (`date`, `time`, `category`, `muscle group`, `exercise`) are sanitised;
  `set number`, `weight` and `reps` are written as numeric cells.

## 5. UI and design system

- Colours live in one place: `src/app/globals.css` as CSS custom properties
  (`--background: #11100e`, `--card: #1a1916`, `--ink: #ede8df`,
  `--muted: #a09b92`, `--line: #38352f`) mapped into Tailwind's theme;
  components use only these tokens (`bg-background`, `bg-card`, `text-ink`,
  `text-muted`, `border-line`).
- IBM Plex Mono via `next/font/google`, applied to the whole app. No gradients, no
  shadows, flat cards on warm black, borders `1px solid var(--color-line)`, rounded
  cards/buttons as in the reference.
- Phone-first: single column, `max-w` centred container, large tap targets (44px+),
  numeric keypads (`inputMode="decimal"`/`"numeric"`), wrapping text, no horizontal
  scrolling at 320px+.
- Auth pages: compact centred card with brand, title, form fields, main button and
  links to the other auth pages.
- Logged-in shell: slim top bar (brand, truncated email, Log out).
- Exercise picker: category cards → muscle-group cards → group view with add form,
  exercise links, inline rename, inline remove confirmation ("history is kept"),
  and a "Removed exercises" list linking to preserved history. Download Excel button
  sits on the picker page.
- Set logger (mirrors reference): exercise title, `GymTrack · <muscle group>`,
  compact last-session card, card of numbered rows with weight/reps fields and
  delete button, outlined `+ Add set`, solid `Save`, status text `Saved` only after
  the database confirms; on error the draft stays intact with a retry.
- History: exercise title, newest local day first; each day card shows date, total
  volume and every set as `weight kg × reps` with inline edit and delete (with
  confirmation). Stacked cards everywhere, including desktop.

## 6. Excel export

`GET /api/export?tz=<IANA timezone>` (called by the "Download Excel" button, which
reads `Intl.DateTimeFormat().resolvedOptions().timeZone`):

1. Verify claims; 401 JSON if absent.
2. Query the user's sets joined to their exercises (`sets` filtered by `user_id`,
   RLS applies; exercise name/group needed). Export includes archived exercises so
   history is complete.
3. Group rows by local calendar day in the supplied/validated timezone (fallback
   UTC), assign derived set numbers per exercise/day, and sort chronologically.
4. Write one worksheet (`Sets`) with columns `Date`, `Time`, `Category`,
   `Muscle group`, `Exercise`, `Set number`, `Weight (kg)`, `Reps`. Date `YYYY-MM-DD`,
   time `HH:mm` (24h) in the user's timezone. Text cells sanitised as above; numeric
   cells are numbers.
5. Return `Content-Type:
   application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
   attachment filename `gymtrack-export-YYYY-MM-DD.xlsx`, `Cache-Control: no-store`.

No emailing, charts, offline sync, sharing, native app or admin UI is built.

## 7. File structure

```text
GymTrack/
├─ .env.example                 # the two public Supabase values only
├─ .gitignore                   # ignores .env*, keeps .env.example
├─ PLAN.md                      # this file
├─ README.md                    # setup, SMTP, GitHub, Vercel, verification
├─ CHECKLIST.md                 # final checklist with PASS/FAIL evidence
├─ package.json                 # scripts: dev, build, start, lint, typecheck
├─ next.config.ts               # ExcelJS external + Tailwind Turbopack CSS loader
├─ tsconfig.json, eslint.config.mjs, next-env.d.ts
├─ public/                      # optional static assets (empty; icons live in src/app)
├─ supabase/
│  ├─ config.jsonc              # local stack, hook, email confirmation, templates
│  ├─ seed.sql                  # empty by design
│  ├─ templates/confirmation.html
│  ├─ templates/recovery.html
│  └─ migrations/20261231000000_init.sql
└─ src/
   ├─ proxy.ts                  # Next 16 proxy: session refresh + route guard
   ├─ app/
   │  ├─ layout.tsx, globals.css, page.tsx, not-found.tsx
   │  ├─ (auth)/login/page.tsx
   │  ├─ (auth)/signup/page.tsx
   │  ├─ (auth)/forgot-password/page.tsx
   │  ├─ (auth)/reset-password/page.tsx
   │  ├─ auth/confirm/route.ts
   │  ├─ auth/auth-error/page.tsx
   │  ├─ (app)/layout.tsx
   │  ├─ (app)/exercises/page.tsx
   │  ├─ (app)/exercises/[id]/page.tsx
   │  ├─ (app)/exercises/[id]/history/page.tsx
   │  └─ api/export/route.ts
   ├─ components/
   │  ├─ app-header.tsx, ui.ts
   │  ├─ auth/{auth-shell,login-form,signup-form,forgot-password-form,reset-password-form}.tsx
   │  ├─ exercises/{exercise-picker,download-excel-button}.tsx
   │  ├─ sets/{set-logger,last-session-card}.tsx
   │  └─ history/history-view.tsx
   └─ lib/
      ├─ supabase/{server,proxy}.ts, database.types.ts
      ├─ auth.ts               # getAuthUser / requireUser (getClaims)
      ├─ request-origin.ts     # builds email redirect origin from request headers
      ├─ muscles.ts            # 2 categories, 9 muscle groups, labels
      ├─ validation.ts         # shared Zod schemas (client + server)
      ├─ numbers.ts            # parse/format weight & reps inputs
      ├─ history.ts            # local-day grouping, derived numbers/volume, labels
      ├─ export.ts             # ExcelJS workbook + formula-safe text sanitiser
      ├─ data.ts, action-types.ts
      └─ actions/{auth,exercises,sets}.ts   # Server Actions with auth + Zod
```

## 8. Build order and verification gates

Each phase ends with `npm run typecheck`, `npm run lint`, and `npm run build`; all
must pass before the next phase starts.

1. **Phase 1 — Auth, database and RLS + design foundation**
   Local Supabase init/config/migration/templates, generated DB types, Tailwind
   tokens + IBM Plex Mono, Supabase server/proxy clients, `proxy.ts`, login/signup/
   forgot/reset/logout, `/auth/confirm`, auth error page, protected shell, DB
   constraints/RLS/hook. Verify with local stack: allowlisted signup + confirmation
   + login; non-allowlisted rejected via UI and direct `/auth/v1/signup`; logout;
   forgot/reset; signed-out redirects/401; SQL checks that anon cannot read/write.
2. **Phase 2 — Exercise selection**
   Built-in category/muscle-group flow, per-user add/rename/remove (archive),
   removed-exercises list with history links, Download Excel button shell.
   Verify two accounts cannot see/change each other's exercises via UI, Server
   Actions and direct REST calls; no seeded exercises; 9 groups in correct categories.
3. **Phase 3 — Set logger**
   Set logger with prefill, auto-number, renumber on delete, numeric keypads,
   timestamping via DB, last-session card, server-confirmed Saved state, error
   retention/retry. Verify valid + invalid input (client, server, DB), delete
   renumbering, timestamps, saving, last-session display, atomic failure behaviour.
4. **Phase 4 — History**
   History route grouped by local day (newest first), sets + derived volume,
   inline edit/delete with validation and confirmation; archived history reachable.
   Verify local-day grouping (including timezone edge cases), edits, deletes,
   archived exercise retains history and cannot log new sets.
5. **Phase 5 — Excel export**
   `GET /api/export` authenticated, ExcelJS workbook, formula sanitisation,
   timezone-aware date/time, Download Excel button. Verify workbook columns, rows,
   numeric cells, no formula XML, malicious exercise name stays text, 401 when
   signed out, only current user's data (two accounts), download on phone/desktop.
6. **Final verification**
   Local Supabase + production build (`npm run start`) browser checks on phone
   (320/390px) and desktop (1440px) viewports: no sideways scrolling, reference
   styling/font/colours, full flows for two allowlisted test users, RLS checks with
   anon/user JWTs via REST, secret scan of tracked files, `npm audit` review, README
   walkthrough, complete `CHECKLIST.md`.

## 9. Assumptions (spec gaps resolved simply)

1. **Remove = archive.** The UI never hard-deletes an exercise; removed exercises
   disappear from category/muscle-group lists and cannot receive new sets, but stay
   under "Removed exercises" so their history is reachable and exported. A removed
   name may be reused for a new active exercise.
2. **Session = local calendar day.** History groups by local day as specified; "last
   session" is the most recent local day with sets for that exercise, and derived
   set numbers are 1..n within that exercise/day. This needs no schema change for
   future charts (raw `weight`, `reps`, `logged_at` remain available).
3. **Logger starts with one row.** It is numbered `1`; reps start blank and weight is
   prefilled from the last set of the last session (if any) to reduce taps. `+ Add set`
   appends the next row with the previous row's weight. After a confirmed Save the
   draft resets to one row numbered `1`, prefilled from the set just saved, while
   `Saved` is shown; editing or adding a row starts the next draft.
4. **Numeric limits** are `0–99999.99` kg (≤2 decimals) and whole-number reps
   `1–100000`; names 1–60 characters; password at least 8 characters. These are
   validation bounds, not fitness advice.
5. **Auth emails use token-hash links** (`/auth/confirm?token_hash=…&type=…&next=…`)
   so confirmation/reset work in any browser; templates must be pasted into
   Supabase (and are provided as files). The route also accepts PKCE `code` links.
6. **Allowlist is dashboard-managed**; there is no admin UI. Enabling the auth hook
   is a one-time Supabase Dashboard setting (and is pre-enabled in local config).
7. **Reset password signs the user out** after a successful update, then shows a
   success notice on `/login` so the new password is used to log in again.
8. **Excel timezone** comes from the browser's IANA timezone; invalid/missing
   timezones fall back to UTC. The export always contains all of the owner's sets,
   including archived exercises.
9. **No extra features**: no charts, emailing, sharing, offline sync, native app,
   admin panel, or account deletion UI.
