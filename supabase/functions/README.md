# Supabase Edge Functions (Deno)

Deployed straight to project `ghwpmtmbqtchsrnagoir`; not part of the Next.js build (excluded in tsconfig/eslint).

| Function | verify_jwt | Called by | Secrets |
|---|---|---|---|
| `line-owner-alert` | false | DB triggers via pg_net (migrations 078, 079) | `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_OWNER_USER_ID` |
| `line-webhook` | false (checks `X-Line-Signature`) | LINE Messaging API webhook for OA @202btsbl | `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN` |

- `line-owner-alert`: body `{event, id}` only; re-reads the row, sends only events newer than 15 min, `X-Line-Retry-Key` per event+id (no duplicates). Events: `new_request`, `payment_reported`, `issue_report` → owner; `request_approved` → customer linked in `line_customer_links`; `test` → owner (once a day per id).
- `line-webhook`: a text containing `KA-xxxxxxxx` links the sender's LINE userId to that pending request (once) and replies (reply = free quota). The membership page's prefilled slip message already contains the reference code. Other messages are ignored so the owner can chat normally.
- Deploy: `supabase functions deploy <name> --no-verify-jwt`
- Disable quickly: LINE Developers → Messaging API → turn off "Use webhook"; DB side: drop the `trg_line_alert_*` triggers (see migration headers).
