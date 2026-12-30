# Deploying to Render with a Neon database

Test data only until the legal review is done (see LEGAL-AND-DATA.md). Neither Render nor Neon hosts in Zambia.

## 1. Neon
1. Create a project in region **AWS Europe (Frankfurt)** (matches Render's Frankfurt).
2. Dashboard → Connect → turn **Connection pooling OFF** and copy the connection string (host without `-pooler`, ends with `?sslmode=require`). The pooler rejects some startup settings this app uses.
3. Turn on MFA for your Neon, GitHub and Render accounts.

## 2. Render
1. New → **Blueprint** → pick `mwemmz/g-force-app` → Apply.
2. When asked, paste `DATABASE_URL`. Leave `APP_ORIGIN` empty for now.
3. After the first deploy, copy the service URL (for example `https://g-force-app.onrender.com`), set `APP_ORIGIN` to it, and redeploy. Until then every sign-in is refused by the CSRF check.
4. Check `<url>/api/health` returns `{"status":"ok"}`.

Migrations run automatically on each start.

## 3. First admin
Render service → Shell:
`npm run user:create -- --email you@example.com --name "Your Name" --role admin` (it prints a one-time password). The admin must set a new password and enrol MFA on first sign-in.

## 4. Escalation scheduler (every minute)
Render cron jobs are paid, so either add a Render Cron Job or use a free pinger such as cron-job.org:
- URL: `<url>/api/internal/escalate`, method POST
- Header: `Authorization: Bearer <CRON_SECRET>` (copy the value from Render → Environment)
- Every 1 minute

## 5. Ask G-Force assistant (optional)
The client chat works without any key: every question goes to the staff inbox (Client questions) with a 24-hour reply promise. To let an automated assistant answer first:
1. In Render → Environment set `LLM_PROVIDER=grok`, `LLM_API_KEY` (from your xAI console) and `LLM_MODEL` (a model name from that console). `LLM_BASE_URL` defaults to `https://api.x.ai/v1`; any OpenAI-compatible endpoint works.
2. Set `CONTROL_ROOM_PHONE` so clients who describe an emergency see the number.
3. Edit `src/server/support-faq.ts` with only facts G-Force has approved, then redeploy.
Questions about danger, prices, refunds, contracts or complaints never reach the model. Answers that are empty, too long, contain a link or are marked unknown go to staff. Test with test data only until the legal review covers sending messages to an outside AI provider.

## 6. Voice calls (client <-> control room)
Calls run in the browser (WebRTC) over HTTPS. The audio goes straight between the two devices or through a relay; the server only passes set-up messages and never hears or stores audio.
- Out of the box it uses a public STUN server. That works on many home and office networks but often fails on mobile data.
- For reliable calls add a TURN relay (coturn on a small VPS, or a hosted TURN service). Set `TURN_URLS` and either `TURN_SECRET` (coturn `use-auth-secret`) or `TURN_USERNAME` + `TURN_CREDENTIAL`. When TURN is set, calls use relay-only mode (`CALL_ICE_POLICY=relay`), which also hides each side's IP address.
- A call rings only while G-Force is open on the other device (no push notifications yet). Staff ring from an emergency card on the Operations page.
- Test with two real phones on mobile data before relying on it.

## 7. Recordings, shift notes and guard logins
- **Guard logins:** an admin opens Staff accounts, chooses role "Guard (shift notes only)" and picks the guard record. Guards sign in with a password only and see just the shift-note screen.
- **What is stored:** voice messages left by clients after an unanswered call, recorded calls (when `CALL_RECORDING=on`, with a notice to both sides) and guard shift notes. Audio is kept in the database (about 2 KB per second) and deleted after `RECORDING_RETENTION_DAYS` (default 90) by the one-minute scheduler. Watch the Neon storage size.
- **Text from speech** is written on the device (phone or computer), never on the server. The first time, the device downloads an 80 MB speech model from Hugging Face, then keeps it. Guards only record and send; nothing is downloaded to their phones. Shift notes, voice messages and calls are written out from the Recordings tab on a supervisor's or controller's computer, one at a time or all at once.
- **Legal:** recording calls and keeping staff voice notes are personal-data processing. Have the lawyer confirm the notice wording, retention period and who may listen before real use. Set `CALL_RECORDING=off` to stop call recording at any time.

## 8. Backups
Neon keeps point-in-time history (length depends on the plan). Also keep a weekly `pg_dump` copy off Neon, and test a restore monthly.

## Free plan limits
The free web service sleeps after 15 minutes without traffic and takes about a minute to wake, and it has no Shell tab. So create the first admin from your own computer instead: set `DATABASE_URL` to the Neon string in a terminal and run the `npm run user:create` command above. The one-minute escalation ping below also keeps the service awake. Move to the Starter plan before any real client uses it.

## Not live yet
SMS escalation (provider not chosen), custom domain, data residency in Zambia.

## Map routes

Set `ORS_API_KEY` (free at openrouteservice.org) for road routes; without it the map draws a straight dashed line and says it is a guess. Set `CONTROL_ROOM_LOCATION` as `latitude,longitude` so there is still a route when no guard position is known.
