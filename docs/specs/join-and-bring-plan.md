# Plan: choose what to bring before joining

For `docs/specs/join-and-bring.md`. No migration, no new route. `POST /invites/:token/join` and `POST /trips/:tripId/claims` don't change. The preview gains one field, so `CACHE_SHAPE` changes; `CACHE_EPOCH` stays.

## 1. API: `GET /invites/:token` (`apps/api/src/routes/invites.ts`)

New field, always sent: `picks: { id: string; name: string; list: 'bring' | 'buy'; left: number }[]`.

- Take the same `missing.slice(0, 6)` as `missingItems`, then drop what can't be picked. Never fill up from the seventh on.
- `left = quantityNeeded - claimedQuantity(id, claims)`, always at least 1 because the item is missing.
- Dropped: a `buy` item with any claim that has a `runId`, whoever's (as `inRun` in `routes/split.ts`). `each`, covered and bought items are already out of `tripGlance().missing`.
- `[]` when `data.trip.requireApproval`.
- `missingItems` and `missingCount` don't change: old apps read them, and an item in a run still counts as missing there. So `picks` can be shorter than `missingItems`, even empty with something missing.
- **Privacy.** The endpoint is public. New to a stranger: the id, list and number left of up to six things whose names they already see. No holder, run, note, amount text, category or meal. An id opens nothing: every route that takes one requires a member. Build the object field by field, never by spreading the item.

## 2. App: picks as pure functions (`apps/mobile/src/lib/joinPicks.ts`, new)

- `type Pick = { itemId: string; quantity: number }`; the page's state is `Pick[]` in `Join` itself, since its body unmounts while the preview loads. Not saved anywhere.
- `keepPicks(chosen, offered = [])`: drops picks not offered now, lowers `quantity` to `left`, keeps the order. Computed on every render from `invite.data?.picks`; never written back to state, so a refetch or an empty moment loses nothing. The chips, the button's count and the request all use its result.
- `pickLines(picks, offered, userId)`: `{ itemId, list, userId, held: 0, add: quantity }`.
- `pickResult(lines, given)`: `'none'` if nothing was given; `'all'` if each line was given at least `add`; else `'some'`.
- Offered is `[]` when the trip has ended (`countdown(...).phase === 'after'`), or when `picks` is absent (an older API: read it as optional, with a comment). Then the page is exactly today's, with the names in `missingItems`. With picks, "and N more" is `missingCount - offered.length`.

## 3. App: joining, then taking (`j/[token].tsx`, `state/split.ts`)

`takePicks(tripId, lines)` in `state/split.ts`, a plain function (the hook there needs a trip id): one POST to `claims`. On a network error or 5xx, send the same lines once more; 10 seconds for both together, with an `AbortController`. It answers `'all' | 'some' | 'none'`, or `'failed'` for any error or the timeout; it never throws. `held: 0` makes the second send safe: what the first gave comes back in `given`, with no second claim or activity row. After signing in with Google the person may have been in the trip all along, so the trip is read first and `held` is what they hold.

`join()`, in order:

1. Return if a ref (`sending`) is set; set it before the first `await`, clear it wherever `busy` is cleared. `busy` alone lets a fast double tap sign in two guests.
2. Keep `attempt = { trip: invite.data, lines }` from before signing in. `signIn` clears the query cache, so the preview turns pending: while busy, render `attempt.trip` instead of `Loader`, with chips disabled.
3. Sign in if needed. The user id for the lines is `result.user.id` of the sign-in, else `me.userId`; `me` in the closure is stale after signing in.
4. `joinTrip(token)`. Its errors are handled as today, and the picks stay ticked. The guest is signed in by then, so trying again doesn't make a second one.
5. `pending` (approval was turned on meanwhile): claim nothing, clear the picks, show the waiting page. The welcome card asks as usual once approved.
6. `active` with lines: `await takePicks`, then `open(tripId, true, result)`. With no lines: as today, no request.

**The race to close.** After signing in, the preview is fetched again as a member and answers `membership: active` while the claims are on their way. Today's `memberOf` effect would then say "already in" and leave without the result. So that effect, and the `Loader` on `memberOf`, wait while `busy`. If join was pressed on this page but its answer got lost, `memberOf` later runs step 6 with the attempt's lines (once, under `sending`) instead of the toast. Someone who was already a member and pressed nothing goes straight in, as today.

**Partly skipped** (someone was faster, a run started, the item was deleted or moved lists): the server gives what is left and skips the rest; that is `some` or `none`, not an error. `left` may be out of date either way; the server's cap decides.

## 4. App: the welcome card (`trips/[tripId]/index.tsx`, `rides.ts`, `JoinedPrompt.tsx`)

- `open` adds a route param beside `joined: '1'`: `picked: 'all' | 'some' | 'none' | 'failed'`. It survives a reload, and `onClose` clears both. An unknown value counts as absent.
- What I took is named from the trip, not the param: `view.glance.mine` with my claims' quantities. So `failed` with something of mine there (the answer was lost, not the request) reads as `all`; `all` or `some` with nothing of mine (released since) reads as today's card.
- `welcome()` gets a fifth argument `picked: boolean`: the card then shows once `dismissed` is known, also when it was put away before (someone who left and came back), when nothing is missing and when companions can't be set. `ridesControl` is false while it does. Pass the same to `welcoming` for `useCovered`, so the postcard waits for the card.
- Texts, buttons and testIDs per the spec's Design. `joined-more` does what `joined-pick` does. No toast for the result.
- On the join page, a `buy` pick sits under `לקנות`; the design's chips go in `features/join/JoinPicks.tsx`, with `offered`, `picks`, `disabled` and `onChange`.

## 5. Versions during a deploy

- Old app, new API: ignores `picks`. New app, old API: no `picks`, today's page. A saved preview from an older build is dropped by the new `CACHE_SHAPE`.
- Preview from a new API, claims to an old one: a buy line is skipped, or the route is missing and it is `failed`. They're in the trip and told so.

## 6. Tests (each must fail without its change; say so in the pull request)

- **API**, `routes/trips.test.ts` (Postgres on 55432; check they ran): add `picks` to the exact key list; each pick has exactly `id, left, list, name`; `left` of a quantity partly taken; an item partly held by a run is in `missingItems` but not in `picks`, and the seventh doesn't take its place; `each`, covered and bought are out; `[]` with approval on.
- **API**, `routes/split.test.ts`: a guest joins and sends `held: 0` lines from the preview's own `picks`, on both lists; the same again gives the same `given` and no new activity; one item taken meanwhile is skipped and the rest given; before joining it is 404.
- **App**, `lib/joinPicks.test.ts`: a pick that is gone drops and comes back with the preview; the amount comes down to `left`; undefined `offered`; `all`, `some` (skipped, and given less) and `none`. `state/split.test.ts`: one retry with the same lines on a network error or 503, none on a 404, `failed` after the second and on the timeout.
- **App**, `rides.test.ts`: `welcome` with `picked`, also dismissed before and with nothing missing. `cacheBuster.test.ts` prints the new `CACHE_SHAPE`.
- **Browser**, `two-members.spec.ts`: Dana makes a trip without approval, with Tent, Stove and, to buy, Coal; Noa opens the link and ticks all three; Dana takes the Stove; Noa types a name and double-taps `join-submit`. Expect one guest sign-in and one `/claims` request, `#joined-mine` naming Tent and Coal but not Stove, no "already in" toast, and the same after a reload. Hold the `/claims` answer until the signed-in preview has arrived: this guards the race in section 3. Then a second visitor with `/claims` failing: in the trip, told so, `#joined-pick` there. Don't use the `join` helper, which turns approval on.

## 7. Commits and docs (each passes the four checks)

1. `feat(api): say what a guest can pick in the invite preview`: section 1, `CACHE_SHAPE`, SPEC.md lines 162 and 173.
2. `feat(app): choose what to bring before joining`: the rest, SPEC.md line 238, and `features/privacy/policy.ts` ("some missing items" gains "and how many are missing", with its Hebrew twin if there is one).
