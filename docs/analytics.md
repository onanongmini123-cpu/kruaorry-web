# Analytics

Product code reports events through one function, `trackEvent(name, properties)`
in `src/lib/analytics.ts`. It knows no vendor. A tool is connected in one place
and nothing else changes.

## What is reported

An event is reported only where the thing provably happened (a click, a page
view, a successful call).

| Event | When | Properties |
| --- | --- | --- |
| `home_view` | The landing page is shown | none |
| `search` | A search on the landing page, or a library page with a search or filters | `source`, `query_length`, `results_count`, `filters_count` |
| `resource_view` | A resource detail page is shown | `resource_id`, `slug`, `access_tier`, `delivery_mode`, `authenticated` |
| `resource_start` | The main button is pressed by a viewer who can use the resource | `resource_id`, `slug`, `access_tier`, `delivery_mode`, `source` |
| `outbound_game_open` | The same press when the resource is a web game or tool that opens another site | `resource_id`, `source` |
| `download` | A file download finished in the browser | `resource_id`, `stage: completed` |
| `signup_start` | The sign-up form is shown, or a sign-up button is pressed by a visitor | `source`, `lang` (only `en`, from the English pages) |
| `signup_complete` | The sign-up request succeeded (`mode`: `email_confirmation` or `session`) | `mode`, `lang` (only `en`, from /en/login) |
| `pricing_view` | The pricing section is mostly on screen | `source` |
| `upgrade_click` | Any Teacher Pro / Founder button | `source`, `plan_id`, `resource_id` |
| `checkout_start` | A membership application is created | `plan_id`, `source` |
| `payment_submit` | LINE is opened with the application reference (`stage: line_opened`) | `plan_id`, `stage` |
| `pro_activated` | An admin confirmed a payment and the plan was activated or renewed | `plan_id`, `stage` |
| `favorite_add` | A resource was saved to favourites successfully | `resource_id`, `source` |
| `teaching_set_view` | A ready-to-teach page (ชุดพร้อมสอน, `/teach/...`) is shown | `slug`, `subject`, `grade` |
| `teaching_set_play` | A way to play is opened from a ready-to-teach page | `slug`, `mode`, `stage` (question set) |
| `teaching_set_save` | "Save / play live with phones" is pressed on a ready-to-teach page | `slug`, `stage` (question set), `authenticated` |
| `worksheet_print` | The print button on a worksheet page is pressed | `slug`, `stage` (`worksheet` or `answers`), `mode` (worksheet kinds joined by `+`, e.g. `fill+match`; question-set worksheets only) |
| `share_link_create` | A teacher turns on a share link for one of their question sets | none |
| `shared_set_view` | A shared question set page (`/s/...` or `/en/s/...`) is shown | `lang` (th or en) |
| `shared_set_copy` | "Copy to edit" is pressed on a shared set or the copy is saved | `stage` (`click` or `saved`), `authenticated` |
| `library_view` | The "เกมจากเพื่อนครู" library page (`/games` or `/en/games`) is shown | `lang` (th or en) |
| `library_set_view` | A library set page (`/games/...` or `/en/games/...`) is shown | `subject`, `grade`, `lang` |
| `library_submit` | A teacher sends a set (or an update) to the library for review | `update` |
| `library_like` | A member likes or unlikes a library set | `on` |
| `library_report` | A member reports a library set | `reason` |
| `library_share` | The share sheet of a library set is opened (`stage: open`) or a way to share is pressed | `stage` or `source` (line, facebook, copy, more) |
| `homework_create` | A teacher gives a set as homework | `source` (set or library), `mode` (practice or test) |
| `homework_open` | A student opens a homework page (`/hw/...`) | `mode` |
| `homework_submit` | A student sends homework | `stage` (first or replay), `mode` |
| `library_live` | A teacher starts a live game from a library set without copying it | `stage` (click or start), `authenticated` |

## What is deliberately not reported

- **`game_start` and `game_complete`.** External games do not call back into
  this site, so the site cannot know that a game was started or finished.
  `resource_start` and `outbound_game_open` say that someone opened it. If a
  game should report completion, define an explicit contract first (for
  example the game sends `postMessage({ type: "kruaorry:complete", resourceId })`
  to the opener, and the site verifies the origin) and add the event then.
- `payment_submit` is the step the site can see: opening LINE with the
  reference. Whether the slip was sent is only known to staff.

## Privacy rules (enforced in code)

Only the property names in `ALLOWED_PROPERTIES` are sent. Strings are cut to 80
characters, and anything that looks like an email address or a phone number is
dropped. No user id, name, email, IP address or user-agent string is ever part
of an event. The words typed into search are never sent (people type names and
schools there); only the length of the search and how many results it had are.

## Connecting a tool

`trackEvent` already feeds a page's Google Tag Manager `dataLayer` and Plausible
(`window.plausible`) when their script is on the page. Nothing is sent when no
tool is present. To use something else, register a provider once at startup:

```ts
import { registerAnalyticsProvider } from "@/lib/analytics";

registerAnalyticsProvider({
  name: "my-tool",
  track({ name, properties }) {
    myTool.capture(name, properties);
  },
});
```

Vercel Web Analytics is mounted from the root layout. Its client wrapper
renders `<Analytics />` and removes query strings and fragments from page-view
URLs before they are sent. A path containing an apparent email address or
phone number is dropped. This protects links such as password reset and email
confirmation URLs. It does not send text entered into forms.

Page views work after the project owner enables **Web Analytics** in Vercel and
deploys this code. The Vercel provider in `src/lib/analytics.ts` uses the same
`ALLOWED_PROPERTIES` sanitizer as every other provider. Custom events are off
by default (`NEXT_PUBLIC_VERCEL_CUSTOM_EVENTS_ENABLED` is unset) because the
Hobby plan does not support them. Only set that variable to `true` after the
owner explicitly approves an eligible plan and its event usage; page views do
not need the variable.
