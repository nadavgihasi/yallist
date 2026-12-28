# rides-seats: build plan

Three commits: **1** API, migration, tests. **2** the car sheet and the app's state, linked from nowhere. **3** the card that opens it. Each passes all four checks alone.

Commit 1 is built.

---

## Decisions

| Question                          | Choice                                                                        | Why                                                                                                       |
| --------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| One table or two                  | One, `trip_rides`, key `(trip_id, user_id)`, `kind` car / seat / own          | The primary key is "one state per person", on Postgres and DSQL. Two tables would need a lock across both |
| What a seat points at             | `driver_id` → `profiles`, not a foreign key to the car's row                  | A key to `(trip_id, user_id)` can't be moved by `mergeUser` in two updates. Code keeps the two together   |
| Lock for the last seat            | **Write** the car's row (`update … set updated_at = now()`), not `FOR UPDATE` | See "The lock"                                                                                            |
| Hot row                           | None on the trip. Only people entering the same car write the same row        |                                                                                                           |
| Client-made ids                   | None. `PUT /rides/mine` sets my one state; it is keyed on me                  | A repeat finds the same state and changes nothing                                                         |
| Where rides are read              | In the trip query, as `rides`. Not in `GET /trips`                            | CLAUDE.md: one trip, one query                                                                            |
| Deleting                          | `DELETE /rides/mine?kind=` drops only a ride of that kind                     | A late "cancel my seat" from another device must not delete a car with riders                             |
| Both sides of a merge have a ride | A car beats a seat or "own"; otherwise the account's stays                    | Fewest people lose a seat, and nobody can ride with themselves                                            |

### The lock

Two riders insert two different rows, so on DSQL nothing conflicts. `FOR UPDATE` on the car is not proven to help there: if it only checks that the row wasn't _changed_, two riders who both only lock it both commit. I tried it on Postgres at `repeatable read`, the nearest stand-in for DSQL's snapshots: **with `FOR UPDATE` a 3-seat car was overbooked; with a write to the row it never was.** A write is safe whichever way DSQL treats `FOR UPDATE`.

(`routes/runs.ts:56` says DSQL counts `FOR UPDATE` as a write. I could not check that from here. If it is wrong, the claim cap and shopping runs have the same hole in production. Worth a separate check against DSQL's docs or a preview; not part of this item.)

At `read committed` even a plain `select` passes the test, because locking the driver's membership already serializes the riders. So **the race tests must run at `repeatable read` too**, or they guard nothing.

### Lock order

members (user id order, `lockMembers`) → the car's row (`lockCar`) → riders' rows.

- A move between cars locks only the car being entered. Leaving one only frees a seat.
- Never touch my own ride row before `lockCar`: the driver deleting that car holds the car and wants my row, which would deadlock.
- Deleting a car deletes the car's row first, then the riders'.
- On plain Postgres, removing a member can deadlock with that member's writes: removal locks the trip and then the member; a write locks the member and then the trip, through `activity`'s foreign key. This exists today. `isRetryable` now takes `40P01`, so the loser runs again. DSQL never waits, so production isn't affected.

---

## Commit 1: `feat(api): offer a car or take a seat in one`

### Table (`apps/api/src/db/schema.ts`, before `activity`)

`export const RIDE_KINDS = ['car', 'seat', 'own'] as const;`

| Column       | Type                               |                                                      |
| ------------ | ---------------------------------- | ---------------------------------------------------- |
| `trip_id`    | uuid, not null, → trips            | key                                                  |
| `user_id`    | uuid, not null, → profiles         | key                                                  |
| `kind`       | text, not null                     | CHECK in `RIDE_KINDS`                                |
| `seats`      | integer                            | car only                                             |
| `place`      | text                               | car only, optional                                   |
| `leaves_at`  | text                               | car only, optional, `HH:MM`, on the trip's first day |
| `driver_id`  | uuid → profiles                    | seat only                                            |
| `since`      | timestamptz, not null, default now | order of cars, and of riders in a car                |
| `updated_at` | timestamptz, not null, default now | what `lockCar` writes                                |

Checks:

- `(kind = 'car') = (seats is not null) and seats between 1 and 8`
- `(kind = 'seat') = (driver_id is not null) and driver_id <> user_id`

(A null comparison passes a CHECK, so both hold for the other kinds.) No extra index: every read starts from `trip_id`. `leaves_at` is text because it is shown as typed and never computed with.

Migration: `pnpm --filter @yallist/api db:generate --name rides` → `0027_rides.sql`, one `CREATE TABLE` and three foreign keys. It only adds, so `ACKNOWLEDGED` stays as it is. Add `trip_rides` to the table list in `db/migrate.test.ts`.

### Domain (`packages/domain/src`)

- `limits.ts`: `CAR_SEATS_MAX = 8`, `CAR_PLACE_MAX = 40`.
- `types.ts`:

```ts
interface Car {
  driverId: string;
  seats: number;
  place?: string;
  leavesAt?: string;
  riders: string[];
}
interface Rides {
  cars: Car[];
  own: string[];
}
```

### Routes (new `routes/rides.ts`, mounted in `app.ts` after `runRoutes`)

Both call `requireUser` and `transact`, and answer **200 with the trip's `Rides`**. Being under `/trips/:tripId/*`, they publish the realtime event without more code.

**`PUT /trips/:tripId/rides/mine`**, one of:

```ts
{ kind: 'car', seats: 1..8, place: string | null, leavesAt: 'HH:MM' | null }  // the whole car; '' is null
{ kind: 'seat', driverId: uuid }
{ kind: 'own' }
```

| Case                                          | Answer                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| Bad body                                      | 400                                                                       |
| Not an active member                          | 404 `Trip not found`                                                      |
| car, I already drive                          | Updates what differs. Nothing differs: no change, no log                  |
| car, `seats` below the riders                 | 409 `Seats already taken`                                                 |
| car, I had a seat or `own`                    | It replaces that                                                          |
| seat or own, while I drive                    | 400 `Delete your car first` (400 so that 409 on a seat means only "full") |
| seat, no such car, or its driver isn't active | 404 `Car not found`                                                       |
| seat, I'm already in it                       | No change, no log                                                         |
| seat, full                                    | 409 `The car is full`                                                     |
| seat, I sat elsewhere                         | Moves me, goes to the end of the new car                                  |
| own, already                                  | No change, no log                                                         |

**`DELETE /trips/:tripId/rides/mine?kind=car|seat|own`**: drops my ride if it is of that kind, otherwise changes nothing. Always 200 for a member. A car's riders lose their seats in the same transaction.

The API doesn't refuse changes after the trip ends; like everything else on a trip, the app does.

### `dal/rides.ts`

`listRides(tx, tripIds)`, `toRides(rows, activeIds)`, `findRide`, `lockCar`, `countRiders(tx, tripId, driverId, except?)`, `setRide`, `updateCar`, `dropRide(tx, tripId, userId, actor)`.

- `toRides` and `countRiders` count active members only: an API from before this, still serving during a deploy, removes a member and leaves their ride.
- `setRide` deletes my row and inserts the new one. An `update` could hit nothing if the driver deleted their car, and with it my row, after I read it.
- `dropRide` deletes my row, then every seat with `driver_id = me`, and logs `seat_lost` for each.

### Activity

User ids go in columns only. `toUser` now also means "who this ride entry is about"; update the comments on `logActivity` and `activity.from_user`.

| Type                          | Payload                    | `toUser`                                                                 |
| ----------------------------- | -------------------------- | ------------------------------------------------------------------------ |
| `car_offered`                 | `{ seats }`                |                                                                          |
| `car_updated`                 | `{ fields: ['seats', …] }` |                                                                          |
| `car_deleted`                 | `{}`                       |                                                                          |
| `seat_taken`                  | `{}`                       | driver                                                                   |
| `seat_left`                   | `{}`                       | driver                                                                   |
| `seat_lost`                   | `{}`                       | the rider; the actor is who deleted the car, left, or removed the driver |
| `ride_own`, `ride_own_undone` | `{}`                       |                                                                          |

`seat_lost` is there because "your ride was cancelled" is the notification people will need most, and once the rows are gone nothing else says who was in the car. A move logs `seat_taken` only. The money history reads only `MONEY_TYPES`, so none of this shows there.

### Existing functions

| Where                                          | Change                                                                                                                                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadTrips`                                    | `listRides` in the `Promise.all`; `rides: toRides(…)` in the result. Extract `activeIdsOf(tripId)`, which `claimsOf` uses too. `GET /trips` and the invite preview pick their fields, so they don't change |
| `deleteTrip`                                   | Delete `trip_rides` before `trip_members`                                                                                                                                                                  |
| `DELETE /members/:userId`, `POST /leave`       | `dropRide` after `deleteMemberClaims`                                                                                                                                                                      |
| `POST /invites/:token/join`, `existing` branch | `dropRide` after `setMember`: starts clean even if an older API removed them                                                                                                                               |
| `USER_KEYED`                                   | `['trip_rides', 'trip_id']`                                                                                                                                                                                |
| `USER_COLUMNS`                                 | `['trip_rides', 'user_id']`, **then** `['trip_rides', 'driver_id']`. The car first: someone getting in holds that row, so the merge waits and then moves their seat too                                    |
| `deleteUser`                                   | Nothing: it needs the user to be in no trip, and leaving dropped the ride                                                                                                                                  |
| `isRetryable`                                  | Also `40P01`                                                                                                                                                                                               |
| `createTestDatabase`                           | `{ snapshot: true }` opens it at `repeatable read`                                                                                                                                                         |

`mergeUser`, two statements around the `USER_KEYED` loop:

1. **Before it:** delete the account's ride where the guest has a car there and the account doesn't.
2. The loop drops the guest's ride where the account still has one.
3. **After it, before `USER_COLUMNS`:** delete seats with `driver_id = from` in trips where `from` has no ride row left. The guest's car must go before its riders: otherwise someone getting in at that moment is moved into the account's car, past its seats.

A merge writes no `seat_lost`, as it logs nothing else.

### App, only so it compiles

`CACHE_SHAPE = '5279b6622a10'` (recompute if anything else changed the types), and `rides: { cars: [], own: [] }` in `reducer.test.ts`.

### Tests

`routes/rides.test.ts`, run with `describe.each` at both `read committed` and `snapshot`. "Breaks without": I removed that part and saw the test fail.

| Test                                                                                                                                           | Breaks without                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 8 people, 3 seats, at once: three 200, five 409                                                                                                | `lockCar`'s write (at `snapshot`, with `FOR UPDATE` instead) |
| Moves both ways while one car is deleted and the other shrinks: one ride each, never too many, no 500                                          | the same                                                     |
| The driver is removed while people get in: no rows left                                                                                        | `dropRide` in the removal; `40P01` in `isRetryable`          |
| Rules, repeats, order, stale `DELETE`, leave, rejoin; the log's rows, with no user id in any payload; one event published per write            | `dropRide` in `leave`                                        |
| Merges: two cars; account in the guest's car; guest in the account's car; seats in two cars; guest's car and account `own`; guest's seat alone | either `mergeUser` statement                                 |
| Merge while people get into the guest's car                                                                                                    | the second `mergeUser` statement                             |

Also: `trip-delete.test.ts` gets a car and a seat, and `rides` in `rowsOf`; `tx.test.ts` gets `40P01`. `profiles.test.ts` fails until both lists have the table. The order of the two `USER_COLUMNS` entries has no test that fails without it (I tried); its comment is what protects it.

### Docs

- `docs/SPEC.md` §3: a **trip_rides** paragraph after **payments**; `to_user` in the **activity** paragraph. §4: a **Rides** block with the rules (one ride each, last seat, seats never below those taken, what leaving does).
- `docs/specs/rides/README.md`: "The API is built; the app isn't yet", and the design changes listed at the end of this plan.

---

## Commit 2: `feat(app): a sheet to offer, edit or delete a car`

Nothing links to it, so only someone typing the URL can open it, and there it works.

**`state/reducer.ts`**

```ts
export type MyRide =
  | { kind: 'car'; seats: number; place: string | null; leavesAt: string | null }
  | { kind: 'seat'; driverId: string }
  | { kind: 'own' };
| { type: 'setRide'; ride: MyRide }
| { type: 'dropRide'; kind: MyRide['kind'] }
```

`applyAction`, with a helper `withoutRide(rides, userId)` that takes someone out everywhere (their car with its riders, their seat, `own`):

- **An older API sends no `rides`** (during a deploy). Read it as `const rides = data.rides as Rides | undefined` and return `data` unchanged when it's missing.
- `setRide` car: already driving → change that car in place, keeping its riders and place in the list. Otherwise `withoutRide`, then add it last.
- `setRide` seat: no such car, full, I drive, or already in it → unchanged. Otherwise `withoutRide`, then last in the car.
- `setRide` own: I drive → unchanged. Otherwise `withoutRide`, add to `own`.
- `dropRide`: only if my ride is of that kind.
- `removeMember`: also `withoutRide`.

**`state/trips.ts`**: `send` calls `rides.mine.$put({ param, json: ride })` and `rides.mine.$delete({ param, query: { kind } })`.

**New `state/refusal.ts`**: `refusalText(action, status)`. Move the nested ternary in `onError` there as it is, then add: seat 409 → `he.rides.errors.full`; seat 404 → `errors.gone`; car 409 → `errors.seatsTaken`. The fresh card needs nothing new: the rollback shows the trip from before, and `onSettled` refetches after the last queued change.

**`components/Icon.tsx`**: `car`, `chevronDown`.

**`components/TimeField.tsx` and `.web.tsx`**: like `DateField`, with `value?: string` and `onChange(value: string)`. Change `DateTile` to take `text` and `icon` (default `calendar`); `DateField` passes `formatShort(value)`. Android: `mode: 'time'`, `is24Hour: true`, opens at 09:00. Web: `type="time"`; ignore an empty value, as the "בלי שעה" button clears it.

**`app/(app)/trips/[tripId]/car.tsx`**, registered in `_layout.tsx`, as design §5. An outer component waits for the trip, and closes if the trip has ended or `rides` is missing. The form keeps its values from when it opened, except the minimum: `max(1, riders now)`, read live, and the number shown is never below it. Saving with nothing changed only closes.

**Toasts**: all from `awaitAnswer`'s `onSaved`, so they appear when the API agreed, not on the tap. `onError: () => {}`, as `useTripAction` shows the refusal.

**`he.rides`**: the sheet's texts, the toasts and `errors`.

**Tests**: `reducer.test.ts` for each rule above, the missing `rides` included; new `refusal.test.ts` (each old message, then the new ones); `trips.test.ts`: both requests' method, path and body.

---

## Commit 3: `feat(app): who rides with whom, on the trip`

**New `features/trip/rides.ts`**, pure and tested: `deriveRides(data, view, me)` gives `cars`, my state (`driving` / `seated` / `own` / `none`), `noRide` (me first), `own`, `free`; `ridesStatus(...)` gives the status line from design §4.

**New `features/trip/RidesCard.tsx`**, design §2–4 with the changes below.

**`trips/[tripId]/index.tsx`**: `ridesOpen` beside `filter`; the card after `{!desktop && !compact && hero}`, and under `{hero}` in the desktop side column. Shown when `data.rides` exists **and** (there is a car, or the trip hasn't ended and has 2 active members).

**`he.rides`**: the rest. Join names with `joinNames(names.map(isolate))`, not `peopleNames`, which cuts after three.

**Tests**: `rides.test.ts` for every row of the status table (one / many, 0 free, after the trip, former members, no `rides`). A `two-members (rides)` test in `e2e/preview/two-members.spec.ts`: Dana offers one seat, Noa takes it, Dana's card updates without a reload; then Dana deletes the car and Noa is back to no ride. No Maestro flow: the card needs two members and Maestro drives one. By hand, at 320 and 390: a full car, a refusal, offline.

**Docs**: `SPEC.md` §8 (the sheet's row, the card on the trip screen), `docs/plans/ui-tests.md` (the new test), `docs/specs/rides/README.md` ("Built").

---

## Changes to the design

1. **No "עוד 3 רכבים" cap.** The card is closed until tapped; whoever opens it wants all the cars. Drops `moreCars`, `rides-more` and a piece of state.
2. **The card doesn't open itself after adding a car.** The sheet is another route, so it would need a signal between screens. The status line ("הרכב שלך · 3 פנויים") and the toast already say it.
3. **No fade or turning chevron.** It switches at once; reduced motion then needs no case.
4. **Riders' names in full** (`joinNames`), on as many lines as they need.
5. **Every toast waits for the API**, also for adding, editing and deleting.
6. **"הרכב כבר לא ברשימה"** also covers a driver who left.

Everything else is buildable as written.

---

## Risks

- **During the deploy**, an old API instance fails to delete a trip, or to link a guest's account, where rides already exist: it doesn't know the table and the foreign key refuses. Nothing is half done, a retry works, and it lasts minutes. Put it in the pull request.
- **An older Android build** ignores `rides` and never sends one. If its user leaves the trip, the new API clears their ride.
- **Very many people entering one car at once** on DSQL can use up `transact`'s five tries and get a 500, which the app shows as "try again". Each round lets one in, so it takes more than five in the same instant.
- **Rollback of the API** after rides exist: the same failures as during the deploy, until it's rolled forward.

## Later items

- **Companions without phones**: a table of their own with their own `driver_id`; `countRiders` adds them under the same `lockCar`, and `Car` gains a field. This table doesn't change.
- **Rides as text**: everything is in the trip query.
- **Fuel split**: a car's `riders` and driver are the shares.
- **Cargo per car**: a nullable column, or a table keyed `(trip_id, driver_id)`.

## Overlap with other pull requests

- **202** (people by email). `profiles.ts`, `dal/trips.ts`, `routes/trips.ts`, `schema.ts`, `_layout.tsx`, `he.ts`, `state/trips.ts`: different places, small merges. We don't touch `PeopleTab.tsx`. Its migration is numbered 0021, already taken, so it regenerates in any case; `CACHE_SHAPE` must be recomputed by whoever merges second. **One real trap:** its `POST /trips/:tripId/members` brings back a former member through `setMember`; it needs the same `dropRide` as the join route.
- **241, 239**: `Icon.tsx`, `he.ts`, `SPEC.md` only.
- **157** (baseline schema): `db/migrate.test.ts`, and its baseline must include 0027.
