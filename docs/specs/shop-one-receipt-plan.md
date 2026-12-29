# Plan: a shop reads as one receipt

For [shop-one-receipt.md](shop-one-receipt.md). App only: no API, migration, `CACHE_SHAPE` or `CACHE_EPOCH` change.

## Corrections to the spec

- **The item sheet has no link to the expense.** Without the pill, a run's ingredient on the meal sheet can't reach it. Accept that: the status line names the run, and its row on the shopping list opens it. No link here, as pull request 239 rewrites that sheet.
- **Without its pill, `ItemRow` falls through to the holders' avatars** (also once the trip has ended). A run's item needs an explicit "no action".
- **An ended trip has no rings** in `ItemRow`, so opened items have none. The receipt row keeps its check.
- **A category whose items are all folded disappears today**: `ListTab` keeps an empty card only when the category has no items at all. The condition must also accept "has folded items". Only the buy list folds, so the bring list doesn't change.
- **Open rows close on a tab switch**: `ListTab` is mounted with `key={tab}`. To stay open while the trip screen is up, the state lives in `[tripId]/index.tsx`, beside `ridesOpen`.
- **"Not saved yet" can't happen; drop that state.** Finishing a run waits for the API, and an expense made in the app covers one item. Until then the cart's items stay in their categories as `בטיפול`.
- **Two purchases of one item can't happen**: `expense_items` is unique per item. Group by `linkedExpense` anyway, never by walking `itemIds`, so an item shows once.
- **A run's item can't be unbought alone**, only by deleting the expense. The shopper's claims stay, so the items return as theirs (`בטיפול` to others), not as missing.
- **Accents**: a category without a color takes its place among the cards on screen, which changes when one is hidden. Folded items take their place among all the list's categories, as the meal sheet does.
- **Reveal** works by list and name, not id. A new item can share a name with a folded one, so folded rows get no `RevealTarget`: the new row alone holds the key.

These hold: the chip counts, the tab count and `הכול מכוסה` come from the unfolded lists, so compute them before folding. `אצלי` goes by claims, which the shopper keeps after a run. The card is below `controlsRef`, so the floating button's place doesn't change; `FLOATING_CLEARANCE` covers the end of the page.

## Logic: `features/trip/receipts.ts`, pure

```ts
interface Receipt { expense: Expense; count: number; items: Item[]; deleted: number; description?: string }
isRunPurchase(expense): boolean // purchasedCount(expense) > 1; ItemRow uses it too
foldPurchases(items, visible: ReadonlySet<string>, categories, expenses): { receipts: Receipt[]; folded: Set<string> }
```

- `items` is the whole buy list and `folded` is every item in a run. `receipt.items` are the visible ones, by category (none last), position, id. A receipt with none is left out.
- `count` is `purchasedCount`. `deleted` is `count` less all the run's live items, not only the visible ones, or `אצלי` would call other people's items deleted.
- Newest first by `createdAt`; without one, by place in `data.expenses` (oldest first from the API).
- `description` is left out when it matches `^קניות · (פריט אחד|\d+ פריטים)$` (`runDescription` in `apps/api/src/dal/runs.ts`). Point to it in a comment.

## Tests first

- `receipts.test.ts`: a run across categories; one item isn't folded; one left of 8 still is; all deleted gives none; order with and without `createdAt`; `visible` filters items but not `count` or `deleted`; an item in two expenses shows once; a deleted category; default and edited descriptions.
- `he.shop.receipt`: names isolated, mine and others.
- `labels.test.ts` stays as it is and must pass: `boughtInRun` serves the meal sheet.
- E2E: nothing uses `item-expense`. `flows/shopping-run.yaml` asserts `.*45\.5.*` after a run of two. The text is now lower, under the categories: scroll to it, assert `נקנו 2 פריטים`, open the row and see Milk. Check there's no `item-expense`. Add ids `receipt-open-<expenseId>` and `receipt-toggle-<expenseId>`.
- By hand at 320px: a run of 2 and of 8, `אצלי`, an ended trip, everything bought, a screen reader.

## Commits

1. `feat(app): group a run's items`: `receipts.ts` and its tests.
2. `fix(app): don't price a run's item as the whole run`: `ItemRow` shows the pill only for a single purchase and nothing for a run. It fixes the meal sheet too.
3. `feat(app): one row per shop on the buy list`: `ReceiptsCard.tsx` with the card, rows, copy and router calls; `folded` on `ItemRow` (no action, no status line; the ring keeps its label); `ListTab` and the lifted state; the flow. `FadeIn` comes from `PlanRows`.
4. `docs`: the "Bought" row in `SPEC.md`, the card in `DESIGN.md`, "price as on the lists" in `specs/meals/ingredients.md`, and the spec's corrections.

## Overlap and risks

- **241** rewrites `ItemRow`'s actions and `ListTab`'s groups, header and card, and folds categories. Keep to: one early branch and one prop in `ItemRow`; one call, the group filter, the empty check and one `<ReceiptsCard>` in `ListTab`. Whichever merges second gives the card 241's title, hairlines and chevron, and checks that its `done/total` still counts folded items.
- **239** touches the item sheet, `he.ts`, `SPEC.md` and `Icon.tsx`. We only add to `he.ts`, and use the `chevronDown` that exists.
- `groups.length === 0` guards five empty states: test it with receipts on the ended, `הכול` and `אצלי` views.
- The bought items leave their categories, which people may look for. The row must be easy to find when everything else is bought.
