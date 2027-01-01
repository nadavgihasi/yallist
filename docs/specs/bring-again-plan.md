# Plan: bring again

Builds [bring-again](bring-again.md); the design wins on looks. `app/` is `apps/mobile/src`. §2 lists where this plan changes how the design gets there.

## 1. Is it app only? Yes

- **The link is there.** `GET /trips/:id` gives `startedFrom` to every member, joiners included. An API or a trip without it: no card.
- **The old claims are there, and I may read them.** `GET /trips/:old` returns every claim to an active member, also after the trip ends. Nothing clears claims at the end of a trip.
- **`GET /trips` isn't enough.** Its `mine` is names only: no quantity, kind or list. It also loads every trip I have in full.
- **I left or was removed:** the API dropped my claims, and answers 404. **Deleted:** 404. **Joined as a new guest:** another user, so 404. All mean no card.
- **Cost:** one full trip load, usually already on the starter's device. For someone new, one cheap 404.
- **Cached** as `['trip', oldId]`, saved on the device up to a week, like any trip I open. Same query and type, so **`CACHE_SHAPE` and `CACHE_EPOCH` stay**.

## 2. Decisions

1. **Ask the old trip directly, not `GET /trips` first.** The API's own member check is the gate, and the home list is the heavier request.
   `useOldTrip(id, enabled)` in `app/state/trips.ts` uses `useTripQuery`'s key and `queryFn`, with `staleTime` a day (a finished trip hardly changes) and `retryOnMount: false`, or a 404 would be asked again on every tab switch. Enabled only with `startedFrom`, before the trip ends, and once `useDismissed` says `false`. It returns nothing on a 404 even if a saved copy is there; on a network error the saved copy serves.
2. **Matching** is a pure function, `bringAgain(old, items, claims, me)` → `{ offered: { item, quantity, left }[], taken: Item[] }`:
   - Group this trip's live `bring` items by `itemKey` (what `sameItem` compares), without `isPending` ones. Memoize on both lists: the catalog lookup is too slow for every pair on every render.
   - Number **all** the old `bring` items of one name, not only mine: the 2nd old tent meets the 2nd new one, or the last if there are fewer. Pairing only mine would offer the first tent to both people who brought one. One new item is offered once.
   - Then keep mine: a claim of mine, an old kind other than `each`, and a new kind other than `each`. A different `unit` isn't offered: 2 bags aren't 2 kilos.
   - Offered: I hold nothing and `claimCap > 0`, for `min(old quantity, claimCap)`. Taken: I hold nothing and the cap is 0.
3. **One `setClaim` per item**, in list order, as "all on me" from the bag does. Each stands alone: a refusal doesn't stop the rest. No bulk endpoint: it would need its own partial answer, for a handful of items once a trip.
4. **Two people at once:** the API locks the item. The second gets 409 and the usual toast. For a quantity it refuses the whole claim even if fewer are left; it isn't sent again by itself, and the row shows what is missing.
5. **While my changes are pending, trust what I tapped.** A refusal restores the snapshot from before it, so later claims vanish from the screen until the last refetch (known, [fix list](../fix-list.md)). So: `useIsMutating({ mutationKey: tripKey(id) }) > 0` → the done card counts everything taken; after that, what I hold; with none held, the offer returns.
6. **Dismiss when the answers are in, not at the tap.** Queued changes are lost if the app closes, and dismissing first would hide the offer with nothing taken. An effect in the card dismisses once taken, nothing is pending and I hold at least one. X dismisses at once.
7. **The sheet and the card share what was taken** in a small module store (`againTaken.ts`, `useSyncExternalStore`): trip id, item ids and names. Two `useDismissed` of one key don't see each other, so the sheet only sets the store. The card clears it when it unmounts (left the screen, tab or view).
8. **Undo** sends 0 for every item taken that isn't packed, including ones still in the queue, clears the store and calls `restore`. An item I don't hold is a harmless no-op.

## 3. Noise, older builds, offline

- **Activity:** one `claim_set` per item, true to what happened. The notifications spec already merges one person's claims into one line. Undo adds as many.
- **Realtime:** one event per item, so other open screens refetch the trip up to that many times; mine skips its own. As the bag does today. If long lists make it hurt, add a bulk claim for both, in its own change.
- **Older Android builds and an old API:** they send and see ordinary claims.
- **Offline:** with both trips saved, the card shows, taking works at once and is sent on reconnect while the app stays open. Closed before that, the claims are lost, as everywhere, and the offer is back.

## 4. Files

| File                                                    | Change                                                                                                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `app/features/trip/bringAgain.ts` (+ test)              | The matching, and which card shows (`againState`: offer, done with a count, or none)                                               |
| `app/features/trip/againTaken.ts`                       | The store, `useTakeAgain(tripId)` and undo                                                                                         |
| `app/features/trip/AgainOffer.tsx`                      | The card: offer and done                                                                                                           |
| `app/features/trip/ListTab.tsx`                         | The card under the view switch, only in `bring`, `shared`, not `ended`. The trip screen itself doesn't change                      |
| `app/app/(app)/trips/[tripId]/again.tsx`, `_layout.tsx` | The sheet, modelled on `bag.tsx`, registered beside it. Opened by URL with nothing offered: only the `כבר לקחו` part, or it closes |
| `app/state/trips.ts`                                    | `useOldTrip`                                                                                                                       |
| `app/lib/useDismissed.ts`                               | A third element, `restore`; today's callers don't change                                                                           |
| `app/components/Callout.tsx`                            | Optional `onClose` with its label, a second line, and a spoken label for the button                                                |
| `app/i18n/he.ts`                                        | `bringAgain` (`again` is taken by "going again")                                                                                   |
| `docs/SPEC.md`, `docs/design/DESIGN.md`                 | The sheet's route, the ציוד tab, `Callout`                                                                                         |

## 5. Slices

One commit each, all four checks green, ending with `Autopilot-Item: bring-again`:

1. `feat(app): offer what I brought last time`: matching, query, card, take all, undo, X, docs. Without `בחירה`.
2. `feat(app): choose what to bring again`: the sheet and `בחירה`, its SPEC row.

Start after the lead's edits to `he.ts` are committed.

## 6. Tests

- **`bringAgain`:** offered with its quantity; taken by another; partly taken (`left`); renamed; deleted; already mine; `each` on either side; a buy item; another unit; `אוהל` and `אוהלים`; a pending item.
- **Two of one name:** Ron's then mine offers me the second; two old and one new offers it once.
- **`againState`:** pending counts all taken; a refusal then counts what I hold; none held returns the offer; dismissed; ended.
- **`useOldTrip`'s choice of data** as a pure helper: a saved copy with a 404 gives nothing, with a network error gives the copy.
- **API:** nothing new. `trips.test.ts` already covers 404 for a stranger, a pending member and one who left.
- **Browser**, going on from "going again" in `e2e/preview/two-members.spec.ts`: before the old trip ends Dana takes the Tent and Noa a second item. In the new trip Dana accepts, waits for the claim's answer, reloads and still has the Tent, with no offer. Noa joins from the link, is offered only hers, takes it, undoes it, and the offer returns.
- By hand: the offer at 320px with English names; two sessions tapping the same item; offline, then reconnect.
