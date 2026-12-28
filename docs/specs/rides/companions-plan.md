# rides-companions: build plan

Builds [companions.md](companions.md) on top of [plan.md](plan.md). `N` is how many people without the app come with a member. A member needs `1 + N` seats.

## Decisions

| Question                      | Choice                                                                                 | Why                                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Where `N` lives               | `trip_members.companions`, nullable integer, 1 to 7. **0 is stored as null**           | `trip_rides` has no row for someone undecided, and replaces the row on every change               |
| How it is set                 | Its own route, `PUT /trips/:tripId/rides/companions` `{ count }`                       | Older apps never send it, and `PUT /rides/mine` never touches it, so they can't clear it          |
| Raising against taking a seat | Both **write** the member's own row, and both write the car's row                      | See "Locks". `FOR UPDATE` alone overfills a car on Postgres                                       |
| Clearing                      | In `setMember`, on every change of status                                              | One place covers leaving, removal, decline, approval and rejoining, also PR 202's new way back in |
| Linking, both in the trip     | The larger number of the two active memberships                                        | It is one person with the same people; too many seats is easier to fix than a child left out      |
| Merged number overfills a car | **The number stays and the person's own seat goes**; nobody else in the car is touched | A car is never overfilled, and the card shows they need a ride                                    |
| A car already overfilled      | No joining or raising. Lowering `N` and editing the car still work                     | An old API can cause it during a deploy; it must be possible to get out of it                     |
| Refusal                       | 409, nothing changes                                                                   | As for a full car today                                                                           |

## Locks

Order stays: **members (user id order) → car → riders**. Don't touch my own ride row before `lockCar`.

| Write                 | Locks and writes                                                                               | Check                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Take a seat, or move  | `lockMembers([me, driver])`; **new: write my member row**; `lockCar(driver)`; replace my ride  | others' seats `+ 1 + N <= seats`                       |
| Raise `N`, seated     | My member `FOR UPDATE`; `findRide`; `lockCar(driver)`; write `companions`                      | others' seats `+ 1 + count <= seats`                   |
| Raise `N`, not seated | My member `FOR UPDATE`; `findRide`; write `companions`                                         | none                                                   |
| Lower `N`             | My member `FOR UPDATE`; write `companions`. No car lock: it only frees seats                   | none                                                   |
| Edit a car            | As now: my member, `lockCar`                                                                   | refuse if `seats` is **lowered** below the seats taken |
| Delete a car          | As now: car, then riders' rides. Members' rows aren't written, so **riders keep their number** | none                                                   |
| Leave or remove       | As now; the same `setMember` statement sets `companions = null`                                | none                                                   |
| Link accounts         | Member rows; then every car either of them sits in, in trips they share; then rides            | after the move, drop the seat if the car is over       |

### Why this is safe

DSQL never waits. It reads one snapshot, and conflicts only on rows that two transactions both write or lock `FOR UPDATE`. The loser gets 40001 and `transact` runs it again on a new snapshot.

| At the same moment                                             | Row both write             | Without it                                                         |
| -------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------ |
| Two people join a car                                          | the car                    | both see the last seats free                                       |
| A rider raises, another joins or raises                        | the car                    | the same                                                           |
| A rider raises, the driver lowers `seats`                      | the car                    | both see the old state                                             |
| **One person raises on one phone and takes a seat on another** | **their member row**       | raising sees no seat, so it locks no car; the seat is counted as 1 |
| One person raises and moves to another car                     | their member row           | raising checks the car they left                                   |
| Raising and leaving the trip                                   | their member row           | a number on someone who left                                       |
| Linking and any of these                                       | the member row and the car | the merged number isn't counted                                    |

**The bold row is the trap.** Companions.md §9 misses it. I tried it on Postgres 16 at `repeatable read`: taking a seat with only `FOR UPDATE` on my member row, while raising, put 2 people in a 1-seat car. Postgres doesn't fail a transaction over a row that was only locked. With `update trip_members set companions = companions`, raising ran again and was refused. On DSQL `FOR UPDATE` counts as a write, so production has both. Keep both, and say why in a comment. Not tried on a real DSQL cluster.

Nothing here writes the trip's row or anyone else's member row, so there is no hot row. A person's own changes conflict only with each other.

## Schema and migration

`apps/api/src/db/schema.ts`, `tripMembers`: `companions: integer('companions')`, with a comment (null: nobody, or not said; cleared when their status changes), and:

`check('trip_members_companions_check', sql`…`)` with `companions between 1 and 7`, taking the 7 from `COMPANIONS_MAX` as `trip_rides_seats_check` takes its 8.

`pnpm --filter @yallist/api db:generate --name companions` gives `0028_companions.sql`: one `ADD COLUMN "companions" integer`, one `ADD CONSTRAINT … CHECK`. No default, no `NOT NULL`, no backfill. The check covers only a column added in the same migration, so `migrations.test.ts` passes and `ACKNOWLEDGED` stays as it is. On DSQL the check is added `NOT VALID` (as in 0025) and holds for new writes.

**Don't add a check that ties `companions` to `status = 'active'`.** An old API removing a member doesn't clear the column, and its removal would then fail.

No new foreign key: `USER_COLUMNS`, `USER_KEYED` and `deleteTrip` don't change.

## Domain (`packages/domain/src`)

- `limits.ts`: `COMPANIONS_MAX = 7`.
- `types.ts`: `Rides` gains `companions: Record<string, number>`: active members only, nonzero only, `{}` when nobody. Fix the comment on `Car.seats`: riders **and who comes with them** never outnumber the seats.
- New `rides.ts`, exported from `index.ts`, tested in `rides.test.ts`. `companions` may be undefined (an older API):
  - `seatsNeeded(companions, userId): number` is `1 + (companions?.[userId] ?? 0)`.
  - `seatsTaken(car, companions, except?): number` sums it over the riders.

## API

**`dal/members.ts`**

- `setMember`: `companions: null` in the branch where `values.status` is set. A role change keeps the number.
- `activeMembers(tx, tripId): Promise<{ userId: string; companions: number | null }[]>`, for `ridesOf`.
- `writeMember(tx, tripId, userId)`: the no-op update above, for `takeSeat`.
- `saveCompanions(tx, tripId, userId, count)`: writes `count || null`.

**`dal/rides.ts`**

- `countRiders` becomes `seatsTaken(tx, tripId, driverId, except?)`: `coalesce(sum(1 + coalesce(companions, 0)), 0)`, active members only, `.mapWith(Number)` (Postgres answers `sum` as text).
- `toRides(rows, members: { userId; companions }[])` also builds `companions`.

**`routes/rides.ts`**

- `takeSeat`: `writeMember` after the early returns and before `lockCar`. Refuse when `taken + 1 + (mine.companions ?? 0) > seats`, with `mine` from `lockMembers`. Already in that car: no change, as now.
- `offerCar`: refuse only when `input.seats < mine.seats && input.seats < taken`. Today any edit is checked, so in an overfilled car a driver couldn't even change the place.
- `setCompanions(tx, tripId, actor, userId, count)`; the route passes me as both. It takes them apart for rides-seat-others:
  1. `requireMember(userId, { lock: true })`, else 404. Same number: return, no log.
  2. Raising and seated: `lockCar`. If the car is there and its driver is active, count the others; no room: 409 `Not enough seats`. A seat left by an old API in a car nobody sees doesn't limit.
  3. `saveCompanions`, then the log.
- `PUT /:tripId/rides/companions`, body `z.object({ count: z.int().min(0).max(COMPANIONS_MAX) })`, in `transact`. Answers 200 with `Rides`, like `/rides/mine`. The realtime event comes from `app.ts`.

**`dal/trips.ts`, `loadTrips`**: select `companions` with the members and pass active ones to `toRides`. **Take it out in the destructuring that builds `members`**, as `paymentPhone` is, or it leaks into the response twice.

**Log**: `companions_changed`, payload `{ from: 0, to: 2 }`. No user id in it. `toUser` is null when I change my own; rides-seat-others sets it to the member. Not in `MONEY_TYPES`. Linking logs nothing, as today.

### Linking accounts (`mergeUser`, `dal/profiles.ts`)

1. First, read `shared`: trips where both have a membership, by trip id.
2. In the existing `update trip_members b`, add `companions = greatest(case when a.status = 'active' then a.companions end, case when b.status = 'active' then b.companions end)`. Postgres' `greatest` skips nulls. Leftovers on a removed or pending row don't count.
3. Before the first `delete from trip_rides`: for each shared trip, `lockCar` the driver of any seat `from` or `to` has.
4. The existing ride rules stay: a car beats a seat; otherwise the account's ride stays.
5. After the `USER_COLUMNS` loop: for each shared trip where `to` has a seat, if `seatsTaken` (with them in it) is over the car's `seats`, `dropRide` their seat.

Only the guest in the trip: their row moves with its number, and nothing is checked. Both seated in different cars: the account's seat is kept or dropped by rule 5, even if the guest's would have fitted. That is rare, and they can choose again.

## Deploys and old apps

| Situation                                            | What happens                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migration first, old API still serving               | It doesn't select the column and inserts leave it null                                                                                                        |
| New API before the migration                         | Every read of members would fail. `migrate-before-deploy.sh` prevents this order; don't change it                                                             |
| Old and new API side by side, either answering first | The old one counts a rider as 1, so it can overfill a car. New API: no more joining or raising, and everyone in stays. Card: "מלא", free is 0                 |
| Old API removes a member                             | The number stays on the row, hidden. The new API's join or approval clears it. If an old API also brings them back, the old number shows until they change it |
| Old API links accounts, both in the trip             | The guest's number is lost if they had one. Minutes only                                                                                                      |
| New app, old API                                     | No `companions`: no control. A tap already sent gets 404, rolls back and shows the general error                                                              |
| Old app or web tab, new API                          | Ignores `companions`. It may show a seat that isn't free; joining gets 409 and "הרכב התמלא". It never clears the number                                       |
| API rolled back                                      | As side by side, until rolled forward. The column stays                                                                                                       |

`main` has no rides yet (0026 and 0027 are only on this branch), so rides and this will probably reach production in one deploy. Then the old API is one from before rides, and can't seat anyone.

## App

**`state/reducer.ts`**: `| { type: 'setCompanions'; count: number }`. The number, never a step.

- `withoutRide` and `setRide` build a new `{ cars, own }`. They must spread `...rides`, or **every ride change drops all numbers on screen**.
- `setRide` seat: unchanged if `seatsTaken + seatsNeeded(me) > seats`.
- `setCompanions`: unchanged without `rides` or `rides.companions`, or when raising while seated and it doesn't fit. 0 removes the key.
- `removeMember` also removes their key. `dropRide` keeps all keys.

**`state/trips.ts`**: `send` calls `trip.rides.companions.$put({ param, json: { count } })`. `onError` passes my number in `context.before` to `refusalText`. All goes in the trip's one queue, so a number tapped before "אני בפנים" arrives first.

**`state/refusal.ts`**: `refusalText(action, status, companions = 0)`. 409 on `setCompanions`, or on a seat with `companions > 0`: `errors.noRoom`. A seat with 0: `errors.full`, as now.

**`state/cacheBuster.ts`**: set `CACHE_SHAPE` to what `cacheBuster.test.ts` prints. `CACHE_EPOCH` stays.

**`features/trip/rides.ts`**

- `deriveRides` adds `companions` (undefined from an older API), `mine` (my N), `need` (`1 + mine`), `waiting` (seats missing), `fits` (some car has `free >= need`). `free` counts seats, never below 0 per car.
- `ridesStatus` as design §4. `named(name, n)` as §3; `namedAloud(name, n)` for screen readers.
- `ridesShareText` passes numbers to `ridesMessage`.

**`features/trip/RidesCard.tsx`**: design §2 and §3. New `CompanionsRow` under the header, in its own file: `count`, `canAdd`, `note`, `onChange`, with no "me" in it. "The stepper stays at 0" is a `useState` in `RidesCard`, not in the row, which unmounts when the card closes. New `SeatCapsule` in the same file as `CarTile`. `Icon.tsx`: `user`.

**`app/(app)/trips/[tripId]/car.tsx`**: `taken` in seats; `min = Math.min(CAR_SEATS_MAX, Math.max(1, taken))`; a new car starts at `Math.max(1, 3 - N)`; hint and "leavesSeat" by `N`; `confirmText(taken)`.

**`lib/share.ts`**: `ridesMessage(tripName, cars: { driver; companions; free; place?; leavesAt? }[], noRide: { name; companions }[], link)`. The three endings of §6. "ועוד" is the sum of `1 + N` over the names left out.

**`i18n/he.ts`**, in `he.rides` unless said. Texts are in companions.md:

| Key                                                                                           | Change                                                      |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `companions.{add, addLabel, title, hint, more, fewer, count(n), carFull(driver), notOnSeats}` | new                                                         |
| `noRoom(need)`, `cancelSeats`, `inCarSeats(need, name)`                                       | new                                                         |
| `sheet.seatsHintWith`, `sheet.leavesSeats(name)`                                              | new                                                         |
| `toasts.joinedMany(name)`, `toasts.leftMany`, `errors.noRoom`                                 | new                                                         |
| `taken(k, n)`                                                                                 | "מלא" when `k >= n`                                         |
| `joinLabel`, `moveLabel`                                                                      | take `need`; above 1 they end ", {need} מקומות"             |
| `carLabel`                                                                                    | takes the driver's `N`: "ועוד 2"; for my car ", איתך עוד 2" |
| `he.share.ridesNoneFit`                                                                       | new: "אין רכב עם מספיק מקומות ביחד. יש עוד רכב?"            |

## Tests

API, `routes/rides.test.ts`, in the existing `describe.each` (`read committed` and `snapshot`). Races run in rounds. Remove each part, see the test fail, and say so in the pull request.

| Test                                                                                                                                          | Fails without                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 2 free seats: 3 people are refused with 409, 2 get in; moving is the same, and the old seat stays                                             | `1 + N` in `takeSeat`                            |
| 6 parties of 2 race for 4 seats: two 200, four 409                                                                                            | the sum in `seatsTaken`; `lockCar` at `snapshot` |
| A rider raises while another joins the last seat: one wins                                                                                    | `lockCar` in `setCompanions`                     |
| **One person raises and takes a 1-seat car at once: never 2 in it**                                                                           | `writeMember` (at `snapshot`)                    |
| Raising in a full car: 409, number and log as before. `seats` below those taken: 409                                                          | the checks                                       |
| Overfilled with SQL: lowering `N` and changing the place work; joining and raising don't                                                      | "only when lowered" in `offerCar`                |
| Number set before any car; kept through seat, own, driving, the car deleted, its driver leaving                                               | storing it on the membership                     |
| Leave and join again, removal, decline: null in the row. Also after an old API's removal (SQL)                                                | `companions: null` in `setMember`                |
| `PUT` and `DELETE /rides/mine` as an old app sends them keep the number                                                                       | guards the contract                              |
| Linking: guest only in the trip; both, larger on either side; a removed side's leftover ignored                                               | the `greatest` line                              |
| Linking overfills: number kept, seat gone, other riders stay. Also while someone joins that car                                               | steps 5 and 3                                    |
| Log `{ from, to }`, one row per change, none for a repeat, no id in any payload; one event published; 8, -1 and 1.5 get 400; not a member 404 | the log                                          |
| The trip's `members` have no `companions` key                                                                                                 | the destructuring in `loadTrips`                 |

Domain: `rides.test.ts`. App: `reducer.test.ts` (all rules; numbers survive every ride change; no `companions`), `rides.test.ts` (each row of §4, `fits`, over capacity), `share.test.ts` (`+N`, "ועוד" in seats, three endings), `refusal.test.ts`, `trips.test.ts` (method, path, body).

`e2e/preview/two-members.spec.ts`, rides test: Noa sets 1, Dana's 1-seat car shows `rides-noroom-`, Dana makes it 2, Noa joins and Dana sees "מלא"; after Dana deletes the car, Noa's number is still 1. This is the only check on real DSQL. By hand at 320 and 390, and on Android: capsules, a long English name, offline.

## Commits

Each passes all four checks. Each message ends with `Autopilot-Item: rides-companions`, then the attribution lines.

1. `feat(api): say how many people come with you in a car`: schema, 0028, domain, API, linking, API tests, `CACHE_SHAPE`, and what the app needs to compile (`...rides` in the reducer, test fixtures). `docs/SPEC.md`: `trip_members`, and the Rides rules. Correct "Later items" in `plan.md`: no table of their own.
2. `feat(app): count seats, not riders, in the rides`: action, reducer, `send`, refusals, `deriveRides`, status, car sheet, message, copy. Looks the same as long as nobody has a number.
3. `feat(app): say who comes with you, on the trip`: the row, capsules, "+N", tile buttons, icon, e2e. `docs/SPEC.md` §8, `docs/plans/ui-tests.md`, "Built" in `companions.md`.

The API goes first or together with the app, never after it.

## Overlap with open pull requests

- **202**: `dal/trips.ts` conflicts in the same `loadTrips` select and destructuring (`invited`): keep both. `routes/trips.ts`: its `POST /members` uses `setMember`, so the number is cleared with no more work, but it still needs `dropRide` (plan.md). `schema.ts`, `profiles.ts`, `he.ts`, `state/trips.ts`: other places. Its migration must be regenerated; whoever merges second recomputes `CACHE_SHAPE`.
- **239, 241**: `he.ts` and `SPEC.md`, other rows. `Icon.tsx`: both add `chevronDown`, which this branch already has; we only add `user`.
- **157**: its baseline schema must include 0028.
