# Plan: start a trip from an old one

A finished trip starts a new one: new dates, the same items and categories, no claims, money or rides. The invite sheet offers to send it to the last group. The design comes next (§8). Paths: `api/` is `apps/api/src`, `app/` is `apps/mobile/src`.

## 1. What exists

- `POST /trips/:id/items/copy` with `CopyFromTripSheet` (`app/features/trip/bulk/`): picks a trip, unticks items, copies into a trip that already exists. It copies name, list, kind, count, unit, amount and category name; never claims, purchases, notes or meals. It stays as it is.
- It can't be the whole answer: 100 items a request, needs the trip created first (two requests, so a half-made trip on failure), skips synonyms, and loses category colors, order and empty categories.
- `POST /trips` makes the trip, the organizer and the template's items in one transaction, safe to send twice (`clientId`, `transactCreate`).
- `GET /trips` already gives the app the active members of each of my trips: the last group, with no new request.

## 2. Decisions

1. **A new endpoint, `POST /trips/:tripId/duplicate`**, not a field on `POST /trips`. An old API drops unknown fields, so during a deploy it would answer with a trip full of template items. A missing route answers 404: nothing is made and the app says it failed.
2. **Any active member** may start one, and is its only member and its organizer. Members can already copy the items. The API doesn't check that the source has ended, as `items/copy` doesn't; only the app limits the button to finished trips.
3. **Copied:** live items with the fields `items/copy` takes, and every category with its name, order and color, empty ones too. The template comes from the source; the cover too, unless another is picked.
4. **Not copied:** members, claims, runs, expenses, payments, rides, companions, meals, notes, album, meeting place, invite link, `splitByPeople`, `requireApproval`. Ingredients come as plain items. The last two start off, as on any new trip.
5. **Nobody is added, invited or notified by the app.** A person sends the link; each friend joins from it.
6. **The column ships now** (`trips.started_from`). The invite sheet needs it when opened days later, and trips started before it exists could never be linked for bring-again. That item then needs no migration.
7. **WhatsApp can't be told which group to open.** "Send to the last group" is the usual invite in WhatsApp's own chat picker, which the user completes.
8. **Out of scope:** archive, the summary screen, stats, choosing items before copying (they can be deleted after), carrying a debt over.

SPEC §1 still says "duplicate people + lists", and §5 says it "re-invites the same members". This item's third criterion replaces both; fix them in slice 1. Nothing else in §1 or in roadmap Phase 8 is marked as dropped.

## 3. Data

`trips.startedFrom: uuid('started_from')`, nullable, no default, no index, **no foreign key**: like `items.meal_id`, an old API that knows nothing of it must still be able to delete the source trip. An id left behind is harmless, because readers look it up among my own trips. `deleteTrip` doesn't clear it. It isn't a user id, so `USER_COLUMNS` doesn't change.

`toTrip` returns `startedFrom` (absent when null). A new member may see the id of a trip they aren't in; the API answers 404 for it.

## 4. API

Body: `id` (`clientId`), `name`, `startsOn`, `endsOn`, `cover?`, `meetupText?`, with `createTrip`'s rules. Answer: 201, the same shape as `POST /trips`. In one `transactCreate`:

1. Sent before (same `id`): answer with that trip, by the block `POST /trips` uses, moved to a shared helper.
2. `requireMember(tx, tripId, me)`: 404 for others, former members included. No lock: the source is only read.
3. `insertTrip`, `insertMember`, then `copyLists(tx, from, to, me)`.
4. `logActivity(new trip, 'trip_created', { template, fromTripId })`. Nothing is logged on the source.

`copyLists` (new, `api/dal/items.ts`, beside `seedItems`): categories through `insertCategories`, which gains an optional `color`; live items in list order with fresh positions, `legacyCategory: ''`, no `mealId` or `note`. Two items of one name both come. Over 2,000 items and categories together → 409 before writing, well under 3,000 rows; never a silent cut.

The route sits under `/trips/:tripId/*`, so the source trip gets one realtime event and its open screens refetch once. Accepted.

## 5. App

| File                                      | Change                                                                                                                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/app/(app)/trips/[tripId]/index.tsx`  | The button under the recap card, above the tabs (desktop: under the card in the side panel), only with a `recap`. Opens `/trips/new?from=<id>`                         |
| `app/app/(app)/trips/new.tsx`             | With `from`: a small wrapper loads it (`useSourceTrip`), then the same form starts from its name, cover and dates. No template tiles; the preview tells what is copied |
| `app/lib/dates.ts`                        | `nextDates(startsOn, endsOn, today)`: same length, 364 days on until it isn't past, so the weekdays stay                                                               |
| `app/state/trips.ts`                      | `useDuplicateTrip`, sharing `useCreateTrip`'s `onSuccess` and `onError`                                                                                                |
| `app/features/trip/lastGroup.ts`          | Pure: the trip in `useTrips()` whose id is `startedFrom`, its active members who aren't in the new trip yet; undefined if there are none                               |
| `app/app/(app)/trips/[tripId]/invite.tsx` | With a last group: the offer, sent with `shareToWhatsApp(message)`. The usual share button stays                                                                       |
| `app/state/cacheBuster.ts`                | The new `CACHE_SHAPE`, in slice 1 (the type comes from the API)                                                                                                        |

`from` goes into `keptId`'s fields. Loading, offline and "not my trip" on the form use the existing `StateScreen` texts.

## 6. Compatibility

- **Older Android builds** ignore `startedFrom` and open such a trip like any other. Nothing they send changes.
- **Old API, new database** (every deploy): inserts leave the column null. **New web, old API:** 404, a toast, the form stays as typed. **New app, old answer:** no `startedFrom`, so the plain invite sheet.
- **Rollback:** the column stays, unused; trips made are ordinary trips.
- The changed `CACHE_SHAPE` drops each device's saved trips once, until the next time online.

## 7. Slices, risks and tests

One commit each, passing all four checks, ending with `Autopilot-Item: duplicate-trip`:

1. `feat(api): start a trip from another one`: column, migration, endpoint, `CACHE_SHAPE`, SPEC §1, §3 and §5, roadmap Phase 8.
2. `feat(app): start the next trip from a finished one`: button, form, dates; `trip-recap.md` "Later", SPEC's New trip row, `DESIGN.md`.
3. `feat(app): offer the invite to the last group`: `lastGroup`, the sheet, SPEC's invite row.

**Risks.** A guest who joins from another browser is a new person, so the offer can't say who "hasn't joined yet". Per-person items may show as had at once for me: my bag marks them, as on any new trip. Amounts were set for last year's head count; they aren't scaled (D3).

**API tests** (need Postgres; check they ran): copies items, order, colors and empty categories; leaves out deleted items, notes, meals, claims (from a claimed, packed and bought item), expenses, payments, rides and members; only the caller is in, as organizer; the source is unchanged, activity included; a plain member may, a former member and a stranger get 404; the same `id` twice makes one trip; over the cap, 409 and no trip; deleting the source works and the new trip still loads; `endsOn` before `startsOn` is 400.

**App tests:** `nextDates` (same weekdays, year end, a trip two years old, length kept); `lastGroup` (without me, source deleted or left, all in, no `startedFrom`).

**E2E:** `past-trip.spec.ts` goes on: start the next trip, expect a list row and the countdown, and no recap. A two-member test: Noa isn't in the new trip until she opens its link.

## 8. For the Designer

1. The button: words, weight, and whether every member sees it or it is quieter for non-organizers. How does it avoid competing with the settle row?
2. The form: is the last name kept as typed (it may hold a year) or emptied? Is the same date next year a good default, given that Hebrew holidays move?
3. How does the form say what comes along and what doesn't, in one line? What if the old trip had no items?
4. Is the old meeting place offered, or left empty as planned here?
5. After creating: the trip, or the invite sheet at once?
6. The invite sheet: how is the last group named (its trip, faces, first names, `+N`), and which button leads? The words must make clear that the user picks the chat and that nobody has been added.
7. Does the message mention the last trip? Once some of the group are in: same offer, fewer faces, or none?
8. States: creating, failed, offline; 320px; long and English names; a last group of one.
