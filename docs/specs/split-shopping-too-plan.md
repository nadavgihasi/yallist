# Plan: split the shopping too

For `docs/specs/split-shopping-too.md`. No migration, no new route, no `TripData` change: `CACHE_SHAPE` and `CACHE_EPOCH` stay (the split's answer is never cached). If cacheBuster.test.ts fails, something went wrong.

## Decisions the spec leaves open

- **Load and "already has something"** count every claim on a `single`/`qty` item of either list, bought and in-run ones too: they did that work. Claims on `each` items never count.
- **Load of a category:** cost = (load + its items the person doesn't hold yet) ÷ (1 + half of who they bring). With one item this is today's rule.
- **"Has most"** = most different items in that category. Tie: lowest cost, then order of people. Someone not in the draft (left the trip, or left out) doesn't count.
- **No category**, or an id that isn't one of the buy list's categories (as ListTab does): each item is a unit of its own; its quantity goes whole too.
- **A run holds an item** when any claim on it has a `runId`, as `ineligible` in routes/runs.ts reads it. Not looked up in `data.runs`.

## 1. API: `POST /trips/:tripId/claims`

Request line gains one optional field; the answer is unchanged:
`{ itemId, userId, held, add, list?: 'bring' | 'buy' }` → `{ given: {itemId,userId,quantity}[], skipped: {itemId,userId}[] }`

- `apps/api/src/routes/split.ts`, `line`: `list: z.enum(LISTS).default('bring')` (`LISTS` from db/schema). It says which list the draft saw the item on. The "same item and person twice" check and the limit of 200 stay.
- `apps/api/src/dal/expenses.ts`: add `findPurchases(tx, itemIds): Promise<Set<string>>`, one `select itemId from expense_items where inArray(...)`; `[]` answers an empty set without a query. Leave `findPurchase`.
- `handOut`: after `lockItems` and next to `listClaims`, never before the locks, call `findPurchases` with the ids of the locked rows that are on the buy list. In the loop:
  - skip when `!item || item.list !== list || item.kind === 'each'` (replaces `item.list !== 'bring'`);
  - then, for a buy item, skip when it is bought or `claims.some((c) => c.itemId === itemId && c.runId)`, whoever's run it is;
  - all the rest (inactive, own `runId`, `had < held`, `had >= held + add`, `claimCap`) stays, in that order.
- Fix the comment on `splitRoutes`/`handOut` where it says equipment only.

**Compatibility.** Old app: sends no `list`, so `bring`; gear drafts apply as before, and an item moved to the buy list meanwhile is still skipped. New app on the old API: zod drops `list`, gear is given, buy lines come back `skipped`; the sheet says so and a new draft works after the deploy. Nothing is lost, so no feature flag.

**Sent twice.** `held` + `add` as today: a second send finds `had >= held + add`, writes and logs nothing. If the item was bought or put in a run between the two sends, the second answers `skipped`; still no second copy.

**Concurrency.** One `transact`; locks member → item, each in id order; no lock on the trip or on runs. Starting a run (`ineligible`), buying (money.ts) and finishing a run all lock the item first, so on Postgres we read after they commit, and on DSQL one of the two conflicts on the item row and `transact` retries. Cancelling a run or deleting an expense only frees items: a stale read there skips, never over-claims. At most 200 members + 200 items + 200 claims + 200 activity rows: far under 3,000.

**Activity.** Unchanged: one `claim_set {itemId, quantity}` per written line, assignee in `toUser`, one realtime event per request. No expense, no `shopping_*` entry.

## 2. Domain: `packages/domain/src/split.ts`

```ts
/** One line per need, in the order given. categoryOf: every shared buy item's category; absent = none. */
splitShopping(needs: readonly Need[], held: readonly Held[], people: readonly Person[], categoryOf: ReadonlyMap<string, string>): SplitLine[]
```

- Extract the `unitsByPerson` set-up of `splitMissing` into a helper both use. `splitMissing` itself doesn't change; its callers now pass `held` of both lists.
- Group `needs` by category in order of first appearance; a need with no category is its own group.
- For each group rank people by: (1) different items they hold in that category, most first (0 for no category); (2) `(units.size + group items not in units)` against `strength`, cross-multiplied; (3) order of people. The first takes the whole group: `add = missing` for each, added to their units before the next group. No people: `[]`.

Example, for the test: Dana(1) holds the cooler, Noa(1) nothing, Ron(4) tent and stove. Drinks (cola, beer ×6, water): 4/2, 3/2, 5/5 → Ron. Meat (steak): 2/2, 1/2, 6/5 → Noa. Ice, no category: 2/2, 2/2, 6/5 → Dana. Coal, no category: 3/2, 2/2, 6/5 → Noa.

## 3. App: `apps/mobile/src/features/trip/split.ts`

- `openIn(data, list)`: `sharedOf` items with `missingOf > 0`; for `buy` also no `linkedExpense` and no claim with a `runId`. `canSplit`: either list has one.
- `Draft`: `items` gain `list` (all gear in list order, then all shopping in list order); `held` is the claims on `sharedOf` both lists; new `categoryOf`, built from shared buy items whose category is in `data.categories` with `list === 'buy'`.
- `splitDraft`: `gear = splitMissing(gearNeeds, held, people)`, then `splitShopping(buyNeeds, [...held, ...gear as quantity], people, categoryOf)`; `lines` = both, in that order.
- `leaveOut`: first their gear chunks exactly as now. Then their buy chunks, grouped by category (none = alone), one `splitShopping` call per group over `[...draft.held, ...given]`. Takers: people who took out no line of any item in the group; if there are none, do each of its chunks alone with that chunk's own takers, and with none the chunk stays, as now. Lines come back one per chunk in order, so each keeps `home: chunk.home ?? userId`.
- `move`, `setOff`, `bringBack`, `shortOf`, `heldBesides`: no change. A line moves alone, so a category can be broken up.
- `Row` gains `list`; `toLines` sends `list`. The cap of 200 stays over gear, then shopping; a second draft gives the rest of a cut category to whoever got most of it.
- Delete `whoBrings` and its tests: the result uses `everyonesPart`, the source of the message, which already leaves out what was bought. `partsText` and the message don't change.

## 4. App: the sheet and the entry

- `ListTab.tsx`: `<SplitOffer …/>` without `bring &&`. The filter row is already hidden after the trip and on my own list. On either tab it opens the same draft of both lists.
- `trips/[tripId]/split.tsx`, `DraftList`: inside a person, gear rows, then their shopping rows under a caption (`type.caption`, `inkMuted`, header role, the 18px `cart` icon, `split-buy-${userId}`). No caption over the gear, and none when they buy nothing. Extract the row's JSX to one function used twice; keys, focus and testIDs stay. The picker's label by `row.list`.
- `WhoBrings`: from `everyonesPart(data)`; the bring line as now, then `he.split.toBuy(buyItems(buy))` when there is any. Export `buyItems` from `lib/share.ts`.
- `state/split.ts`: no change (types follow). It still waits for the answer, refuses offline, refetches after success and failure; the draft still waits for `useTripPending`, so for my own run's changes too.
- `he.split`: `title` → `מי מביא ומי קונה?` when the draft has shopping, else as today (new key `titleBuy`); `buyHeader: 'לקנות'`; `whoBuys: 'מי קונה?'`; `toBuy: (items) => 'לקנות: ' + items`; `lineLabelBuy: (item, n, name) => '{item}, {n}, לקנייה אצל {name}. להעברה למישהו אחר'` with `isolate`, as `lineLabel`.

## Tests (each must fail without its change; say so in the pull request)

- **Domain** `split.test.ts`: the example above; a category goes to who has something in it, and to who has most; a tie goes by cost, then order; `×6` goes whole; no category goes one by one; gear held weighs on shopping; same input, same draft; nobody gives `[]`.
- **API** `routes/split.test.ts` (Postgres on 55432; check they ran): gear and buy lines in one request, with `assignedBy`, one `toUser` row each, one event and no expense; the same request twice; a buy line skipped when bought, in anyone's run, `each`, covered, or sent without `list`; a gear line skipped when the item moved to the buy list; the assignee releases it, and before that another's run gets `claimed`; five rounds of split against `POST /runs` and against a purchase of the same item: one holder, and no 5xx.
- **App** `features/trip/split.test.ts`: `canSplit` with only shopping missing (change the `coal` case that expects false), and not when it is bought or in a run; order gear then shopping; `list` in `toLines`; `leaveOut` keeps a category together, respects a taken-out line, and `bringBack` restores it; load counts both lists; the cap across both lists.
- **Preview e2e** `two-members.spec.ts`: a trip with only shopping missing: open from `#trip-tab-buy`, apply, both lists right after a reload; then with gear too, `split-buy-*` is there. This is the only run on real DSQL.

## Commits (each passes the four checks)

1. `feat(api): hand out shopping in the split too`: section 1 and its tests, SPEC.md line 119.
2. `feat(domain): share out shopping by category`: section 2.
3. `feat(app): split the shopping with the gear`: sections 3 and 4 and tests; SPEC.md line 224, DESIGN.md line 204, and "the buy list is out" in split-whats-left.md (The draft, Out) pointing to the new spec.

## Risks

- Gear drafts change for trips with shopping claimed, since load counts both lists. Intended, and old apps keep the old rule.
- Someone given shopping blocks others' runs from it until they release it (the spec accepts this). Look at `shop/start` in the preview with much of the list handed out.
- A big category piles onto one person; it is a draft, and `לא הפעם` or moving lines fixes it.
- DSQL conflicts: a split of 200 lines against a run of many items may use up `transact`'s attempts. It fails whole, the draft stays, and sending again is safe.
