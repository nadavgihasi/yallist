# The card the day before

The evening before, what matters is when and where to meet, who I ride with and what I still have to pack or buy. Today that is spread over the plan card and the lists.

Second item of the milestone "We leave tomorrow", after [meet-hour](meet-hour.md).

## Done when

- On the day before the trip the plan card leads with `מחר יוצאים`: the hour, the place, Waze and my ride.
- What I said I'd bring and haven't packed, or buy and haven't bought, is listed there and can be ticked.
- With nothing left, it says so.
- Other days don't change.

## Rules

- "The day before" is the device's date, one day before `starts_on`.
- To pack: bring items I claimed and haven't packed, bought or not, and every "each" item I haven't packed (on either list).
- To buy: buy items I claimed that have no purchase and that I haven't marked.
- A tick packs my claim (`setPacked`); on an "each" item with no claim it claims 1 first. On a buy item it means "I have it": it records no money, and the buy list shows `ארוז` as for any packed claim. An item in my open shopping run is also put in the cart, so finishing the run keeps it.
- No API or cache shape change.

## States

| State                        | What the card shows                                                       |
| ---------------------------- | ------------------------------------------------------------------------- |
| Place and hour               | The meeting row of [meet-hour](meet-hour.md), with Waze or the map        |
| No hour                      | The place as today                                                        |
| Hour, no place               | The hour; an organizer gets `הוספת מקום`                                  |
| Neither                      | An organizer gets `איפה נפגשים?`; a member's card starts with the ride    |
| No cars                      | The ride row as today, with its offer to add a car                        |
| Alone                        | The same card; rows that are hidden for someone alone today stay hidden   |
| The trip has no items        | No packing section; the lists row says what to add                        |
| Nothing of mine left         | `אין לך מה לארוז או לקנות`                                                |
| The card after joining shows | No packing section until it's put away: taking things comes first         |
| The covered postcard shows   | The packing section stays (it is mine); the lists row is hidden, as today |

Organizers and members differ only in the meeting place.

## Out

Reminders and notifications, sending the card, prices or receipts from the card, other people's packing.

## Design

The plan card (`plan-card`), in this order:

1. **Band** like the today card's (`illo-sky`, `ink`): `מחר יוצאים`, a header, testID `plan-tomorrow`. The two cards never show together, so it stays the one warm fill.
2. The meeting row, or the organizer's add row.
3. My ride, as today.
4. **My things** (below).
5. The lists row, for what's still missing from everyone, with its share button. The `אצלך N` link beside it is dropped, as section 4 says it.
6. The meals row, as today.

### My things

A caption heading `לפני שיוצאים`, then one row per item, at least 44px:

- A `StatusRing` toggle at the start, the name with its quantity (one line, cut at the end), and at the end a muted `לקנות` on buy items or `לכל אחד` on "each" items. No item icon, to leave room at 320px.
- Order: claimed bring items, claimed buy items, then "each" items; list order inside each.
- testID `tomorrow-item-<itemId>`. Toggle labels: `סימון כארוז: <name>`, on a buy item `סימון שיש לי: <name>`, and when ticked `ביטול הסימון: <name>`, with `aria-pressed`.
- Pressing the rest of the row opens the item, as on the list.
- A ticked row stays, checked, until the screen is left, so a slip is undone where it happened and rows don't move under the finger. A pending item has no toggle.

**Long lists.** Four rows; if only five are left, all five. Under them `ועוד N` (`tomorrow-more`), which opens where most of the hidden ones are (my list, or the buy list filtered to mine) and brings the tabs up. It's read as `ועוד N פריטים ברשימה`. Once all four are ticked, the next four take their place.

**Done.** When nothing is unticked: `אין לך מה לארוז או לקנות` (`tomorrow-done`, caption in `ink`), under any rows just ticked. No confetti: the postcard is the group's moment.

**Height.** By row heights, the full card at 390×844 ends around 700px, so the tabs still start on the first screen. Keep it so: no second lines in the item rows.

## Plan

App only: no API, migration or cache shape change. **Where this section differs from the ones above, it wins.**

### Rules changed to fit the code

1. **Nothing bought is listed.** An "each" item on the buy list with a purchase is left out too: its row already says `נקנה`.
2. **What's in my run's cart isn't listed.** The shopping run handles it. So a ticked run item was never in the cart before, and unticking can take it out.
3. **The cart rule keeps an item only if the run is finished.** It then counts among the run's items (`קניות · N פריטים`), at the total I type. Cancelling the run gives back what I didn't have before it, as today.
4. **Unticking an "each" item the tick claimed drops the claim.** Unpacking alone would leave "I have it" on. If I had it before, or my bag marks it, only the packing goes.
5. **The next four don't replace the ticked four; they open under them.** Replacing would put a new row under the finger and leave no way to undo the fourth tick.
6. **"Until the screen is left" is until the trip screen unmounts.** A tab switch or an item's sheet doesn't clear the ticks.
7. **A marked buy item needs two small changes on the buy side**, or it can't be undone later and is bought again: its ring unpacks it on the buy list, and it starts unpicked when a run starts.

### Derive: `features/trip/tomorrow.ts` (pure, no React Native)

```ts
export interface ThingRow {
  item: Item;
  action: 'pack' | 'buy' | 'each';
  quantity: number;
  ticked: boolean;
  pending: boolean;
}
export interface Tomorrow {
  rows: ThingRow[];
  more?: { count: number; open: ListTarget };
  done: boolean;
}
export const isEve = (day: string, startsOn: string) => day === addDays(startsOn, -1);
/** Undefined when the trip has no items. `ticks`: ticked on this visit. */
export function deriveTomorrow(
  data: TripData,
  view: TripView,
  ticks: ReadonlySet<string>,
): Tomorrow | undefined;
export function tickActions(
  data: TripData,
  view: TripView,
  item: Item,
  on: boolean,
  claimedByTick: boolean,
): Action[];
```

- **Open:** no purchase (`linkedExpense`), my claim not packed, and either `kind === 'each'` or my claim exists and isn't `inCart`. My claim includes `fromBag` ones.
- **Listed:** open, or in `ticks` with my claim packed. `ticked` is always read from the claim, so a refusal or another device shows truly.
- **Order:** shared bring, shared buy, every "each"; `view.items` order inside each. A tick never moves a row.
- **Page:** cut the listed rows into fours. Show the blocks up to the first with an open row, and as far as the last ticked one; if one row is left after it, show it too. `more.count` is the open rows not shown. `more.open` is `{ tab: 'bring', part: 'mine', filter: 'all' }`, or `{ tab: 'buy', filter: 'mine' }` when more of them are on the buy list.
- `done`: no open rows, hidden ones included. `quantity` is my claim's, not the item's.

### Ticks: existing actions, in this order

| Row                       | Tick                                    | Untick                                    |
| ------------------------- | --------------------------------------- | ----------------------------------------- |
| My claim, bring or buy    | `setPacked` true                        | `setPacked` false                         |
| The same, in my open run  | `setPacked` true, then `setInCart` true | `setInCart` false, then `setPacked` false |
| "Each", no claim          | `setClaim` 1, then `setPacked` true     | `setClaim` 0 if the tick claimed it       |
| "Each", mine or in my bag | `setPacked` true                        | `setPacked` false                         |

- Checked in the routes: `/packed` takes any claim of mine on either list; `/cart` needs my claim in my active run; `/claim` caps an "each" item at 1. "In my open run" is `claim.runId === view.myRun?.id`.
- Send them all at once with `act`: they show together, queue offline and reach the API in order. Don't wait for the claim's answer. Call `dropUndo()` first, as `ListTab` does. Don't use `useClaim`: it would show a toast.
- **What changes elsewhere:** coverage, the glance counts and the covered postcard don't, as "each" items aren't in them and the rest is already claimed. The bring list's packed count does. Packing and the cart log no activity; claiming or dropping an "each" item logs `claim_set`, as today.

### Components

- `features/trip/useTomorrow.ts`: `useState<ReadonlyMap<string, boolean>>` (item id to "the tick claimed it") and `toggle(row)`. Called in `[tripId]/index.tsx` above its loading return, as `PlanCard` unmounts on tab switches. An unticked id leaves the map.
- `plan.ts`: `derivePlan` takes `ticks` and `welcoming`, apart from `hideLists` (which is also true for the postcard). On the eve it returns `eve: true` and `things` (none while `welcoming`), and no `lists.mine`. `things` counts as something to show.
- `PlanCard.tsx`: on the eve, the band (move `band` and `title` from `TodayCard` to `rowStyles`), then place, ride, things, lists, meals. Other days keep their order: pull the rows into constants, don't copy them. Update its entry in `docs/design/DESIGN.md` and the trip screen's row in `docs/SPEC.md`.
- `TomorrowThings.tsx`: the toggle (44px, `StatusRing`, `pressedState`) and the name are side by side, never nested. The ring is `done` when ticked, `open` on an "each" item with no claim of mine, else `held`. A pending row has a plain ring and opens nothing. Quantity: mine on a qty item (`×2`, or with its unit), else `displayQty`.
- `ItemRow.tsx`: the pack ring also shows on a buy item when my claim is packed and it isn't bought. `shop/start.tsx`: `unpicked` starts with the items whose claim of mine is packed. Leave `runEligible` alone: `forgottenMatch` needs it to avoid a second item of the same name.

### Slices

1. The band and the eve's order. `אצלך N` stays for now.
2. The buy side: the unpack ring and the run's start. It ships before 3, which needs it.
3. My things with their ticks, without `אצלך N`, and the browser test.

### Risks

- An "each" tick is two requests. If only the first lands, the item is claimed and not packed: still listed, so a second tick fixes it.
- Someone else's change can shift the blocks. Accepted: only rows after the changed one move.

### Tests

- `tomorrow.test.ts`: which items are open (purchase, cart, bag, "each" on both lists, pending); order kept after ticks; pages of 4, 5, 6 and 9, before and after four ticks; `more`'s target; `done`; every row of the ticks table, with the actions run through `applyAction` and back to the start.
- `plan.test.ts`: `eve` only one day before; `things` hidden while welcoming but not under the postcard; `lists.mine` only on other days.
- `e2e/preview/tomorrow.spec.ts`: `newTrip` gets an optional start date, typed in the first date field (don't fake the clock: tap guards read it). Starting tomorrow, with a claimed bring item, a claimed buy item and an "each" item: tick all three, see `tomorrow-done` and the requests in order, untick the "each" one (`claim` 0), switch tabs and see the ticked rows still there, reload and see only the open one. Then start a run: the marked item isn't picked.
