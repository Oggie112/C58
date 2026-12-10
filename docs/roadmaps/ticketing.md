---
description: C58 in-house ticket sales — Sanity (event/tier content) + Supabase (orders/tickets) + SumUp + Brevo
---

# C58: Ticketing Roadmap

Builds on [MVP Roadmap](mvp.md), which explicitly parked authentication/ticketing, payment processing, email notifications, and the event detail page as out of scope. This roadmap covers that work, per [`sale-architecture.md`](../sale-architecture.md).

Architecture decisions are resolved — see [Decisions](#decisions) — and recorded as [ADR 002](../adrs/002-payment-provider-sumup.md), [ADR 003](../adrs/003-database-supabase.md), and [ADR 004](../adrs/004-event-detail-content-model.md).

|          | Status                                          | Next Up                        | Blocked                          |
| -------- | ------------------------------------------------ | ------------------------------- | --------------------------------- |
| **CMS**  | Milestone 6 complete                               | —                                  | — |
| **DB**   | All migrations pushed to live Supabase; RLS enabled on every table (new project trigger covers future tables automatically) | — | — |
| **API**  | 7API.1–7API.4 complete, real Milestone 7 flow verified end-to-end against the live SumUp sandbox and live Supabase; 8API.1 confirmation email sent via Brevo, retried hourly from Supabase `pg_cron` if it fails (8API.4, 8API.6), with a daily GitHub watchdog that alerts; 8API.3 marketing-list sync built (merge waits on the privacy policy); 8API.5 sale state enforced (editor status, event date, tier windows) and shown live in the ticket picker | Milestone 10 (refunds): admin sign-in (10API.4), then the refund core; Milestone 9 Phase B after Phase A has run an event | 8API.3 merge: privacy policy must name Brevo |
| **UI**   | 7UI.1/7UI.2/8UI.2/8UI.1/8UI.3 complete — SumUp checkout returns buyers to `/orders/[token]` with a scannable QR per ticket, the confirmation email carries the same QRs as attachments, and `/orders` resends lost tickets | — | — |
| **QA**   | 7QA.1/7QA.2 complete — concurrency test + full security review, real Turnstile keys live | —                                | — |
| **DX**   | 6DX.1/8DX.2 complete — Brevo account, `c58.uk` authenticated (branded `mail.c58.uk`), restricted API key, env vars in Vercel; 8DX.1 quota plan written | — | — |

---

## Contents

- [Decisions](#decisions)
- [Milestones](#milestones)
  - [Milestone 6: Ticketing Foundation](#m6)
  - [Milestone 7: Purchase Flow](#m7)
  - [Milestone 8: Confirmation & Delivery](#m8)
  - [Milestone 9: Door Operations](#m9)
  - [Milestone 10: Refunds & Hardening](#m10)
- [Progress Map](#map)
- [Out of Scope](#out-of-scope)

---

<a name="decisions"></a>

## Decisions

| # | Decision | ADR |
|---|----------|-----|
| 1 | Payment provider: **SumUp** to start (already used for bar/door; switch to Stripe only if SumUp integration proves insurmountable — considered unlikely) | [ADR 002](../adrs/002-payment-provider-sumup.md) |
| 2 | Database: **Supabase** (mature, generous free tier, prior familiarity) | [ADR 003](../adrs/003-database-supabase.md) |
| 3 | Event detail content model: new **`eventDetails`** document, one-to-one referenced from `event` — carries tiers, `ticketingStatus`, `lineup`, `faq`, and extended body content; `event.ts` untouched, so `EventCard`/`EventListBlock`/`NextEventBlock` are unaffected | [ADR 004](../adrs/004-event-detail-content-model.md) |

---

<a name="milestones"></a>

## Milestones

---

<a name="m6"><h3>Milestone 6: Ticketing Foundation</h3></a>

> [!IMPORTANT]
> **Goal:** `eventDetails` schema and Postgres schema stood up, provider accounts wired to env vars.

<a name="m6-doing"><h4>In Progress (Milestone 6)</h4></a>

<a name="m6-todo"><h4>To Do (Milestone 6)</h4></a>

<a name="m6-blocked"><h4>Blocked (Milestone 6)</h4></a>

<a name="m6-done"><h4>Completed (Milestone 6)</h4></a>

- [x] 6DX.1. Env vars: Brevo (2026-11-03, with 8DX.2) — `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `BREVO_LIST_ID` set in `web/.env.local` and Vercel (Production + Preview). `BREVO_REPLY_TO_EMAIL` to follow with 8API.1. Supabase and SumUp done earlier, see below
- [x] 6CMS.1. ADR: event detail content model — [ADR 004](../adrs/004-event-detail-content-model.md)
- [x] 6API.2. ADR: payment provider — [ADR 002](../adrs/002-payment-provider-sumup.md)
- [x] 6DB.5. ADR: database — [ADR 003](../adrs/003-database-supabase.md)
- [x] 6DB.1. Provision Supabase project — created, linked locally via `supabase init`/`supabase link`; pooled connection string in `web/.env.local` as `DATABASE_POOLED_URL` (no `NEXT_PUBLIC_` prefix — server-only)
- [x] 6DB.2. `orders` table + migration — `event_id` points at the Sanity `eventDetails` document (tiers/capacity live there post-ADR 004, not on `event`); `provider_session_id` unique for webhook idempotency; `status` check-constrained; indexes for the capacity-check query and the Milestone 8 email lookup
- [x] 6DB.3. `order_items` table + migration — joins tiers via Sanity's stable `tiers[]._key`, not `tier_name` (a Studio rename shouldn't break past orders' stock accounting); `tier_name`/`unit_price` kept as purchase-time snapshots
- [x] 6DB.4. `tickets` table + migration (one row per admission, unique `ticket_code`, `status` check-constrained to match the door-scanner's atomic check-and-flip design)
  - All three migrations applied in order against a throwaway local Postgres container and negative-tested (bad status values, `quantity <= 0`, duplicate `provider_session_id` all correctly rejected), then pushed to the live Supabase project via `supabase db push` and confirmed in sync with `supabase migration list`.
- [x] 6DB.6. RLS enabled on all three tables (via dashboard, then captured as a migration — no policies; denies all access to every non-owner role, a fail-safe if Data API is ever turned on before policies exist. Confirmed to have no effect on the app's own access, which connects as the owner role regardless)
- [x] 6DX.2. Supabase keepalive — `.github/workflows/supabase-keepalive.yml` pings `DATABASE_POOLED_URL` twice weekly (Mon/Thu) via `psql`, well under the ~1 week free-tier inactivity pause; needs a `DATABASE_POOLED_URL` repo secret added before it can run
- [x] 6CMS.2. Sanity schema: `eventDetails` document — `event` reference (required, unique via hardened draft/published exclusion), `tiers` array (`name`, `price` in pounds — converted to pence once at the fetch boundary in Milestone 7, not stored as pence — `capacity`, `releaseTrigger` for a scheduled date vs. "opens when previous tier sells out", `saleStart`/`saleEnd` with ordering validation, `description`)
- [x] 6CMS.3. Sanity schema: `ticketingStatus` field on `eventDetails` (`not_open` / `on_sale` / `sold_out` / `closed`, manual override, surfaced in the document preview subtitle)
- [x] 6CMS.4. Sanity schema: `lineup` field on `eventDetails` — each entry is either a reference to the existing `talent` roster document or a one-off guest (name + free-text role), plus an optional free-text `setTime`; guests never appear on the general Talent roster page
- [x] 6CMS.5. Sanity schema: `faq` field on `eventDetails` — question/answer objects; answer is restricted portable text (bold + links only, no headings/lists) reusing the existing `portableTextComponents.tsx` renderer, no new frontend work needed
- [x] 6CMS.6. Studio structure: custom "Events" desk item (`structure/event-list.ts`) nests each event's `eventDetails` alongside it via a filtered document list, replacing the flat top-level `eventDetails` list. Deferred: the nested "create" flow doesn't pre-fill the `event` reference — needs a registered initial-value template if that's wanted later
- [x] 6API.1. SumUp sandbox account + API key — static Bearer API key (`SUMUP_API_KEY`) generated against the sandbox merchant, not the "SumUp Public Key" shown alongside it on the same dashboard page (SumUp's own docs: "do not use the public key in your integration" — its actual purpose is undocumented, and nothing in the hosted-checkout flow consumes it). OAuth 2.0 considered and ruled out — it's for third-party apps a merchant explicitly authorizes, not a fit for a single self-owned integration. Known open item, not blocking sandbox work: a dashboard API key is all-or-nothing full-account access with no scope restriction, which matters once this points at the live merchant account shared with a sister business — revisit before go-live (options: SumUp support for a split sub-account, or OAuth's manually-verified `payments`-only scope)

---

<a name="m7"><h3>Milestone 7: Purchase Flow</h3></a>

> [!IMPORTANT]
> **Goal:** Customer can land on the event detail page, pick a tier, and complete a real payment — with capacity correctly locked so two buyers can't take the last spot.

<a name="m7-doing"><h4>In Progress (Milestone 7)</h4></a>

<a name="m7-todo"><h4>To Do (Milestone 7)</h4></a>


<a name="m7-blocked"><h4>Blocked (Milestone 7)</h4></a>

<a name="m7-done"><h4>Completed (Milestone 7)</h4></a>

- [x] 7UI.1. Event detail page (`app/events/[slug]/page.tsx`) — canonical destination for every event now, replacing the external `ticketUrl` hand-off. Falls back to `ticketUrl` as an external button when an event has no `eventDetails` yet (nothing regresses during migration); lists tiers/lineup/FAQ when it does. `EventCard`'s CTA now always links internally. Verified with a real `next build` against the live dataset (all 3 existing events, none with `eventDetails` yet, so only the fallback path has been exercised against real content so far)
- [x] 7UI.2. Tier picker (`TierPicker.tsx`) — quantities (capped at `min(capacity, 10)`, placeholder pending `7API.1`'s live stock), email, marketing opt-in (default unchecked, own copy). Wired to a new stubbed server action (`actions.ts`, Zod-validated, first use of Zod in `web/`) that returns "not available yet" — `7API.2`/`7API.3` fill in the real logic later without the UI changing. 10 new tests
- [x] 7API.1. Remaining-stock computation — first runtime Postgres connection in `web/` (`postgres` npm package, `DATABASE_POOLED_URL`). Originally an `orders`/`order_items` aggregate (`lib/getOrderCounts.ts`); revised alongside `7API.2` once capacity/reserved moved into Postgres directly (`tiers` table) — now `lib/getTierAvailability.ts`, a plain read of the mirror, no joins or time-window filtering. `lib/stock.ts`'s pure `computeRemainingStock` (capacity minus reserved, `previousSoldOut` gating on the previous tier hitting zero) is shared by both display and enforcement, so they can't disagree. Served via a dynamic route (`app/api/stock/[eventDetailsId]`, `Cache-Control: no-store`, sweeps stale reservations before reading — see `7API.2`) fetched client-side by `TierPicker` on mount — `/events/[slug]` itself stays static (route renders `ƒ`, event pages stay `●`). `TierPicker` shows "Checking availability…" while loading, falls back to the capacity/order-max cap on fetch failure rather than blocking
- [x] 7API.2. Atomic check-and-reserve — capacity mirrored into Postgres (`tiers` table) via a new Sanity webhook (`app/api/webhooks/sanity-tiers`, signature-verified via `@sanity/webhook`), so a plain conditional `UPDATE ... WHERE capacity - reserved >= $qty` is the entire concurrency primitive — Postgres's own row-level locking on that statement, not advisory locks (the originally-planned approach, superseded during review). `lib/reserveOrder.ts`: one transaction, sweep → re-check `previousSoldOut` gating → atomic per-tier increment (sorted `tier_key` order, avoids deadlocking with concurrent multi-tier orders) → insert `orders`/`order_items` (pence conversion happens here — first real use of the Milestone 6 fetch-boundary decision). `lib/sweepStaleReservations.ts` shared between reservation and the `7API.1` read path — sweeping only on write is a self-locking trap (a tier stuck at "sold out" from abandoned carts alone could never be corrected, since the only thing that triggers a sweep is a reservation attempt, and the UI disables the button that would start one once remaining hits 0). `createOrder` wired live — real `pending` orders now get created from real usage; still nowhere to actually pay until `7API.3`. Verified via ad-hoc testing against a throwaway Postgres container (concurrency, atomic multi-tier rollback, sweep-via-read, gating, webhook signature/upsert/removal), not committed as a live-DB-dependent Jest suite — no existing test in this project needs one to pass. Live: webhook configured in Sanity's dashboard (filtered to published documents only, excluding drafts) and `SANITY_WEBHOOK_SECRET` set in both `web/.env.local` and the deployed environment
- [x] 7API.2b. Whole-`eventDetails`-document deletion in the `sanity-tiers` webhook — Sanity's `Delete` trigger also fires on unpublish, and the projection can't be trusted (no current document to read `tiers[]` from), so this branch reads `sanity-operation`/`sanity-document-id` headers instead of the parsed body, then runs the same "pin every tier's `capacity` down to its `reserved` count" treatment already used for an in-array tier removal — no literal row deletion, `order_items` snapshots untouched. Verified via ad-hoc Postgres-container test (pins the target event only, leaves others untouched, 400s a delete with no document-id header, still 401s a bad signature). Deliberately no automated refund/cancellation handling for reserved tickets on a deleted future event — refunds are still an unbuilt Milestone 10 concern, so there's nothing to hook into yet; `orders.email` stays queryable for manual outreach in the meantime. Still needs live confirmation that the dashboard's `_type == "eventDetails"` filter actually matches on a real delete event (undocumented; deleting a real test document once the Delete trigger is enabled will confirm)
- [x] 7API.3. Checkout session creation — `lib/sumup.ts` (`POST /v0.1/checkouts`, Bearer auth, `hosted_checkout: {enabled: true}`), called from `actions.ts` after `reserveOrder` returns `reserved`, outside `reserveOrder`'s own transaction — same "no external call inside a DB transaction" precedent as the Sanity fetch already in `actions.ts`. `checkout_reference` is `order.id`; `amount` converts pence back to a pounds decimal (`toFixed(2)` reparsed, avoiding float noise in the JSON body) — the reverse of the Milestone 6 fetch-boundary conversion. `redirect_url` deliberately omitted (optional per SumUp; no confirmation page exists until 8UI.2/8UI.3, so nothing to send the customer back to yet); `return_url` points at `/api/webhooks/sumup`, which doesn't exist until `7API.4` — SumUp's own retry policy (four attempts over ~2h27m) covers the gap until then. `reserveOrder.ts`'s `ReserveResult` now carries `amountTotal` through (already computed pre-transaction). New `lib/failReservation.ts` releases the seat immediately if checkout-session creation fails after a successful reservation, rather than making the buyer wait out the 30-min sweep — atomically claims the order via the same conditional-`UPDATE`-`WHERE status = 'pending'` idiom as `reserveOrder`'s own increment, so it can't double-release if it somehow raced the sweep. `redirect()` (Next.js) called outside the try/catch around the SumUp call, since it throws internally — catching it there would silently swallow the navigation. Verified: a real checkout created against the live SumUp sandbox (`hosted_checkout_url` returned), `failReservation` ad-hoc-tested against a throwaway Postgres container (releases stock + marks failed, idempotent on a second call, no-ops on an unknown order id), full `tsc`/lint/Jest/`next build`. SumUp auth researched properly (not from memory) — static API key, not the adjacent "public key" (explicitly wrong per SumUp's docs) and not OAuth (built for third-party consent, not a single self-owned merchant). Known gap: the sandbox API key has full account access with no scope restriction — fine for sandbox, needs resolving before the live merchant account (shared with a sister business) is used, see `6API.1`
- [x] 7API.4. Payment webhook — `app/api/webhooks/sumup/route.ts`, POST target of the `return_url` set in `7API.3`. SumUp sends no signature and the payload (`{event_type, id}`) carries no status — it's a "go check" nudge, not a claim, so every consequential action is gated on a fresh `getCheckoutStatus(id)` (new in `lib/sumup.ts`, `GET /v0.1/checkouts/{id}`) using our own API key, never the POST body. The incoming `id` matches one of our orders via `provider_session_id` (written there by `7API.3`'s `attachCheckoutSession`). `PAID` → one transaction: atomically claims the order (`UPDATE ... WHERE status = 'pending'`, same idiom as `reserveOrder`/`failReservation`) then inserts one `tickets` row per unit — `order_items.quantity`-many per line, not one per line — each via new `lib/generateTicketCode.ts` (`C58-XXXXXXXX`, plain hex; first committed Jest test in this batch, since it's pure and DB-free). Claim and ticket inserts share the transaction, so an (astronomically unlikely) `ticket_code` collision rolls the claim back too, leaving the order `pending` for a clean retry rather than stuck "paid, no tickets." `tiers.reserved` untouched on `PAID` — already counted at reservation time, exactly the note already sitting in `reserveOrder.ts`. `FAILED`/`EXPIRED` → reuses `failReservation` as-is, no new release logic needed. An initial `orders.status !== 'pending'` check is a fast-path only (skips an unnecessary SumUp round-trip on a duplicate delivery) — the actual idempotency guard is the atomic claim itself, verified directly (a second `PAID` delivery for the same order is a no-op, confirmed zero extra `getCheckoutStatus` calls and no duplicate tickets). `createCheckoutSession` also gained `valid_until`, deliberately **25 minutes**, shorter than the 30-minute sweep window — the sweep is lazy (never fires early, but can fire arbitrarily late, since it only runs on the next read/write) while a payment accepted right at a shared 30-minute boundary could still be settling when the sweep releases the same seat; the 5-minute margin guarantees SumUp has closed the checkout before the sweep is even eligible to touch it. Confirmed live against the sandbox: `valid_until` round-trips correctly (`date` + exactly 25 minutes, not silently dropped). Verified: DB-side logic (claim, quantity fan-out across multiple line items, idempotency, `FAILED` release) ad-hoc-tested against a throwaway Postgres container with `getCheckoutStatus` mocked; full `tsc`/lint/Jest/`next build`.
  - **Real end-to-end run, completed**: local dev server + a Cloudflare quick tunnel (so SumUp's real webhook could reach `localhost`), a throwaway test `event`/`eventDetails` published directly via the Sanity CLI, a genuine sandbox payment via a SumUp test card, confirmed in the live DB afterward — `orders.status = 'paid'`, correct `amount_total`, exactly one `tickets` row with a correctly-formatted `ticket_code`, `tiers.reserved` untouched. Test content and data cleaned up afterward.
  - **Found and fixed in the process**: the `tiers` table and nullable-`provider_session_id` migrations had never actually reached the live Supabase project, despite earlier records saying otherwise (`supabase migration list` showed both with no `remote` timestamp) — now pushed and confirmed in sync. Also confirmed why the real `sanity-tiers` webhook has been 404ing against the deployed site: it's pointed at production, which doesn't have this branch's code yet — expected once merged, not a bug
- [x] 7QA.1. Concurrency test — `lib/reserveOrder.concurrency.test.ts`, the one deliberate exception to this project's "ad-hoc, not committed" rule for DB-touching tests: every other Postgres check this milestone has been a throwaway-container-and-delete verification, but this is the actual correctness guarantee the whole reservation design exists for (no overselling on the last spot), not incidental dev verification. Spins up its own throwaway Postgres container via `testcontainers`/`@testcontainers/postgresql` (new dev dependency) rather than relying on an externally-provided `DATABASE_POOLED_URL` — keeps `npm test` self-contained, Docker becomes the only requirement, same as every ad-hoc check already relied on. Seeds a `capacity: 1, reserved: 0` tier, fires two genuinely concurrent `reserveOrder` calls via `Promise.all`, asserts exactly one resolves `reserved` and one `sold_out`, and `tiers.reserved` ends at exactly `1` — not 2 (oversold) or 0 (undersold). `lib/db.ts` reads `DATABASE_POOLED_URL` at module-load time, so `./db`/`./reserveOrder` are imported dynamically inside `beforeAll`, after the container's connection string is set — a static top-level import would've evaluated too early. Confirmed non-flaky across 4 consecutive runs before committing
- [x] 7QA.2. Post-merge security review of the whole Milestone 7 flow (`fix/security-hygiene`, off `main` after `7API.1`–`7QA.1`/PR #33 merged) — seven findings, ranked and fixed: `ticket_code` widened to 64 bits before any real tickets exist in the old 32-bit format; `OrderItemSchema`'s quantity cap unified with `TierPicker`'s own `PER_ORDER_MAX` via a new shared `lib/orderLimits.ts` (the two had drifted — 20 vs 10 — with no reason a direct-POST bypass should ever get *more* than the UI allows); a `tierKey`-uniqueness check added across `items`, since a per-item quantity cap alone doesn't stop the same tier being repeated across entries to reassemble any total; both webhook routes guard `JSON.parse` with a clean 400 instead of an ungraceful 500; `reserveOrder`'s unknown-tierKey case returns `{status: 'invalid_tier'}` instead of an uncaught throw; the SumUp webhook's `id` validated as `z.uuid()`; the Sanity webhook rejects signatures older than 5 minutes (derived from Sanity's documented retry timing, not guessed) with a committed, genuinely DB-free unit test; `createOrder` gained a lenient Postgres-backed rate limit (`lib/rateLimit.ts`, new `reservation_attempts` table) with a Cloudflare Turnstile step-up challenge once crossed, rather than a hard block — chosen over Upstash/Redis as disproportionate at this project's current scale, and over a flat IP block since real buyers can share a NAT'd IP. One finding was caught and corrected mid-review rather than shipped wrong: an initial "high severity" `checkoutId` URL-injection claim didn't survive tracing the actual call path — the DB-equality lookup against `orders.provider_session_id` already gates it, independent of any format validation. `TierPicker.tsx`'s Turnstile callback uses `useEffectEvent` (React 19.2+) to avoid resubmitting stale form values if a field is edited while the challenge is showing, without needing the callback back in the mount effect's dependency array. Real end-to-end confirmed in-browser: rate limit correctly triggers `challenge_required` (first seeded under the wrong key — `'unknown'`, assuming no forwarded-for header on localhost — before discovering `next dev` actually populates one with the raw loopback address, `::1`), the real Turnstile widget rendered, hit a genuine "domain not authorized" error (`localhost` wasn't yet in the widget's hostname allowlist — added, fixed), then solved and auto-resubmitted through to a real SumUp checkout. Migration pushed live; test keys swapped for real ones (secret key confirmed genuinely active — rejects both a garbage token and Cloudflare's own test-suite dummy token, where the test secret key had accepted both)
  - **RLS gap found and closed**: `tiers` and `reservation_attempts` predate a new project-level trigger that auto-enables RLS on new tables, so neither had it — closed with a migration matching `6DB.6`'s original no-policies fail-safe pattern exactly. Verified against a throwaway container (all five tables now `rowsecurity=true`) and confirmed live, including that the app's own connection is unaffected
- [x] 7API.5. SumUp `FAILED` no longer treated as final (`fix/sumup-failed-not-terminal`) — found while probing hosted-checkout behaviour for 8UI.2. Sandbox-verified: a declined card fires a `CHECKOUT_STATUS_CHANGED` webhook (body `status: FAILED`), the buyer can retry on the same hosted page, and a successful retry fires another (`status: SUCCESSFUL`) with the checkout then reading `PAID` — every webhook carrying the same checkout `id`. (Corrects `7API.4`'s note that the payload carries no status — it does, it's just still not trusted.) The old `FAILED → failReservation` path meant the first webhook released the seats and failed the order, so the PAID one hit the fast path: charged, no tickets, seats resold. Now only `EXPIRED` fails an order; `FAILED` leaves it `pending` with stock held, and abandoned checkouts fall to the sweep. `confirmOrder` tests updated, plus a FAILED-then-PAID retry case — both new cases confirmed failing against the old code. Sandbox only so far, so no real buyers affected
- [x] 7API.6. Reservation hold shortened and derived — checkout `valid_until` 25 → **15 minutes** (abandoned seats return sooner on busy releases), sweep 30 → **20 minutes**. Both now live in `lib/reservationWindow.ts`, sweep derived as checkout window + 5-minute margin rather than a separately hard-coded interval, so the two can't drift into an order where a late payment lands on released seats. Sweep boundary ad-hoc-verified against a throwaway container (19-minute-old pending order kept, 21-minute-old released). No way to detect a buyer abandoning SumUp's page, and the hosted URL stays payable until `valid_until`, so window length is the only lever
- [x] 7API.7. `previousSoldOut` tiers latch open once opened (`fix/tier-release-latch`) — `computeRemainingStock` used to recompute "is the previous tier sold out?" from scratch on every read, against `reserved` (which includes unpaid pending holds). So the last seats of a tier going into an unpaid hold opened the next tier, and the sweep releasing them closed it again: tiers flapped, buyers mid-checkout on the newer tier got `tier_not_open`, and cheaper seats reappeared after others paid more — more often since 7API.5 lengthened holds. Fix: new nullable `tiers.opened_at` (migration pushed live ahead of merge, since `getTierAvailability` now reads it); new `lib/latchOpenTiers.ts` sets it, write-once via `where opened_at is null`, inside `reserveOrder`'s transaction straight after the seat increments — the only write that can sell a tier out. `computeRemainingStock` treats a latched tier as open regardless of the previous tier's stock. Originally planned to latch from the `/api/stock` read path too; dropped, since that route has no Sanity tier list and would need an extra Sanity fetch per poll for no gain. Released seats on the earlier tier go back on sale alongside it — chosen over gating on *paid* sales only, which would leave nothing on sale while the last seats sit in unpaid holds at peak demand. Tests: two pure `stock.test.ts` cases, plus a committed Testcontainers test (`latchOpenTiers.test.ts`) running the real reserve → abandon → sweep → reserve sequence; both latch cases confirmed failing with the latch call removed. `TierAvailability`'s duplicate definition in `getTierAvailability.ts` removed in passing (now imported from `stock.ts`)

---

<a name="m8"><h3>Milestone 8: Confirmation & Delivery</h3></a>

> [!IMPORTANT]
> **Goal:** Buyer gets their tickets (QR codes) without the flow depending on instant email delivery, and can check order status without the confirmation email having arrived.

**Decisions (Milestone 8):**

- **Order page keyed by a separate `access_token`, not `orders.id`.** The page shows QR codes, so its URL *is* the tickets. `orders.id` is already exposed as SumUp's `checkout_reference` and in the checkout description — visible on buyer receipts and in a merchant dashboard shared with a sister business.
- **Email lookup never displays tickets.** "Email + event lookup" becomes a resend-to-that-address form with a neutral response ("if we have an order for that address, we've sent it again") — knowing someone's email gets you nothing but sending them their own confirmation. Doubles as the retry path for a failed send.
- **QR codes delivered as PNG attachments**, plus a "View your tickets" link to the order page. Base64 `data:` URI images are stripped by Gmail, so inline embedding is unreliable.
- **Brevo calls run via Next's `after()`**, never inline — the webhook's response and success never depend on Brevo. As built (8API.1): `confirmation_sent_at` doubles as an atomic claim; a failed send releases it, and both the webhook's "already paid" fast path and the order page trigger a send — so a re-delivery or the buyer's next visit retries, with no cron.
- **Plain HTML template**, not React Email — one template doesn't justify the dependency. Revisit if Milestone 10 adds refund notices.
- **Sender `tickets@c58.uk`, reply-to the business Gmail.** As built (8DX.2): sending domain `c58.uk`; Brevo traffic (return-path, link tracking, images) runs through the branded subdomain `mail.c58.uk`, isolating the root domain's reputation from campaign complaints — `tickets.c58.uk` deliberately left free for a future ticketing/door app. **Click tracking stays on, anonymised** (revised in 8API.1): Brevo has no per-email switch (disabling is an Enterprise request), and it already handles the tickets themselves as attachments, so routing the order-page link through its redirect (via our own `mail.c58.uk`) adds little. Account-level anonymous tracking counts opens/clicks without tying them to recipients; the transactional log still shows delivery per recipient. Brevo can't authenticate a `gmail.com` sender (spam-folder risk for tickets). No mailbox needed on `c58.uk` to send — only Brevo's DKIM/verification/DMARC records, added in Vercel DNS (the domain's nameservers; no MX/SPF/DMARC records exist yet, so nothing to conflict with).

<a name="m8-doing"><h4>In Progress (Milestone 8)</h4></a>

<a name="m8-todo"><h4>To Do (Milestone 8)</h4></a>


<a name="m8-blocked"><h4>Blocked (Milestone 8)</h4></a>

<a name="m8-done"><h4>Completed (Milestone 8)</h4></a>

- [x] 8UI.3. Resend form at `/orders` (`feat/resend-tickets-form`, 2026-11-24) — email in, tickets resent, nothing displayed; also the fallback for a first confirmation lost to a crash mid-send (8API.4's accepted gap)
  - **Which orders:** paid orders matching the address case-insensitively (new `lower(email)` index), for events **today or later** (UK date, so the event-day buyer at the door is covered — one Sanity lookup per event), the **5 most recent** at most
  - **Queued, never dropped:** migration adds `orders.resend_requested_at` (the queue) and `last_resent_at` (the cooldown). A request queues each order unless it's already waiting or was resent in the last **30 minutes** — repeated presses or many IPs can't flood an inbox. `sendTicketResend` claims in one statement (CTE `for update skip locked`, returning the old values), sends, and on failure restores both — so a **Brevo quota or outage leaves it queued** and the cooldown unspent. The hourly retry sends queued resends (10 per run) **after** first confirmations, so resends never take quota from new buyers; the daily watchdog fails on failed resends. A successful resend also marks a never-sent first confirmation as sent, so the retry doesn't follow with a duplicate
  - **Fresh idempotency key per resend** — the order id is the first confirmation's key, and Brevo drops a repeat for 30 minutes
  - **Reveals nothing:** the same reply ("Request received" panel, showing the typed address back) whatever the address; the lookup and sends run in `after()`, so response time doesn't differ either. Rate-limited on checkout's counter with a Turnstile challenge once exceeded
  - **Refactors on the way:** `emailOrderTickets` (render-and-send shared by first confirmation and resend), `TurnstileChallenge` (shared by the ticket picker and this form; renders into a ref'd element), `lib/clientIp`, shared retry settings in `retryInSequence`; migrations in tests now run on a notice-silent connection
  - **Linked** under the ticket picker on our own events (whatever the sale state) and in the footer; per-event FAQs can link to `/orders` as content
  - **Verified:** unit + Testcontainers tests (queue/cooldown/upcoming filter, claim race, re-queue on failure, retry order and cap, the action's identical replies and after() timing, the form); migration pushed live; checked locally against the live database — resend received with QR attachments, an immediate repeat sent nothing, an unknown address got the same reply

- [x] 8API.6. Reliable retry schedule (`feat/retry-schedule-pg-cron`, 2026-11-23) — found after 8API.4 shipped: GitHub ran the "hourly" workflow only **~3–4 times a day** (scheduled runs are best-effort), and **disables scheduled workflows in public repos after 60 days without repository activity** — silently — so a quiet stretch between events would have stopped the retry altogether
  - **Hourly retry moved into the database:** a `pg_cron` job, `retry-paid-order-follow-ups`, at :17 calls `POST /api/cron/retry-confirmations` via `pg_net` (migration `20261123120000_schedule_follow_up_retry.sql`). URL hardcoded to `https://www.c58.uk` (the apex redirects); `timeout_milliseconds` 60s, as `pg_net`'s default is a few seconds and a run can send 20 emails. Guarded to skip where `pg_cron`/`pg_net` are absent (Testcontainers)
  - **Secret in Supabase Vault**, never in the repo: `cron_secret`, created once in the SQL editor, read per run from `vault.decrypted_secrets`. Rotating `CRON_SECRET` now means Vercel, Vault and GitHub
  - **GitHub stays as a daily watchdog** (06:17 UTC): `pg_net` is fire-and-forget — the cron run succeeds once the request is queued, and the response lives in `net._http_response` for ~6 hours — so nothing in Supabase alerts. The daily run retries too and fails (emailing the owner) on an endpoint error or a failed send; overlap with an hourly run is harmless thanks to the claim columns. The 60-day rule still applies to the watchdog, but losing it loses the alert, not the retries
  - **Accepted:** Supabase's Free plan pauses a project after 7 days of inactivity, stopping its jobs — covered by the site's daily traffic and the keep-alive workflow, with a warning email a week ahead
  - README documents the three database jobs, the Vault setup and the queries to check runs and responses; [`docs/brevo-quota-plan.md`](../brevo-quota-plan.md)'s runbook updated for daily alerts

- [x] 8API.5. Enforce the sale state (`feat/enforce-sale-state`, 2026-11-19) — found 2026-11-06, widened 2026-11-12: only capacity and the previous-sold-out release were enforced; tier `saleStart`/`saleEnd`, `ticketingStatus` (display-only) and the event date stopped nothing, and the status label stayed "On sale" after a sell-out
  - **`lib/saleState.ts`:** pure rules shared by the server action and the ticket picker. `tierWindow` — `saleEnd` applies to every tier, `saleStart` only to `scheduled` tiers (a stale one on a `previousSoldOut` tier is ignored). `eventSaleState` — the **editor's explicit status wins** (closed / not open / sold out), then the **event date** (online sales close at **00:00 UK time on the event date**: the last confirmations go out before the night, nobody buys online in the queue, there's paying on the door), then live stock (every tier sold out → sold out; sold out or past its window → closed). Buyer-facing messages live alongside, so the server and the picker can't drift
  - **Server:** `createOrder` refuses with the reason before reserving (event details fetched published, now including `ticketingStatus`, the event date and tier windows); `reserveOrder` takes the same clock and returns `tier_not_on_sale` for a tier outside its window, before any transaction
  - **Display:** the "Tickets" heading and label moved into `TierPicker`, which computes the live state once stock loads. The clock is only read after mount, so the server render and first client render match (the page is prerendered and cached). Tiers show "Sold out", "Opens once the previous tier sells out", "On sale from 21 Nov, 7:00 pm" (`formatSaleTime`, always UK time) or "Sale ended"; when the event isn't on sale the purchase form is replaced by the reason
  - **Accepted:** the cached page shows the editor's status until stock loads (buttons disabled meanwhile), and the picker's clock doesn't tick — a page left open past a boundary is stale until reloaded. The server enforces either way
  - **Tests:** the rules (fixtures in `tests/fixtures/saleState.ts`), the action's refusals without reserving, the tier windows against Testcontainers, the picker's states, `formatSaleTime` across GMT/BST

- [x] 8API.3. Opted-in buyers added to the Brevo marketing list (`feat/marketing-opt-in`, 2026-11-09) — **ships dormant** behind `MARKETING_OPT_IN_ENABLED` (compliance C6, 2026-11-12): while unset the checkbox is hidden, `createOrder` forces opt-in off server-side, and the sync and its hourly retry do nothing. Switch on (env var + redeploy) once the privacy policy names Brevo as the marketing processor
  - **Dormant switch verified:** a production build of an on-sale event page renders the ticket form without the checkbox; tests cover the server-side force (a hand-crafted `marketingOptIn: true` is recorded as false — confirmed failing with the guard removed), the sync skipping without claiming (so earlier opt-ins still sync once switched on), and the retry returning an empty summary of the same shape
  - **Migration:** `orders.marketing_synced_at` (claim, like `confirmation_sent_at`); existing opted-in paid orders backfilled
  - **`lib/syncMarketingOptIn.ts`:** claim only where `status = 'paid' and marketing_opt_in` — abandoned checkouts and opted-out buyers never reach Brevo; release on failure; never throws. `addContactToList` uses `updateEnabled` and never sends `emailBlacklisted`
  - **Consent evidence** as Brevo contact attributes (normal, created in the dashboard): `OPT_IN_SOURCE`, `OPT_IN_DATE` (UK date of the order via new `londonDate()`), `OPT_IN_WORDING` (the checkbox text — one constant, `lib/marketingOptIn.ts`, shared with `TierPicker`), `OPT_IN_ORDER` (the order row proving it), `LAST_EVENT`
  - **Triggers:** `runPaidOrderFollowUps()` runs the confirmation and the sync side by side from the webhook and order page; the hourly retry covers both via a shared `retryInSequence()`, and the workflow fails on a failure in either
  - **Verified end to end locally against the live database and Brevo:** opted-in purchase → on list 3 with all five attributes (an existing contact's own fields kept); not-opted-in purchase (plus address) → not a Brevo contact at all; **blocklisted contact re-buying with the box ticked stays blocklisted** (attributes updated to the newest order). A re-opt-in after unsubscribing therefore needs re-subscribing by hand or through a Brevo form

- [x] 8API.4. Scheduled retry for unsent confirmations (`feat/confirmation-retry`, 2026-11-05) — closes the gap found in 8DX.1: a failed send was otherwise only retried when the buyer reopened their order page
  - **`sendOrderConfirmation`** now returns `'sent' | 'skipped' | 'failed'` (still never throws; the `after()` callers ignore it)
  - **`lib/retryUnsentConfirmations.ts`:** paid orders with `confirmation_sent_at` null, older than 5 minutes (grace for in-flight sends, from `created_at` — there's no `paid_at`; the claim makes an overlap harmless), oldest first, **20 per run**, sent sequentially. Stops after **3 failures in a row** (account-wide: quota, outage, key) rather than on a detected quota error — Brevo's credit-exhaustion response isn't reliably documented (402 vs 401 reports); scattered failures don't block the queue. Batch cut from the planned ~50: at ~1s per send, a run killed by a function timeout mid-send would leave that order claimed but never sent
  - **`POST /api/cron/retry-confirmations`:** `Authorization: Bearer <CRON_SECRET>`, constant-time over SHA-256 digests (no character or length leak through timing); fails closed (500) without the secret; returns counts only
  - **`.github/workflows/retry-confirmations.yml`:** hourly at :17 (in practice GitHub ran it ~3–4 times a day — since 8API.6 the hourly run is `pg_cron`, and this is a daily watchdog) plus `workflow_dispatch`; no repo permissions, no overlapping runs. The job fails — so GitHub emails the owner — on an endpoint error, a non-JSON reply or any failed send. Public repo, so the logged summary is counts only; the runbook in [`docs/brevo-quota-plan.md`](../brevo-quota-plan.md) covers what to do next
  - Hourly rather than once after the daily reset: most failures are transient, Brevo's reset time isn't clearly documented, and runs before a reset stop after three cheap failures. Doesn't help a same-day buyer caught by quota — prevention covers that. Accepted: a crash mid-send leaves a claim it can't see (8UI.3 covers); a send Brevo accepted but we recorded as failed could be duplicated by a retry over 30 minutes later (identical tickets)
  - **Verified locally** (production build, live database): no auth / wrong secret → 401, GET → 405, empty run → all zeros; a paid test order reset to unsent → `found 1, sent 1`, email received with both attachments, second run `found 0`. Unit + Testcontainers tests for selection, scattered vs consecutive failures, the batch cap, and the route's auth
  - New `CRON_SECRET` in Vercel and as a GitHub Actions secret

- [x] 8DX.1. Brevo quota plan — [`docs/brevo-quota-plan.md`](../brevo-quota-plan.md) (2026-11-05). Free plan's 300 sends/day treated as one pool shared by campaigns and confirmations (1 send per paid order, not per ticket). Rules: no campaigns on release days (≥2 days before); daily budget of 250 for campaign recipients + expected orders, with tickets released as the upper bound on orders. Upgrade to Starter (no daily cap, billed monthly) for a release that could sell ~200+ tickets in a day or once the opt-in list passes ~250. Monitoring query for paid orders missing a confirmation. Found while writing it: a confirmation rejected for quota is only retried when the buyer reopens their order page — buyers who never click back get nothing, even after the reset; documented, and planned as 8API.4
- [x] 8API.1 + 8UI.1. Order confirmation email (`feat/order-confirmation-email`, 2026-11-05)
  - **Migration:** `orders.confirmation_sent_at` (pushed live ahead of merge); existing paid orders — sandbox data — backfilled so old order pages don't send weeks-old confirmations
  - **`lib/brevo.ts`:** `POST /v3/smtp/email` client; idempotency key (the order id) in the body's `headers`. Brevo answers a repeated key within its 30-minute TTL with `duplicate_parameter` — treated as already sent, not a failure. `BREVO_REPLY_TO_EMAIL` optional with a warning (replies would bounce off the mailbox-less sender)
  - **`lib/confirmationEmail.ts` (8UI.1):** pure renderer — subject, table-layout HTML and a hand-written text part; Sanity content escaped, multi-line titles collapsed out of the Subject; a deleted event still sends the tickets. `ticketQrPng` (same `QR_OPTIONS` as the page, 600px, ~3 KB) attached per valid ticket, named by code
  - **`lib/sendOrderConfirmation.ts`:** claim → load → render → send → release on failure; never throws. Triggered via `after()` from the SumUp webhook (on payment and on the paid fast path) and the order page — repeat/concurrent calls are no-ops
  - **Tests:** Brevo client, template (incl. hostile Sanity content), Testcontainers sender suite (single/concurrent sends, failure release and retry, duplicate, missing token, deleted event; asserts the failure logs fire, as logs are the only signal). QR PNG renders ~2s inside Jest's sandbox (`pngjs` adaptive filtering) vs ~40ms in Node — tests that only check arguments stub it
  - **Verified end to end locally:** sandbox purchase → email in the inbox from `C58 <tickets@c58.uk>`, 2 scannable PNG attachments, link works, reply goes to the reply-to address, **SPF/DKIM/DMARC pass**; reloading the order page didn't resend; no contact created in Brevo. The webhook trigger (SumUp can't reach localhost) is checked in production after merge

- [x] 8DX.2. Brevo account and `c58.uk` sender authentication (2026-11-03) — unblocks 8API.1, 8UI.1, 8UI.3, 8API.3
  - **Domain:** Brevo's new domain flow — sending domain `c58.uk`, branded subdomain `mail.c58.uk`. Records in Vercel DNS, each verified on `ns1.vercel-dns.com` and Google's resolver before authenticating: `brevo-code` TXT on the root, two DKIM CNAMEs (`brevo1`/`brevo2._domainkey`), branded `mail` CNAME, and Brevo's DMARC TXT (`p=none`, aggregate reports to Brevo's dashboard — the only DMARC record). No SPF or MX added: nothing receives mail on `c58.uk`, and the branded return-path gives SPF alignment
  - **Sender** `tickets@c58.uk` active (no mailbox needed once the domain is authenticated); opt-in list "Tickets - Marketing Opt-In" (ID 3)
  - **API key:** restricted to what Milestone 8 needs (transactional send, contacts read/write, account read), **expires November 2027** (one-year expiry, created 2026-11-03) — renew before then or confirmation emails stop silently. Unknown-IP blocking off (Vercel's egress IPs aren't fixed); re-check after the first production sends, as Brevo's automatic mode can re-enable it
  - Verified with read-only calls from the key: Free plan, 300 sends/day, transactional enabled; list ID 3 resolves; sender active

- [x] 8API.0. SumUp webhook's PAID/FAILED handling extracted into `lib/confirmOrder.ts` (PR #37) — no behaviour change; prerequisite for 8UI.2. First committed test for it: Testcontainers-backed, covering per-admission ticket fan-out across line items, idempotency, a concurrent double-confirm, stock release, and SumUp lookup failure — idempotency and race cases confirmed failing with the atomic-claim guard removed
- [x] 8UI.2. Post-payment page at `/orders/[token]` (`feat/order-status-page`). New `orders.access_token` (nullable unique; migration pushed live ahead of merge) — 256-bit base64url from `lib/generateAccessToken.ts`, generated in app code rather than as a column default (a `gen_random_bytes` default would need pgcrypto), stored by `reserveOrder` and returned in `ReserveResult`. `createCheckoutSession` gained a `redirectUrl` argument, set by `createOrder` to `${NEXT_PUBLIC_SITE_URL}/orders/<token>`. `lib/getOrderByToken.ts` rejects anything not shaped like a token before querying. The page: `await connection()` for per-request rendering (`export const dynamic` is removed under Next 16's `cacheComponents`; `connection()` works either way); calls `confirmOrder` for a `pending` order with a checkout id and re-reads (the re-read is where branch 3's ticket codes will come from), tolerating a SumUp failure by still rendering it as pending; event details via new `EVENT_BY_DETAILS_ID_QUERY` (forward `eventDetails.event` ref); paid / confirming / not-completed states with lines and total. `PendingRefresh` re-renders every 3s and gives up after ~1 minute. A pending order with no checkout id shows "payment never started" (no polling) — and `createOrder` now `failReservation`s and returns `checkout_failed` if `attachCheckoutSession` fails, so that state should no longer arise. Privacy: `noindex`, `referrer: no-referrer` (also strips the token from analytics beacons' `Referer`), and a `RedactedAnalytics` client wrapper whose `beforeSend` hooks rewrite `/orders/<token>` to `/orders/[token]` for both Vercel Analytics and Speed Insights (event shapes checked against the installed packages' types). Known, accepted: Vercel request logs still record the raw path. Tests: token generation/storage/lookup against Testcontainers, `redirect_url`/`return_url` in the SumUp request, URL redaction. Sandbox-verified hosted-checkout behaviour it's built around:
  - **No automatic redirect** — `redirect_url` only adds a "Back to merchant website" button to SumUp's success page, so some buyers will never reach this page; email (8API.1) is the primary delivery path, this is the fast one
  - **No query parameters appended** — the URL arrives exactly as sent
  - **3DS still ends on SumUp's success page**, never direct to `redirect_url`, so the checkout is already `PAID` by the time the button exists — the buyer can still beat the webhook, which `confirmOrder` covers
  - **Failure page has retry + quick-pay options but no link back** — a declined buyer stays on SumUp, so "not yet paid" (not "failed") is the right state for a `pending` order
  - **Back button / reopening the hosted URL** after success always shows SumUp's success page
  - SumUp stores `redirect_url` on the checkout (readable via the API) — another reason the token is separate from `orders.id`
  - **Real end-to-end run, completed**: local dev server against live Supabase + live SumUp sandbox, throwaway `event`/`eventDetails` published via the Sanity CLI (dated in the past so it never became the homepage's "next event"), no tunnel — SumUp's webhook can't reach `localhost`, so every payment was confirmed by the page itself. Verified: normal purchase lands on "You're going"; token URL works in a private window, a one-character change 404s; declined card → order page shows "Confirming payment" → retry on SumUp's page → order page flips to paid unaided (7API.5's fix, live); Early Bird selling out latched General Admission open (7API.7, live); an abandoned declined order was released by the 20-minute sweep (7API.6, live); `noindex`/`no-referrer` present; analytics logs `/orders/[token]`. Test content and data removed afterwards
  - **Found and fixed in the process**: intermittent `prepared statement "…" does not exist` — `lib/db.ts` connected through Supabase's transaction pooler with postgres.js's default prepared statements, so a statement prepared on one backend could run on another. Measured against the live pooler: 63 of 100 concurrent transactions failed with prepare enabled, 0 with `prepare: false` (now set, per Supabase's transaction-mode guidance). Latent since 7API.1 and app-wide — reservations, the webhook and the stock API would have failed at random under on-sale load. Never seen in tests, which connect directly to a Testcontainers Postgres
  - **Also confirmed live**: the `sanity-tiers` webhook — publishing the test `eventDetails` created its `tiers` rows, and deleting it pinned General Admission's capacity 50 → 1 (its `reserved`), closing `7API.2b`'s open "delete filter undocumented" question
- [x] 8API.2. QR code per ticket on the order page (`feat/ticket-qr-codes`) — `qrcode@1.5.4` (MIT). `lib/ticketQrCode.ts` encodes the bare `ticket_code` only (validation stays server-side at the door), error correction M, black-on-white with a 2-module quiet zone (the card's white padding widens it further), returned as an SVG data URI for `<img>` — no `dangerouslySetInnerHTML`, long-press saves it, and SVG loaded via `<img>` can't run scripts. Options are shared so 8UI.1's email PNG (`toBuffer`, raster `width`) can't drift from the page. Measured: uppercase `C58-` + 16-hex codes stay in QR alphanumeric mode, so 20 characters at M fit **version 1** (21×21 — M's exact v1 alphanumeric capacity); lowercase would fall to byte mode and version 2, as would Q/H. `getOrderByToken` now returns `tickets`, ordered like the lines with `order_items.id` then `tickets.id` as tie-breaks (each line's tickets stay grouped even if two tiers share a name and price; reloads are stable — `tickets` has no `created_at`). Page: paid orders get a Tickets grid above the order summary — one white card per admission with QR, tier, "n of N" and the code as text (door fallback if a scan fails); `used`/`voided` render faded with Scanned/Cancelled; refunded orders show none. No migration. Verified: unit tests (only the code reaches the encoder, options, data URI shape), a Testcontainers test paying through the real `confirmOrder` and reading back one valid ticket per admission, a throwaway round-trip of 50 random codes through an independent decoder (`jsqr`, 50/50), and a manual check on desktop and phone (camera scans, screenshots, long-press save) against throwaway Sanity content, cleaned up afterwards. Noted, not fixed: `npm audit`'s one critical finding is `handlebars` via `ts-jest` (test-only, never shipped) — worth a separate `chore` branch

---

<a name="m9"><h3>Milestone 9: Door Operations</h3></a>

> [!IMPORTANT]
> **Goal:** Staff can scan a ticket at the door on a phone, a used/voided code is rejected, and a rare connectivity outage degrades gracefully instead of reopening the double-admission risk. Full design: [`qr-code-ticket.md`](../qr-code-ticket.md).

**Decisions (Milestone 9, 2026-12-02):**

- **Two phases.** **Phase A** (online scanning) is enough to run a door: staff code, the scan endpoint, the `/scan` page with camera, feedback and email search. **Phase B** (the offline admin device: 9API.3, 9UI.4, 9API.4 and the admin code) waits until Phase A has been used at an event; for a rare outage, a **printed door list** and a pen may be enough.
- **Scans are scoped to one event.** A ticket stays `valid` until scanned, so without this a ticket for next month's event, or an unused one from a past event, would get in tonight. The flip joins `tickets → order_items → orders.event_id`; the scanner opens on today's event (UK date). No migration needed.
- **Email search, exact match** (case-insensitive), not name: orders store no names. It lists that buyer's tickets for tonight's event; staff tick who's coming in and admit them, each with the same atomic flip as a scan, so a ticket scanned elsewhere meanwhile isn't admitted twice.
- **One staff code in Vercel**, not per event in Sanity: the Sanity dataset is public, so any field in a published document can be read by anyone.
- **Library: `barcode-detector`** over `html5-qrcode` (no release since April 2023). It uses the browser's built-in decoder where there is one (Chrome on Android) and a WebAssembly ZXing build elsewhere (iPhone Safari).
- **Door list** for printing: a saved query in Supabase's SQL editor, exported to CSV, rather than a page. It holds buyers' emails: one copy, shredded after the night.

<a name="m9-doing"><h4>In Progress (Milestone 9)</h4></a>

<a name="m9-todo"><h4>To Do (Milestone 9)</h4></a>

Phase B (after Phase A has run an event):

- [ ] 9API.2b. Admin code (single dedicated device) — build on Milestone 10's admin sign-in (10API.4) rather than a second scheme
- [ ] 9API.3. Server-side single-admin-session enforcement — a new admin-code login invalidates/rejects any other concurrent admin session
- [ ] 9UI.4. Admin-device offline mode — continuously-synced local cache; on connection loss, local flip + queue instead of a live call. Regular devices instead hard-stop with "NO CONNECTION — hand off to admin device" (no local write path on those at all). The cache would hold buyers' emails on a phone — consider codes only
- [ ] 9API.4. Reconnect sequencing — admin device drains its queue to the server in order; regular devices refresh their local cache from the server before resuming live scanning

Later:

- [ ] Undo a scan (e.g. the wrong phone scanned) — needs an admin role, since undoing reopens entry; sorted on the door until then
- [ ] Door total for the night (tickets used for the event, from the database) — the scanner's count is per phone and resets on reload

<a name="m9-blocked"><h4>Blocked (Milestone 9)</h4></a>

<a name="m9-done"><h4>Completed (Milestone 9)</h4></a>

- [x] 9DX.1. Door list and staff guide (`feat/door-list`, 2026-12-07) — **completes Phase A**
  - **Door list:** `supabase/queries/door-list.sql`, run by hand in Supabase's SQL editor with the event's Event Details ID pasted in, exported to CSV, one copy printed. Every paid ticket for the event by buyer email: how many they have, tier, code, any scan time so far (UK time), an empty **In** column. Cancelled tickets, unpaid and refunded orders left out. A file rather than a README snippet, so `web/tests/doorList.test.ts` can run it as written against seeded data (a schema change can't quietly break it); removing the cancelled-ticket filter fails it
  - **Staff guide:** `docs/door-staff.md`, one page to print or send round — signing in, keeping the code private, what each screen means, no QR, the door list when the connection drops, shredding it after. **After an outage, when the door is quiet enough, type the codes ticked on paper into the scanner**, so they're marked used and a screenshot of the same ticket can't get in later

- [x] 9UI.1–9UI.3. The scanner page (`feat/scan-page`, 2026-12-05)
  - **Which event (9UI.1):** the **door night** is the UK date, or until **06:00** the day before (`lib/doorNight.ts`) — one date, so at 00:30 it's still Saturday's event. The night's only event opens straight away; none or several, or "Change event", shows a picker of events with ticketing **within 14 days either side** (`getDoorEvents`, new `DOOR_EVENTS_QUERY`), so a wrongly dated event can still be chosen. Picked via `?event=`, honoured only if it's in that window. The scanner covers the whole screen (site navigation included)
  - **Camera (9UI.1):** rear camera via `getUserMedia`, a QR check every 200ms (`useQrScanner`), paused while a result shows, camera released on leaving. The phone's own `BarcodeDetector` where it reads QR (Chrome on Android); otherwise `barcode-detector`'s WebAssembly ZXing (iPhone Safari), loaded only then. **The decoder binary is served from our own site**, not the package's default jsDelivr CDN: `postinstall` copies it to `public/zxing/zxing_reader-<version>.wasm` (ignored by Git; a test checks the copy's SHA-256 against the version the package expects). The same code held in front of the camera counts as one scan for 4 seconds. Camera blocked or missing: says so and points to the other ways in. Needs https (or localhost)
  - **Feedback (9UI.2):** full screen, read at a glance — green **Admit** with the tier, clears itself after 1.5s; red **Already used** (with the time), **Wrong event** (named), **Cancelled**, **Not a C58 ticket**, which stay until tapped (focus on the button); amber **No connection** when the request fails ("nothing was checked") — never shown as an admit. Vibration on Android (iPhones have none, so the flash leads). Running count of admissions on that phone
  - **No QR (9UI.3):** email search lists the buyer's tickets for this event, valid ones ticked, used ones greyed with their time; **Admit N** admits those still ticked. When all are in, the search **clears**, so the next guest doesn't inherit that buyer's list (and a leftover ticket one tap away); if any were scanned elsewhere meanwhile, the list stays up and says so. Or type the code printed under the QR
  - **Changed after the phone test:** the staff code now ignores **all** spaces as well as case ("copperlanternharbour" works), and the 12-character minimum is counted without spaces. The session signature covers the normalised code, so this signed existing sessions out once
  - **Verified:** pure tests for the door night (BST, month and year roll-back, 06:00 boundary), the event choice and the feedback wording; component tests for the flash (auto-clear, held refusal, focus, no vibration on iPhone), the email search (default ticks, admitting a subset and clearing, partial failure keeping the list, empty, offline) and the scanner (scan once, lowercase code normalised, paused under a result, typed code, offline never counted). **Phone test** against the local production build through a cloudflared tunnel, with a test event and test orders: sign-in, camera scan → Admit, the same QR held → no repeats, rescan → Already used, unknown typed code, email search admitting a subset then the rest, offline, change event, reload, sign-out
  - **Found while testing locally:** `next dev` refuses a tunnel's hostname unless it's in `allowedDevOrigins`, so phone tests run against `next start`; and a local production build keeps old Sanity responses in `.next/cache/fetch-cache` across rebuilds (the revalidate webhook only reaches production). Both now in the README

- [x] 9API.1. Scan endpoint, email lookup and "admit selected" (`feat/scan-endpoint`, 2026-12-03) — server actions only; the page that calls them is 9UI.1–9UI.3
  - **`lib/admitTickets.ts` → `admitByCode`:** one conditional `UPDATE` flips `valid` → `used` and stamps `scanned_at`, joined through `order_items` to `orders` so it only matches **this event's** tickets on **paid** orders. Postgres locks the row, so a second scan of the same code re-checks the condition after the first commits and updates nothing: **a code gets in once, however many phones scan it.** Codes are uppercased and trimmed first (typed in by hand); anything not shaped like `C58-` + 16 hex is refused without a query. No migration: `ticket_code` is already unique (indexed), and the joins use existing keys
  - **Refusals explained** by a read after the flip finds nothing (it can't race into an admission): `wrong_event` (checked first: the wrong night matters more than its state that night; the action names the other event from Sanity, e.g. "Open Decks, 16 May"), `cancelled` (voided, or the order isn't paid, so a refunded order's tickets are refused before Milestone 10 voids them), `already_used` with the time, `unknown`. A ticket refused on the wrong night **stays valid** for its own
  - **`admitTicketIds`:** the same flip for the tickets ticked after an email search; returns the ids actually admitted. **`lib/findTicketsByEmail.ts`:** exact address, ignoring case and outer spaces (existing `lower(email)` index), this event, paid orders, used tickets included with their time
  - **`app/scan/actions.ts`:** `scanTicket`, `searchTickets`, `admitSelected` — each calls `requireScanSession()` first, then validates with Zod (Sanity-id-shaped event id, code ≤ 100 characters, real email, 1–50 ticket UUIDs, de-duplicated). `admitSelected` re-reads the buyer's list, so staff see why any weren't admitted. Nothing logs a code or an address
  - **Decided for 9UI.1 (2026-12-03):** "tonight" is the event dated today (UK), or **until 06:00** the previous day's: entry usually stops by midnight, so this is a buffer. **No override** for another night's ticket: staff see which night it's for, and a manager deals with it case by case
  - **Verified:** Testcontainers tests (`tests/helpers/seedOrder.ts` seeds paid orders straight in) — admit once then "used at", typed lowercase, another night's ticket refused and left valid (then admitted on its night), voided and refunded refused, unknown codes, **five phones scanning one code at once → exactly one admitted**, a scan racing an "admit selected" → one admission, the email search's matching rules (case, exact only, `%` not a wildcard, event and paid only). Removing `status = 'valid'` fails 5 tests and removing the event check fails 2. Action tests (mocked): nothing touched without a session, the other event named (or not, if deleted), invalid input refused without a lookup, repeated ids not counted as refusals

- [x] 9API.2. Staff code sign-in (`feat/scan-staff-session`, 2026-12-02)
  - **`/scan/login`:** the shared `SCAN_STAFF_CODE` in, a signed httpOnly cookie out — `sameSite: strict`, sent only to `/scan`, valid **12 hours**. HMAC-SHA256 with `SCAN_SESSION_SECRET`, and the signature covers the code too, so **changing the code signs every device out**. The code is compared in constant time, ignoring case and extra spaces (typed on phones); the role in the cookie leaves room for Phase B's admin
  - **Fails closed:** a code under 12 characters or a secret under 32, or either missing, refuses sign-in and invalidates every session. Production-only env vars, so previews stay closed
  - **Rate limit:** 10 wrong codes per IP per 10 minutes, then locked out for the window — checked before the code, so a locked-out IP learns nothing even from a correct guess. Failures only, so staff on shared venue WiFi don't lock each other out. Stored in `reservation_attempts` under a `scan-login:` prefix — same cleanup job and retention (compliance inventory updated); no migration
  - **Every page and action checks the session itself** (`requireScanSession`), not a layout. The session read comes first, before the config check: returning early without it let the build prerender `/scan` as a permanent redirect to sign-in. Now `/scan` is a partial prerender — static loading shell, session checked per request. `noindex`
  - `/scan` is a placeholder (signed in, sign out) until 9UI.1
  - **Verified:** unit tests for the config, code check and tokens (expiry, forged payload, other secret, code change), and the sign-in action (cookie options, wrong and missing code counted, locked-out IP refused even the right code, unconfigured); the production build run locally — no cookie redirects to sign-in, a valid cookie shows the page, a forged one redirects. Testcontainers test for the limit: locks out on the tenth wrong code, forgets after the window, and its count and checkout's stay apart in both directions. Browser-checked in `next dev`: redirect to sign-in, wrong code, mixed-case code, cookie flags (HttpOnly, Strict, path `/scan`, ~12h), not sent with the public site's requests, edited cookie rejected, sign out, code change signs out, unconfigured, lock-out after 10 wrong codes
  - **Form:** after a wrong code the field (cleared by React) gets focus back and `aria-invalid`, the error is a `role="alert"` linked by `aria-describedby`; a lock-out leaves focus alone, as retyping can't help. Component test confirmed failing with the refocus removed

---

<a name="m10"><h3>Milestone 10: Refunds & Hardening</h3></a>

> [!IMPORTANT]
> **Goal:** Full-order refunds work end-to-end (v1 — no partial refunds), and the whole flow is documented for client handover.

**SumUp, from its docs (2026-12-08):**

- Refunds take the **transaction** id, not the checkout id we store: read it at refund time from `GET /v0.1/checkouts/{id}` → `transactions[].id`
- `POST /v1.0/merchants/{merchant_code}/payments/{transaction_id}/refunds`, empty body = full refund, API key accepted. An older guide documents `/v0.1/me/refund/{txn_id}` (pounds, 204, OAuth) instead, and sandbox support for refunds isn't documented: **prove the endpoint in the sandbox first**, or with one small real purchase
- **No refund webhook** (the only event is a checkout status change): a refund made in SumUp's dashboard or app never reaches the site, and **the tickets stay valid at the door**. Refunds go through the site only
- SumUp keeps its fee on the original payment

**Proved in the sandbox (2026-12-09)**, with a £1 hosted checkout paid in the browser (paying by API stops at 3-D Secure) and a throwaway script printing response shapes only:

- The checkout's `transactions[]` holds the payment: `id`, `status: SUCCESSFUL`, `amount` in pounds
- The v1.0 refund with an empty body: **201**, `status: successful`, `amount` in **pence** (unlike everything else). Our API key may refund: no new key or scope
- A repeat: **409** `CONFLICT`
- **A refunded transaction's own `status` stays `SUCCESSFUL`.** The refund only appears as an `events[]` entry, `type: REFUND`, `status: REFUNDED` (also in `transaction_events[]`). So "already refunded" means the REFUND events add up to the payment, not the transaction's status

**Decisions (Milestone 10, 2026-12-08):**

- **No right to a refund:** tickets for a leisure event on a specific date are exempt from the 14-day cooling-off period (Consumer Contracts Regulations, reg. 28(1)(g)). Refunds follow the policy already decided for the ticket T&Cs ([compliance inventory](../compliance-inventory.md) D4): **owed if C58 cancels**, on request for a postponement (within a set window) or a materially different event, otherwise at the organiser's discretion
- **An admin page in the site** (not a script, not SumUp's app plus marking it here): the client refunds without a developer, and buyers never start a refund themselves
- **One shared admin code** for the 2–3 people who refund: no per-person accounts, so no record of *who*; each refund records its time
- **Places go back on sale** if the event hasn't happened
- **No refund once a ticket on the order has been scanned:** a manager deals with it outside the system
- **The buyer is emailed:** refunded, tickets cancelled
- **Cancelling a whole event** (refund every order) is later; one order at a time until then. It's what a cancellation obliges, so it comes first after v1
- **Order of steps,** so a buyer can never have their money back and valid tickets: claim the order `paid` → `refunding` in one conditional `UPDATE` (two clicks can't both refund; the door refuses its tickets meanwhile) → SumUp refund (success, or `409` with the refund confirmed in the transaction's events) → one transaction voids the tickets, sets `refunded` and `refunded_at`, releases the stock. If SumUp refuses, back to `paid`; if its answer is unclear, held as `refunding` and retried (see 10API.1–10API.3)
- **The page:** `/admin/orders` finds orders by **exact** email or ticket code, across events (paid and refunded only, upcoming first, event named from Sanity); no list of every order. `/admin/orders/[id]` shows the order and its tickets read-only (also the "order status" view), with **Refund** only when allowed; the confirmation states the amount on its button and what happens (tickets cancelled, places back on sale, buyer emailed, SumUp keeps its fee, can't be undone). Phone-first, the scanner's look
- **Security for the admin side:**
  - **Its own code and secret** (`ADMIN_CODE`, `ADMIN_SESSION_SECRET`), separate from the door staff's: a door code leaking can't refund anything, and either can be rotated alone. Longer minimum for the code (a four-word passphrase)
  - **Cookie** `role: 'admin'` (the format already allows it), httpOnly, `sameSite: strict`, sent only to `/admin`, **valid 2 hours** rather than the door's 12
  - **Wrong codes rate-limited** as the scanner's, under an `admin-login:` prefix
  - **Every admin page and action checks the session itself**, and the refund action re-reads the order on the server: it refunds the order's own `amount_total`, never an amount from the request, and refuses unless the order is `paid` with no ticket used
  - **Logs** record order id, amount and time, never an email or code
  - Closed unless configured, like the scanner

<a name="m10-doing"><h4>In Progress (Milestone 10)</h4></a>

<a name="m10-todo"><h4>To Do (Milestone 10)</h4></a>

- [ ] 10UI.1. `/admin/orders` search, order page and refund confirmation
- [ ] 10API.5. Refund email to the buyer (Brevo)
- [ ] 10QA.1. Sandbox end-to-end: buy, refund, scan refused, place back on sale, email received
- [ ] 10DX.1. Client-facing ticketing ops documentation (mirrors CMS guide pattern from MVP roadmap) — refund flow, reading order status, "never refund in the SumUp app"; links the door staff guide

Later:

- [ ] **Refund every order for an event** — for a cancelled event, when refunds are owed. Build it before it's needed rather than during a cancellation: one confirmation for the event, then each order through the same claim → refund → void sequence, paced for SumUp's rate limits, with a report of any that failed and a safe re-run

<a name="m10-blocked"><h4>Blocked (Milestone 10)</h4></a>

<a name="m10-done"><h4>Completed (Milestone 10)</h4></a>

- [x] 10API.1–10API.3. Refund core (`feat/refund-core`, 2026-12-09) — server side only; the admin page is 10UI.1
  - **Migration:** `refunding` added to the order statuses; `orders.refund_started_at` and `orders.refunded_at`. The door, resends and the email/opt-in retries already accept `paid` only, so a `refunding` order's tickets are refused with no change there
  - **SumUp (`lib/sumup.ts`):** `getCheckoutTransaction` (payment id and amount in pence), `getRefundedPence` (REFUND events not failed — the transaction's status never changes), `refundTransaction` (no amount sent: `accepted`, `conflict` on 409, `refused` on another 4xx, throws on 5xx/network)
  - **`lib/refundOrder.ts`:** claim (`paid` → `refunding`, only with no ticket used) → payment found and equal to `amount_total`, skipped if SumUp already shows it refunded, a part-refund left for a manager → refund → one transaction voids the tickets, sets `refunded`/`refunded_at`, releases the stock. A result for every case (`refunded`, `already_refunded`, `not_found`, `not_paid`, `ticket_used`, `in_progress`, `payment_mismatch`, `provider_refused`, `provider_unavailable`). Logs order id, amount and outcome only
  - **Held refunds:** back to `paid` only when SumUp refused. A timeout or 5xx holds the order as `refunding` (tickets refused); after **2 minutes** a retry may take the claim over, and never reverts it to `paid` without proof nothing moved. `lib/retryHeldRefunds.ts` runs on the hourly follow-up job (up to 10, stops after three unclear answers in a row); the daily GitHub watchdog fails, emailing the owner, on any held refund its run couldn't finish
  - **Verified:** sandbox refund (see SumUp notes above). Unit tests for the SumUp calls; Testcontainers tests for the refund (happy path, used ticket, two at once refund once, refused, amount mismatch, unclear → held, stale claim finished or kept, 409 believed only when the refund shows, refunded in SumUp, part-refund, constraint, no email in logs), the door refusing a `refunding` order, and the held-refund retry. Removing the used-ticket check, the 2-minute wait (claim and retry) or the resumed-claim guard each fails a test
  - **Known gap:** a ticket scanned in the same instant as the claim can still be admitted, as the door's update doesn't lock the order. Rare (refunds are one at a time from the admin page), left for now

- [x] 10API.4. Admin sign-in (`feat/admin-sign-in`, 2026-12-08)
  - **One sign-in, two areas:** the scanner's code sign-in made generic rather than copied — `lib/sessionToken.ts` (replaces `scanSession.ts`) signs and checks cookies for a `SessionKind`; `DOOR_SESSION` keeps the door's values, `ADMIN_SESSION` uses `ADMIN_CODE`/`ADMIN_SESSION_SECRET`, a 20-character minimum, **2 hours**, cookie `c58_admin` sent only to `/admin`. Shared `lib/sessionAuth.ts`, `lib/codeSignIn.ts` and `app/components/CodeSignInForm.tsx`; wrong codes rate-limited per area (`scan-login:`, `admin-login:`)
  - **Kept apart:** a session is only accepted by its own area — separate secrets first, the signed role second (tested with both areas given the same code and secret). The door code doesn't open admin
  - **`/admin`:** sign-in page and a placeholder "Signed in" page with Sign out, hidden from search engines, until 10UI.1. Closed unless configured. Door sessions already signed in keep working (cookie format unchanged)

---

<a name="map"><h3>Progress Map</h3></a>

```mermaid
---
title: Progress Map
---
graph TD

m6["`**Milestone 6**<br/>Ticketing Foundation`"]:::mile
m7["`**Milestone 7**<br/>Purchase Flow`"]:::mile
m8["`**Milestone 8**<br/>Confirmation & Delivery`"]:::mile
m9["`**Milestone 9**<br/>Door Operations`"]:::mile
m10["`**Milestone 10**<br/>Refunds & Hardening`"]:::mile

m6 --> m7 --> m8 --> m9 --> m10

class m6,m8 open

classDef default fill:#f9f
classDef open fill:#ff9
classDef mile fill:#9ff
```

---

<a name="out-of-scope"></a>

## Out of Scope (for this roadmap)

- Partial refunds (deliberately deferred — see Milestone 10 rationale in `sale-architecture.md`)
- Ticket transfers / name changes between buyers
- Waitlists for sold-out tiers
- Analytics / sales reporting dashboards
