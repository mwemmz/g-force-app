# Deploying on Hostinger (Business plan): app and database

The app and its database (MariaDB) both run on the Hostinger plan. Not yet tried on a real Hostinger account. Test data only until the legal review.

This starts with an **empty database**. Nothing is copied from the Neon database that the Render copy uses.

## 1. Check the account first (10 minutes)
1. hPanel -> Databases -> create a database and user. Note the database name, user name and password.
2. Open phpMyAdmin for it and run `SELECT VERSION();`. It must be MariaDB 10.11 or newer.
3. Still in phpMyAdmin, check that triggers are allowed. The audit log depends on them:

       CREATE TABLE zz_check (n int);
       CREATE TRIGGER zz_check_t BEFORE DELETE ON zz_check FOR EACH ROW SIGNAL SQLSTATE '45000';
       DROP TABLE zz_check;

   If the second line is refused, stop: the app will not start. Ask Hostinger support to allow triggers for the database.

## 2. Create the app
hPanel -> Websites -> add a **Web App** on a subdomain such as `app.<their-domain>`. Leave the existing website alone.
Import the GitHub repository (give Hostinger access to this one repository only).

| Setting | Value |
| --- | --- |
| Framework | Next.js |
| Branch | the branch that has this file |
| Node version | 22 |
| Package manager | npm |
| Build script | build |
| Output directory | .next |

## 3. Environment variables
Type them into hPanel only, never into a file in the repository.

| Name | Value |
| --- | --- |
| DATABASE_URL | `mysql://USER:PASSWORD@127.0.0.1:3306/DATABASE`. In the password write `@` as `%40`, `:` as `%3A`, `/` as `%2F`, `#` as `%23` |
| APP_ENCRYPTION_KEY | 32 random bytes in base64 (see `.env.example`). Keep a copy somewhere safe |
| APP_ORIGIN | `https://app.<their-domain>` (no trailing slash) |
| CRON_SECRET | 32 characters or more |
| CONTROL_ROOM_PHONE | the control room number |
| MIGRATE_ON_START | true |

Optional: `ORS_API_KEY`, `ROUTING_URL`, `LLM_*`, `STUN_URLS`, `TURN_*`, `CALL_*`, `RECORDING_RETENTION_DAYS`.

Do **not** add `NODE_ENV`. The server sets it itself, and setting it during the build skips packages the build needs.

## 4. Create the first admin
1. hPanel -> Databases -> Remote MySQL: allow **your own IP address only**.
2. On your computer, in the project folder:

       npm ci
       DATABASE_URL='mysql://USER:PASSWORD@HOSTINGER-DB-HOST:3306/DATABASE' npm run user:create -- --email you@example.com --name "Your Name" --role admin

3. Remove the Remote MySQL entry again. Sign in, change the one-time password, set up the authenticator.

## 5. Alert escalation (every minute)
In File Manager, create `gforce-escalate.sh` in the home folder, **outside** `public_html`:

    curl -s -X POST -H "Authorization: Bearer PASTE_CRON_SECRET" https://app.<their-domain>/api/internal/escalate

Then hPanel -> Advanced -> Cron Jobs -> Custom, schedule `* * * * *`, command (use your account's real path):

    /bin/sh /home/<account>/gforce-escalate.sh

## 6. Checks before relying on it
1. `https://app.<their-domain>/api/health` answers, and the runtime log shows `db.migrated`.
2. Admin sign-in with multi-factor code.
3. Client SOS: the alert appears in the control room, the guard can be dispatched, My Guard shows the position.
4. Times shown match the clock in Lusaka.
5. Guard sends a voice note and a photo ID uploads during onboarding (large uploads reach the database).
6. The cron output shows `{"data":{"escalated":0}}` or a number.
7. A voice call between two phones on mobile data.
8. Sign in wrongly several times from one phone, then sign in from another network: the second must not be blocked.
   If it is, the proxy or CDN is hiding visitor addresses; turn the CDN off for this subdomain and retest.

## Backups
Download a database backup from hPanel after the first set-up and test that it restores. Recordings and ID documents are inside the database, so it grows with use.

## Map routes

Set `ORS_API_KEY` (free at openrouteservice.org) for road routes; without it the map draws a straight dashed line and says it is a guess. Set `CONTROL_ROOM_LOCATION` as `latitude,longitude` so there is still a route when no guard position is known.
