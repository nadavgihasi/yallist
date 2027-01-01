# Split by people: money follows how many each one brings

Builds on [headcount](headcount.md): the same number, `rides.companions`. A setting per trip, off by default, because the trip's rule is still an equal split. Built ([plan](split-by-people-plan.md)).

## 1. What it does

- **The switch** is in the manage tab, stored as a nullable `trips.split_by_people` (null is off). Organizers change it, also after the trip ends. The others see a line about it only while it is on. A car's fuel is split by people whatever it says ([fuel](rides/fuel.md)).
- **A new expense** starts with each ticked person weighing 1 plus who comes with them: 1 to 8, inside `MAX_WEIGHT`. If a ticked person brings someone, the form opens on "לפי אנשים"; otherwise on "שווה", as today.
- **My last split** still decides who is ticked, never the weights.
- **Unticking** someone takes their companions out too. Ticking again brings the weight back. Ticking the first person who brings someone moves an untouched form to "לפי אנשים"; unticking the last one doesn't move it back.
- **What I haven't touched follows the trip**, so a number that changes meanwhile counts. The mode and the weights are apart: touching one doesn't freeze the other. What I touched stays as I left it. What is saved is what the form shows.
- **"שווה" means equal**, and exact amounts ("חלקים") aren't filled in.
- **A saved expense never changes** by itself: not when the setting changes, and not when a number does. Editing it shows its stored weights; someone newly ticked gets 1. One older exception: linking a guest to an account that shares the same expense drops one of the two rows, with its weight ([fix list](../fix-list.md)).
- **A shopping run** splits by the same weights what its parts leave, and it can be changed under "שינוי". The parts themselves stay equal between their members.
- **The item sheet** creates an expense too, and follows the same rule.

## 2. Screens and words

**Manage tab.** A `Card` above the list of people, after the pending requests. No field from the API, no card.

- Organizers: "מתחלקים לפי מספר האנשים" (`itemTitle`), under it "בהוצאה חדשה, מי שמגיע עם עוד אנשים משלם גם עליהם. הוצאות שכבר נשמרו לא משתנות." (`caption`, `inkMuted`), and the existing `Switch` at the end. The whole row toggles, as in `ItemForm`.
- Members, only while it is on: "בטיול הזה מתחלקים לפי מספר האנשים".
- It flips at once, also offline. A refusal rolls back with a toast; for a 403, "רק מארגנים יכולים לשנות את זה".

**New expense, on "לפי אנשים".**

- Above `WeightList`, instead of today's hint: "לפי מספר האנשים: מי שמביא אנשים משלם גם עליהם."
- A row shows the name, "+3" as its own left-to-right text, and 4 in the stepper. There is no sentence per person: the row says it.
- The line of the total reads "8 אנשים · ₪50 לאדם".
- Once a weight differs from its default, the top line becomes a quiet `PillButton`, "חזרה לפי מספר האנשים". It restores the defaults, which follow the trip again. The line of the total is then today's.
- Unticking the last person who brings someone doesn't change the mode while the form is open.

**Editing a saved expense.** The stored weights, no "+3" and no way back to the defaults. While the setting is on and someone who shares brings others: "כך נשמר. שינוי במספר האנשים לא משנה הוצאה קיימת."

**Item sheet.** `PersonChip` shows "+3", the `SharePicker` note is "לפי מספר האנשים", and below it "₪50 לאדם". A saved expense with weights shows "4" on its chips and the note about editing, without "לכל אחד". Editing keeps the weights.

**End of a shopping run.**

- Closed: "₪50 לאדם" over "לפי מספר האנשים · 8 אנשים".
- Under "שינוי": a `SegmentedControl` (שווה / לפי אנשים), the chips, `WeightList` and the way back, all for what the parts leave; then `RunParts`. On "לפי אנשים", under the button that adds a part: "חלק נפרד מתחלק שווה, בלי מלווים."

**Amounts per person** that don't divide evenly are rounded the way each screen does today.

**Narrow phones and screen readers.** Names are cut, "+3" never is. Under 360px the weight rows have no picture, so more of the name shows. A row or chip reads "רועי ועוד 3" and a stepper "רועי: משלמים על 4 אנשים", with polite updates. After the way back is used, the focus moves to the line that replaces it.

**New testIDs:** `people-split`, `people-split-switch`, `people-split-note`, `expense-split-why`, `expense-weights-reset`, `weight-extra-${id}`, `item-split-why`, `shop-finish-mode`.

**Found where the money is** (`PeopleLine`). While the setting is off, the split is "שווה", at least two share it and one of them brings others, a new expense and the end of a shopping run say so in one line beside Save: "7 אנשים, מתחלקים ל־4". Not on a car's fuel, a saved expense, or an API without the setting. Equal stays the default. It states a fact, so nothing turns it down.

| State               | Text                     | Buttons              |
| ------------------- | ------------------------ | -------------------- |
| Before              | "7 אנשים, מתחלקים ל־4"   | "לחלק ל־7"           |
| After, member       | "מתחלקים ל־7, לפי אנשים" | "ביטול"              |
| After, organizer    | "מתחלקים ל־7, לפי אנשים" | "לכל הטיול", "ביטול" |
| The trip's rule now | "מעכשיו הטיול לפי אנשים" | "ביטול"              |

- "לחלק ל־7" splits this expense or run alone, for everyone. It starts the split over: weights typed by hand before it don't count.
- "לכל הטיול" turns the trip's setting on at once, also if the form is then closed. Refused, it rolls back with a toast, and this expense stays by people.
- "ביטול" goes back to "שווה", and turns the setting off if it was turned on here.
- The numbers follow the ticks. A weight stepped by hand, or "חלקים", has no line, except that the trip's rule can be undone there in any mode. With parts in a run, they count those who share what the parts leave.
- `type.caption` and quiet small buttons, no card. At 320px an organizer's buttons wrap to a second row. Under a window height of 420px (a keyboard on a short screen) it hides, to leave room for the field.
- testIDs: `people-offer`, `people-offer-accept`, `people-offer-done`, `people-offer-trip`, `people-offer-undo`.

## 3. Edges

- Nobody brings anyone: everything is as today, also with the switch on.
- An API without the field: no switch, and equal splits. The app sends weights with a run only when the API has the field; an older one would drop them and split equally without a word. If a run is still saved without them (a deploy overlap or a rollback), a toast says "הקנייה נשמרה בחלוקה שווה. אפשר לשנות בעריכת ההוצאה."
- Older app builds keep saving equal splits. The server never adds weights to an expense: what the payer saw is what is saved.
- Someone who joins later counts with their own number, and isn't added to expenses that exist.
- A finished trip keeps its numbers, so an expense added late still uses them.
- Balances and settling up use the saved weights, with no new text.

## 4. Slices

1. Domain: the default weights, tested to the agora. ₪100 at 4:1 is 80/20; at 4:1:1 it is 66.67, 16.67 and 16.66, in id order.
2. API: the column, the setting (organizers only, with an activity row), and `weights` when a run finishes (`routes/runs.ts` takes none today).
3. The expense form with its reasons, out of reach until the switch exists.
4. The item sheet.
5. The end of a shopping run. ₪100 with a ₪40 part between two, and weights 4:1, is 68/32.
6. The switch and the docs, with a test that saved expenses survive a change of the setting and of a number.

Slices 3 to 5 don't show until 6, except the number in the item sheet: before it, an expense saved with weights showed an equal amount for each.

## 5. Left out

Half a share for children, setting someone else's number, presets for couples, recalculating saved expenses, and weights inside a part.
