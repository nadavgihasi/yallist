# Split by people: build plan

Builds [split-by-people.md](split-by-people.md). Each slice is one commit that passes all four checks and ends with `Autopilot-Item: split-by-people`, then the attribution lines. App paths are under `apps/mobile/src`, API paths under `apps/api/src`.

Most of it exists: expenses already take weights (`expense_shares.weight`, `splitByWeight`, `owedShares`), in `POST` and `PATCH`. New are the setting, the default weights, and weights when a run finishes.

## Decisions

| Question                       | Choice                                                                                                                               | Why                                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who changes the setting        | Organizers, through the existing `PATCH /trips/:tripId`                                                                              | It already locks the trip, answers 403 to members, works after the trip ends and publishes the realtime event                                             |
| Activity entry                 | One `trip_updated`: `{ fields: ['splitByPeople'], splitByPeople: true }`                                                             | The value lets a notification say on or off. Not in `MONEY_TYPES`: it moves no balance                                                                    |
| How the app knows the API      | `trip.splitByPeople` is a boolean from the new API and missing from an old one. The app reads it as `boolean \| undefined`           | As with `rides.companions`. An older build's cache is dropped by the new `CACHE_SHAPE`; one saved from an old API lacks the field, which reads as "can't" |
| The field is there, but stale  | After a finish that sent weights, an answer without `weights` shows a toast (slice 5)                                                | Only a deploy overlap or an API rollback gets here. It says so instead of being silent, and doesn't write a second time                                   |
| Repeated finish                | Unchanged: same run and amount answers with the saved expense. The weights sent again are neither compared nor applied               | The first one saved wins, and the expense may have been edited since                                                                                      |
| A run finished by an older app | No `weights`: equal, also with the setting on                                                                                        | The server never adds weights: what the payer saw is saved                                                                                                |
| Defaults that follow the trip  | State holds only what I chose (`SplitChoice`); the rest is worked out on every render. Mode and weights are held apart               | The pattern of `useShares` and `picked`. No effect copies data into state                                                                                 |
| Editing an expense             | The choice starts full, from the expense, and gets no people                                                                         | Nothing can follow the trip, so `opened` in `ExpenseForm` stays a true baseline, and `expenseChanges` doesn't change                                      |
| Rounding                       | `owedShares` / `splitByWeight` for what each pays; `perPersonText` or `perWeightText` for "לאדם", with the total weight as the count | No new arithmetic. "₪50 לאדם" is about; the amounts in the rows are exact                                                                                 |
| Hiding slices 3 to 5           | Everything new needs `splitByPeople === true`, and only slice 6 can set it. No flag                                                  | One exception: "×N" in the item sheet (slice 4)                                                                                                           |

## Slice 1: `feat(domain): weigh each person by who comes with them`

**`packages/domain/src/money.ts`**, after `MAX_WEIGHT`:

```ts
/** 1 plus who comes with each of `ids`, at most MAX_WEIGHT. Like stored weights, without the 1s. */
export function weightsByPeople(
  ids: readonly string[],
  companions: Readonly<Record<string, number>>,
): Record<string, number>;
```

**Tests** (`money.test.ts`), through `owedShares`:

- ₪100 between `a` (+3) and `b`: 8000, 2000. With `c`: 6667, 1667, 1666. With the +3 on `c` instead: 1667, 1667, 6666, so the spare agorot go by id, not to the heaviest.
- `{}` when nobody brings anyone; an id not in `ids` is left out; +7 is 8; never over `MAX_WEIGHT`.
- ₪100 with a ₪40 part between `a` and `b`, 4:1: 6800, 3200.

## Slice 2: `feat(api): a trip setting to split by people, and weights for a shopping run`

**Data.** `db/schema.ts`, `trips`: `splitByPeople: boolean('split_by_people')`, no default. Comment: null is off, because DSQL can't add a default. Run `pnpm --filter @yallist/api db:generate`. `0029_*.sql` must be the single line `ALTER TABLE "trips" ADD COLUMN "split_by_people" boolean;`. It isn't contracting, so no `ACKNOWLEDGED`. It references no user and is no new table, so `USER_COLUMNS` and `deleteTrip` stay. In the same file, the `companions` comment says "for the rides": add the split.

**`trip-data.ts`**, `toTrip`: `splitByPeople: row.splitByPeople ?? false`, always present. It reaches `GET /trips`, `GET /trips/:id`, `POST /trips` and the `PATCH` answer. The invite preview doesn't use `toTrip`.

**`routes/trips.ts`**: `splitByPeople: z.boolean()` in `updateTrip` only, not in `tripFields` (a new trip starts off). `setTrip` takes it as it is. The `trip_updated` payload adds `splitByPeople` when it was sent.

**`routes/runs.ts`**: move `weights` and `assertWeightsFit` here from `money.ts`, exported, which imports `part` and `assertPartsFit` from here already. In `finish`:

- `weights: weights.optional()`, default `{}`.
- `assertWeightsFit(weights, shares)` next to `assertPartsFit`, after the branch that answers a repeat.
- Pass them to `insertExpense` (its last argument) **and** to the first answer's `toExpense`, which today gets no weights. Without that, the toast of slice 5 would show every time.
- Weights apply to what the parts leave; `owedShares` already does that. `dal/runs.ts` doesn't change.

**`state/cacheBuster.ts`**: set the `CACHE_SHAPE` the test prints. `CACHE_EPOCH` stays 1: no existing field changes its meaning. Add the field to the trip in `state/reducer.test.ts`.

**Tests** (need Postgres; check they weren't skipped):

- `trips.test.ts`: false on a new trip and on a row with null; a member gets 403 and nothing changes; an organizer turns it on and off, also with status `ended`; both sides read it; the exact activity payloads.
- `runs.test.ts`: ₪100, a ₪40 part between `a` and `b`, weights 4:1: `weights` in the answer and in `GET`, and `owedShares` gives 68/32. A weight for someone not in `shares`, 0 or 11: 400, and the run is still active. A weight of 1 isn't echoed. Finished again with other weights: the same expense, unchanged, one `shopping_finished`.
- `runs.test.ts`, a guard: setting on, `a` with 3 companions, finish without `weights`: no `weights`. It passes from the start; see it fail once by filling weights in on the server.

## Slice 3: `feat(app): start a new expense from how many people each one brings`

**New `features/trip/peopleSplit.ts`**, pure:

```ts
export type SplitMode = 'equal' | 'weights' | 'parts'; // moves here from ExpenseForm
/** What the trip gives: +N and 1+N by id, active members only. */
export interface People { extra: Record<string, number>; weights: Record<string, number> }
/** What I chose myself; anything missing follows the trip. */
export interface SplitChoice { mode?: SplitMode; weights?: Record<string, number> }

splitSetting(data: TripData): boolean | undefined          // the field, undefined from an older API
peopleSplit(data, view: TripView): People | undefined      // undefined: off, no companions, or nobody brings anyone
bringsPeople(ids, people: People | undefined): boolean
splitNow(choice, shares, people): { mode; weights; used; byPeople: boolean; canReset: boolean }
keepMode(choice, shares, next, people): SplitChoice
```

`splitNow`:

- `mode` is `choice.mode`, else `weights` if `bringsPeople(shares, people)`, else `equal`.
- `weights` is `choice.weights ?? people?.weights ?? {}`, for all active members, so ticking someone again brings theirs back.
- `used` is `weights` for `shares` only, and `{}` unless the mode is `weights`. It is what's sent.
- `byPeople` is `!!people && !choice.weights`; `canReset` is `!!people && !!choice.weights`.

What changes a choice:

| I do                   | The choice becomes                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Pick a mode            | `{ ...choice, mode }`                                                                                                            |
| Step a weight          | `{ mode: 'weights', weights: next }`, the whole list as shown. If `next` equals `people.weights`, `weights` is left out          |
| "חזרה לפי מספר האנשים" | `{ mode: 'weights' }`                                                                                                            |
| Tick or untick         | `keepMode`: if the mode isn't mine and `next` would turn `weights` into `equal`, it sets `mode: 'weights'`. Weights still follow |

So ticking the first person who brings someone moves an untouched form to "לפי משקל", and a refetched number changes the mode or the weights only where I chose nothing.

**`features/trip/ExpenseForm.tsx`**

- `useState<SplitChoice>` replaces the `weights` and `mode` states. New: `{}`. Editing: `mode` as today, and `weights: expense.weights ?? {}`.
- `const trip = peopleSplit(data, view)`; `const people = expense ? undefined : trip`. Then `splitNow(choice, shares, people)`; `usedWeights` becomes its `used`. `SharePicker`'s `onChange` calls `setShares` and `keepMode`.
- Nothing changes in `lastSplit` (it gives ids only), `amountSplit`, `expenseChanges` or the saving code. Adding with weights works on older APIs too (since migration 0022).
- On `weights`, the first line is `SplitWhy` when `byPeople || canReset`, otherwise `weightsHint`.
- Editing, when `bringsPeople(shares, trip)`: `savedAsIs` (testID `expense-split-why`) under the segments, in every mode, and `weightsHint` is hidden.

**New `features/trip/SplitWhy.tsx`** (`canReset`, `onReset`): the line (`expense-split-why`) or the quiet `sm` `PillButton` (`expense-weights-reset`). After a reset the focus moves to the line, as `CompanionsRow` does it: an `asked` ref, an effect, and a `View` with `accessible tabIndex={-1}`.

**`features/trip/WeightList.tsx`**: a prop `extra?: Record<string, number>`. The name and `ltr('+3')` share a row (`flexShrink: 1` / `0`, testID `weight-extra-${id}`) read as `namedAloud`. The value gets `weightOf` as its label and `aria-live="polite"`. `perWeightText(rest, shares, weights, byPeople = false)`: with `byPeople`, `peopleTotal`.

**`lib/aloud.ts`**: `aloud(label)`, the props `PeopleTab` builds inline today (`role: 'img'` on the web). `PeopleTab` uses it too.

**`i18n/he.ts`**: `peopleCount(n)` ("אדם אחד" / "8 אנשים"); `headcount` keeps its own words. In `addExpense`: `byPeople` ("לפי מספר האנשים: מי שמביא אנשים משלם גם עליהם."), `resetWeights`, `savedAsIs`, `peopleTotal(n, per)` ("8 אנשים · ₪50 לאדם") and `weightOf(name, n)`, with the name in `isolate`.

**Tests** (`peopleSplit.test.ts`; components have none here):

- `peopleSplit`: field missing, false, `rides` or `companions` missing, nobody brings, a leftover number of a removed member.
- `splitNow`: every row of the table above; the same choice before and after a number changes, with each of mode and weights chosen or not; the setting turned off meanwhile; someone unticked is in `weights` but not in `used`.
- An edit's choice gives the same result with any trip data.
- `he.test.ts`: `peopleCount(1)`, `peopleCount(8)`.

## Slice 4: `feat(app): split an item's price by how many people each one brings`

**`app/(app)/trips/[tripId]/items/[itemId].tsx`**, three small edits, because #239 rewrites the rest of this file:

- After `useShares`: `trip = peopleSplit(data, view)`, `people = expense ? undefined : trip`, `split = splitNow({}, shares, people)`.
- `saveBought` adds `weights: split.used` when it isn't empty.
- `SharePicker` gets `weights={expense ? expense.weights : split.used}`, `extra={people?.extra}`, `noteId="item-split-why"` and `note`. The note is `he.item.byPeople` ("לפי מספר האנשים") when new and `bringsPeople(shares, people)`; `savedAsIs` when saved and `bringsPeople(shares, trip)`; otherwise none.

Editing sends `shares` without `weights`, and the API keeps the weights of those still in. So `expenseEdit` and the unmount code stay as they are.

**`features/trip/SharePicker.tsx`**: optional `weights`, `extra`, `noteId`. The chip's mark is `+N` from `extra`, otherwise `×N` for a weight over 1. The line under the chips is a pure `shareLine(amount, shares, weights, extra)` in `peopleSplit.ts`:

| Total weight of `shares`           | Line                                                        |
| ---------------------------------- | ----------------------------------------------------------- |
| Equals `shares.length`             | as today, "לכל אחד"                                         |
| More, with `extra` (a new expense) | `he.item.perHead(perPersonText(amount, total))`, "₪50 לאדם" |
| More, without `extra` (saved)      | none                                                        |

**`components/Chips.tsx`**, `PersonChip`: `mark?: string` (`flexShrink: 0`) and `label?: string` for screen readers: `namedAloud`, or `weightOf` for `×N`.

"×N" doesn't wait for slice 6. Today the sheet shows an equal amount "לכל אחד" for an expense saved with weights, which is wrong, so this corrects it for everyone.

**Tests** (`peopleSplit.test.ts`): `shareLine`, each row, with an amount that doesn't divide evenly.

## Slice 5: `feat(app): split a shopping run by how many people each one brings`

**`features/trip/runSplit.ts`**: `runSplit(total, shares, drafts, weights = {})` passes the weights to `owedShares`, and also returns `restOwed`: `splitByWeight(rest, shares, weights)`, empty on an error. `WeightList` shows `restOwed`, since it is about what the parts leave; "כמה יוצא לכל אחד" keeps `owed`.

**`app/(app)/trips/[tripId]/shop/finish.tsx`**

- `canWeigh = splitSetting(data) !== undefined`. State `choice`; `split = splitNow(canWeigh ? choice : { mode: 'equal' }, shares, people)`. An API without the field gives an equal split on screen too, so what is sent is always what was shown.
- `finishRun` gets `weights: split.used`.
- Closed, no parts, on `weights`: with `byPeople`, `perHead(perPersonText(agorot, total))` over `he.shop.finish.byPeople(total)` ("לפי מספר האנשים · 8 אנשים"). After a weight was changed, "לפי משקל" over `perWeightText`. Without an amount the title stays `enterAmount`. With parts, as today.
- Under "שינוי": the `SegmentedControl` (`shop-finish-mode`, two modes) when `canWeigh && (people || split.mode === 'weights')`; `SharePicker` (on `weights`, without `amount` and hint); `SplitWhy` or `weightsHint`; `WeightList` with its total line for `rest`; `RunParts`.

**`features/trip/RunParts.tsx`**: `note?: string` under the add button, "חלק נפרד מתחלק שווה, בלי מלווים." on `weights`.

**`state/reducer.ts`**: `weights?` on `finishRun`; `applyAction` doesn't change. **`state/trips.ts`**, `send`: send `weights` only when not empty. If `weightsDropped(weights, expense)` (pure, in `peopleSplit.ts`: some were sent, none came back), toast `he.shop.finish.savedEqual`: "הקנייה נשמרה בחלוקה שווה. אפשר לשנות בעריכת ההוצאה."

**Tests**: `runSplit.test.ts`: 68/32 with the ₪40 part, `restOwed` 48/12, both empty on an error, no weights as before. `peopleSplit.test.ts`: `weightsDropped`; `splitNow` with `{ mode: 'equal' }` sends none.

## Slice 6: `feat(app): let organizers split a trip by how many people each one brings`

- **`state/reducer.ts`**: `{ type: 'setSplitByPeople'; on: boolean }`, the value and never a toggle, so sending it twice changes nothing. `applyAction` sets `trip.splitByPeople`, and does nothing when the field is missing.
- **`state/trips.ts`**: `trip.$patch` with `{ splitByPeople: on }`. **`state/refusal.ts`**: 403 for this action is `he.people.organizersOnly`.
- **`features/trip/PeopleTab.tsx`**: after the pending requests, before the list, when `splitSetting(data) !== undefined`. Organizers: a `Card` whose row is a `Pressable` like `ItemForm`'s (`accessible={false}`, `tabIndex={-1}`, testID `people-split`), with the two texts and the `Switch`. Members: the line, only while on (`people-split-note`). Not tied to `ended`.
- **`components/Controls.tsx`**: `Switch` gets an optional `testID` (`people-split-switch`).

**Tests**

- `reducer.test.ts`: on, off, field missing. `refusal.test.ts`: 403, and any other status is the general text.
- `money.test.ts` (API): an expense with weights and an equal one keep their shares, weights and balances after the setting goes on and off and after `PUT /rides/companions`. It is a guard and passes from the start; see it fail once by reading weights from `companions`.
- `e2e/preview/two-members.spec.ts`: Noa adds one person, Dana turns the switch on, Noa sees `#people-split-note`. Dana adds ₪90: `#weight-<noa>` is 2, and Noa owes ₪60. Noa goes to +2 and Dana turns it off: still ₪60.

**QA in the browser**, 320, 390 and desktop:

1. A long Hebrew and a long English name with "+7" in the weights, the chips and the finish sheet: the name is cut, the count isn't.
2. The form open while the other person changes their number: untouched, it follows; after one step of a weight, it doesn't; after the way back, it does again, and the focus is on the line.
3. Edit a saved expense after changing a number, and save without a change: no `PATCH` is sent.
4. The switch offline, then online; as an organizer demoted meanwhile: it goes back with the 403 text.
5. A finish answered without `weights`: the toast. A trip answered without `splitByPeople`: no card, no segments, equal.

**Docs**: `SPEC.md`: `trips` (the column), §Money "split equally" (also line 26), rows Item sheet, Shopping run, Add expense, Participants. `tech-decisions.md`, Cost split: equal is still the rule, with a setting per trip. `headcount.md` line 16 (money stays by members). `PACKING_SHOPPING_SPEC.md` line 54 and §6.7. `docs/plans/ui-tests.md`, `two-members`. `split-by-people.md`: "Built", and the changes below.

## Where this settles or changes the spec

1. **Touching the mode doesn't freeze the weights**, and the other way round. The spec's "until I touch a weight or the mode" would leave "לפי מספר האנשים" above old numbers.
2. **Ticking** the first person who brings someone moves an untouched form to "לפי משקל". The spec only settles unticking.
3. **The toast** for a run saved without its weights is new, and so are its words.
4. **"×N" shows before slice 6**, unlike "slices 3 to 5 don't show": it corrects what the sheet says today.
5. The spec's "never changes by itself" has one old exception: linking a guest to an account that shares the same expense drops one of the two rows, with its weight (accepted in `fix-list.md`).

## Deploys, old builds and other pull requests

- **Old API, new app**: no field, so no switch and equal splits. Expenses with weights still work.
- **New API, old app**: ignores the field and saves equal splits. Android builds from before weights edit without sending them, and the API keeps what is stored.
- **Migration first**: the old code selects its columns by name, so it doesn't notice. After an API rollback the column stays, unused.
- **`CACHE_SHAPE` changes**: once, trips saved on the device are dropped, so offline shows nothing until the next refresh. As with every change of shape.
- **#202** adds a migration too, and changes `PeopleTab`, `schema.ts`, `routes/trips.ts` and `dal/trips.ts`. Whoever merges second drops its SQL, snapshot and journal entry, rebases and runs `db:generate` again. The pull request says so.
- **#239** rewrites the item sheet around the three edits of slice 4. **#241** changes `labels.ts`, so the new helpers live in `peopleSplit.ts`. All three change `he.ts` and `SPEC.md`: keep both sides.

## Risks

- **A weight that follows the trip can change just before I press save.** Accepted: the row shows it, and what is saved is what is shown.
- **After I change one weight, someone who joins gets 1**, though the row says "+3". It follows from "stay as I left them", and the way back fixes it.
- **Turning the setting on mid-trip mixes two rules**: earlier expenses stay equal. The switch's text says so.
