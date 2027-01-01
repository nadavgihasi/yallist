# Keep a change made without signal: plan

Backlog item `keep-changes-without-signal`. All in `apps/mobile/src`; no API change, no new dependency, `CACHE_SHAPE` stays.

**Done when:** a change to a trip made without signal stays on screen and is sent, in order and once, when the connection is back, also on Android. A real refusal still rolls back with its message. Money drafts work as in [refused-money.md](refused-money.md).

## What the code does today

- On the web the browser's `offline` event pauses changes. React Native has no such event: the fetch fails, `useTripAction` rolls back and shows an error. The same happens on the web when Wi-Fi is up with no internet.
- React Native sets no HTTP timeout, so a request on a dead connection can hang for minutes.
- New items, categories, expenses and payments aren't on screen until the API answers.

Checked in `@tanstack/query-core` 5.104.5:

- `setOnline` is a plain switch. The web's `online`/`offline` listeners set the same one and the last call wins, so a wrong `online` only costs one more failed try.
- A retry first sleeps `retryDelay`, then pauses if offline. On `online` the client waits for the **paused** changes and then refetches. A change still sleeping isn't waited for: tried with a 1 s delay, the refetch wiped it off the screen. With `retryDelay: 0` it stayed, and the one queued behind it went out second.
- A paused refetch never blocks a change's `onSettled`.

`GET /health` is a simple request with open CORS, here and at API Gateway, on previews too. It doesn't touch the database.

## Decisions

1. **Connection.** New `state/connection.ts`:
   - `connectionLost()`: `onlineManager.setOnline(false)`, then the first check after `backoff(0)` (0.5–1 s, from `lib/realtime.ts`), never at once: the change must be paused by then. Later checks back off to 30 s. Does nothing if checks are already running.
   - `checkConnection()`: checks now. For "try again" buttons, and when `AppState` turns `active` while checks run. One check at a time. An answer of any status means online.
   - Checks stop once `onlineManager` is online for any reason.
2. **Requests** (`lib/api.ts`). The client's `fetch` aborts after 35 s (API Gateway gives up at 30), and still obeys a caller's own signal (`takePicks`). Don't clear the timer when the headers arrive: the body can hang too. `reachable()`: GET `/health`, `cache: 'no-store'`, 10 s, true or false. An error for which `statusOf` is undefined had no answer.
3. **Sending** (`useTripAction` in `state/trips.ts`). `mutationFn` catches an error with no status: it remembers the action as lost, calls `connectionLost()` and `answers.get(action)?.onWaiting?.()` (first time only), and throws `ConnectionLost`. `retry: (n, e) => e instanceof ConnectionLost && n < 20`, `retryDelay: 0`. The limit is for a request that keeps failing while `/health` answers, about 15 s; then it fails as today.
   - `startRun` throws the plain error: the sheet waits for its answer, and a repeat would report my own items as taken.
   - `onMutate` remembers `sessionToken()` with the action. If it differs at a later try, don't send and don't retry, and `onError` returns without touching the cache or a toast. Otherwise one person's change could go out as the next one to sign in.
4. **A repeat that finds it done.** After a lost answer only, these count as saved (`onSaved(undefined)`): 404 on `deleteItem`, `deleteCategory`, `deleteExpense`, `deletePayment`; 409 on `approveMember`, `declineMember`, `removeMember`, `cancelRun`, and on `setPacked` with `packed: false` (unpacking a bag item drops the claim). On a first try they are refusals, as today.
   - Read in the API and safe to repeat as they are: `addIngredients` (a name the list has is skipped), `addMeal`, `editMeal`, `deleteMeal`, `setRide`, `dropRide`, `setCompanions`, `addToRun`, `finishRun`, `setClaim`, `editTrip`, and everything with a client id. A repeated `setClaim` or category order can leave a second line in the history; accepted.
   - The split isn't retried (`networkMode: 'always'`) and is safe through `held`.
5. **Rollback.** New `state/waiting.ts`, pure: `rollBack(data, later, me)` takes the refused change's `before` and the pending changes of exactly this trip key that have a context, in order. For each it sets `context.before` to the data so far, then applies it. Returns the data to show. Without the rewrite, a second refusal would bring the first refused change back.
6. **Answers.** `Answer.onWaiting?: () => void`.
   - `saved()` in `features/trip/addItem.ts` resolves on it, or the add sheet hangs.
   - `sendDraft` shows `he.drafts.waiting` on it (not for a run, and only if the draft is still there). The draft stays `refused: false`, so no card shows while it waits. Giving up or a refusal brings the card, as today.
   - `openDraft` returns if the draft isn't refused: its row may be on screen only because it is waiting, and `settleArrived` would take that for saved.
7. **New rows at once** (`state/reducer.ts`). `addItem`, `addExpense` and `recordPayment` get a required `at` (ISO), as `addIngredients` has; TypeScript lists the callers. It is never sent. `applyAction` then adds, under the client id and only if that id isn't there:
   - item: last on its list, with its rule, meal and amount, `createdBy`, `createdAt`; a new category before it, unless that list has the name; my claim up to `claimCap`; with `runId`, the whole item in my run.
   - category: last on its list.
   - expense: `itemIds` from `itemId` (so the item shows as bought), `itemCount`, `createdBy`, `createdAt`, `hasReceipt: false`. Payment: as the API answers it.
   - Balances and transfers wait for the server, and the pay buttons stay disabled while a change waits, so nobody pays twice.
8. **The saved copy holds only what the API has.** The queue isn't saved on the device, so after a restart without signal an unsent expense would look saved. `withoutWaiting(client, mutations)` in `state/waiting.ts` replaces each trip's data with the `before` of its first pending change; `store.tsx` passes it in the persister's `serialize`. It copies and never mutates.
9. **Screens that would now wait for ever** on Android:
   - `networkMode: 'always'`, so they fail with their message as today: create, duplicate and delete trip (`state/trips.ts`), photo change and remove, delete account (`state/profile.ts`), `FeedbackForm.tsx`.
   - Home (`app/(app)/index.tsx`) and the trip (`trips/[tripId]/index.tsx`): with no data and `fetchStatus === 'paused'`, the offline state instead of the skeleton. Its button calls `checkConnection()` and `refetch()`.
10. `uploadReceipt` refetches the trip only after the changes that wait, and always: a change's own refetch may have left before the photo was attached.
11. One message per loss, `he.drafts.waiting`, whatever the change was: without it a change that waits looks saved.
12. An expense or payment can't be edited or deleted while it, or an edit of it, is on its way (`isOnItsWay`), also from its item's sheet. QA found that, refused, it came back beside its correction, and fixing both recorded the money twice.

### Cut from the old plan

- Retrying `useExitTrip`. Nothing is shown before its answer, so there is nothing to lose. It still waits in line behind the changes.
- `networkMode: 'always'` for profile fields and the bag: shown at once and safe to send later, so waiting is right.
- `addToRun` and leaving in the "already done" list. The API answers a repeated `addToRun` with success.
- The `ConnectionError` class in `lib/api.ts`: no status already says it.
- A waiting chip and a banner (SPEC section 6): a later item. So is keeping the queue after the app closes ([fix-list](../fix-list.md)).

## Tests

Each must fail without its change; check, and say so.

| File                             | Cases                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lib/api.test.ts` (new)          | A request is aborted at 35 s, also when only the body hangs; a caller's abort still works; `reachable` is true on a 500 and false on a reject                                                                                                                                                                                                                                                                |
| `state/connection.test.ts` (new) | Offline at once; no check before 500 ms; backs off; `active` checks now; an answer or a browser `online` ends it; two calls run one poll                                                                                                                                                                                                                                                                     |
| `state/trips.test.ts`            | Two changes, the first fetch fails: both stay in the cache, then go out in order, each stored once. The trip isn't refetched before the last. A 400 after the wait rolls back with its message and keeps the later change; two refusals leave neither. Each 404/409 of decision 4, after a lost answer and on a first try. `startRun` is sent once. Another session: not sent. Limit reached: `onError` once |
| `state/waiting.test.ts` (new)    | `rollBack`; `withoutWaiting` with none, one and two pending, another trip untouched, its input unchanged                                                                                                                                                                                                                                                                                                     |
| `state/reducer.test.ts`          | Each new row; the same action twice adds one; a new category whose name exists; a claim and a run                                                                                                                                                                                                                                                                                                            |
| `features/trip/addItem.test.ts`  | `saved` resolves on `onWaiting`                                                                                                                                                                                                                                                                                                                                                                              |

`trips.test.ts` mounts its client and mocks `./connection` with a `connectionLost` that sets offline; its `@/lib/api` mock needs `sessionToken`. Set `onlineManager` back to online after each test.

Preview, `e2e/preview/no-signal.spec.ts` (new; runs in CI only). Abort `${API_URL}/**` with `page.route`, which like Android gives no `offline` event:

- Add an item, take it and add an expense: all three stay, with `אין חיבור. יישלח כשיחזור`. Allow requests again and reload: each is there once, and no draft card.
- The expense's POST arrives and its answer is lost once: one row, `נשמר`, no card.

Existing flows that change: `money-draft.spec.ts` loses answers for as long as it likes, so its card comes after about 15 s; its clicks on `#toast-action` wait for it. In `two-members.spec.ts`, "a claim that never left the phone" must expect the reopened copy to show the item **missing**, not covered.

## Commits

1. `fix(app)`: decisions 1–6, 9 and 10, with their tests. This alone fixes changes, edits and deletes. Nothing of it can ship without 9, or Android gets endless skeletons.
2. `feat(app)`: decisions 7 and 8, the preview test and the change to `two-members.spec.ts`. 7 never ships without 8.

Fix in the same commit what becomes false: the comments on `applyAction`, `useTripAction`, `arrived` in `draftState.ts` (a later rollback no longer brings a refused edit back; the rule stays, as the API may hold it), `reveal.ts`, and "The list shows it only once the API answers" in `ExpenseForm.tsx`; SPEC section 6; the toast table in `refused-money.md` (connection lost after the tap); "Overlapping optimistic writes" in the fix list moves to Done.

## Risks

- **The app is closed while changes wait: they are lost**, as on the web today. More people will meet it now, because the change looks kept. Decision 8 makes the reopened app honest, not complete. Saving the queue is the next item.
- Android isn't tested by any of this. Before release, on a phone: airplane mode, change three things, back on; then the same with Wi-Fi that has no internet.
- A change waits behind a hung one for up to 35 s after the signal is back.
- In a person's balance sheet, a waiting expense is listed before the balance above it counts it.
- Sheets that load their own data (money history, copy from a trip, an invite link) show their loader until the signal is back.
