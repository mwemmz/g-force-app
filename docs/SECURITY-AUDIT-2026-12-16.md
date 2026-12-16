# Security audit record: g-force-app, 2026-12-16

Target: OWASP ASVS 5.0 Level 2. Method: `sec_audit.py` first pass (100 files), each candidate read and triaged, `npm audit --omit=dev`, the in-repo test suite (37 tests, run on embedded Postgres and on real Postgres 16).

| Candidate | Rule | Verdict | Action |
|---|---|---|---|
| `package.json` without lockfile | DEP-NOLOCK | False positive: `package-lock.json` is committed and used by `npm ci`. | None (scanner still flags it). |
| `Math.random()` in `src/server/auth.ts` | JS-WEAKRAND | Not a secret (2% chance to prune old login-attempt rows), but replaced with `crypto.randomInt` to keep the scan clean. | Fixed. |
| CI actions not pinned to SHA | CI-UNPINNED | True (Low). | Fixed: `actions/checkout` and `actions/setup-node` pinned to full SHAs (v4.4.0). |

Before -> after (baseline compare): 0 new, 1 resolved by code, 1 false positive unchanged. The 2 pinning candidates were hidden low-confidence and are now gone.

Dependencies: `npm audit --omit=dev` found 0 vulnerabilities. Dev-only advisories remain in the eslint 8 chain.

Also run: zizmor (offline) on the CI workflow, no findings; detect-secrets over all files, 9 hits, all false positives (code alphabets, fake test passwords, a public TOTP test vector); a grep of git history for common key and private-key patterns, no matches.

Not run: gitleaks (git history), osv-scanner, semgrep, trivy, OWASP ZAP, `authz_matrix.py` and `active_check.py` (access control is covered by the in-repo role x endpoint and IDOR tests instead), any test of the deployed Render site, independent penetration test.

Residual risk: see `SECURITY-REPORT.md` (hosting and data residency, SMS provider, email verification and password reset not built, rate limiting depends on the proxy's `X-Forwarded-For`). This record is not a claim that the system is secure.
