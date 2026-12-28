# headcount: build plan

Builds [headcount.md](headcount.md). App only (`apps/mobile/src`): no API, schema or `CACHE_SHAPE` change. `N` is my number in `rides.companions`. Each slice is one commit that passes all four checks and ends with `Autopilot-Item: headcount-say-once`, then the attribution lines.

## Decisions

| Question                      | Choice                                                                                          | Why                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The total                     | `extra` in `deriveRides`: the sum over `view.activeIds`, 0 without `companions`                 | The optimistic reducer or an old cache may still hold the number of someone who isn't active           |
| Who derives the rides         | The trip screen, once: `const rides = deriveRides(data, view, me.userId)`, passed down          | Header, rides card, manage tab and welcome card all need it. It is undefined without `rides`           |
| Where `Companions` lives      | `features/trip/CompanionsRow.tsx`, exported, beside the row                                     | `JoinedPrompt` and `PeopleTab` shouldn't import `RidesCard`                                            |
| "The stepper stays at 0"      | A `useState(false)` in each parent, not in `Companions`                                         | In the rides card it must survive closing the card, as today. In the other two it goes with the parent |
| Which count is live           | The **last** row pressed, one `useState` on the screen                                          | "A row I pressed" isn't enough: after pressing in both the welcome card and the manage tab, both speak |
| Is the welcome card on screen | The screen owns `useDismissed` and calls the pure `welcome()`; `JoinedPrompt` no longer decides | The card and the rides card then change in the same render. `params.joined` alone doesn't tell         |
| `useDismissed` still unknown  | No welcome card, and with `params.joined` no rides control yet                                  | It always settles (a failed read counts as not dismissed), usually before the trip has loaded          |
| Name and "+N" as one element  | Native: `accessible` + label. Web: `role: 'img'` + `aria-label`, only when `N ≥ 1`              | A label on a plain `div` is ignored by some readers, and a `group` also reads its children, "+2"       |
| The driver's note             | `Companions` shows `notOnSeats` only when `idPrefix` is `rides-companions`                      | One rule in one place; no extra prop                                                                   |

## Slice 1: `feat(app): count people, not only members, on the trip`

**`i18n/he.ts`**, after `participants`: `headcount(members: number, extra: number): string` is ``extra > 0 ? `${members + extra} אנשים` : participants(members)``. Its comment: "משתתפים" are those with the app, "אנשים" also who comes with them. `participants` stays as it is for the home card (`TripCard.tsx`) and the join page (`j/[token].tsx`), which count members.

**`features/trip/rides.ts`**: `deriveRides` also returns `extra: number`, `view.activeIds.reduce((sum, id) => sum + (companions?.[id] ?? 0), 0)`.

**`trips/[tripId]/index.tsx`**: `rides` is derived after `view`; the element now called `rides` becomes `ridesCard`. The caption uses `headcount(view.activeIds.length, rides?.extra ?? 0)`, with `testId('trip-caption')`. No `numberOfLines`. The avatar stack and its label don't change. `PeopleTab` gets `rides={rides}`.

**`features/trip/RidesCard.tsx`**: a prop `rides: RidesView | undefined` replaces its own `deriveRides`. Nothing looks different.

**`features/trip/PeopleTab.tsx`**: prop `rides: RidesView | undefined`. The list title is `headcount(...)`. `name(m, n = 0)`: active rows pass `rides?.companions?.[m.userId]`, pending rows nothing.

- Outer `View`: `nameRow` + `wrapping`, as now. In it an inner `View` `styles.who` (`flexDirection: 'row'`, `alignItems: 'flex-start'`, `gap: space[1]`, `flexShrink: 1`, `minWidth: 0`), then the badge.
- In `who`: the name (`styles.name`, `styles.shrink`, `writingDirection` by `startsLtr`), and if `n > 0` a `Text` ``ltr(`+${n}`)`` in `styles.name` with `flexShrink: 0`.
- With `n > 0`, `who` gets the label `namedAloud(view.nameOf(m.userId), n)` as decided above, by `Platform.OS` like `CarTile`. With `n = 0` it gets no role or label, so it reads as today.

## Slice 2: `feat(app): say who comes with you in the manage tab`

**`features/trip/CompanionsRow.tsx`**

```ts
export type CompanionsPlace = 'rides-companions' | 'joined-companions' | 'people-companions';
CompanionsRow({ idPrefix: CompanionsPlace, live: boolean, count, canAdd, note, stepper, onChange })
Companions({ idPrefix, live, rides: RidesView, view, act: (action: Action) => void, stepper: boolean, onUse: () => void })
```

- `CompanionsRow`: testIDs `${idPrefix}-add|-plus|-minus|-count`; the count's `aria-live` is `live ? 'polite' : 'off'`. Focus doesn't change: `asked` is a ref in each row, so only the row that was tapped moves it (to the plus, or in a full car to the note).
- `Companions` (from `RidesCard.tsx`): any press calls `onUse()`, then `act({ type: 'setCompanions', count })` unless the count is the one I have. In a full car the add button therefore sends nothing and opens the stepper at 0 with the note.
- `onUse` sets state during the press; the number changes later, in `onMutate` after an `await`. So the row is live before its text changes.

**`features/trip/rides.ts`**: `canSetCompanions(rides: RidesView | undefined, ended: boolean): boolean` is `!ended && rides?.companions !== undefined`. All three places use it.

**`trips/[tripId]/index.tsx`**: `const [spoken, setSpoken] = useState<CompanionsPlace>()`, before the early returns. `RidesCard` and `PeopleTab` get `live={spoken === '…'}` and `onCompanions={() => setSpoken('…')}`. `PeopleTab` also gets `ended`, which the screen already has.

**`features/trip/PeopleTab.tsx`**: in my own block, after the `person` row, when `m.userId === me && canSetCompanions(rides, ended)`: `Companions` in a `View` with `paddingStart: 44 + space[3]`, or 0 when `useWindowDimensions().width < 360`. `onUse` is `setStepper(true)` and `onCompanions()`. My row has no ⋮ menu, so nothing opens between the two.

## Slice 3: `feat(app): ask who comes with you right after joining`

**`features/trip/rides.ts`**: `welcome(joined: boolean, dismissed: boolean | undefined, missing: number, canSet: boolean): { card: boolean; ridesControl: boolean }`. `joined` is `!!params.joined`, `missing` is `view.missingIn('bring') + view.missingIn('buy')`. `card` is `joined && dismissed === false && (canSet || missing > 0)`. `ridesControl` is `!joined || dismissed === true`. In a finished trip or without `companions`, `canSetCompanions` already hides the rides control.

**`trips/[tripId]/index.tsx`**: ``const [joinedDone, dismissJoined] = useDismissed(`joined/${tripId}`)``, the same key, before the early returns. `{shown.card && <JoinedPrompt …/>}`. `RidesCard` gets `control={shown.ridesControl}`, which only hides its `Companions`.

**`features/trip/JoinedPrompt.tsx`**: props `tripId`, `view`, `rides: RidesView | undefined`, `canSet`, `live`, `onCompanions`, `onPick`, `onClose`. The screen's `onClose` is `dismissJoined()` and `router.setParams({ joined: undefined })`. Its own `useState` for the stepper and `useTripAction(tripId)`.

- Always the same tree: header, `Companions` (if `canSet`), buttons. Going from "missing" to "nothing missing" and back changes only words, so the stepper, its 0 and the focus stay. The header is live, so the new text is read; the row is outside it.
- The first button is one element: with items missing `joined.pick` / `joined-pick`, otherwise `joined.done` / `joined-done`, which only closes. "אחר כך" (`joined-later`) shows only with items missing.
- `he.joined` gains `nothingMissing: 'מגיעים איתך עוד אנשים? מוסיפים כאן, וכולם רואים כמה אנשים בטיול.'` and `done: 'סיימתי'`. The rest of the copy exists (`he.rides.companions`).

## Refusals and offline

Nothing to build. Each place has its own `useTripAction`, but they share the trip's one queue, so taps in two places go out in order. `onError` belongs to the mutation, so a 409 still rolls back and shows "אין מספיק מקום ברכב" after the card or tab is gone. The parent's flag stays on, so a refused first tap leaves the stepper at 0, not the button. Another error shows the general text.

## Tests

There are no component tests here (`vitest.config.ts`: pure logic, `*.test.ts`, no React Native). So the rules above are pure functions, and the rest is for e2e and QA. See each new unit test fail without its line.

| Slice | Unit                                                                                                                                                                     | `e2e/preview/two-members.spec.ts`                                                                                                                                                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `he.test.ts`: `headcount` (1,0), (2,0), (1,3), (2,1). `rides.test.ts`: `extra` with several members, a pending and a removed one with a leftover number, no `companions` | Rides test, after Noa adds one: Dana's `#trip-caption` contains "3 אנשים"                                                                                                             |
| 2     | `rides.test.ts`: `canSetCompanions` for no rides, no `companions`, ended, `{}`                                                                                           | Rides test, at the end: Noa opens `#trip-tab-people`, `#people-companions-count` is 1, minus makes it 0 and the stepper stays; `#trip-caption` contains "2 משתתפים"                   |
| 3     | `rides.test.ts`: `welcome` for every row of design §3, `dismissed` undefined, and `joined` left in the URL after a dismissal                                             | `join()`: `#joined-companions-add` shows and `#rides-companions-add` has count 0; after `#joined-later` the other way round. The existing `rides-companions-*` steps stay as they are |

`refusal.test.ts`, `reducer.test.ts` and `trips.test.ts` already cover the number itself. No Maestro flow touches these texts or ids.

**QA in the browser**, at 320, 390 and desktop:

1. A long Hebrew and a long English name, organizer, "+7": the count stays by the first line, the badge drops below. One node in the accessibility tree, "נועה ועוד 2"; mine is "אני ועוד 2". Alone in a trip, +3 reads "4 אנשים".
2. Keyboard: the first tap moves focus to the plus; in a full car, to the note. A driver sees no "לא על חשבון…" outside the rides card.
3. Screen reader, welcome card and manage tab both open: press in one, then the other; each change is heard once.
4. Reload with `?joined=1` after a dismissal: no card, and the rides control is there. Fresh: the rides control never flashes.
5. Someone takes the last item while the welcome card is open, then puts it back: words change, the stepper stays. Then a finished trip.
6. Answer the `PUT` with a 409: every count goes back, one toast. Offline, then online: all counts change at once and stay.

On Android with TalkBack: 1 and 3. The PR says so if that wasn't done.

## Docs and comments that become false

| Slice | Where                                                                                                                                                                                                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `docs/SPEC.md` §8, Trip row: "dates and head count" (now also who comes without the app). Participants row: add "+N"                                                                                                                                                                               |
| 2     | `specs/rides/companions.md`: §2 "One place: a block in `RidesCard`"; §7 "One active member… nowhere to set it"; §8 testIDs and the always `polite` count. `SPEC.md` Participants row: my control. `headcount.md` §7: "whose button I pressed" is the last one. `docs/plans/ui-tests.md`, rides row |
| 3     | Comments: `JoinedPrompt.tsx`, `he.ts` `joined`, `index.tsx` on `params.joined`, `j/[token].tsx` on `open` ("what we'll bring"). `SPEC.md` Trip row: add the welcome card. `docs/plans/ui-tests.md`, join row. "Built" in `headcount.md`                                                            |

`specs/rides/README.md` stays true (the welcome card is still above the hero). `docs/design` has only old mockups with "משתתפים".

## Risks

- **The web reads "נועה ועוד 2" as an image** in some screen readers. Accepted: it is the only way to one element without reading "+2" too.
- **The number may be read without "באים איתי"** on the web, as the count is a plain `div` with a label. Already so today; QA 3 notes what is heard.
- **Adding the last person who fits** turns off the plus that has the focus. Already so in the rides card; not part of this.
- **Open pull requests**: 202 changes `PeopleTab.tsx`, `he.ts` and `SPEC.md`; 239 and 241 change `he.ts` and `SPEC.md`. Whoever merges second keeps both. 242 is this branch.
