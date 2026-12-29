# Plan: quantities that follow who's coming

For [per-person-quantities.md](per-person-quantities.md).

## Changes to the spec

- **An older build drops the rule only with a number of 2 or more.** A stale 1 can't be a fixed quantity. Accepted: a form left open while someone joined sends the old number and drops the rule.
- **Only the kind decides**, not the list. The form makes a shopping item `single`, which drops the rule.
- **A run claims `max(need, held)`**, or it would lower what the shopper already had.

## Domain

`packages/domain/src/need.ts`, with `PER_PEOPLE_MAX = 20` in `limits.ts`:

```ts
peopleComing(activeIds, companions?): number // sum of seatsNeeded
neededFor(perPeople, people): number         // max(1, ceil(people / perPeople))
storedQuantity(perPeople, people): number    // max(2, neededFor(...))
```

- `Item` gains `perPeople?: number`. `Item.quantityNeeded` is always the worked-out number, so coverage, bag, split, home cards and invites don't change.
- `claimCap` becomes `max(0, own claim, quantityNeeded - others)`: a claim over the need can be lowered, never raised.

## Data

`items.per_people integer`: nullable, no default, no CHECK (the API checks 1 to 20). Migration 0034; regenerate it if another pull request's migration merges first (202 has one).

While a rule is on, `quantity_needed` holds `storedQuantity` as of the item's last write. Only an older API reads it, during a deploy or after a rollback, and that one refuses to edit a `qty` item below 2. Joining never writes items. The rule counts only while `kind = 'qty'`, as an older API may change the kind and leave the column; changing back to `qty` clears it.

## API

- `countPeople(tx, tripId)` in `dal/members.ts`, from `activeMembers`.
- `toItem(row, people)`, with `people` **required**, so the compiler finds every caller. `loadTrips` counts per trip from the members it has.
- Claim and `split.ts`: `toItem`, counted after the item locks.
- `runs.ts`, both routes: count after the locks. `claimForRun` takes the quantity, not the row.
- `copyLists`: copy the rule, stored for the new trip's one person.
- `copyableItems`, `addItems`: an internal `perPeople`, stored for the target trip. `/items/bulk` doesn't accept it.
- `mergeUser` stays, but its comment that every claim fits is now false.

**POST** takes `perPeople` (1 to 20, or null). A number needs `qty`, and `quantityNeeded` is then ignored.

**PATCH** compares with the worked-out number, not the row. First match wins:

1. The kind isn't `qty`: a number in `perPeople` is a 400; otherwise clear it.
2. `perPeople` is a number: set it, ignore `quantityNeeded`.
3. It is null: fixed. Without `quantityNeeded`, the largest of 2, the need and what is claimed.
4. It is absent and there is a rule: keep it if `quantityNeeded` is absent, below 2 or equal to the need; otherwise clear it and save the number.

With a rule, skip `validQuantity` and `Less than already claimed`, also for a rename. A fixed result keeps both. A claimed item still can't change kind.

## Locking

No new lock. Claims, edits and runs lock member, then item, then read the head count with a plain select inside `transact`. So there is no new lock order. On DSQL a plain read doesn't conflict, and a retry counts again.

The count can miss a join or leave committing at that moment. Too high leaves the item over-claimed, which the spec allows. Too low answers 409, and the refetch shows room. Two claims for the last one still conflict on the item row.

## App

- `applyAction` passes its result through `withNeeds(data)`, which works out rule items from `members` and `rides.companions`, and returns the same object if nothing changed. `editItem` turns a null `perPeople` into absent and drops it for another kind. `addToRun` claims `max(need, held)`.
- `NewItemInput.perPeople?: number | null`, always sent for `qty`. With a rule, `quantityNeeded` is `storedQuantity(...)`, which an older API accepts.
- `addItem` claims `min(action.claim, created.quantityNeeded)`: 2 may be sent when the need is 1.
- `Draft`, `toSave`, `ItemForm`: the switch, N, the live answer. A catalog pick turns the rule off.
- `copyEntries` takes this trip's people. The item sheet gets its two lines. `ItemRow` doesn't change.
- `CACHE_SHAPE` changes; `CACHE_EPOCH` doesn't.

## Compatibility

- **Older app, new API:** gets the number; PATCH case 4 handles its edits.
- **New app, older API** (during a deploy): saves a fixed number, and the refetch shows the switch off. Accepted.

## Slices

1. Domain, `claimCap`, `CACHE_SHAPE` (it follows `Item`).
2. Migration and API.
3. Reducer, sending, copy preview.
4. Form, item sheet, strings.
5. `SPEC.md`, `DESIGN.md`, comments saying "at least 2".

## Tests

- Domain: rounding, one person, pending members; the cap at, under and over the need.
- API: the number after each people change, in the trip, home counts and invite; each PATCH case; a rename at need 1; over-claimed 3 to 2 is 200, to 4 is 409, to 0 is 200; split; a run over the need, cancelled; duplicate and copy.
- **Races**, at both isolation levels as in `rides.test.ts`: two people take the last one (200 and 409); one takes it while another lowers their companions (both 200, no claim lost).
- App: the reducer after each people change, `toSave`, turning it off with claims, strings.

## Risks

- A raw `row.quantityNeeded` still compiles: grep before review.
- If the need grows during a run, someone else can take the new unit. Accepted.
- Pull request 239 also changes `ItemForm`, the item sheet and `he.ts`.
