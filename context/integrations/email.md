# Email — INT-04, the notification gateway

**Function:** How Expert Hub sends what CAP-07 raises.

## Setup / connection

- `IEmailGateway` (`backend/src/ExpertHub.Infrastructure/Notifications/`).
  **`NotificationsGatewayEmail`** — the Academy's **Notifications Gateway**,
  `POST /api/v1/Notifications/NotifyByEmail` with HTTP Basic — is registered
  when `Email:GatewayUrl`, `Email:Username` and `Email:Password` are all set
  (`EXPERT_HUB_EMAIL_*` in the compose file, the password in
  `env/api.secrets.env` only); otherwise **`NullEmailGateway`**, and every send
  stays pending in the outbox.
- Settings: `Email:GatewayUrl`, `Username`, `Password`, `FromName` (default
  «الأكاديمية المالية»), `TimeoutSeconds` (30).
- Testing gateway: https://testingnotifications.fa.gov.sa (Swagger at
  `/swagger/index.html`). Mail it delivers in testing is readable in smtp4dev
  at https://testingsmtp.fa.gov.sa/. Expert Hub never talks SMTP: port 25 is
  closed from FA-QIYAS.
- The same gateway also offers SMS (`NotifyBySms`) and OTP; neither is used.
- `NotificationEmailChannel` is the CAP-12 channel for INT-04; the outbox
  publisher delivers through it.

## Conventions

- **A capability never sends.** It raises an event code (`EV-xxxx`) through
  `NotificationDispatcher`, in the same `SaveChanges` as the business change.
  Whether that event reaches anyone is the matrix's decision
  (`NOTIFICATION_MATRIX`), not the caller's.
- `RaiseOnceAsync` with an idempotency key for anything a sweep can re-raise, so
  a reminder is sent once per threshold however often the job runs.
- Template text and recipients come from the database (`NOTIFICATION_TEMPLATE`,
  the matrix), never from code.
- One primary language per recipient, from their `preferred_communication_language`
  — not one bilingual message. A placeholder value that reads differently in
  English is passed a second time as `name@en`.
- The templates and their routing are seeded from the owner's Notion «Email
  Notification Matrix» (`EmailMatrixSeedData`, `P-372`); a template's code is
  its Notion id (`E-001`…). Audiences are the record's subject, ONE named staff
  member passed as `ActingStaffUserId`, or a whole role.
- `{{actionUrl}}` falls back to `Notifications:PortalUrl`
  (`EXPERT_HUB_PORTAL_URL`) when the raise names no page of its own.
- `NOTIFICATION_LOG` and `NOTIFICATION_OCCURRENCE` are append-only: a failed send
  is followed up, never edited away.

## Gotchas

- A screen that says "notified" means the event was raised — check
  `NOTIFICATION_LOG.status` before concluding a person was told. With no SMTP
  settings nothing is delivered at all.
- The template is plain text; the gateway HTML-encodes it and sets it inside
  the Academy's email layout (`NotificationsGatewayEmail.Layout`), with
  `dir="rtl"` (or `ltr` for English) so Arabic reads correctly in mail clients.
- The header and footer depend on the template's email identity
  (`NOTIFICATION_TEMPLATE.brand_stage`, `EmailBranding`, `P-404`):
  - the 35 trainer-facing emails of the وصل initiative use their stage's pair from
    `cdn.fa.gov.sa/facdn-container/Expert-hub/Wesl/<stage>/{header,footer}.jpeg`
    — `Welcoming` (نرحب بك), `greating` (نهيئك), `Meet` (نلتقي, no email yet),
    `lunghing` (ننطلق), `upgrade` (نرتقي); the footer carries the وصل team's signature;
  - a null stage — every other email, and any new template until it is given
    one — uses the unified pair from
    `cdn.fa.gov.sa/facdn-container/Emails/Templates/Unified/v1/`.
  The System Administrator sets the identity in the template editor («هوية
  البريد»); a change of identity alone keeps the template approved and routed.
  Migration `M62EmailBrandStage` seeded it from the Notion «Email Notification
  Matrix» columns «هوية الإيميل» and «مرحلة وصل». The stage is fixed into the
  outbox payload at dispatch, so an email already queued keeps its frame.
  The CDN is case-sensitive: file names are lowercase.
- The SLA deadlines that drive reminders are read from `SLA_MATRIX`, never
  restated in code (`BR-0705`).
