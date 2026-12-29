# One tap to take a quantity item

A shopping row where I have nothing shows `0/2`, `חסר` and a stepper whose minus is dead. It should show one
button. The stepper is for changing a number I already have. App only: no API, database or cache change.

## Rules

- `ClaimStepper` decides, so the list row, the item sheet and a meal's ingredients all follow.
- Both lists: `אני אקנה` on קניות, `אני אביא` on ציוד (the same dead minus is there).
- **Mine is 0 and something is free**: one soft `md` `PillButton`, no stepper, no count.
- **What the tap takes**, by what is free (`claimCap`), whether or not others already took part:

| Free      | The tap                                                                       | Example                          |
| --------- | ----------------------------------------------------------------------------- | -------------------------------- |
| 1         | takes 1                                                                       | `0/1`, or `3/4` with others      |
| 2         | takes both                                                                    | `0/2`, or `4/6` with others      |
| 3 or more | opens the strip of [take-many-at-once.md](take-many-at-once.md): 1, 2, 4, all | `0/8` → `[1] [2] [4] [הכול (8)]` |

- **Mine is 1 or more**: the stepper, as today. Minus is never dead. Minus down to 0 brings the button back.
- **Mine is 0 and nothing is free**: no control, only the holders' `AvatarStack` in a row, as on a single item (today
  both stepper buttons are dead). The item's sheet lists the people below, so nothing takes its place there.
- **Quick taps**: the button and the stepper take each other's place, so for 0.4s after a swap neither takes a tap. The second of a double tap doesn't release, and one minus too many doesn't take it all again. For as long after a confirmation, no row takes a tap on its claim controls: the next row may have moved up under the finger.
- **The dashed ring** still takes exactly 1.
- Trip over, bought, unsaved, "each" and single items: as today.

## States

| State        | Control                                   | Row                              |
| ------------ | ----------------------------------------- | -------------------------------- |
| Nobody       | `[אני אקנה]`                              | `חסר`, as today                  |
| Others, some | `[אני אקנה]`                              | missing count and who, as today  |
| Strip open   | the button, solid `primary`; a tap closes | strip under it, at the row's end |
| Mine         | `[+ 2 −]`                                 | `אצלך 2`, as today               |
| Full, not me | avatars                                   | as today                         |
| Offline      | changes at once, sent later               |                                  |
| Refused      | rolls back to the button                  | the existing error toast         |

## Confirmation

Every take through the button (1, 2 or a strip number) calls `onClaim(n, true)`: the existing toast
`אצלך: חלב ×2` with `ביטול`. This is what a screen reader hears, through the toast's live region and
`announceForAccessibility`. Later plus and minus taps behave as today. Undo brings the button back.

## Copy

`he.trip.claimBuy` (`אני אקנה`) and `he.trip.claimBring` (`אני אביא`), as on single items: actions are in the
first person future ([SPEC.md](../SPEC.md)).

## Accessibility

- The button's name is `אני אקנה: {name}` / `אני אביא: {name}`. With 3 or more free it has `aria-expanded`.
- Web: after a take the button is gone, so focus goes to minus (`focusOn`, as `choose` does now). After
  minus to 0, focus goes to the button. On a phone focus isn't moved after a take, so the toast is read out.
- The strip's focus and group label are unchanged.
- The target is at least 44px high.

## 320px

The button (about 90px) is narrower than the stepper (108px), so names get more room. The label doesn't wrap.
The strip is unchanged.

## testIDs

`item-take` (the button). `item-plus` now exists only once I have some: update the e2e flows that tap it at 0
(`take-many.spec.ts`; check Maestro). `take-{n}` unchanged.
