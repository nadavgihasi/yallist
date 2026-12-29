# Choose what to bring before joining

A guest who opens the link sees what's missing, but only as text. They type a name, join, and then have to find the list. Someone with two minutes should be able to commit in one visit: tick what they'll bring, type a name, done.

Part of the milestone "Sorted in one go".

## Done when

- The missing things on the join page can be ticked, before a name is typed.
- The join button says how many things I'm taking, and joining takes them.
- Something taken by someone else meanwhile is said, and the rest are mine.

## Rules

- What can be ticked is what the page already names: the first six missing things, from both lists. "And N more" stays, for after joining.
- Not offered: something held by a shopping run that is on, and things everyone brings for themselves.
- Where several of a thing are missing, the guest can take only some of them.
- Ticking needs no account and saves nothing. Only joining does.
- Joining comes first and never fails because of the picks. They are then taken in one request, the one that [splitting what's left](split-whats-left.md) uses, so sending it again gives nothing twice.
- When an organizer has to approve new members nothing can be ticked, and the page looks as it does today: a promise that waits for approval would be forgotten or taken by someone else.
- A signed-in visitor who isn't in the trip can tick too.
- After joining with picks, the welcome card doesn't ask again what they'll bring as if they took nothing.
- The public preview gains only what ticking needs about those six things. Nothing about people.

## Edge cases

- All the picks were taken meanwhile: they're in the trip, told so, and see what is still missing.
- They sign in with Google and were in the trip all along: what they ticked is added to what they already hold.
- The request for the picks fails: they're in the trip and told that the things weren't taken.
- The name is the same as someone's: "is that you?" comes as today, and the picks stay.
- The page refreshes its preview while things are ticked: a pick that is gone drops off, the others stay.
- An older API sends nothing to tick: the page looks as it does today.

## Out

Adding a thing that isn't on the list, taking a seat or cooking from the join page, keeping picks after the page is closed.

## Design

**Order.** As today: kicker, the invite card (cover, name and dates, who's in, missing things), the name card, the button, the note, Google. No new card: the things stay part of the invitation, and nothing has to be touched to join.

**Missing things.** `12 פריטים חסרים` stays the title. Under it a `caption` in `inkMuted`: `מסמנים מה לקחת, או פשוט מצטרפים`. Then wrapping chips (`gap: space[2]`), not rows: six rows would push the name and button off a 390×844 screen. `ועוד 6` follows as a `caption`, counting every missing thing without a chip.

**Chip.** The look of `PersonChip` without the avatar, 44px: `type.buttonSm`, the name, then its number.

| State     | Look                          | Text                                                       |
| --------- | ----------------------------- | ---------------------------------------------------------- |
| Not taken | `card`, `hairline` outline    | `חלב`; several free: `כיסאות ×6`, the number in `inkMuted` |
| Ticked    | solid `primary`, `onPrimary`, | `חלב ✓`; several free: `כיסאות ×1 ✓`, what I'm taking      |

A long name wraps to two lines inside the chip and is never cut; the number and check never shrink.

**Both lists.** Equipment chips come first. Shopping chips follow under the split sheet's `לקנות` caption (cart, `type.label`, `inkMuted`, `space[2]` above). With shopping only, the caption still shows; with equipment only, there is none.

**Amount.** One tap ticks and takes 1. If 2 or more are free, one line opens under that chip group: `כיסאות: כמה להביא?` (`כמה לקנות?`) and `FilterChip`s `1` `2` `4` `הכול (6)`, only numbers below what's free, then all; `1` is selected. A tap changes the chip's number. The line belongs to the last such chip ticked: ticking another moves it, unticking its chip closes it, and ticking a single thing closes it. To change an earlier amount, untick and tick again. It wraps at 320px.

**Button** (`join-submit`, also for a signed-in visitor). The count is of chips, not units.

| Picks     | Copy                          |
| --------- | ----------------------------- |
| 0         | `הצטרפות לטיול`               |
| 1         | `הצטרפות, ופריט אחד עליי`     |
| n         | `הצטרפות, ו־{n} פריטים עליי`  |
| Busy      | `מצטרפים…`                    |
| Same name | `זה לא אני, להצטרף`, as today |

It is disabled only as today (no name, or busy). Busy also disables the chips. It stays busy until the picks request ends.

**Signed in, and Google.** A signed-in visitor sees the same chips and button, with the `ההצטרפות תהיה בשם …` note. The Google button keeps its label and takes the picks with it.

**After joining.** No toast: the welcome card says the result, so it isn't missed. Its title and `Companions` stay.

| Result             | Text                                                                        | Buttons                                         |
| ------------------ | --------------------------------------------------------------------------- | ----------------------------------------------- |
| All mine           | `אצלך: כיסאות ×2, חלב`                                                      | `סיימתי`, quiet `עוד מהרשימה` if more's missing |
| Some or part taken | `אצלך: חלב. חלק ממה שסימנת כבר נלקח בינתיים.`                               | the same                                        |
| All taken          | `בינתיים לקחו את מה שסימנת. {today's joined.text}`                          | `בחירת מה להביא`, `אחר כך`                      |
| Request failed     | `ההצטרפות הצליחה, אבל הפריטים לא נרשמו. אפשר לקחת אותם מהרשימה.`            | `בחירת מה להביא`, `אחר כך`                      |
| All taken, no more | `בינתיים לקחו את מה שסימנת, ועכשיו כבר יש מי שמביא הכול.` (buy lines count) | `סיימתי`                                        |

`אצלך:` names up to three, a line each and cut at its end, then `ועוד {n}` and the sentence about what was taken on lines of their own.

**Refresh.** A gone pick drops off silently; an amount above what's free comes down to it; the button follows.

**Accessibility.** Each group is `role="group"`, named `מה להביא` / `מה לקנות`; the `לקנות` caption is a header. A chip is a checkbox: `כיסאות, חסרים 6` unticked, `כיסאות, 2 מתוך 6` ticked, `חלב` for a single one. The amount line is a radio group named by its question; each option is read `{n}`, the last `הכול, {n}`. Focus stays on the tapped chip. The welcome card's text is in its live region, as today.

**Motion.** None added: chips change at once and the amount line appears in place, with no scrolling.

**testIDs.** `join-picks`, `join-pick-{itemId}`, `join-amount`, `join-amount-{n}`, `joined-mine` (the card's result text), `joined-more`; `joined-done`, `joined-pick` and `joined-later` as today.

**320px.** Chips take as many lines as they need; the cover and cards are unchanged, and the page scrolls.
