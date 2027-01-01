# Take several at once

Eight chairs means eight taps on plus. And a thing taken from a filtered list vanishes without a word, so nobody knows what they just did or how to take it back.

## Done when

- The first plus on a quantity item with 3 or more missing offers 1, 2, 4 or all, with no number above what's missing.
- One tap on a choice sends one claim.
- A confirmation with undo appears, also for a single item that leaves a filtered list.
- A screen reader hears it.

## Rules

- **The choices** open when I have none of the item and 3 or more are missing (`claimCap`). Since [one-tap-buying.md](one-tap-buying.md) the button `אני אביא` / `אני אקנה` opens them, in the place of the first plus; "plus" below means that button.
- **Numbers**: 1, 2 and 4 where smaller than what's missing, then all. With 3 or 4 missing: 1, 2, all. With 5 or more: 1, 2, 4, all.
- **The dashed ring** still takes exactly one, with no choices. It is the one-tap way; plus is the "how many" way.
- **It closes** on a choice, on plus again, on any claim of mine, and once fewer than 3 are free. A tap elsewhere doesn't close it, and there is no scrim.
- **A confirmation appears** after:
  - any choice from the strip, whether or not the row stays;
  - any other tap of mine (ring, "אני אביא", plus, "יש לי", release, minus) that takes the row out of the list as filtered. This covers "חסר", "אצלי" and my own list.
- A row that stays after a plain tap gets none. A row that leaves because someone else acted gets none.
- **Undo** sets my claim back to what it was before that tap, and packs it again if it was packed. It is an ordinary claim, so it can be refused like any other. There is no undo for giving up something in my open shopping run, which a claim can't put back, or when fewer are needed now than I had.
- The toast goes when I claim or pack anything else, choose who brings the item, hand out what's left, start or add to a shopping run, save a price, or delete the item, so undo never takes back a later tap.
- The "all covered" toast waits for this one: taking the last missing thing would otherwise lose its undo.
- **The floating add button** steps aside on phones while a strip is open: on a low row it covered the numbers. It's back once the page moves 120px, so a strip left open doesn't hide it for good.
- **A double tap** on a number opens nothing: for 0.4s after a confirmation a row doesn't open its sheet, because the next row moves up under the finger.
- **Refused**: the change rolls back and the existing error toast replaces the confirmation.
- **Offline**: the confirmation shows at once, as the change does.

## Out

A free number field, choices once I already have some, undo for more than the last toast, a sheet, and changes to `AssignPicker` or the splitting screen. No API, database or cache change.

Cut from the first design to keep it small: a pause after a row leaves (it would swallow real taps, and the toast names a mistake), pausing the toast's timer, closing with Escape (which closes the item sheet), one strip at a time, and passing the focus on once a toast or a row is gone.

## Design

### The strip

It opens in place, under the row, inside the card. The row and the tapped plus don't move; the rows below move down. Nothing fits beside the stepper at 320px, and a sheet would cover the list for a two-tap job.

```
 ( )  [icon]  כיסאות 0/8                [ + 0 − ]     plus is filled while open
              חסר
                     [1] [2] [4] [הכול (8)]           at the row's end, under the stepper
```

- In reading order 1 comes first (on the right). The strip is aligned to the row's end.
- The same strip opens under the stepper on the item sheet and on a meal's ingredients.

### States

| State                                                  | What shows                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------- |
| None of mine, 3 or more missing                        | Plus opens the strip; `aria-expanded`                         |
| Open                                                   | Plus filled; the count stays 0                                |
| Others take some while open                            | The numbers follow what is free, and the strip closes under 3 |
| Others took some just before my tap reached the server | Refused: `מישהו כבר לקח את זה, הרשימה עודכנה` (existing)      |
| Chose, row stays                                       | Strip closes, stepper shows the number, toast                 |
| Chose, row leaves the filtered list                    | Row and strip go, toast, the next row moves up                |
| I already have some                                    | No strip; plus adds one                                       |
| 1 or 2 missing                                         | No strip; plus adds one                                       |
| Trip over, bought, or unsaved item                     | No controls, as today                                         |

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
- Toast: the existing `Toast` with an action. Raise the action to a 44px target (`minHeight` and `minWidth`). It stays 6s.
- No animation is needed. If the strip animates, not under reduced motion.

### Screen reader and keyboard

- Opening moves focus to the first chip (`focusOn`). The chips are a group with the label above, buttons and not radios: each one acts at once. While plus opens them it is called `כמה להביא?` or `כמה לקנות?`, and says whether they are open.
- After a choice, the keyboard goes to minus if the row stays. On a phone the focus isn't moved, so the toast is read to its end.
- The toast is heard. Its live region stays mounted while empty, because one inserted together with its text is often not read, and iOS, which has none, is told with `AccessibilityInfo.announceForAccessibility`.
- The toast says the whole result by itself; it doesn't depend on the vanished row.

## Plan

- `features/trip/take.ts`: the numbers and the words of a confirmation, pure and tested. It compares my claim before and after `applyAction`, and asks the list whether the row is still in it.
- `features/trip/useClaim.ts`: claims, shows the toast and undoes. The list, a meal's ingredients and the item sheet claim through it; only the list has rows that leave.
- `ClaimStepper`: `useChoices` holds the open state for the stepper and the strip.
- `openStrips.ts`: whether a strip is open, for the screen's floating button.
- `Toast`: a button's toast goes before its press is handled, or it took down what the press showed.
- `e2e/preview/take-many.spec.ts` takes from the "חסר" filter and undoes, and checks when the undo goes, the floating button and a double tap.
- **Check on a device**: whether the toast shows above the item sheet, which is a `transparentModal`. If not, the sheet itself shows the new number.
