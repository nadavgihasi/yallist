# Group Trip App — Implementation Spec

> **Note (2026-10-24):** This spec was written around Supabase. The tech stack, security enforcement, realtime/notification plumbing, sign-in providers and build-plan details in §1, §2, §5, §6 and §11 are superseded by [tech-decisions.md](tech-decisions.md). Product behavior, data semantics, domain rules and design remain authoritative here.

A mobile + web app for planning a group trip together: a shared **bring list** (gear people already own) and **buy list** (things someone purchases), where everyone claims what they'll bring, marks what they bought and what it cost, and the app shows who owes whom. Israel-first: Hebrew, right-to-left, WhatsApp-native sharing, Bit/PayBox for settling up. A later phase helps the group choose a place.

The look is design system v3 in `design/` (tokens, brand, component specs; see §9). The 17 v1 mockups in `design/v1/screens/` are superseded for look but remain the reference for layout and copy where the design system has no screen. This document is the source of truth for behavior, data and architecture.

---

## 1. Product decisions already made

These were decided during design. Do not re-open them without asking.

- **Members are individual people**, not households.
- **Two lists per trip:** `bring` and `buy`. Items are grouped into categories inside each list.
- **Three item kinds:**
  - `single` — one person takes it (e.g. מנגל).
  - `qty` — a total quantity, people claim parts (e.g. 8 chairs: Michal 3, Shira 2).
  - `each` — every member brings their own (e.g. sleeping bag); each member ticks "יש לי".
- **Anyone in the trip can add and delete items.** Organizers additionally manage members, settings, and can delete the trip.
- **Joining needs no account.** A friend opens the invite link in a browser, types a name, and is in (anonymous auth). Installing the app is offered, never required.
- **Optional organizer approval:** per-trip switch. When on, link-joiners land in a pending state until an organizer approves.
- **Invite link can be rotated;** the old link stops working immediately.
- **Sign-in for app users:** Google and Apple (Apple's App Store rules require an equivalent privacy-focused option when offering Google sign-in). Anonymous users can later link Google/Apple without losing data.
- **Costs split equally** among an expense's participants by default. By default every active member participates; each expense can exclude people (e.g. beer only for those who drink). An expense can also be split by weight (an adult 2, a child 1), or by each person's amount, typed, adding up to the total (Splitwise's "exact amounts"; stored as a part for each of them but one, the last taking the rest). A trip setting, off by default and changed by organizers, starts each new expense by weight: 1 plus who comes with each person without the app ([split by people](specs/split-by-people.md)).
- **Settling up:** the app computes the minimal set of transfers. Payment happens outside the app (Bit / PayBox). The payer marks "סומן כשולם"; the receiver can confirm "קיבלתי את הכסף". The receiver can send a reminder.
- **Trip-day mode:** during the trip dates, a "מה הגיע?" checklist lets people mark what physically arrived. Must work offline (campsites often have no reception) and sync later.
- **After the trip:** summary with settle-up progress, stats, and "שכפול לטיול הבא" (duplicate people + lists with new dates).
- **Currency:** ILS only for now. Store money as integer agorot.

---

## 2. Tech stack

| Concern       | Choice                                                          | Notes                                                                                                                      |
| ------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Client        | **Expo** (React Native) + **Expo Router**, TypeScript strict    | One codebase for iOS, Android, and the web join link. Use the latest stable Expo SDK.                                      |
| Backend       | **Supabase**: Postgres, Auth, Realtime, Storage, Edge Functions | Local dev via Supabase CLI (Docker). Schema lives in `supabase/migrations`.                                                |
| Server state  | **TanStack Query** with persisted cache                         | Offline: persisted queries + paused mutations that resume on reconnect.                                                    |
| Auth          | Supabase anonymous sign-in; Google + Apple via ID-token sign-in | Follow the current Supabase docs for native Google/Apple sign-in on Expo. Use identity linking to upgrade anonymous users. |
| Styling       | Typed theme tokens (`src/theme`)                                | RTL-safe: use start/end, never left/right.                                                                                 |
| Fonts         | Rubik 400/700/800, via `@expo-google-fonts/rubik`               | Covers Latin and Hebrew.                                                                                                   |
| Glass effects | None                                                            | The design system is flat: outlined cards on `ground`; only the floating button and the toast have a shadow.               |
| Illustrations | `react-native-svg` components                                   | Trip cover scenes, see Appendix B.                                                                                         |
| Push          | Expo Notifications                                              | Tokens stored in Supabase; sent from an Edge Function.                                                                     |
| Tests         | Unit tests for domain logic; database tests for RLS and RPCs    | Pure domain functions in `src/domain` with no React or Supabase imports.                                                   |

Language: the UI is Hebrew-only for v1 but keep every string in a single `he` locale file so another language can be added later. Force RTL on native (`I18nManager`) and set `dir="rtl"` on web.

---

## 3. Data model (Postgres)

Write these as migrations. Column names are suggestions; keep the semantics.

**profiles** — `id` (= `users.id`, the Better Auth user), `display_name`, `avatar_color`, `payment_phone` (nullable; shown to friends so they can pay via Bit/PayBox), notification prefs (`notify_updates`, `notify_day_before`, `notify_settle`, all default true), timestamps.

**trips** — `id`, `name`, `starts_on`, `ends_on`, `meetup_text`, `meetup_lat`, `meetup_lng` (nullable: where the group meets, a name or map link and a point on the map), `album_url` (nullable, a Google Photos link), `template` (`camp|grill|zimmer|beach|hike|trek|flight|ski|blank`, also selects the cover scene), `currency` default `'ILS'`, `require_approval` bool default false, `split_by_people` (nullable bool, null is off), `invite_token` (unique, ≥128 bits of randomness, URL-safe), `status` (`planning|ended|archived`), `created_by`, timestamps.

**trip_members** — PK (`trip_id`, `user_id`), `role` (`organizer|member`), `status` (`pending|active|removed`), `removed_reason` (`left|removed|declined` while `removed`, else null; only one who left may join again), `display_name` (snapshot at join, editable), `joined_at`, `companions` (nullable 1–7: how many people without the app come with them; cleared when `status` changes). The creator is an active organizer.

**trip_categories** — `id`, `trip_id`, `list` (`bring|buy`), `name` (unique per trip and list, ignoring case), `position`, `color` (nullable accent index 0–5; null: the accent of its place on the list), `created_at`. Any active member adds, renames, recolors, reorders or deletes them; deleting one makes its items uncategorized. A trip made from a template starts with the template's categories.

**items** — `id`, `trip_id`, `list` (`bring|buy`), `category_id` (nullable: uncategorized, shown last), `position`, `name`, `kind` (`single|qty|each`), `quantity_needed` int (1 for single; ≥2 for qty; ignored for each), `unit` (nullable, e.g. "שקים"), `display_qty` (nullable free text for buy items, e.g. "4 ק״ג", "30"), `note`, `meal_id` (nullable: the meal it is an ingredient of; no foreign key), `created_by`, `created_at`, `deleted_at` (soft delete).

**claims** — PK (`item_id`, `user_id`), `quantity` int > 0, `arrived_at` (nullable; set in trip-day mode), `created_at`. For `each` items a claim means "I have mine".

**expenses** — `id`, `trip_id`, `item_id` (nullable; links a purchase to a buy-list item), `description`, `amount_agorot` int > 0, `paid_by`, `created_by`, `receipt_path` (nullable, Storage), `created_at`.

**expense_shares** — PK (`expense_id`, `user_id`). The participants an expense is split between.

**payments** — `id`, `trip_id`, `from_user`, `to_user`, `amount_agorot`, `status` (`marked|confirmed`), `marked_at`, `confirmed_at`, `reminded_at` (nullable). A recorded settle-up transfer.

**trip_rides** — PK (`trip_id`, `user_id`), `kind` (`car|seat|own`), `seats` (1–8, a car's, without the driver), `place`, `leaves_at` (`HH:MM` on the first day; a car's, both nullable), `driver_id` (a seat's: whose car), `since`, `updated_at`. How a member gets to the trip; no row while they haven't said.

**trip_meals** — `id`, `trip_id`, `day` (a date), `slot` (`breakfast|lunch|dinner|snack`, checked in the API only), `name`, `created_by`, `created_at`, `updated_at` (written by every change to the meal or its cooks, so they conflict). Moving the whole trip moves its meals. Rules in [specs/meals](specs/meals/README.md).

**meal_cooks** — PK (`meal_id`, `user_id`), `since`. Who cooks; leaving the trip drops them.

**activity** — `id`, `trip_id`, `actor` (nullable for system events), `type`, `payload` jsonb, `from_user`, `to_user` (nullable; a payment entry's payer and receiver, or in `to_user` the other person in a ride's entry), `created_at`. Written by the API in the same transaction as the change (`logActivity`), never by clients directly.

**template_items** — no longer used: new trips are seeded from `@yallist/domain` TEMPLATES (Appendix A). The table is dead and will be dropped.

**push_tokens** — `user_id`, `token`, `platform`, `updated_at`.

**trip_member_prefs** — per-member per-trip notification overrides: `on_claims`, `day_before`, `daily_digest`.

---

## 4. Domain rules

Implement these as pure TypeScript functions in `@yallist/domain` (`packages/domain`) with thorough unit tests. Where the database must enforce a rule, also enforce it there.

**Coverage**

- `single` / `qty`: covered when the sum of claim quantities ≥ `quantity_needed`.
- `each`: covered when every active member has a claim.
- A buy item counts as **bought** when an expense links to it.

**Item status shown in lists** (Hebrew labels):

| State                               | Label                          | Color     |
| ----------------------------------- | ------------------------------ | --------- |
| Nobody took it                      | `חסר`                          | missing   |
| Partially claimed (qty)             | `חסר 1` / `חסרים N`            | missing   |
| `each`, not everyone                | `N מתוך M`, detail `עוד לא: …` | missing   |
| Claimed by me (single)              | `אצלך`                         | accent    |
| Covered by others (bring)           | `מכוסה`, detail `אצל רון`      | secondary |
| Claimed by others, not bought (buy) | `בטיפול`, detail `אצל רון`     | secondary |
| Bought                              | `נקנה`, detail `₪450, דנה`     | success   |

**Claiming**

- Over-claiming is rejected server-side: claim changes go through one API transaction that locks the item row and its claims and checks the cap.
- Claim actions: single → "אני אביא" / "אני אקנה" (claims the full quantity) and "ביטול"; qty → +/− stepper for my share; each → "יש לי" toggle.

**Money**

- Each expense is split among its share participants: equally, or by their weights or parts when it has them. On a trip split by people a new expense's weights default to 1 plus who comes with each; a saved expense keeps its own. Split agorot deterministically: integer division, then distribute the remainder one agora at a time to participants in a stable order (e.g. by user id).
- Balance(user) = paid − owed + payments sent − payments received. Positive means the group owes them.
- Suggested transfers: repeatedly match the largest debtor with the largest creditor (stable tie-break). Recompute from current balances, so recorded payments shrink the remaining suggestions.
- Display amounts as `₪90` (sign before number, no decimals when whole, one decimal otherwise in per-person previews).

**Rides** ([specs/rides](specs/rides/README.md))

- Each active member has one ride at most: they drive a car, sit in someone's, or come on their own. Setting one replaces the other, but a driver deletes their car before taking a seat or coming alone.
- A member can say that up to 7 people without the app come with them. They then take that many seats more, all in one car; a driver's don't take any of the seats offered. It can be said before there are cars, stays when a car goes away, and is cleared on leaving, removal or coming back. Accounts that are linked keep the larger number.
- The seats taken in a car are never more than the seats offered: the last seat goes to one party, joining or adding a person is refused when there's no room, and a driver can't lower the seats below those taken.
- When a car is deleted, or its driver leaves or is removed, its riders are back to having no ride. Whoever comes back to a trip starts with none.
- After the trip the app only shows who went; the API doesn't refuse changes.
- From a car with a rider, its driver and riders can open a new expense filled in for them: "דלק", paid by the driver, shared by the car's people, weighted by who comes with each whether or not the trip splits by people. It stays after the trip, and nothing ties the expense to the car ([fuel.md](specs/rides/fuel.md)).
- Until then any member can send the rides to WhatsApp: the cars and their free seats, who has no ride, and the invite link.
- Any member can also send the menu to WhatsApp from the meals page: the days still ahead, their meals and cooks, what has no cook yet, and the invite link.

**Meals** ([specs/meals](specs/meals/README.md))

- Every active member adds, edits and deletes meals: a day of the trip, a time of day, a name and who cooks. Anyone can take a meal on or off themselves in one tap, and set others.
- Moving the whole trip moves its meals. When its dates change otherwise, a meal left outside them stays, under "מחוץ לתאריכים".
- A meal has ingredients: ordinary items that carry it (`meal_id`). Typing them on the meal's sheet adds them to the buy list (to the equipment list where the catalog puts them), with the quantity or amount as typed. One a list already has is never added twice: on no meal it is linked to this one; on another meal a second is offered. The lists and the item sheet name the meal, and an item's edit form changes or removes it. Deleting the meal keeps its items. Screens in [specs/meals/ingredients.md](specs/meals/ingredients.md).
- After the trip the app only shows them; the API doesn't refuse changes.

**Filters on the list tabs:** `הכול` / `חסר` / `אצלי`, each with a count.

**Progress bar ("pegs"):** one segment per item, covered first, so it reads as a progress bar.

---

## 5. Security

Treat the invite link as a bearer capability and the database as the enforcement point.

- **RLS on every table.** Use stable `SECURITY DEFINER` helpers `is_active_member(trip_id)` and `is_organizer(trip_id)`; policies call them. Pending and removed members see nothing of the trip through normal table access.
- **All multi-step or privileged writes go through RPCs** (security definer, explicit checks, `search_path` pinned):
  - `create_trip(name, starts_on, ends_on, template)` → creates trip, organizer membership, items from the template (`@yallist/domain` TEMPLATES), random invite token.
  - `trip_preview(token)` → only name, dates, member count, missing count, and up to ~6 missing item names, of what the group shares only ([glance.md](specs/glance.md)). Callable by anon. Used by the join page and link previews.
  - `join_trip(token, display_name)` → creates membership `active` or `pending` depending on `require_approval`. Idempotent for the same user.
  - `rotate_invite(trip_id)` → organizer only.
  - `set_claim(item_id, quantity)` → 0 deletes the claim; enforces the cap.
  - `set_arrived(item_id, arrived bool)`.
  - `approve_member`, `decline_member`, `remove_member`, `set_role` → organizer only. An organizer cannot remove the last organizer.
  - `mark_payment(trip_id, to_user, amount)`, `confirm_payment(payment_id)` (receiver only), `remind_payment(...)` (receiver only, rate-limited, e.g. once per 24h).
  - `duplicate_trip(trip_id, starts_on, ends_on)` → copies items (no claims, expenses, or payments) and re-invites the same members.
- **Invite tokens:** generated server-side with a CSPRNG, never derived from ids. Rotation replaces the token atomically. Rate-limit `join_trip` per IP/user in the Edge layer if abuse appears.
- **Storage:** receipts bucket is private (one per stage); object key `trips/{trip_id}/receipts/{expense_id}/{uuid}.{ext}`; images only (JPEG, PNG, WebP, HEIC), at most 10 MB, enforced by the presigned POST policy and checked again before the API attaches it. Only active members of that trip get upload forms or (5-minute) view links; deleting a receipt or its expense takes whoever added or paid it, or an organizer. The app shrinks photos on the device (long edge 2000px, JPEG 0.8) before uploading.
- **Anonymous users** are real users with full RLS; link Google/Apple to keep their data across devices.
- **Link previews** (WhatsApp shows OG tags): served by an Edge Function for `/j/{token}`, using only `trip_preview` data.
- Never put tokens, phone numbers, or other personal data in analytics or logs.

---

## 6. Realtime, offline, notifications

**Realtime.** Screens showing a trip share one subscription to its channel. Each event refetches that one trip (everything about a trip is one query) and only marks the home list stale; the app skips events its own writes caused. The money history is a query of its own, refetched on the same events and after my own changes are sent. Changes are shown at once and rolled back if refused (`useTripAction`). Transport and details: [tech-decisions.md](tech-decisions.md) and [deploy.md](deploy.md#realtime).

**Offline (required for trip-day mode, nice everywhere).**

- Persist the query cache (AsyncStorage on native, localStorage on web). It survives app updates and web deploys: its buster is a fingerprint of the cached data's types (`apps/mobile/src/state/cacheBuster.ts`), so only a change to that shape discards it, and a test fails until the fingerprint is updated. A change in a field's meaning that keeps its type (an amount's units, what a status counts) is not caught: bump `CACHE_EPOCH` there by hand.
- Mutations pause when offline and resume in order on reconnect. Show a "ממתין" chip on rows with queued changes and a dark "אין קליטה" banner with the queued count (see `OfflineV2`).
- On resume, a rejected claim (cap exceeded) rolls back and shows a short Hebrew message.

**Notifications:** superseded by [specs/notifications](specs/notifications/README.md). The original list:

- Claims and new expenses (respect `notify_updates` and per-trip `on_claims` / `daily_digest`).
- Day-before reminder to everyone with what's still missing and what's on you (scheduled job, e.g. `pg_cron`).
- Settle-up reminders after the trip, and receiver-initiated "תזכורת".
- Pending join request → organizers.

---

## 7. Integrations

- **WhatsApp share:** `https://wa.me/?text=<encoded message + link>`. Default message: `מצטרפים לקמפינג בכנרת? כאן רואים מה כל אחד מביא ומה עוד חסר:` (trip name substituted). Also "העתקת קישור" and a QR code. The settle-up view sends who owes whom the same way, with no link, and what the trip cost, per person (paid and share).
- **Bit / PayBox:** no public peer-to-peer API is assumed. Show the amount and the receiver's `payment_phone`, offer "copy amount", and an "תשלום ב-Bit" button that opens the app if a supported deep link exists (verify before shipping; otherwise hide the button and keep copy + mark-as-paid).
- **Sign in with Google / Apple:** the mockup buttons have dashed placeholder squares. Use each provider's official button assets and branding rules.

---

## 8. Screens and routes

Routes use Expo Router. Modal routes are sheets (`Sheet`, over a scrim), which become centered dialogs on tablet and desktop. The look is design system v3 (§9); the v1 mockup named in each row is the reference for copy and behavior. Rows marked **Not built** are planned; [plans/roadmap.md](plans/roadmap.md) tracks them.

| Screen             | Route                                                                         | Mockup           | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------ | ----------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login              | `/(auth)/login`                                                               | `LoginV2`        | Lockup, "מי מביא מה?", a sample list card; start with a name (a guest account) or Google; privacy link. Apple waits for iOS.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| My trips           | `/(app)/`                                                                     | `HomeV2`         | Upcoming trips as cards with their cover, countdown, avatars, the line at a glance ("חסרים 21 · אצלך 3") and my balance in the trip. Past trips as rows with the trip's tile. Floating "טיול חדש". A grid on desktop.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| My trips, empty    | same route, empty state                                                       | `FirstHomeV2`    | The illustrated card, the three steps, and one-tap starts from four templates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Profile            | `/(app)/profile`                                                              | `ProfileV2`      | Photo or avatar color, name, item icons on or off, payment phone, linking a guest account to Google, feedback, sign out, delete account. Stats, notification settings and language are **not built**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| My bag             | `/(app)/bag`                                                                  | —                | What I always have at home, with how many ([specs/my-bag](specs/my-bag/README.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| New trip           | `/(app)/trips/new`                                                            | `NewTripV2`      | Live cover preview that follows the name and template; template tiles; name, dates, an optional meetup place (a name, or a Maps or Waze link); cover picker; preview of what goes into the lists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Trip               | `/(app)/trips/[tripId]`                                                       | `TripV2`         | A cover banner with back, invite, (organizers) the cover picker, the countdown and, once set, the album; the name with who's in, dates and head count (also counting who comes without the app); the meetup point with Waze (or the pasted map link) one tap away, or for an organizer of a trip not yet ended a button to add one; the readiness hero (what's missing and what's mine in one line, each opening its list, then the first missing names, and sharing what's missing); right after joining, a welcome card above it that asks who comes with me and what I'll bring. Tabs ציוד / קניות / כסף / ניהול, pinned with the name once scrolled. ציוד has the views משותף / הרשימה שלי, filters הכול / חסר / אצלי and a card per category; קניות adds the shopping run; כסף has the views הוצאות / התחשבנות; ניהול has the meetup, album, name and dates, members and join requests, invite, leave and delete. Above the tabs (in the side panel on desktop), "מי נוסע עם מי?": one row with my ride and the free seats, opening on how many come with me without the app, the cars, who sits in them and who has no ride ([specs/rides](specs/rides/README.md)); under it, "מה אוכלים?": one row with how the menu stands, opening the meals page; neither on a phone's money tab. On the trip's own days one "היום" card under the dates (top of the side panel on desktop) has the meeting place, my ride and today's meals with who cooks ([specs/meals/today.md](specs/meals/today.md)): it takes the place row and the meals row, and the rides card shows only once its ride row is tapped. One floating action per tab. A side panel on desktop. |
| Car                | `/(app)/trips/[tripId]/car` (modal)                                           | —                | Offer my car (free seats, and optionally where and when it leaves), edit it, or delete it, after confirming.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Meals              | `…/meals`, `meals/new`, `meals/[mealId]`, `…/[mealId]/ingredients` (modals)   | —                | The menu: a card per day with its meals, who cooks each, one tap to cook, and a chip for each main meal still missing. The modals add a meal, edit or delete one, or list its ingredients, typed one after another.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Item sheet         | `/(app)/trips/[tripId]/items/[itemId]` (modal)                                | `ItemSheetV2`    | Status, release/claim, price entry (creates/updates the linked expense), who shares (chips), live per-person amount (per head on a trip split by people, where new chips show "+N"; a saved expense with weights shows "×N"), note, mark bought, delete.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Add item           | `/(app)/trips/[tripId]/items/new` (modal)                                     | `AddItemV2`      | List segmented control, name + quick suggestions, kind (אחד / כמות / לכל אחד) with quantity stepper, category chips, "אני אביא את זה" switch. Leads to adding many at once (`items/bulk`) and copying from a past trip (`items/copy`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Take from my bag   | `/(app)/trips/[tripId]/bag` (modal)                                           | —                | Pick the common items in my bag that nobody brings yet, to bring them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Category           | `/(app)/trips/[tripId]/categories/new`, `[categoryId]`                        | —                | Name and color of a category on the trip's lists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Shopping run       | `/(app)/trips/[tripId]/shop/start`, `shop`, `shop/finish`                     | —                | Pick buy items to take on, the list at the store (live additions from others), one amount at the till, split equally, or on a trip split by people by how many each brings ([packing and shopping spec](specs/packing-shopping/PACKING_SHOPPING_SPEC.md) §6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Add expense        | `/(app)/trips/[tripId]/expenses/new` (modal)                                  | `AddExpenseV2`   | Amount, description with shortcuts from the buy list, who paid, who shares and how (even or uneven; on a trip split by people it starts by how many each brings), date, receipt photo. `expenses/[expenseId]/edit` is the same sheet, prefilled.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Expense            | `/(app)/trips/[tripId]/expenses/[expenseId]`                                  | —                | What it was, who paid and added it, each person's part, what it bought, the receipt (`…/receipt`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Record payment     | `/(app)/trips/[tripId]/payments/new`, `[paymentId]`                           | —                | Anyone records that someone paid someone; it counts at once. A recorded payment's screen can delete it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Balance            | `/(app)/trips/[tripId]/balances/[userId]`                                     | —                | Why someone's balance is what it is: paid, minus share, plus and minus payments, then each expense and payment.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Money history      | `/(app)/trips/[tripId]/money-history`                                         | —                | Who added, changed or deleted which expense and who recorded or deleted which payment, by day, newest first, 30 at a time; a shopping run is one added expense. An edit shows the old and new amount and whether the payer, the split, or the name or date changed (older edits, only the amounts). A row opens its expense or payment while it exists. Linked from the bottom of both money views; active members only; not saved on the device, so it needs a connection. Nothing is restored from it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Invite             | `/(app)/trips/[tripId]/invite` (modal)                                        | `InviteV2`       | The message that will be sent, with the trip's link; send it (the share sheet, or copied to paste in WhatsApp) or copy the link alone. Editing the message, a QR code, the approval switch and rotating the link are **not built**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Trip details       | `rename`, `cover`, `meetup`, `album`, `delete` under `/(app)/trips/[tripId]/` | `TripSettingsV2` | Organizer sheets: name and dates, cover, meetup point (place and map), Google Photos album, delete (type the name to confirm). Trip settings as one screen are folded into the ניהול tab.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Participants       | the ניהול tab                                                                 | `ParticipantsV2` | Join requests (approve / decline), the split-by-people switch (others see a line while it's on), members ("+N" for who comes with them without the app, counted in the list's title); under my own row, how many come with me; organizers remove them, make them organizers or return them to regular members.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Activity           | `/(app)/trips/[tripId]/activity`                                              | `ActivityV2`     | **Not built** (roadmap Phase 6; only the money history above exists). "מחכה לך" to-dos (unpriced purchases, money you owe), filter הכול / פריטים / כסף, timeline grouped by day.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Trip day           | `/(app)/trips/[tripId]/arrivals`                                              | `OfflineV2`      | **Not built** (roadmap Phase 7). "מה הגיע?" checklist split into "עוד בדרך" and "הגיעו"; offline banner and queued state. Linked from the trip screen during trip dates.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| After the trip     | `/(app)/trips/[tripId]/summary`                                               | `TripSummaryV2`  | **Not built** (roadmap Phase 8). Settle-up progress, transfers with status, stats, highlights, duplicate trip, archive.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Join (web)         | `/j/[token]`                                                                  | `JoinV2`         | Public. Cover, who's in, what's missing, name field, "הצטרפות לטיול". Members opening their link go to the trip. Signed out, a name already among the preview's members (the first 8) first asks "is that you?"; tapping again joins.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Join pending (web) | same route, pending state                                                     | `JoinPendingV2`  | Waits for approval, checking every 10 s. Updating live when approved is **not built**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Privacy            | `/privacy`                                                                    | —                | The privacy policy, signed in or not; English at `?lang=en`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

------------------ | ---------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login | `/(auth)/login` | `LoginV2` | Google, Apple, link to "מצטרפים בלי חשבון" (join page), terms/privacy links. |
| My trips | `/(app)/` | `HomeV2` | Upcoming trips as illustrated cards with countdown, progress pegs, missing count, avatars, "אצלך: …". Past trips list (opens summary). Floating "טיול חדש". |
| My trips, empty | same route, empty state | `FirstHomeV2` | 3-step explainer, "הדבקה" for an invite link from the clipboard, "פתיחת טיול ראשון". |
| Profile | `/(app)/profile` | `ProfileV2` | Stats, payment phone, notification switches, language, sign out, delete account. |
| New trip | `/(app)/trips/new` | `NewTripV2` | Live cover preview updates with name and template; template tiles; name, dates, optional place; preview of what goes into the lists. |
| Trip | `/(app)/trips/[tripId]` | `TripV2` | Cover with back, activity (unread dot), settings, invite. Status card: big missing count, covered text, avatar stack, pegs. Floating glass tab bar: להביא / לקנות / אנשים / כסף with missing badges. FAB per tab → add item / invite / add expense. |
| Item sheet | `/(app)/trips/[tripId]/items/[itemId]` (modal) | `ItemSheetV2` | Status, release/claim, price entry (creates/updates the linked expense), who shares (chips), live per-person amount, note, mark bought, delete. |
| Add item | `/(app)/trips/[tripId]/items/new` (modal) | `AddItemV2` | List segmented control, name + quick suggestions, kind (אחד / כמות / לכל אחד) with quantity stepper, category chips, "אני אביא את זה" switch. |
| Add expense | `/(app)/trips/[tripId]/expenses/new` (modal) | `AddExpenseV2` | Amount, description with shortcuts from the buy list, who paid, who shares, receipt photo. |
| Invite | `/(app)/trips/[tripId]/invite` (modal) | `InviteV2` | WhatsApp preview card, editable message, share / copy / QR, approval switch, rotate link. |
| Activity | `/(app)/trips/[tripId]/activity` | `ActivityV2` | "מחכה לך" to-dos (unpriced purchases, money you owe), filter הכול / פריטים / כסף, timeline grouped by day. |
| Trip settings | `/(app)/trips/[tripId]/settings` | `TripSettingsV2` | Details (place shows "בקרוב: עזרה בבחירת מקום"), money, permissions, per-trip notifications, participants row with pending badge, invite link, leave / delete trip. |
| Participants | `/(app)/trips/[tripId]/participants` | `ParticipantsV2` | Pending requests (approve / decline), member list with expandable actions (make organizer, remove). |
| Trip day | `/(app)/trips/[tripId]/arrivals` | `OfflineV2` | "מה הגיע?" checklist split into "עוד בדרך" and "הגיעו"; offline banner and queued state. Linked from the trip screen during trip dates. |
| After the trip | `/(app)/trips/[tripId]/summary` | `TripSummaryV2` | Settle-up progress, transfers with status, reminder / confirm actions, stats, highlights, duplicate trip, archive. |
| Join (web) | `/j/[token]` | `JoinV2` | Public. Cover, who's in, what's missing, name field, "הצטרפות לטיול". |
| Join pending (web) | `/j/[token]/pending` | `JoinPendingV2` | Three-step progress, missing preview, app download prompt; updates live when approved. |

---

## 9. Design system

Design system v3: [`design/DESIGN.md`](design/DESIGN.md) is the brand book and specifies every component; [`design/tokens/`](design/tokens/) has the tokens as JSON, TypeScript and CSS; the app's tokens are `apps/mobile/src/theme`, which wins if they differ. [`design/README.md`](design/README.md) maps reference screens to routes, lists where the app's token names differ, and what changed since v1. Every touch target ≥ 44×44; screen side padding 16.

**Hebrew copy rules**

- Gender-neutral by construction: first-person future for actions ("אני אביא", "אני אקנה"), possession phrasing for status ("אצל רון", "אצלך"), noun phrases for events ("מנגל אצל רון", "אלון בפנים", "נקנה: בשר לעל האש"), plural for unknown third parties ("ביקשו להצטרף"). Use the slash form only for role labels ("מארגן/ת").
- Use `״` and `׳` for gershayim/geresh (ק״ג, סכו״ם).
- Pluralize counts correctly: `חסר 1` vs `חסרים 3`, `פריט אחד עוד חסר` vs `11 פריטים עוד חסרים`.

---

## 10. Design reference

`design/reference/screens/*.html` are static screens in v2 colors; open them at 390px wide. `design/screenshots/v3/` shows the current look. `design/v1/screens/*.dc.html` are the 17 v1 mockups, superseded for look. They use a small templating layer that won't run standalone; read them for Hebrew copy, sample data and interaction details. Do not port the markup; rebuild with React Native components and the theme tokens.

---

## 11. Build plan

Each phase should land as one or a few small PRs and leave the app working.

**Phase 0 — Foundation.** Expo + Router + TypeScript strict, lint/format/test tooling, CI. Theme tokens, fonts, RTL setup (native + web). Supabase local project. Shared components from section 9 with a simple preview screen. Cover scenes from Appendix B.
_Done when:_ the app boots on iOS, Android and web in RTL with both fonts, and component previews match the mockups.

**Phase 1 — Data layer.** Migrations for section 3, RLS, the RPCs in section 5, `template_items` seed (Appendix A), activity triggers. Database tests for every policy and RPC, including: non-member cannot read, pending member cannot read, over-claim rejected, rotated token rejected, last organizer cannot be removed.
_Done when:_ all database tests pass locally and in CI.

**Phase 2 — Auth and profile.** Anonymous sign-in, Google and Apple sign-in, linking an anonymous account, profile screen.

**Phase 3 — Trips.** New trip (with live cover preview), My trips (both states), trip screen with lists, status card, filters, tab bar, read-only first.

**Phase 4 — Claiming and realtime.** All claim interactions, optimistic updates, realtime sync between two devices.

**Phase 5 — Items.** Add item sheet, item sheet, delete, quick suggestions.

**Phase 6 — Invite and join.** Invite sheet, WhatsApp share, QR, rotation, approval switch; web join page and pending page with OG previews; participants screen.

**Phase 7 — Money.** Add expense, price from the item sheet, shares, balances, suggested transfers, mark paid / confirm / remind. Domain unit tests for splitting and transfers (including remainders and exclusions).

**Phase 8 — Activity and push.** Activity feed and to-dos, push tokens, Edge Function sender, day-before reminder.

**Phase 9 — Offline and trip day.** Persisted cache, paused mutations, offline banner, "ממתין" chips, arrivals checklist.

**Phase 10 — After the trip.** Summary, highlights, duplicate trip, archive.

**Later.** Help choosing a place (the settings screen already teases it), more templates, more languages.

---

## 12. Open questions

Ask before deciding these:

- App name and domain (mockups use placeholders like "[הדומיין של האפליקציה]").
- Whether Bit and PayBox offer usable deep links for payment.
- Default quantities: fixed per template (Appendix A) or scaled by member count?
- Terms of use content (the privacy policy is at `/privacy`).

---

## Appendix A — Template contents

`kind` defaults to `single`. Quantities are defaults the organizer can edit.

**camp (קמפינג)**

- bring / בישול ועל האש: מנגל; פחמים (qty 2, unit שקים); גזייה ובלון גז; צידניות (qty 2); מלקחיים; קרש חיתוך וסכין; סיר ומחבת
- bring / לינה וישיבה: אוהלים (qty 4); שק שינה (each); מזרן (each); פנס ראש (each); כיסאות מתקפלים (qty 8); צילייה
- bring / כללי: רמקול; ערכת עזרה ראשונה; שקיות זבל
- buy / בשר: בשר לעל האש (display 4 ק״ג); נקניקיות (display 2 חבילות)
- buy / לחם וסלטים: פיתות (display 40); סלטים ומטבלים
- buy / שתייה: מים (display 6 שישיות); בירות ושתייה קלה
- buy / ארוחת בוקר: ביצים (display 30); קפה וחלב

**grill (על האש)**

- bring / על האש: מנגל; פחמים (qty 2, unit שקים); מלקחיים; מפוח למנגל; צידניות (qty 2)
- bring / ישיבה: כיסאות מתקפלים (qty 8); מחצלת; צילייה
- bring / כללי: רמקול; שקיות זבל; צלחות וסכו״ם
- buy / בשר: בשר לעל האש; פרגיות
- buy / לחם וסלטים: פיתות; סלטים ומטבלים; ירקות
- buy / שתייה: שתייה; קרח

**zimmer (צימר)**

- bring / כללי: משחקי קופסה; רמקול; מגבת (each); בגד ים (each)
- buy / ארוחת בוקר: לחמים ומאפים; גבינות וממרחים; ביצים; ירקות; פירות; קפה וחלב
- buy / ערב: בשר לערב; פחמים; יין; נשנושים

**beach (יום בחוף)**

- bring / צל וישיבה: צילייה; מחצלות (qty 2); כיסאות חוף (qty 6)
- bring / כללי: צידנית; מטקות; רמקול; קרם הגנה; מגבת (each); שקיות זבל
- buy / אוכל: אבטיח; כריכים; חטיפים; פירות
- buy / שתייה: מים; שתייה קלה; קרח

**hike (טיול)** — a day hike

- bring / מסלול: תיק יום (each); בקבוק מים (each); כובע (each); נעלי הליכה (each); קרם הגנה; ערכת עזרה ראשונה
- bring / פיקניק: מחצלת; גזייה; שקיות זבל
- buy / אוכל: כריכים; פירות; חטיפים; אגוזים
- buy / שתייה: מים; קפה; קרח

**trek (טרק)** — a multi-day hike, sleeping out

- bring / ציוד אישי: תרמיל טיולים (each); שק שינה (each); מזרן (each); פנס ראש (each); מקלות הליכה (each); שקית מים (each); מעיל גשם (each)
- bring / ציוד קבוצתי: אוהלים (qty 2); גזייה ובלון גז; סיר; ערכת עזרה ראשונה; מפה; פאוור בנק
- buy / אוכל לדרך: ארוחה מוכנה; פתיתים; חטיפים; אגוזים; קפה; תה
- buy / שתייה: מים (display 6 שישיות)

**flight (טיסה)** — a trip abroad

- bring / מסמכים וכסף: דרכון (each); ביטוח נסיעות; אישור הזמנה; מטבע זר
- bring / ציוד: מזוודה (each); מתאם חשמל (each); פאוור בנק (each); כרית נסיעה (each); ערכת עזרה ראשונה
- buy / לטיסה: נשנושים; מים

**ski (סקי)**

- bring / ביגוד: מעיל סקי (each); מכנסי סקי (each); שכבה תרמית (each); כפפות (each); כובע גרב (each); גרבי סקי (each)
- bring / ציוד: משקפי סקי (each); קסדה (each); קרם הגנה; שפתון הגנה; פאוור בנק
- buy / ארוחת בוקר: לחמים ומאפים; גבינות וממרחים; אבקת שוקו; תה
- buy / ערב: בשר לערב; יין; נשנושים

The new templates use existing cover scenes: hike → forest, trek → trail, flight → flight, ski → winter.

**blank** — no items.

Quick-add suggestions in the add-item sheet: bring → מלקחיים, קרש חיתוך, צלחות וסכו״ם, מטקות, גפרורים; buy → קרח, לחמניות, ירקות לסלט, מרשמלו, חטיפים.

---

## Appendix B — Cover scenes

Flat layered illustrations, `viewBox="0 0 390 300"`, rendered with `preserveAspectRatio="xMidYMid slice"` (covers) so they crop instead of stretch. Build each as a `react-native-svg` component. Text over covers is white and sits on the darker lower part of the scene.

**camp** (Kinneret at dusk; also the default brand scene on login and join)

```svg
<rect width="390" height="300" fill="#FFB774"/>
<circle cx="268" cy="118" r="48" fill="#FFE39B"/>
<path d="M0 168 C70 138 128 152 190 136 C250 121 310 146 390 128 L390 300 L0 300 Z" fill="#B07CC6"/>
<path d="M0 196 C80 170 150 188 220 172 C290 157 340 182 390 170 L390 300 L0 300 Z" fill="#7A55B5"/>
<rect y="206" width="390" height="94" fill="#2F4FD8"/>
<path d="M232 222 h72 M246 236 h44 M256 250 h24" stroke="#FFE39B" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
<path d="M0 262 C90 248 170 272 260 256 C320 246 360 258 390 252 L390 300 L0 300 Z" fill="#1F1752"/>
<path d="M44 264 L84 214 L124 264 Z" fill="#FFCF3F"/>
<path d="M84 264 L84 232 L100 264 Z" fill="#E8590C"/>
```

**grill** (forest with a grill)

```svg
<rect width="390" height="300" fill="#BDE5CF"/>
<circle cx="110" cy="96" r="38" fill="#FFF1B8"/>
<path d="M0 190 C80 160 160 180 240 160 C300 146 350 168 390 158 L390 300 L0 300 Z" fill="#5FAF84"/>
<path d="M40 232 L70 150 L100 232 Z M250 226 L285 132 L320 226 Z M312 234 L340 166 L368 234 Z" fill="#1F6B4A"/>
<path d="M0 236 C100 220 200 244 300 228 C340 222 370 230 390 226 L390 300 L0 300 Z" fill="#123F2C"/>
<path d="M168 212 h60 l-8 16 h-44 z" fill="#0E1726"/>
<path d="M184 228 l-6 18 M212 228 l6 18" stroke="#0E1726" stroke-width="4" stroke-linecap="round"/>
<path d="M188 200 c-8 -12 8 -18 0 -30 M208 196 c-8 -12 8 -18 0 -30" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.85"/>
```

**zimmer** (Galilee hills with a house and cypresses)

```svg
<rect width="390" height="300" fill="#FFCDB2"/>
<circle cx="300" cy="90" r="34" fill="#FFF0C2"/>
<path d="M0 170 C90 140 170 160 250 140 C320 124 360 140 390 134 L390 300 L0 300 Z" fill="#D9936A"/>
<path d="M0 214 C100 190 190 210 280 192 C330 182 370 192 390 188 L390 300 L0 300 Z" fill="#A8613F"/>
<path d="M150 216 L150 178 L185 152 L220 178 L220 216 Z" fill="#FFF6EC"/>
<path d="M140 182 L185 146 L230 182 L222 186 L185 157 L148 186 Z" fill="#E8590C"/>
<rect x="176" y="192" width="18" height="24" fill="#7A3E12"/>
<path d="M100 218 C96 198 98 178 104 164 C110 178 112 198 108 218 Z M262 212 C258 192 260 174 266 160 C272 174 274 192 270 212 Z" fill="#3F5E3A"/>
<path d="M0 246 C120 232 230 254 390 236 L390 300 L0 300 Z" fill="#5E3423"/>
```

**beach** (sea, sand, umbrella)

```svg
<rect width="390" height="300" fill="#A8DBF7"/>
<circle cx="90" cy="88" r="40" fill="#FFE39B"/>
<rect y="160" width="390" height="70" fill="#1E88D6"/>
<path d="M20 180 q15 -8 30 0 t30 0 M220 194 q15 -8 30 0 t30 0 M120 210 q15 -8 30 0 t30 0" stroke="#FFFFFF" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.85"/>
<path d="M0 222 C100 210 220 232 390 214 L390 300 L0 300 Z" fill="#F2C879"/>
<path d="M270 262 L282 194" stroke="#0E1726" stroke-width="4" stroke-linecap="round"/>
<path d="M232 196 C246 158 318 158 332 196 Z" fill="#E8590C"/>
<path d="M266 196 C270 166 294 166 298 196 Z" fill="#FFF6EC"/>
```

**blank**

```svg
<rect width="390" height="300" fill="#DDE3F8"/>
<rect x="110" y="70" width="170" height="26" rx="13" fill="#FFFFFF"/>
<rect x="110" y="110" width="130" height="26" rx="13" fill="#FFFFFF"/>
<rect x="110" y="150" width="150" height="26" rx="13" fill="#FFFFFF" opacity="0.6"/>
```

The `grill` and `blank` scenes above were the original drafts and aren't covers any more. Besides camp, zimmer and beach, a trip can pick any cover in `COVER_IDS` (`packages/domain/src/covers.ts`): desert, forest, trail, city, picnic, winter, flight, ski, dunes (friends walking in the desert), woods (friends walking in the forest), bonfire, kayak, waterfall, bike, spring, roadtrip and sail. Their scenes live in `apps/mobile/src/components/coverScenes.tsx`, in the same flat style.

The beach scene's sand is light, so on that cover put the title on a dark glass panel (as `NewTripV2` does) instead of directly on the scene.
