# Plan: one PlanCard before the trip

Design: `docs/specs/before-trip.md`. App only: no API, migration or `CACHE_SHAPE` change (everything is derived). Paths are under `apps/mobile/src` unless they start with `docs/` or `e2e/`; "trip/" is `features/trip/`, "screen" is `app/(app)/trips/[tripId]/index.tsx`. Heights and text widths here are computed from the tokens, not measured: check them in screenshots.

## 1. Where the design is wrong, and what to do (fix the design doc in the same commit)

1. **Row height 48 → 44.** `MeetupRow bare` and the today card's rows are 44, and two lines (22 + 20) fit. One shared row.
2. **The ride row's end is `chevronDown` 20, turning when open**, as on the today card: it opens in place. `chevronEnd` 16 only for rows that navigate.
3. **`בחירה` depends on `rides.fits`, not on free seats**: with companions, 1 free seat may not be enough. No fit: the chevron.
4. **No cars, row tapped:** `RidesCard` would repeat the row's title and `rides-offer`, and its header doesn't close it. With `brief` and no cars it shows only the "who comes with me" control, and the row keeps its `יש לי רכב` pill. If that control can't show (welcome card up, or an API without `companions`) nothing would open, so the whole row goes to the car sheet and has no expanded state.
5. **No cars wins over "own way"** (possible after a car is deleted), as in `ridesStatus`.
6. **`todayRide` can't be used as is.** It adds the waiting count for a driver and a passenger and has no free seats. Split it (§3); the table decides.
7. **Only personal items:** the shared view would be empty, so open `mine` (`part: 'mine'`), or the buy list if there are no bring items.
8. **Names at 24 characters don't fit** beside `אצלך 3` and the share button (about 176px at 390, 134 at 320, 158 in the 340 panel). `fitNames(names, 18)` on phone/tablet with no `להביא:` label; otherwise 12. Below 360 don't draw the label (still read out).
9. **`shop-start` is never the last control.** The buy list always has filter chips, below the banner. "Mine" has no chips: there it is the sub-tabs.
10. **The clearance rule alone can hide the add button for good** on a short viewport (landscape phone, about 360 high): a short list stops scrolling when the tabs pin, chips still too low. Always show it once pinned (§5).
11. **The card can be empty** (just joined, member, no place, old API): `derivePlan` returns undefined and nothing renders.
12. **`ReadinessHero`, `MealsCard` and the place row aren't deleted.** During the trip the hero stays; after it all three do.
13. **`meals/today.md` "Done when"** says the tabs sit no lower than the day before. No longer true: the hero returns on day one. Reword it.

## 2. Files

| File                                  | Change                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trip/plan.ts`, `trip/plan.test.ts`   | New: `derivePlan`, pure                                                                                                                                                                                                                                                                   |
| `trip/PlanCard.tsx`                   | New: draws a `Plan`; no logic beyond layout                                                                                                                                                                                                                                               |
| `trip/PlanRows.tsx`                   | New: `RideRow`, `NameLine`, `FadeIn`, `PillLook` and the row styles, moved out of `TodayCard`                                                                                                                                                                                             |
| `trip/ShareMissing.tsx`               | New: the hero's round share button (`trip-hero-share`), moved out; hero and PlanCard use it                                                                                                                                                                                               |
| `trip/TodayCard.tsx`, `trip/today.ts` | Import the shared parts; split `todayRide`. Nothing looks different                                                                                                                                                                                                                       |
| `trip/ReadinessHero.tsx`              | Use `ShareMissing` and `missingByList` (from `plan.ts`); fix its header comment                                                                                                                                                                                                           |
| `trip/RidesCard.tsx`                  | `brief` without cars: no header, only `Companions` (§1.4). Fix the `brief` comment                                                                                                                                                                                                        |
| `trip/ListTab.tsx`                    | New prop `controlsRef` (§5)                                                                                                                                                                                                                                                               |
| `trip/pin.ts`, `pin.test.ts`          | New clearance rule (§5)                                                                                                                                                                                                                                                                   |
| screen                                | §4, §5, skeleton                                                                                                                                                                                                                                                                          |
| `i18n/he.ts`                          | `he.plan`: `label: 'לקראת הטיול'`, `place: 'איפה נפגשים?'`. `addItems: 'מוסיפים מה להביא ומה לקנות'`. All else exists (`he.home.noItems`, `he.trip.onlyPersonal`, `allCovered`)                                                                                                           |
| Docs                                  | `docs/specs/before-trip.md` (§1), `docs/design/DESIGN.md` (line 180 the line at a glance, 201–203 cards), `docs/SPEC.md` (Trip row, 211), `trip-top/README.md` §2, `meals/design.md` "Entry", `meals/today.md`, `rides/README.md` §1, `glance-design.md` (hero no longer before the trip) |

## 3. The pure part

`today.ts`: extract and export `rideLine(rides, view, withDeparture): { state, line, driver?, detail? }` (the current branches, without the RLM and the waiting count). `todayRide` = `rideLine` + `missing`, same output, so `today.test.ts` passes **unchanged**. That is the proof the refactor is safe.

```ts
export interface ListTarget {
  tab: 'bring' | 'buy';
  part?: BringPart;
  filter: ListFilter;
}
export interface PlanLists {
  state: 'empty' | 'personal' | 'missing' | 'covered';
  missing: number; // both lists, as the hero counts (shared items only)
  list: 'bring' | 'buy'; // the one that misses more; tie: bring
  names: string[]; // all missing names of `list`, in list order; the card fits them
  labelled: boolean; // both lists miss something
  open: ListTarget;
  mine?: { count: number; open: ListTarget }; // absent at 0; target as `onMine` in the screen today
  share: boolean; // glance.shared.length > 0
}
export interface PlanRide extends TodayRide {
  // `second` already starts with RLM
  noCars: boolean;
  choose: boolean;
  expands: boolean;
}
export interface PlanMeals {
  status: string;
  mine: number;
  empty: boolean;
}
export interface Plan {
  place?: 'set' | 'add';
  lists?: PlanLists;
  ride?: PlanRide;
  meals?: PlanMeals;
}

export function derivePlan(
  data: TripData,
  view: TripView,
  rides: RidesView | undefined,
  day: string,
  opts: { welcome: boolean; control: boolean },
): Plan | undefined;
```

- `day >= startsOn` → undefined. No row at all → undefined.
- `place`: `meetupTarget(...)` → `'set'`; else organizer (`view.memberById.get(view.me)?.role`) → `'add'`; else absent.
- `lists`: absent while `opts.welcome`. `missing` → `{ tab: list, part: list === 'bring' ? 'shared' : undefined, filter: 'missing' }`; `empty`/`covered` → bring, shared, all. `more` = `names.length - shown.length`, so only that list's.
- `ride`: absent if `!rides || !ridesShown(rides, view, false)`. `rideLine(rides, view, true)`, then `second`: none → `missing(waiting) · free(free)`; own → `missing(waiting)`; when `waiting === 0` say `allSorted`; seated/driving → `detail` alone. No cars: `line = he.rides.title`, `second = he.rides.empty`, no driver. `choose = state === 'none' && fits && !noCars`. `expands = !noCars || (opts.control && rides.companions !== undefined)`.
- `meals`: `mealsStatus(data.meals, trip, day, alone)`; undefined → absent. `mine` = meals I cook, 0 when alone. Cast `data.meals` to `Meal[] | undefined`.

## 4. The card and the screen

**PlanCard** props: `data, view, plan, ridesOpen, onRide, onMeetup, onOpenList(target)`. `Card gap={space[2]}`, padding 0, `paddingVertical: space[2]`, `testId('plan-card')` on a wrapping `View`; on web only `role="group"` + `aria-label` (as `CarTile`; natively a label swallows the buttons).

- Place set: `<MeetupRow bare trip organizer={false} ended={false} onOpen={onMeetup} />`. Add: own row, `PillButton` soft sm `he.links.add`, `accessibilityLabel={he.links.addMeetup}`, `trip-bar-add-meetup`, pushes `/trips/[tripId]/meetup`.
- Lists: three siblings: the row (`trip-hero-missing` when missing, else `plan-lists`), `trip-hero-mine` (min 44 × 44), `ShareMissing`. First line `missingCount(n)`. Second line in a `View` row: label · names (`numberOfLines={1}`, shrinks) · `andMore(more)` (never shrinks). Copy `NamesRow`: one name → `rtl(name)`, else `missingNames(shown, shown.length)`.
- Ride: `RideRow` with props `testID` (`today-ride` / `plan-ride`), `choose`, `open?` (undefined: no expanded state, `chevronEnd`), `label`. With no cars the `rides-offer` `PillButton` is its sibling and the row draws no end icon. Label: `he.today.rideLabel(...)`; no cars: `{title} {empty}`.
- Meals: `meals-card` on the row, `meals-status` on the status text **alone** (e2e compares it exactly); `· אצלך 1` is a `Text` of its own beside it, in a wrapping row. Empty: `PillLook` `he.meals.plan`; else `chevronEnd`.

**Screen**, after `today`:

- `const welcoming = shown.card || (!!params.joined && joinedDone === undefined)`: otherwise the lists row flashes before the welcome card is known.
- `const plan = derivePlan(data, view, rides, now, { welcome: welcoming, control: shown.ridesControl })`; `const before = now < trip.startsOn`.
- Replace `hero`'s two callbacks by one `openList(t: ListTarget)` (`setTab`, `setFilter`, `focusList`); the hero keeps its props and calls it.
- Place row under the dates: `!before && !today?.meetup`. `hero` and `mealsCard`: `!before && …`.
- `const ridesUnder = today?.ride !== undefined || before`. Rides card when before: `ridesOpen && plan?.ride?.expands`. `ridesUnder` replaces `ridesInToday` in `brief`, in `FadeIn`, and in the order (right under the card, above the hero). `onRide`: expands ? toggle : push the car sheet.
- Phone/tablet order: titles, `JoinedPrompt`, today or plan card, rides card, hero, tabs. **Desktop:** plan card first in the 340 `side` panel, its rides card under it, then the money card; the panel stays `sticky` only while `ridesOpen` is false. Invite is in the top bar. `compact` money tab: no card, as now.
- `TripSkeleton`: the middle card becomes four 44 rows. The phase isn't known yet, so it's the same for every trip.

## 5. The floating button

- `ListTab` puts `controlsRef` on a `<View collapsable={false}>` around the filter chips, or around `SubTabs` when `filters` is empty. Tab money: no ref, so the tabs.
- `pin.ts`: `addClearsTabs` → `addClears({ controlsBottom, scrollY, viewport, insetBottom, pinAt })`: `controlsBottom > 0 && (controlsBottom - scrollY <= viewport - insetBottom - 88 || scrollY >= pinAt)`. Export `TABS`; `pinAt = pinOffset(tabsY, …)`.
- Screen: one `measure()`: `tabsRef.measureLayout(content)` sets `tabsY`; then `controlsRef` sets `controlsBottom = y + height`, or `tabsY + TABS` if it is null (never keep the last tab's value); then `placeAdd()`. Call it from `onContentSizeChange`, the tabs' `onLayout`, and an effect after **every** render, placed before the early returns: a shop banner or another sub-tab moves the chips without changing the page's size while `minHeight` holds it. `setAddFits` gets a boolean, so it can't loop. `onScroll` only calls `placeAdd`. Desktop ignores all this.
- Computed at 390, one-line title, four rows: tabs at about 470, chips end about 700; limit 756 at 844 high. In a 664-high mobile browser the button waits for about 125px of scrolling (today about 210). That is the design's choice, not a bug.

## 6. Old API, old cache

`data.rides`, `rides.companions` and `data.meals` may be undefined, from an old API or a saved cache: no ride row, no control, no meals row. A cached cook or driver who left shows as `he.unknownPerson`. The card reads `useDayAndHour`, so at midnight it gives way to the today card by itself; `ridesOpen` carries over.

## 7. Tests

- `plan.test.ts` (reuse `see()` from `today.test.ts`): `is there only before the first day`; `is not there with nothing to show`; `asks only an organizer for a place`; `lists: nothing, only personal, all covered, missing`; `names the list that misses more, bring on a tie`; `labels the names only when both lists miss`; `opens the list it names, filtered`; `opens mine where I have more`; `hides the lists while the welcome card shows`; `ride: every row of the table`; `offers a choice only where my party fits`; `no cars wins over own way`; `says all sorted when nobody waits`; `opens nothing without cars when the control can't show`; `no ride row alone or from an old API`; `counts the meals I cook, not when alone`; `no meals row from an old API`; `starts the ride's second line right to left`.
- `pin.test.ts`: replace the `addClearsTabs` tests: `waits until the last control is above the button`; `shows once pinned on a short screen`; `not before layout`.
- `today.test.ts`: unchanged. The repo has no component tests; don't add a renderer for this.
- e2e `flows/trip-hero.yaml`: keep `trip-hero-share`; tap `trip-invite`, not `trip-hero-invite`; fix its header comment. `trip-links.yaml`, `trip-cover.yaml`: ids stay.
- e2e `preview/share-link.spec.ts:21` and `two-members.spec.ts:60`: `#trip-invite`. In `two-members.spec.ts`:
  - `join()` (100): tap `#plan-ride`, expect `#rides-companions-add`, tap `#plan-ride` again. 392: tap `#plan-ride` first.
  - 351: `#plan-ride` contains `מקום פנוי אחד`; 354, 359: `#rides-toggle` → `#plan-ride`; 367: `#plan-ride` contains `Noa`; 372: `#plan-ride` contains `באים עם רכב? מציעים מקומות`. 375–376 hold (her card is still open). `#meals-card`, `#meals-status`, `#trip-hero-missing` hold.
- By hand, with screenshots: 320×640, 390×844, 1280; long Hebrew and English place, driver and item; alone; just joined; each ride state; card open; 740×360.

## 8. Order: three commits, each green, in one pull request

1. Refactor only: `PlanRows`, `ShareMissing`, `rideLine`. No visible change. 2. `plan.ts`, `PlanCard`, screen, e2e, docs. 3. The floating button. Not the button first: with today's taller page it would hide for longer on every phone.

## 9. Risks, and what the Engineer settles

- **On day one the tabs drop** from about 470 to where they are today, as the hero returns. Accept; note it for a later slice, don't fix it here.
- **Tabs' height:** measure ≤ 500 at 390×844 and ≤ 560 at 320×640 with insets 0. If over, the place goes to one line in this card first.
- **Lists row at 320** is the tightest: if a name shows under about 6 letters, move `אצלך` under the counts; never cut a count.
- **Effect lint:** if `react-hooks/set-state-in-effect` complains about `measure`, disable it on that line with a reason, as the file already does.
- **Focus:** closing the rides card from its own header drops keyboard focus; the today card already does. Leave it.
- **e2e on DSQL previews can't run locally:** say so in the pull request.
