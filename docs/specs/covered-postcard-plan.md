# Plan: covered postcard

Builds [covered-postcard](covered-postcard.md); the design wins on looks, §2 on behaviour. `app/` is `apps/mobile/src`. App only: no dependency, API, column or cache change. Start once the open edits to `AgainOffer.tsx` and `two-members.spec.ts` are committed.

## 1. Deciding: `app/features/trip/covered.ts`, pure

- `coveredState({ shared, missing, members, ended, playing })` → `'postcard' | 'settled' | 'none'`. `none` when ended, alone, nothing shared or something missing; `postcard` while `playing`; else `settled`.
- `coveredNext({ state, shared, seen, welcoming, ready, focused, inView, sawMissing })` → `'play' | 'toast' | undefined`. Only from `settled` with 3+ shared, `seen === false` (undefined is "not read yet"), not `welcoming`, `ready` and `focused`. Then `play` if `inView`, else `toast` if `sawMissing`.
- `cardInView({ top, scrollY, viewport, insetTop })` in `pin.ts`: all of `POSTCARD_HEIGHT` (114) fits between the safe area and the bottom of the window.

## 2. Decisions, and what is simpler than the design

1. **Sending holds back the celebration only.** The settled row follows the screen at once, as `הכול מכוסה` does today. If it waited, the faces would blink at every packed item. A refused claim rolls the row back; the postcard never started.
2. **`ready`** = no change of mine pending, and the trip was fetched since the screen opened, without an error and with no fetch under way. The saved copy can hold a claim that never left the phone, as the cache is saved and waiting changes are not, so offline nothing is celebrated from it. Pending is `useTripPending(tripId)`, new in `app/state/trips.ts`: `useIsMutating` or `queryClient.isMutating` on `tripKey`, moved from `AgainOffer`, as the hook hears of a tap a tick late. `useTripAction` stays pending until its refetch is in, so the answer is the server's. The timer asks `isMutating` again before it starts.
3. **"In view" means the whole postcard fits where it will be**, not "scrolled to 0": on a trip day at 320×640 it would open under the fold and be spent unseen. There, whoever takes the last item gets the toast instead.
4. **No toast over a sheet.** `focused` (already in the screen) is false under any sheet or page. Nothing happens until it closes; then the postcard or the toast. So `לראות` never has to close a sheet with unsaved text.
5. **"Seen live"** = this screen showed something missing earlier in the visit. Used up by the first toast or postcard.
6. **Desktop always counts as in view**, on every tab: the panel is there. No toast on desktop.
7. **Seen is stored when it starts; the card lives on `playing`**, state in the screen, so `seen` turning true can't remove it. `playing` holds the trip's id and is cleared when something is missing; leaving the screen drops it. Tabs, sheets and pages above keep it.
8. **Delay:** `motion.slow` after a live change; none when the trip opens already covered, or the page would jump after it is drawn.

## 3. Files

| File                                     | Change                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/features/trip/covered.ts` (+ test)  | §1, and `coveredThanks(data, view)`: active members with a claim on a shared item                                                                                                                                                                                                                                                                                                                                       |
| `app/features/trip/useCovered.ts`        | `useDismissed('covered/<tripId>/<me>')`, `playing`, `sawMissing`, the timer and the toast. Returns `{ state, animate, onPlayed }`                                                                                                                                                                                                                                                                                       |
| `app/features/trip/CoveredPostcard.tsx`  | The card. Its own `Faces`: at most 5 circles, so 4 and `+N` from 6 people                                                                                                                                                                                                                                                                                                                                               |
| `app/app/(app)/trips/[tripId]/index.tsx` | `view` is derived above the loading return (undefined without data), so the hook runs on every render. `welcoming` for the hook is `joined && joinedDone !== true`. A wrapper with `slotRef` around the postcard and `planCard` (gap `space[2]`), or around the hero, the postcard in its place. `measure()` also reads the slot, and with `onScroll` sets the boolean `cardFits`, as `addFits`; a tab change clears it |
| `app/features/trip/plan.ts`              | `welcome` becomes `hideLists`: the welcome card, or the postcard. The postcard shows even if the plan is then empty                                                                                                                                                                                                                                                                                                     |
| `PlanCard.tsx`, `ReadinessHero.tsx`      | The settled row: `AvatarStack` (`xs`, max 5) under `הכול מכוסה`, only for `settled`. In the hero under the line, pulled up by `space[2]`                                                                                                                                                                                                                                                                                |
| `ShareMissing.tsx`, `app/lib/share.ts`   | `coveredMessage(trip, count, names, link)`; `missingMessage` loses its empty case. `ShareMissing` picks by `glance.missing`, with the label `שליחה לקבוצה בוואטסאפ` once covered. The postcard sends the same text                                                                                                                                                                                                      |
| `app/i18n/he.ts`                         | `covered`; `share.allCovered` becomes the four lines, with `trip.coveredCount`                                                                                                                                                                                                                                                                                                                                          |
| `docs/SPEC.md`, `docs/design/DESIGN.md`  | The trip screen, `PlanCard`, the hero, and `illo-sun` as a second band color                                                                                                                                                                                                                                                                                                                                            |

**The toast's button** (`showToast`'s `action`) only sets `wantCard` in the screen; an effect acts once `focused`, so tapping it after opening a sheet waits, and after leaving the trip does nothing. The effect sets `bringLeft` to the top, opens ציוד if another tab is open (an open one keeps its view and filter), and on the next frames scrolls to `slotRef` with `revealOffset` for a row of 114, usually 0. Being in view then starts the postcard, by the same rule as scrolling there by hand.

## 4. Animation, web and Android

- React Native `Animated`, as `FadeIn`: one value for the card, one per face, one for the stamp, in one `Animated.parallel` with delays (0; 150 + 60i; 650), `Easing.bezier(...motion.easing.out)`, `useNativeDriver: Platform.OS !== 'web'`. Only opacity and transform, so nothing under it moves while it plays.
- On mount the card asks `AccessibilityInfo.isReduceMotionEnabled()` and only then starts, or sets every value to 1. `useReducedMotion` can't tell "no" from "not known yet". Until the answer the card holds its place, invisible.
- `onPlayed` is called when the animation ends or is stopped, so a tab switch in the middle comes back to the finished card. With `animate` false the values start at 1.
- The card is a polite live region, as `AgainOffer`; the group role and name are for the web only, as in `PlanCard`. The faces are one element through `aloud()`; the stamp is hidden.

## 5. Tests

- **`covered.test.ts`:** each `none`; 1–2 items settle and never play; `playing` stays when seen or when a change is pending, and ends when something is missing; not while `seen` is unknown, pending, fetching, welcoming or under a sheet; toast only after `sawMissing`; "each" items don't count; a bought item does; thanks leave out who has left and who only has "each" items.
- **`pin.test.ts`:** `cardInView` at the top, scrolled past, and under the fold at 640. **`plan.test.ts`:** `hideLists`. **`share.test.ts`:** replace "celebrates once nothing is missing"; add five names and more, fewer than two, an English name last, one-day dates.
- **Existing browser tests: none break on this.** They have one item, one person, or a missing item, except "going again", where three items end up covered on the old trip. The card then opens on Noa's phone after her last tap there, and nothing later reads that screen. `share-link.spec.ts` and `trip-hero.yaml` share while something is missing.
- **New in `two-members.spec.ts`**, three items, Dana takes two:
  - Noa's claim answered 409 (`page.route`): no `#covered-postcard`, and `#trip-hero-missing` is back. Then for real: the postcard, no `#plan-lists`; to כסף and back, still there; reload, `#covered-row-faces` and no postcard.
  - Dana opens ציוד afterwards with `reducedMotion: 'reduce'` and gets hers; `#covered-share` opens WhatsApp with both names and the invite link (caught at `window.open`).
  - With realtime: Dana on קניות sees the toast, taps `לראות`, and the postcard is in the viewport. Noa releases an item: it goes, and `#trip-hero-missing` is there.
- **By hand:** 320×640 before the trip and on a trip day, desktop, Android with animations off, offline then reconnect, claiming from the item sheet, the end of a shopping run.

## 6. Risks

- **The page moves about 70px under whoever is at the top of the list.** As designed: only while the card is in view, and `motion.slow` after the answer, not at the tap. If QA finds mis-taps, always use the toast for them.
- **The toast can replace "ההוצאה נשמרה".** There is one toast at a time, and this one comes after the answer and the refetch.
- **`measureLayout` answers a tick late on the web.** `cardFits` starts false and is cleared on a tab change, so a late answer delays the card and never spends it unseen.
- **A failed read or write of storage** shows the postcard again next visit, as every `useDismissed` does.

## 7. Commits

1. `feat(app): show who is in once everything is covered`: `coveredState` (without `playing`), `coveredThanks`, the settled row, the message, their tests and docs.
2. `feat(app): celebrate once when the last thing is taken`: `coveredNext`, `useTripPending`, the hook, the postcard, the toast, the browser tests and docs.

Each passes the four checks. The first is complete without the second.
