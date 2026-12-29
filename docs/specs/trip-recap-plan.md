# Plan: the recap card of a finished trip

Design: [trip-recap.md](trip-recap.md). App only: no API, migration, `CACHE_SHAPE` or `CACHE_EPOCH` change; everything is derived. Paths are under `apps/mobile/src` unless they start with `docs/` or `e2e/`. "trip/" is `features/trip/`, "screen" is `app/(app)/trips/[tripId]/index.tsx`. Nothing here was measured on a device: check sizes in screenshots.

## 1. Where the design and the code disagree, and what to do

Fix the design doc in the same commit.

1. **Rides after the trip.** Removing `RidesCard` also removes `דלק` (`rides-fuel-*`), the only way to add a car's fuel, which [rides/fuel.md](rides/fuel.md) keeps after the trip on purpose. So it stays, closed, right **under** the recap card, only for someone in a car with a rider: `rides.myCar && rides.myCar.riders.length > 0`. Everyone else: no rides card.
2. **Bag cards.** `BagCards` has a card that exists only after the trip (`bag-end`: add what I brought to my bag). Keep it, in `הרשימה שלי`. With `ended` it already hides its offers; also hide its `bag-marked` line.
3. **An open shopping run.** If I still have one, its banner is the only way to finish or cancel it. Show `ShopBanner` after the trip only while `view.myRun` exists.
4. **`radius.icon` doesn't exist.** Use `56 * radius.iconRatio`, as `TripTile` does.
5. **The headcount on a home row is members only.** `GET /trips` leaves `companions` out, so the row may say `5 משתתפים` where the recap says `8 אנשים`. Impossible without an API change; accept it.
6. **My transfers net to zero but are open.** Can't come from today's matcher (nobody both pays and receives). If it does, the recap uses the "I'm square, others aren't" row.
7. **Opening a tab** uses `router.setParams` in place, as the hero does, not a new page. Same URL as the design's.
8. **`לרשימה המלאה`** opens ציוד, or קניות when nothing from ציוד was taken.
9. **Desktop:** drop the side panel's money card when ended (same total, and a share the design doesn't want) and the top bar's invite. The panel isn't `sticky` when ended: the recap can be taller than the window.
10. **Category ✎ and the row's packing ring** aren't in the design's list, but they are planning: gone too. A row still opens its item sheet, unchanged.
11. **The phone money tab** (`compact`) and the pinned bar keep `הסתיים`; the recap card isn't on that tab, as no card is.

## 2. Files

| File                               | Change                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `trip/recap.ts`, `recap.test.ts`   | New: `deriveRecap`, pure (§3)                                                                                       |
| `trip/RecapCard.tsx`               | New: draws a `Recap`; no logic beyond layout (§4)                                                                   |
| `trip/settle.ts`, `settle.test.ts` | New `myBalance(transfers, me)`: what I'm owed less what I owe. Moved from `TripCard`                                |
| `trip/PlanRows.tsx`                | `FadeIn` gets an optional `rise` (px, default 0)                                                                    |
| `trip/TripLinks.tsx`               | Export `open` as `openLink`; `MeetupRow` loses `ended` (never drawn after the trip now)                             |
| `trip/ReadinessHero.tsx`           | Remove the `after` branch and the `now` prop; fix the header comment                                                |
| `trip/MealsCard.tsx`               | Delete: the after-trip screen was its last use, and `knip` fails on it                                              |
| `trip/meals.ts`, `meals.test.ts`   | `mealsStatus` is then only the plan card's: drop its "ended" and "today" branches, their tests and `he.meals.today` |

Also `trip/ListTab.tsx`, `ItemRow.tsx`, `labels.ts` with its test (§5), `trip/BagCards.tsx` (§1.2), `features/home/TripCard.tsx` (§6), the screen (§4) and `i18n/he.ts` (§7).

## 3. The model

```ts
export type RecapSettle =
  | { kind: 'owe' | 'owed'; agorot: number }
  | { kind: 'square'; open: number } // mine is closed, `open` transfers of others aren't
  | { kind: 'settled' };
export interface Recap {
  people?: { ids: string[]; count: string }; // me first; no ids when alone with companions
  took: { userId: string; names: string[] }[]; // everyone who has any; the card shows 4
  list: ListTarget; // from plan.ts
  total?: number; // agorot, only above 0
  settle?: RecapSettle;
  noExpenses: boolean; // one link instead of total and settle row
  album?: 'open' | 'add';
  menu: boolean;
}
```

- `deriveRecap(data, view, rides: RidesView | undefined, day): Recap | undefined`. Not `countdown(startsOn, endsOn, day).phase === 'after'` → undefined. This is the same test as the screen's `ended`.
- `people`: absent when alone without companions. `count` is `headcount(activeIds.length, rides?.extra ?? 0)`.
- `took`: none when alone. Items come from `view.items`, `kind !== 'each'`, those of `bring` first (it's sorted by position over both lists); a buy item only with `linkedExpense(item.id, data.expenses)`. Claims from `claimsFor`, claimer in `view.activeIds`. People in `view.active` order, not me first. A person's name is `view.nameOf` (`אני` for me).
- `total`: `view.totalSpent`. `settle`: `myBalance` below 0 → `owe`, above 0 → `owed`; else open transfers → `square`; else `settled`, but only with two or more active and any expense or payment.
- `noExpenses`: no expenses, payments or transfers. `album`: `albumUrl` → `open`; else organizer → `add`. `menu`: there are meals (`data.meals` may be undefined).

## 4. The card and the screen

**RecapCard** props: `data, view, recap, onOpenList(target), onOpenMoney(part)`. `Card` with padding 0 and `overflow: 'hidden'`, `testId('trip-recap')` on a wrapping `View`. Band: copy `TodayCard`'s `band` style, with a header `Text`.

- Faces: `Avatar` `avatarSize.lg`, 8 or 6 (under 360), then a `+N` circle like `AvatarStack`'s. The wrapper is `accessible` with `peopleNames(...)` and the count; the faces themselves aren't read.
- Faces animate once: a module-level `Set<string>` of trip ids. Read it in a `useState` initializer, add to it in an effect, and wrap in `<FadeIn rise={space[2]}>` only the first time.
- Took row: `Avatar` `sm`; the name on one line, `startsLtr(name) && rowStyles.ltr`; under it, as `PlanCard`'s `ListsRow` does, `fitNames(names, narrow ? 22 : 30)`, one name through `rtl()`, more through `missingNames(shown, shown.length)`, and `andMore(rest)` as its own `Text` that never shrinks.
- Link: at least `space.touch` high, `trip-recap-list`. With more than 4 people, `ועוד N אנשים · לרשימה המלאה`.
- Total: `FitAmount` with `type.stat`. Settle row: one `Pressable`, `trip-recap-settle`, `flexWrap: 'wrap'`; the text may take two lines, `להתחשבנות` and `chevronEnd` 16 sit together in a `View` that wraps under it. Its label is the text, then `להתחשבנות`.
- Album: `PillButton soft lg`, `trip-recap-album`, `openLink(albumUrl)`; unset: `PillButton soft sm`, `trip-recap-add-album`, pushes `/trips/[tripId]/album`. Menu: `trip-recap-menu`, pushes `/trips/[tripId]/meals`.

**Screen**: `const recap = deriveRecap(data, view, rides, now)`; keep `ended`.

- `openMoney(part)`: `setTab('money', part)`, then `focusList()`. Cover, when ended: no `Countdown`, `AlbumPill` or invite; desktop keeps its cover button. Title: no `AvatarStack`; the caption is the dates only; no `MeetupRow`.
- `welcome(!ended && !!params.joined, …)`: no welcome card after the trip.
- `hero`: `!before && !ended && …`. `mealsCard` goes. `rideDetails`: when ended, only by the rule in §1.1.
- Phone and tablet: `planCard || todayCard || recapCard` in the same place, not when `compact`. Desktop: the same, first in `side`.
- `add` is `null` when ended on ציוד and קניות; it stays on כסף. `<ListTab ended={ended} …>`. A `missing` filter left on from before midnight falls back to `all` by itself, since `filters` is empty.

## 5. Lists: one flag, `ended`

`ListTab` turns it into what it already has; don't add more props.

- `filters = ended || mineView ? [] : …`; `adds = !ended && …`; `progress` and `packed` only when `!ended`.
- `groups`: an empty category doesn't show when ended. No `groupSummary`, no ✎. `ShopBanner` as in §1.3; `BagCards` knows the phase itself.
- No groups: a `Card` with `he.recap.noItems` as text, before the other empty states (`EmptyState` requires a second text).
- `ItemRow ended`, `bag={undefined}`: the ring is a plain `StatusRing`; the action is the price pill when bought, else the holders' `AvatarStack`, else nothing.
- `endedLine(line, status)`: `missing` → no line; `partial` → who has some; `each` → `3 מתוך 5` without `עוד לא`; the rest as they are.

## 6. Home: past trips

`GET /trips` already returns what's needed: `trip.cover`, `startsOn`, active `members`, and `transfers`, which are only mine. No API change.

- `Cover` 56 × 56 replaces `TripTile` (which stays for templates). Caption as today: `monthName` adds the year by itself.
- Third line: `myBalance` not 0 → `he.home.owedToMe` / `iOwe`, colored as on `TripCard`, `past-trip-balance`; 0 with open transfers → `openTransfers(n)`; none → the check.
- Keep the one-object style on the `Link asChild` Pressable: an array crashes home on web (YALLIST-APP-1).

## 7. Copy

New `he.recap`: `title: 'היה טיול!'`, `took: 'מי לקח מה'`, `fullList: 'לרשימה המלאה'`, `morePeople(n)` (`ועוד אדם אחד` / `ועוד 3 אנשים`), `spent: 'ההוצאות בטיול'`, `toSettle: 'להתחשבנות'`, `allSettled: 'כולם מסודרים'`, `noExpenses: 'לא נרשמו הוצאות'`, `noItems: 'לא היו פריטים ברשימה'`.
Existing: `he.home.iOwe` / `owedToMe`, `he.money.allSquare` with `openTransfers(n)`, `he.links.album` / `albumEmpty` / `addAlbum`, `he.meals.open` (`לתפריט`), `headcount`, `andMore`.

## 8. Edge cases and older APIs

- No `rides`: headcount counts members only, no rides card. No `rides.companions`: the same count. No `meals` (old API or saved cache): no menu link.
- Former members: not in faces, count or `took`; their transfers count and `displayNameOf` isn't needed, as the card names no one in money. Offline: draws from the saved trip. An expense added offline is in the total before the transfers know it; it settles on the next answer.
- Dates moved forward: planning returns. At midnight `useDayAndHour` switches the today card to the recap.

## 9. Tests

- `recap.test.ts`, reusing the shape of `see()` in `plan.test.ts`: `is there only from the day after`; `puts me first among the faces, not in who took what`; `counts companions, and members only on an old API`; `takes bring items and only bought buy items`; `leaves out "each" items and former members`; `every row of the settle table`; `counts a former member's transfer in mine`; `alone: no faces, no list, settle row only with a transfer`; `alone with companions: only the count`; `no expenses: one link`; `payments only: settle row, no total`; `album for organizer and member`; `menu only with meals`; `opens the buy list when nothing was brought`.
- `settle.test.ts`: `myBalance`, one way, the other, zero. `labels.test.ts`: `endedLine` per status. `meals.test.ts`: drop the cases of the removed branches. `rides.test.ts`, `today.test.ts`, `plan.test.ts`: unchanged.
- `e2e/preview/past-trip.spec.ts`: `#trip-countdown` is gone. Expect `#trip-recap` to contain `היה טיול!`, `#trip-countdown`, `#trip-invite` and, on ציוד, `#trip-add` to have count 0, and `#trip-recap-settle` count 0 (alone). The rest holds, home row included.
- No Maestro flow ends a trip, so none change.
- By hand, with screenshots: 320×640, 390×844, 1280; 1, 5 and 12 people; English names; each settle state; long amounts; reduced motion; a trip with an open run.

## 10. Commits, in one pull request

Each passes all four checks alone. Last line of each message: `Autopilot-Item: trip-recap`.

1. `feat(app): show a finished trip's lists without the planning controls`: §5, `add` hidden on the lists, `labels`, `BagCards`.
2. `feat(app): close a finished trip with a recap card`: `recap.ts`, `RecapCard`, `myBalance`, the screen, the deletions, `past-trip.spec.ts`. Docs: `docs/specs/trip-recap.md` (§1), `docs/design/DESIGN.md` (`illo-sky` now in two bands, `RecapCard`, `ReadinessHero`, `MealsCard` out), `docs/SPEC.md` (Trip row; "After the trip" is partly built), `rides/README.md` §1, `rides/fuel.md`, `trip-top/README.md` §2, `meals/design.md`, `docs/plans/roadmap.md` Phase 8.
3. `feat(app): show what's left to settle on past trips`: §6, with `DESIGN.md`'s `TripTile` line and the SPEC's home row.

## 11. Risks

- **Before commit 1, the day-one bug** in `RidesCard` (`brief` without cars hides `יש לי רכב` under the today card) must be fixed: both touch the rides condition on the screen.
- **Losing a feature by hiding it** is the main risk here: §1.1 to §1.3 are the three found. Check a trip with a car, a bag and an open run by hand.
- **`Cover` draws an SVG per past row:** look at home's scrolling on an old Android phone.
