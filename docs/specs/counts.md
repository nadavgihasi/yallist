# One meaning for counts

On one trip the equipment tab says 16, its shared list 13 and the header 21. The tabs count every item, the header only what's missing.

## Done when

- Tabs count only what is missing.
- A tab with nothing missing shows no number.
- The tabs' numbers add up to the header's.
- Things everyone brings for themselves are in neither.

## Rules

- "Missing" is `tripGlance(...).missing`, as in the header's `חסרים N`: shared items not yet done. An item counts once, however many units it misses.
- `ציוד` and `קניות` show their list's part of it, so the two add up to the header.
- The sub-tab `משותף` shows the same number as `ציוד`. `הרשימה שלי` shows none: nothing on it is missing for the group.
- Unsaved changes count at once, as in the header. The pinned copy of the tabs matches.
- `כסף`, `ניהול` and the money sub-tabs stay as they are.

## States

| State                                  | Tabs                                                      |
| -------------------------------------- | --------------------------------------------------------- |
| Missing on both lists                  | `ציוד · 8`, `קניות · 3`; the header says `חסרים 11`       |
| Missing on one list                    | Only that tab has a number                                |
| Nothing missing, or no items           | No numbers                                                |
| Only things everyone brings themselves | No numbers, also while nobody has ticked them             |
| Alone on the trip                      | The same rules                                            |
| Before and during the trip             | The same rules                                            |
| Ended                                  | No numbers: nothing is left to take                       |
| 320px                                  | All four tabs in one row, each label and number on a line |
| Wide screens                           | The same labels; the side card shows the total            |
| Offline or loading                     | From the saved trip; the skeleton as today                |

## Accessibility

- A tab with a number is read as `ציוד, חסרים 8` (`חסר 1` for one), without it as `ציוד`. The same for `קניות` and `משותף`.
- The tab role and selected state stay. A change of number is not read out by itself.

## Out

The filter chips (`הכול`, `חסר`, `אצלי`), category headings, the progress line (`1 מתוך 9 מסודרים`), the home card and the join page: each says what it counts, or already counts what's missing. New colors or badges.

## Design

The label stays text in the pill: `ציוד · 8`, `buttonSm`, in the tab's own color. No zero, no dot, no check.

Copy, in `he.trip`: the visible label is `tabCount` when the number is above 0, else the tab's name. The spoken label is the name, `, ` and `missingCount(n)`.

## Plan

App only. `missingTab` (`features/trip/missingTab.ts`) makes a tab's label and its spoken one from `glance.missing`, for the trip's tabs, their pinned copy and `משותף`. `SubTabs` takes an `accessibilityLabel` per tab, as `SegmentedControl` does.
