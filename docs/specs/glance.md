# At a glance: what's missing and what's mine, in one line

The trip screen says how ready the trip is three times (a ring, "אצלך:" or "X מתוך Y מכוסים", and the "חסרים N" button), and the home card three more. They count personal items as missing, so a camping trip where every shared thing is taken still says "חסרים 4" until the last person ticks a sleeping bag. This replaces them with one line, counted the same way everywhere.

## 1. What is counted

- **Shared items** are all but "לכל אחד" (`kind: 'each'`), on both lists. Private bag items never reach the trip.
- **Missing:** shared items that aren't done (`isDone` in `packages/domain/src/coverage.ts`): not fully taken and not bought. As today, an item someone said they'd buy isn't missing.
- **Mine:** shared items I took some of, bought or packed ones too.
- Personal items count in neither: each person sees their own in "שלי". So "אצלך 3" can be less than the number on that part of the list, which also holds personal and private items.

One function, `tripGlance`, in `coverage.ts` works out both, and the API and the app call it.

## 2. The line

"חסרים 20 · אצלך 3", and "חסר 1" for one. On the trip, each half opens its list: what's missing, and "שלי".

| State                | Line                                                      |
| -------------------- | --------------------------------------------------------- |
| No items             | "עוד אין פריטים"                                          |
| Only personal items  | "כל אחד מביא לעצמו"                                       |
| Nothing missing      | "הכול מכוסה · אצלך 3"                                     |
| Nothing mine         | "חסרים 20"                                                |
| Neither              | "הכול מכוסה"                                              |
| Alone in the trip    | The line, and an invite button whose text fits at 320px   |
| Trip ended           | No line. Open transfers, or that all is settled, as today |
| Waiting for approval | No counts, as today                                       |

Everything packed doesn't change it: packing has its own progress in "שלי".

## 3. Where it shows

- **The trip:** in place of the ring, the "אצלך:" names or "X מתוך Y", and the "חסרים N: …" button. Sharing the missing list stays.
- **The home card:** in place of the ring and the two pills. The next trip still names what's missing.
- **A past trip's row:** the ring of what was arranged goes. The row shows open transfers, or that all is settled.
- **The same count, without the line:** the join page, the WhatsApp message with what's missing, and the welcome card after joining.
- **Unchanged:** the counts on the tabs and the list's filters and categories. They count what is in that list.

## 4. Older builds

`GET /trips` keeps its fields as they are, so an older app agrees with itself, and gains `glance`. The invite preview's `missingCount` and `missingItems` change in place: every build shows them as they come. An older build's own trip screen still counts personal items. The new app works out the glance from the old fields when an API doesn't send it. The cached shape changes (`CACHE_SHAPE`).

## 5. Money rows at 320px

- In a transfer between two others, both names show at least their start. The amount goes under them when there is no room.
- In everyone's balances, the balance has room when it goes under the caption, and "·" never ends a line.

## 6. Slices

1. **One count:** `tripGlance`, the API's two routes, and the counts in the hero, the home card, the join page, the message and the welcome card. The look stays.
2. **One line:** the trip, the home card and the past row, with the design in section 7. At 320px the floating button doesn't cover the tabs.
3. **Money rows at 320px.** Independent of the others.

Pull requests 239 and 241 also change `he.ts` and `SPEC.md`; 241 also `ListTab.tsx`, `labels.ts` and `DESIGN.md`. Leave the list itself alone.

## 7. Design

The direction, by the Designer from screenshots of the app; not yet mocked, and the states of section 2 still need their look.

- **The trip:** one row with two targets of at least 44px, "חסרים 21" and "אצלך 3" (in `brandStrong`), and the share button at its end. Under it the names of what's missing, up to two lines, ending in "ועוד N". Today they are cut after the first one or two at 320px.
- **All covered:** "הכול מכוסה · אצלך 6" on the same row.
- **The home card:** the same line, as text, in place of the ring and the pills. The names wrap to two lines too.
- **The ring** goes from all three places. Its check when all is covered is hidden on the web today (the SVG paints over it), so nothing is lost.

## 8. Accepted when

- On a trip with untaken shared items and unticked personal ones, the trip, the home card, the join page and the message give the same number, and ticking a personal item changes none of them. Tests fail without the change.
- At 320 and 390px nothing in the hero, the card or the tabs is cut, and every tab can be tapped, also with a rides card.
