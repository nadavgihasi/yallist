# Plan: split what's left

For [split-whats-left.md](split-whats-left.md). No migration, and `TripData` keeps its shape, so `CACHE_SHAPE` and `CACHE_EPOCH` stay.

## Domain: `packages/domain/src/split.ts`

```ts
interface Person { userId: string; party: number } // tie-break order: joinedAt, then userId
interface Need { itemId: string; missing: number } // list order: category position (none last), item position, id
interface SplitLine { itemId: string; userId: string; add: number }
splitMissing(needs, held: Pick<Claim, 'itemId' | 'userId' | 'quantity'>[], people): SplitLine[]
```

`party` is `seatsNeeded(companions, id)`. `held` is every claim on live, shared bring items; load is the number of different items held. For each need, until nothing is missing, pick the lowest of:

1. turns: `floor(units held of this item / party)`
2. cost: load after taking it ÷ (1 + half of the people they bring), where load doesn't rise if they already hold the item; compared by cross-multiplying integers
3. the order of people

They take `min(missing, party - unitsHeld % party)`. Lines merge per item and person. No people gives `[]`.

Dana (1), Noa (1) and Ron (4) hold nothing. Ron's divisor is 2.5. Tent and stove go to Ron (0.4, 0.8), the cooler to Dana (1 against 1.2). Of 6 chairs: Noa 1, Ron 4, Dana 1. The table goes to Ron (1.6 against Noa's 2).

## API: `POST /trips/:tripId/claims`

```ts
{ lines: { itemId: uuid; userId: uuid; held: int 0..999; add: int 1..999 }[] } // 1..SPLIT_MAX_LINES (200); the same item and person twice: 400
200 { given: { itemId; userId; quantity }[]; skipped: { itemId; userId }[] } // quantity is the total now
```

One `transact`: `lockMembers` on the caller and the assignees (an inactive caller gets 404); a new `lockItems(tx, tripId, ids)` ordered by id; read the claims after the locks, without locking them; decide in request order against running claims; one upsert and one activity insert. Queries are set-based, never one per line. No lock on the trip.

A line is skipped when the item is gone, on the buy list or `each`, the person isn't active, their claim has a `runId`, or they hold less than `held`. When they already hold `held + add` or more it counts as given and writes nothing. Otherwise the target is `min(held + add, claimCap)`: above what they hold it is written, unpacked and with `assignedBy`, as one assignment is today; if not, it is given when they hold more than `held`, else skipped.

Sending the same request again adds and logs nothing, as long as nobody released anything in between. Two gaps are accepted, and neither gives more than the draft said or more than is missing: someone who held nothing and released the item between the lost answer and the second try gets it again, and a line that was cut short because others took some gets the rest once they release it.

Activity: one `claim_set {itemId, quantity}` per written line, the assignee in `toUser` (none for the caller), never an id in the payload.

## App

- Not a `useTripAction`: like `state/bulk.ts` the sheet waits for the answer, so an old draft never waits in the offline queue. `useSplitClaims(tripId)` has the key `[...tripKey, 'split']` and `networkMode: 'always'`, and refetches on success and on error. Applying is disabled while `useTripPending`, with a ref against a double tap.
- `features/trip/split.ts`, pure: `splitDraft(data)` (frozen; skips pending items), `draftRows(draft, { moves, out })`, `toLines(draft, rows)`, `canSplit(data, ended)`. Leaving someone out splits only their lines again; bringing them back restores them. Rows merge per item and person and stop at 200, so what shows is what is sent.
- `trips/[tripId]/split.tsx`, registered beside `again`. The draft freezes once no fetch or change is pending.
- One self-contained `<SplitOffer>` in the filter row of `ListTab`, because pull request 241 rewrites that file. `ItemRow` and `ItemForm` stay as they are.
- An API without the route answers 404: the draft stays open with the failure text and nothing is saved.

## Risks

- `FOR UPDATE` over several items and `ON CONFLICT DO UPDATE` over several rows are new here. Plain Postgres can't prove them on DSQL; the pull request's preview must.
- The request locks every assignee's membership, so a busy trip may use up `transact`'s attempts.
- The rule can't know who owns what or came by bus, so moving a line has to be easy.
