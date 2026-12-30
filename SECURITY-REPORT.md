# Security review: G-Force platform, 16 Dec 2026

> **Database changed to MariaDB (30 Dec 2026).** The review below was done on the PostgreSQL version. What differs now: there is no row-level security (the app's database user can read every table, so access control rests on the app), and the audit log is protected by two triggers and a foreign key that refuses TRUNCATE. A database user who can alter tables can remove all three. The test suite was re-run on MariaDB 10.11.

Stack: Next.js 15.5.31 (App Router), React 19, TypeScript, Postgres (node-postgres; embedded PGlite for local development and tests only), zod, argon2id, TOTP.
Standard: OWASP ASVS 5.0 Level 2 (staff sign-in, audit log and tamper-resistance are built to the higher end because the system handles emergencies and personal data).
Scope: the repository as received (`G-Force-main.zip`) and everything added in this change. Run against a local instance only.
Not covered: the production host and network, the SMS provider (not chosen yet), a penetration test by an independent licensed tester, the legal review, accessibility, load testing.

## Findings (highest first)

### [Critical] Next.js 14.2.35 had unpatched critical vulnerabilities
- Where: `package.json`
- Problem: The latest 14.x release has published advisories that include unauthenticated remote code execution (on some hosts), request forgery, denial of service and cache poisoning. The fixes exist only in 15.5.x and later, so staying on 14 was not an option.
- Fix: Upgraded to Next 15.5.31 and React 19.3.1, with exact version pins, and overrode Next's bundled PostCSS. The existing code needed no changes to type-check.
- Proof: `npm audit --omit=dev` reports 0 vulnerabilities. `npm run audit:deps` runs in CI.

### [High] No authentication or authorisation existed (everything was a front-end mock)
- Where: whole application; `LoginForm.tsx` accepted three hard-coded passwords and set no session.
- Problem: Anyone could open any page. The demo passwords and a "demo credentials" panel were shipped in the browser bundle.
- Fix: Real server-side authentication and authorisation (see "What was built"). Demo passwords and the panel are removed. Development accounts get random passwords written to a git-ignored file.
- Proof: `tests/security.test.ts` (37 tests): no session means 401 on every protected route, clients cannot reach staff routes, clients cannot read or change other clients' bookings or alerts (404, not 403, so existence is not revealed), operators cannot manage users, guards or the audit log, forged and malformed cookies are rejected.

### [High] A `.env` file is committed to the repository
- Where: `.env` (repo root), not in `.gitignore`.
- Problem: Secrets in git history stay available to everyone with access to the repository, even after deletion. The file names keys for OpenAI, Gemini, Anthropic, Perplexity, Stripe, Google Analytics and AdSense. The values looked like placeholders, but I did not print or test them.
- Fix: `.env` and `.env.*` are git-ignored (except `.env.example`). `apply-and-push.cmd` removes the file from tracking.
- Proof: `git ls-files .env` returns nothing after the change.
- Decision needed: see "Secrets to rotate".

### [High] A personal-data collection form that breaks the agreed data rule
- Where: `GuardRegistrationModal.tsx` (removed).
- Problem: It collected national ID, date of birth, address, firearm permit and ID photos, which the team agreed not to keep, and which would trigger heavier duties under the Data Protection Act.
- Fix: Replaced with name, phone, role and site only. The server rejects any other field.
- Proof: test "rejects ... unknown keys"; schema `guards` has no such columns.

### [High] Build settings hid problems and exposed source
- Where: `next.config.mjs`
- Problem: `typescript.ignoreBuildErrors` and `eslint.ignoreDuringBuilds` were on, so type and lint errors never stopped a deploy; `productionBrowserSourceMaps` published the readable source to every visitor; remote image hosts (Unsplash) were allowed.
- Fix: All three removed or turned off. `poweredByHeader` is off. CI runs typecheck, lint, tests, audit and build.
- Proof: `npm run typecheck`, `npm run lint`, `npm run build` pass.

### [Medium] `package-lock.json` was git-ignored
- Problem: Every install could pick different dependency versions, so a poisoned release could slip in unseen.
- Fix: Removed from `.gitignore`; the lockfile ships in this change; CI uses `npm ci`.

### [Medium] Junk and large caches tracked in the repository
- Where: `.next-fresh/` (62 MB), `.npm-cache/` (239 MB), duplicate and misspelt config files (`.eslintric.json`, `.prettieringnore`, `image-host.config.mjs`).
- Fix: Untracked and git-ignored; duplicates deleted.

### [Medium] Mock data from another country in a Zambian product
- Problem: South African suburbs and "R" currency throughout, hard-coded names ("John Sichula"), a hard-coded "2 Emergencies" badge, "Armed Response" which is out of scope.
- Fix: All screens now use real data from the API, in kwacha (with a dollar estimate at K20 to $1).

### [Low] No security headers
- Fix: `src/middleware.ts` sets a nonce-based Content-Security-Policy (`script-src 'self' 'nonce-…' 'strict-dynamic'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`), HSTS in production, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (location only from this site; camera, microphone and payment off), cross-origin isolation headers, and `no-store` on signed-in pages and every API response.
- Proof: headers checked with curl against a running instance; pages render and scripts run in headless Chrome with the policy on (no policy violations logged).

## What was built (security-relevant parts)

- Passwords: argon2id (19 MiB, 2 passes). A 12 to 128 character minimum, with a list of common passwords refused. Same message and similar timing for unknown email and wrong password. Lockout: 5 failures per account and 30 per source address per 15 minutes. Lockout applies to unknown emails too, so it does not reveal which accounts exist.
- Sessions: 32 random bytes, only the SHA-256 is stored. `HttpOnly`, `SameSite=Lax`, `Secure` and the `__Host-` prefix in production. Staff: 12 h absolute, 60 min idle. Clients: 7 days absolute, 24 h idle. A password change ends other sessions. Disabling a user ends their sessions.
- Two-step sign-in (staff): TOTP (RFC 6238, checked against the official test vector), a code cannot be used twice, 5 wrong codes lock it, the secret is encrypted at rest (AES-256-GCM), 8 single-use recovery codes stored only as hashes. Staff with only a password get a "finish signing in" response from every endpoint.
- Authorisation: one role-to-capability table; every API route declares its capability; ownership is checked on every record from the session, never from a client-sent id; strict schemas reject unknown fields, so a client cannot set `status`, `role`, `client_id` or similar.
- Cross-site requests: state-changing requests must come from the app's own origin (checked on `Origin`, with `Sec-Fetch-Site` as a fallback), JSON only, 32 KB body limit.
- Data layer: parameterised queries only. Tables have row-level security enabled and the `anon` and `authenticated` roles are revoked, so using Supabase as plain Postgres exposes nothing through its public API.
- Audit log: every sign-in, failure, lockout, booking and alert change, user change and export. The table rejects update, delete and truncate even for someone with direct database access (tested on real Postgres 16). Passwords, tokens and codes are never written to it.
- Emergency abuse limits: one open alert per client (repeat presses return the same alert), at most 5 per 10 minutes, bookings at most 10 per hour.
- Escalation: an alert not acknowledged within 60 seconds is queued by SMS to on-call supervisors and admins, once, and logged. The SMS sender is a stub until a provider is chosen.
- CSV exports: spreadsheet formula injection neutralised (cells starting with `=`, `+`, `-`, `@` are prefixed), supervisors and admins only, every export logged.
- Production fails closed: the server will not start without `DATABASE_URL`, `APP_ORIGIN` and a non-development `APP_ENCRYPTION_KEY`.
- Errors are generic with a request id; stack traces and SQL are never sent to the browser (tested).

## How it was checked

- 37 automated tests (`npm test`), run on the embedded database and again on a real Postgres 16 instance: both pass.
- `npm run typecheck`, `npm run lint`, `npm run build`: pass. `npm audit --omit=dev`: 0 vulnerabilities.
- `db:migrate` and `user:create` run against real Postgres 16.
- A full flow in headless Chrome: sign-in, two-step enrolment through the real screens, control-room actions, reports. Screenshots reviewed.
- Secret scan of the delivered files for common key formats: nothing found.

## Needs the user's decision

1. Hosting route. The Data Protection Act says personal data must be stored on servers in Zambia. Until the host is chosen, `DATABASE_URL` points to whatever Postgres you choose. This build does not use Supabase Auth; Supabase can only be used as a plain Postgres database.
2. SMS provider (quotes pending). Until then no real SMS is sent, so the 60-second escalation is not live. Do not run a pilot without it.
3. Session lengths (staff 12 h absolute / 60 min idle, clients 7 days / 24 h) can be shortened.
4. Email verification and "forgot password" need an email or SMS service. Until then a forgotten client password has to be reset by someone with database access. Staff passwords can be reset by an admin on the Staff accounts screen.
5. An independent security test by a licensed provider (the Cyber Security Act requires a licence) before real clients use it.

## Secrets to rotate

- Anything that was ever real in the committed `.env`: OpenAI, Gemini, Anthropic, Perplexity, Stripe, Google Analytics, AdSense keys. If they were only placeholders, nothing to rotate. The values remain in git history either way; if any were real, rotate them and consider rewriting history.
- Nothing else: no real secret was created or stored in this change.

## Residual risk and next steps

- Lazy escalation: the control-room screen and the `/api/internal/escalate` endpoint trigger escalation. In production a scheduler must call the endpoint every minute, or an alert at 3 a.m. with nobody watching the screen would not be escalated.
- The GitHub Actions steps use version tags, not commit SHAs, because commit SHAs could not be looked up from here. Pin them (instructions are in the workflow file).
- Remaining `npm audit` notes are development-only (the ESLint 8 toolchain); none ship to production.
- Rate limiting is stored in the database and keyed on the address in `X-Forwarded-For`. Put the app behind a proxy that sets that header and strips client-supplied values, and add edge rate limiting.
- PDF export uses the browser's print. A server-side PDF is not built.
- The `pg` TLS path (`DATABASE_SSL=require`) could not be tested here; test it against the real host.
- No malware scanning, no file uploads exist (none are accepted).
- Backups, monitoring and the incident process are written down in `docs/OPERATIONS.md` but nobody has done them yet.
- Legal review is outstanding. Test data only until it is complete.
