# Operations notes

## Who to call, what to do (fill in names)

| Situation | First action |
|---|---|
| A staff account may be stolen | Admin opens Staff accounts, disables it (this ends its sessions), then resets password and two-step. |
| A phone with the authenticator is lost | Use a recovery code, or an admin resets two-step for that person. |
| Suspected data breach | Write down the time. Notify the Data Protection Commissioner within 24 hours (Data Protection Act 2021). Rotate secrets below. Preserve logs. |
| The control room screen is down | Operators use the phone list on paper. Restore the app from the last backup. |

## Secrets to rotate after any suspected leak

`DATABASE_URL` password, `APP_ENCRYPTION_KEY` (staff must re-enrol two-step), `CRON_SECRET`, SMS provider keys (when added), hosting and GitHub accounts.

## Backups

One local copy and one cloud copy, taken daily. A backup that has never been restored is not a backup: restore into a test database every month and check that sign-in and the audit log work.

## Monitoring

Watch for: many `auth.login_failed` or `auth.rate_limited` entries (someone guessing passwords), `report.exported` by unexpected people, alerts with `alert.escalated` (the control room missed one). Someone must be named to look at these each week.

## Updates

Run `npm run audit:deps` every week and after every dependency change. Upgrade security fixes within days.
