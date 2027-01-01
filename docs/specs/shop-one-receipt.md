# A shop reads as one receipt

After one ₪640 shop, every item on the shopping list shows a `₪640` button, as if each cost that. The items of one purchase fold under one row that says it once.

Done when:

- The items of one purchase fold under one row, with their count and the amount.
- Tapping the row opens the expense, and the items can be shown.
- Folded items have no price button.
- A single bought item with its own price looks as it does today.

## Who and where

Everyone on the trip, on the shopping list, before, during and after it. No change to the API, the data or the cache shape.

A purchase folds when `purchasedCount(expense) > 1`. That is true of a shopping run, also after some of its items were deleted. A run of one item does not fold.

## Design

### Where the row sits

A run crosses categories, so its row can't live inside one. All folded purchases share one card titled `נקנה`, after the category cards and before `קטגוריה חדשה`. What is still to buy stays on top.

The folded items leave their category cards. Everything else counts them as before: the filter chips, the tab count and each category's `הכול מכוסה`.

### The card

A `Card` with `gap={space[3]}`. The title is styled like a category title, with no dot and no edit button. One row per purchase, newest first (`createdAt`).

A row, from the start side:

1. `StatusRing` `done`.
2. The text, `flex: 1`, which is one button that opens the expense:
   - `8 פריטים · ₪640` in `itemTitle`, `ink`. The card's title already says they were bought. It may wrap at the `·`, never inside the amount.
   - `בקנייה שלך` or `בקנייה של אבי` in `caption`, `inkMuted`, up to two lines, so a long English name isn't cut.
   - The expense's description on a line of its own, only when someone changed it: `שופרסל דיל`. A description matching `קניות · פריט אחד` or `קניות · {n} פריטים` is the default and is not shown. One line, cut with "…".
3. A 44px button with `chevronDown`, `inkMuted`, size 18. Turned 180° while open.

The name is the expense's `paidBy`. It is the shopper unless someone edited the expense.

There is no price pill. The amount is text.

### Open

The items show under their row, inside the same card, indented by `space[5]`, with `FadeIn` (none under reduced motion). They keep their list order: by category, then position. Each is an `ItemRow` with a new `folded` prop:

- no price pill or other action (nor the holders' avatars),
- no status line,
- name, quantity, meal and note as today,
- its own category's accent on the icon (by its place among all the list's categories, as on the meal sheet),
- the ring keeps its `נקנה` label (an ended trip has no rings, so none here either; the row keeps its check),
- tapping it opens the item sheet.

Deleted items end the list with the expense sheet's line, `he.expense.deletedItems(n)`.

Rows start closed. Each opens on its own. It stays open while the trip screen is up, across tabs, and is not saved.

### In `ItemRow` everywhere

Show the price pill only when `purchasedCount(expense) === 1`, and no action at all for a run's item. The meal sheet uses `ItemRow` too, and would otherwise still show `₪640` on each ingredient. There the status line stays as today and names the run. The item sheet has no link to the expense, so a run's expense opens from its row on the shopping list.

### At 320px

The text column is about 150px. A usual title fits on one line; a large amount moves to a second. Nothing else changes, and the two buttons stay 44px.

### Screen reader

- The card title is a header.
- The text button: `פרטי הקנייה: 8 פריטים, ₪640, בקנייה של אבי` (`בקנייה שלך`), with the description when shown.
- The chevron: `להציג את 8 הפריטים בקנייה של אבי, ₪640` / `להסתיר את 8 הפריטים בקנייה של אבי, ₪640`, with `aria-expanded` and `accessibilityState={{ expanded }}`. The name and amount tell two runs apart.
- Focus stays on the chevron. The items come next in reading order.

### Copy

The title is `he.status.bought` and the deleted line `he.expense.deletedItems`; the rest is under `he.shop.receipt`. Names go through `isolate`.

| Key          | Hebrew                                     |
| ------------ | ------------------------------------------ |
| `row(n)`     | `{n} פריטים`                               |
| `mine`       | `בקנייה שלך`                               |
| `by(name)`   | `בקנייה של {name}`                         |
| `open(n, …)` | `פרטי הקנייה: {n} פריטים, {amount}, {who}` |
| `show(n, …)` | `להציג את {n} הפריטים {who}, {amount}`     |
| `hide(n, …)` | `להסתיר את {n} הפריטים {who}, {amount}`    |

## States

| State             | What shows                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `הכול`            | Every folded purchase                                                                                              |
| `חסר`             | No card: bought items are not missing                                                                              |
| `אצלי`            | A purchase with at least one item of mine. The title keeps the full count and amount. Open, it shows my items only |
| Ended trip        | The same card and rows. A category with nothing left in it is hidden                                               |
| Everything bought | The card, and no empty state                                                                                       |
| Offline           | As cached. Opening and closing works                                                                               |

## Edge cases

- **One bought item, its own expense:** as today, `נקנה · ₪45, אבי` and a `₪45` pill.
- **A run of one item:** the same as above.
- **Only one item of a run is left:** still a folded row, since the amount is the run's. It says `8 פריטים`, and open it shows the one and `ועוד 7 פריטים שנמחקו מהרשימה`.
- **Every item of a run was deleted:** no row. The expense is still on the money tab.
- **Several runs:** one row each. Two by the same person differ by amount and count.
- **The expense was deleted:** the items go back to their categories by themselves, as claimed by the shopper. A run's item can't be unbought alone.
- **A category with all its items folded:** before the trip ends, under `הכול`, its card stays with its header alone, and a round plus beside the pencil in place of `הוספת פריט`, so empty cards don't push what was bought down.
- **Uncategorized with all its items folded:** hidden.
- **Empty states:** `groups.length === 0` alone no longer means the list is empty. Check for folded rows too, including `he.recap.noItems`.
- **Reveal:** folded rows are not reveal targets. It goes by list and name, and a new item may share a name with a bought one.

## Out

A shop or store name field. Prices per item. The bring list, the money tab, the expense sheet and the item sheet. Folding claimed items that are not bought yet. Remembering which rows are open.

## Notes

The expense is never "not saved yet" here: finishing a run waits for the API, and an expense made in the app covers one item. `boughtInRun` stays for the meal sheet. The plan is [shop-one-receipt-plan.md](shop-one-receipt-plan.md).
