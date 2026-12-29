# Take several at once

Eight chairs means eight taps on plus. And a thing taken from a filtered list vanishes without a word, so nobody knows what they just did or how to take it back.

## Done when

- The first plus on a quantity item with 3 or more missing offers 1, 2, 4 or all, with no number above what's missing.
- One tap on a choice sends one claim.
- A confirmation with undo appears, also for a single item that leaves a filtered list.
- A screen reader hears it.

## Rules

- **The choices** open when I have none of the item and 3 or more are missing (`claimCap`). Otherwise plus adds one, as today. So does minus.
- **Numbers**: 1, 2 and 4 where smaller than what's missing, then all. With 3 or 4 missing: 1, 2, all. With 5 or more: 1, 2, 4, all.
- **The dashed ring** still takes exactly one, with no choices. It is the one-tap way; plus is the "how many" way.
- **One strip at a time.** Opening another closes it.
- **It closes** on a choice, on plus again, on Escape, and when the filter, tab or screen changes. A tap elsewhere doesn't close it, and there is no scrim.
- **A confirmation appears** after:
  - any choice from the strip, whether or not the row stays;
  - any other tap of mine (ring, "אני אביא", plus, "יש לי", release, minus) that takes the row out of the list as filtered. This covers "חסר", "אצלי" and my own list.
- A row that stays after a plain tap gets none. A row that leaves because someone else acted gets none.
- **Undo** sets my claim back to what it was before that tap, and packs it again if it was packed. It is an ordinary claim, so it can be refused like any other.
- The toast goes early when my claim on that item changes some other way, so undo never takes back a later tap.
- **Refused**: the change rolls back and the existing error toast replaces the confirmation.
- **Offline**: the confirmation shows at once, as the change does.
- **After a row leaves**, claim controls ignore taps for 500ms. The next row has just moved under the finger.

## Out

A free number field, choices once I already have some, undo for more than the last toast, a sheet, and changes to `AssignPicker` or the splitting screen. No API, database or cache change.

## Design

### The strip

It opens in place, under the row, inside the card. The row and the tapped plus don't move; the rows below move down. Nothing fits beside the stepper at 320px, and a sheet would cover the list for a two-tap job.

```
 ( )  [icon]  כיסאות 0/8                [ + 0 − ]     plus is filled while open
              חסר
                     [1] [2] [4] [הכול (8)]           at the row's end, under the stepper
```

- In reading order 1 comes first (on the right). The strip is aligned to the row's end.
- If the strip would be under the floating "פריט חדש" button or off screen, scroll just enough to show it.
- The same strip opens under the stepper on the item sheet and on a meal's ingredients.

### States

| State                                                  | What shows                                                                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| None of mine, 3 or more missing                        | Plus opens the strip; `aria-expanded`                                                                             |
| Open                                                   | Plus filled; the count stays 0                                                                                    |
| Others take some while open                            | The same chips stay in place. Those no longer possible are disabled (0.3 opacity) and "הכול" shows the new number |
| Nothing left while open                                | The strip closes, the row shows covered, and the screen reader hears `כבר לקחו את הכול: {name}`                   |
| Others took some just before my tap reached the server | Refused: `מישהו כבר לקח את זה, הרשימה עודכנה` (existing)                                                          |
| Chose, row stays                                       | Strip closes, stepper shows the number, toast                                                                     |
| Chose, row leaves the filtered list                    | Row and strip go, toast, the next row moves up                                                                    |
| I already have some                                    | No strip; plus adds one                                                                                           |
| 1 or 2 missing                                         | No strip; plus adds one                                                                                           |
| Trip over, bought, or unsaved item                     | No controls, as today                                                                                             |

### Copy

| Where                                | Hebrew                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| Chips                                | `1`, `2`, `4`, `הכול ({n})`                                                   |
| Chip label, a number (bring)         | `אני אביא {n}: {name}`                                                        |
| Chip label, a number (buy)           | `אני אקנה {n}: {name}`                                                        |
| Chip label, all (bring / buy)        | `אני אביא את כל מה שחסר, {n}: {name}` / `אני אקנה את כל מה שחסר, {n}: {name}` |
| Group label                          | `כמה להביא?` / `כמה לקנות?`                                                   |
| Toast after taking                   | `אצלך: {name}`, or `אצלך: {name} ×{mine}` from 2 up                           |
| Toast after taking, item with a unit | `אצלך: {name}, {mine} {unit}`                                                 |
| Toast after releasing all            | `כבר לא אצלך: {name}`                                                         |
| Toast after minus, some left         | the "after taking" line with the new number                                   |
| Toast, "each" item                   | `אצלך: {name}` / `כבר לא אצלך: {name}`                                        |
| Toast action                         | `ביטול`                                                                       |
| Heard after undo                     | `בוטל`                                                                        |

`{mine}` is my total, not the number just added. Names go in `rtl()` and `×{n}` in `ltr()` (`splitItems` does both). New strings go in `he.trip.take`.

### Sizes and tokens

- Chip: 44px high, at least 44px wide, `space-4` side padding, `radius-pill`, `primary-tint` fill, `primary-strong` `button-sm` text, `primary` focus ring on web.
- Strip: `space-2` gap between chips and below the row. `flexWrap`, so a three-digit "הכול" wraps and isn't cut. Measured at 320px: the row is 246px and `1 2 4 הכול (8)` is 239px, so one line.
- Open plus: `primary` fill, `on-primary` icon, 44px circle.
- Toast: the existing `Toast` with an action. Raise the action to a 44px target (`minHeight` and `minWidth`). It stays 6s; the timer stops while the toast is hovered or has focus.
- No animation is needed. If the strip animates, not under reduced motion.

### Screen reader and keyboard

- Opening moves focus to the first chip (`focusOn`). The chips are a group with the label above, buttons and not radios: each one acts at once.
- Escape closes the strip and returns focus to plus. Tapping plus again does the same.
- After a choice, focus returns to plus if the row stays (minus if plus is now disabled).
- If the focused control left the list, focus moves to the toast's "ביטול". After undo it goes back to the row's plus. If the toast times out or Escape is pressed, it goes to the next row's name, else the previous one, else the selected filter.
- The toast is heard. Keep its live region mounted while empty, because one inserted together with its text is often not read, and call `AccessibilityInfo.announceForAccessibility` on iOS, as the splitting screen does.
- The toast says the whole result by itself; it doesn't depend on the vanished row.

## Plan

- `ClaimStepper`: the strip and the open state; `ListTab` holds which row is open.
- `ListTab` knows the filter, so it decides whether a tap takes the row out (compare `filterItems` before and after `applyAction`) and shows the toast.
- `Toast`: target size, pause, live region.
- **Check on a device**: the toast must show above the item sheet, which is a `transparentModal`. If it can't on Android or iOS, the sheet shows no toast there: its row never vanishes.
- Tests: the numbers for 2, 3, 4, 5 and 999 missing; one claim per tap; the toast for each way a row leaves; undo restores quantity and packed; no toast for a plain tap that stays.
