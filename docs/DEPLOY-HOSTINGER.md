# Deploying on Hostinger (Business plan) with Neon

Not yet tried on a real Hostinger account. Keep Render running until every check at the end passes. Test data only until the legal review.

## 1. Create the app
hPanel -> Websites -> add a **Web App** on a subdomain such as `app.<their-domain>`. Leave the existing website alone.
Import the GitHub repository (give Hostinger access to this one repository only), or upload a ZIP without `node_modules`, `.next` and `.env`.

| Setting | Value |
| --- | --- |
| Framework | Next.js |
| Branch | main |
| Node version | 22 |
| Package manager | npm |
| Build script | build |
| Output directory | .next |

## 2. Environment variables
Copy the values from Render -> Environment. Type them into hPanel only, never into a file in the repository.

| Name | Value |
| --- | --- |
| DATABASE_URL | the same Neon direct connection string |
| APP_ENCRYPTION_KEY | **the same value as Render**, or saved multi-factor sign-ins stop working |
| APP_ORIGIN | `https://app.<their-domain>` (no trailing slash) |
| CRON_SECRET | same as Render (32 characters or more) |
| CONTROL_ROOM_PHONE | the control room number |
| MIGRATE_ON_START | true |

Also copy any of `ORS_API_KEY`, `ROUTING_URL`, `LLM_*`, `STUN_URLS`, `TURN_*`, `CALL_*`, `RECORDING_RETENTION_DAYS` that are set.

Do **not** add `NODE_ENV`. The server sets it itself, and setting it during the build skips packages the build needs.

## 3. Alert escalation (every minute)
In File Manager, create `gforce-escalate.sh` in the home folder, **outside** `public_html`:

    curl -s -X POST -H "Authorization: Bearer PASTE_CRON_SECRET" https://app.<their-domain>/api/internal/escalate

Then hPanel -> Advanced -> Cron Jobs -> Custom, schedule `* * * * *`, command (use your account's real path):

    /bin/sh /home/<account>/gforce-escalate.sh

## 4. Checks before switching
1. `https://app.<their-domain>/api/health` answers, and the runtime log shows `db.migrated`.
2. Admin sign-in with multi-factor code.
3. Client SOS: the alert appears in the control room, the guard can be dispatched, My Guard shows the position.
4. The cron output shows `{"data":{"escalated":0}}` or a number.
5. A voice call between two phones on mobile data.
6. Sign in wrongly several times from one phone, then sign in from another network: the second must not be blocked.
   If it is, the proxy or CDN is hiding visitor addresses; turn the CDN off for this subdomain and retest.

Running Render and Hostinger on the same database is fine for testing. Afterwards, turn off auto-deploy on Render or delete the service.
