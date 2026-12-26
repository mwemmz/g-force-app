# Legal and data notes (for the lawyers to confirm)

This is a developer's reading of the research already shared in chat. It is not legal advice. Section numbers and fees must be verified by the lawyers.

## What the system stores

Name, phone, email, role and site for clients, staff and guards. Emergency alerts with time and, only when the button is pressed, location. Audit log of actions. Voice recordings and notes, group messages and ratings.

**Changed on 26 December 2026 (lawyers to review):** guard registration now collects a portrait photo, an ID document scan, the NRC or passport number, an emergency contact, and optionally gender, date of birth and home address. This replaces the earlier decision to keep no ID numbers or documents. The photo, scan and number are encrypted; the other fields are not. Supervisors and admins can open the ID, each view is logged, and an admin can delete the photo, scan and number once a guard is inactive. No retention period is set, and the hosting is outside Zambia. Use test details only until this is reviewed.

## Duties we built for

- Register as data controller and processor with the Data Protection Commissioner (Data Protection Act 3 of 2021).
- Consent: the sign-up form records consent and the version of the wording (`v1-2026-12`). The wording must be approved by the lawyers.
- Data stays in Zambia (s.70) and biometrics must too. This decides the hosting choice. It is still open.
- Breach notice within 24 hours: see `docs/OPERATIONS.md`.
- Appoint a data protection officer.
- Written processor contract with the hosting provider and the SMS provider.
- Penetration testing must be done by a licensed provider (Cyber Security Act 3 of 2025).

## Still open before real data

Hosting location, SMS provider, retention period for alerts and audit records, privacy notice text, data-subject request process (access and removal), DPO name.
