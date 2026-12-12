# Supabase Edge Functions (Deno)

Deployed straight to project `ghwpmtmbqtchsrnagoir`; not part of the Next.js build (excluded in tsconfig/eslint).

| Function | verify_jwt | Called by | Secrets |
|---|---|---|---|
| `line-owner-alert` | false | DB triggers via pg_net (migrations 078, 079) | `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_OWNER_USER_ID` |
| `line-webhook` | false (checks `X-Line-Signature`) | LINE Messaging API webhook for OA @202btsbl | `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN` |
| `membership-reminders` | false (no input, idempotent) | pg_cron `membership-reminders-daily` 02:00 UTC = 09:00 ไทย (migration 081) | `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_OWNER_USER_ID`, optional `RESEND_API_KEY`, `REMINDER_EMAIL_FROM` |
| `owner-daily-summary` | false (no input, once per day) | pg_cron `owner-daily-summary` 14:00 UTC = 21:00 ไทย (migration 084) | `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_OWNER_USER_ID` |

- `line-owner-alert`: body `{event, id}` only; re-reads the row, sends only events newer than 15 min, `X-Line-Retry-Key` per event+id (no duplicates). Events: `new_request`, `payment_reported`, `issue_report`, `web_slip_uploaded` (093: first web slip per amount) → owner; `request_approved` → customer linked in `line_customer_links`; `test` → owner (once a day per id).
- `line-webhook`: a text containing `KA-xxxxxxxx` links the sender's LINE userId to that pending request (once) and replies (reply = free quota). The membership page's prefilled slip message already contains the reference code. Other messages are ignored so the owner can chat normally.
- Deploy: `supabase functions deploy <name> --no-verify-jwt`
- Disable quickly: LINE Developers → Messaging API → turn off "Use webhook"; DB side: drop the `trg_line_alert_*` triggers (see migration headers).
- `membership-reminders`: reminds before `current_period_end` — yearly 7/1 days, monthly 3/1, trial 1 day; one row per (subscription, threshold, period_end) in `membership_reminders_sent`; LINE if the customer is linked, email if `RESEND_API_KEY` is set; owner gets one LINE summary on days with reminders. Access itself already ends at `current_period_end` (`membership_plan_for_user`).
- `owner-daily-summary`: one LINE message per day to the owner with today's income (by plan), month-to-date income, new signups, trials started/active, active paid members, Founder seats left and pending requests — numbers from `public.owner_daily_summary()` (service_role only); `owner_daily_summary_sent` prevents duplicates.
- `membership-reminders` (085, not applied yet): delivery recorded per channel only after the provider accepted it (`line_sent_at` / `email_sent_at`); a failed channel is retried on a later run (max 3 attempts) while a sent channel is never re-sent; a short lease (`claim_membership_reminder`) stops two runs sending the same reminder; LINE `X-Line-Retry-Key` and Resend `Idempotency-Key` cover a crash between send and record. Decision logic in `membership-reminders/logic.ts` (tested in `src/lib/__tests__/membershipReminderLogic.test.ts`). Deploy order: apply 085 → deploy function. "Sent" means the provider accepted the request, not that it reached the inbox.
