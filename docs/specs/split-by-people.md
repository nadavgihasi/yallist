# Split by people: money follows how many each one brings

Builds on [headcount](headcount.md): the same number, `rides.companions`. A setting per trip, off by default, because the trip's rule is still an equal split. Not built yet.

## 1. What it does

- **The switch** is in the manage tab, stored as a nullable `trips.split_by_people` (null is off). Organizers change it, also after the trip ends. The others see a line about it only while it is on.
- **A new expense** starts with each ticked person weighing 1 plus who comes with them: 1 to 8, inside `MAX_WEIGHT`. If a ticked person brings someone, the form opens on "לפי משקל"; otherwise on "שווה", as today.
- **My last split** still decides who is ticked, never the weights.
- **Unticking** someone takes their companions out too. Ticking again brings the weight back.
- **Until I touch a weight or the mode**, the defaults follow the trip, so a number that changes meanwhile counts. After that they stay as I left them. What is saved is what the form shows.
- **"שווה" means equal**, and exact amounts ("חלקים") aren't filled in.
- **A saved expense never changes** by itself: not when the setting changes, and not when a number does. Editing it shows its stored weights; someone newly ticked gets 1.
- **A shopping run** splits by the same weights what its parts leave, and it can be changed under "שינוי". The parts themselves stay equal between their members.
- **The item sheet** creates an expense too, and follows the same rule.

## 2. Words

| Where                             | Text                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------ |
| Switch                            | מתחלקים לפי מספר האנשים                                                        |
| Under it                          | בהוצאה חדשה, מי שמגיע עם עוד אנשים משלם גם עליהם. הוצאות שכבר נשמרו לא משתנות. |
| For members, while on             | בטיול הזה מתחלקים לפי מספר האנשים                                              |
| Above the people in a new expense | לפי מספר האנשים: מי שמביא איתו עוד אנשים משלם גם עליהם.                        |
| A person who brings others        | דנה ועוד 3 משלמים כמו 4 אנשים                                                  |
| Editing a saved expense, while on | כך נשמר. שינוי במספר המלווים לא משנה הוצאה קיימת.                              |
| A shopping run with parts         | חלק שמתחלק אחרת מתחלק שווה בין המשתתפים, בלי מלווים.                           |

## 3. Edges

- Nobody brings anyone: everything is as today, also with the switch on.
- An API without the field: no switch, and equal splits. The app sends weights with a run only when the API has the field; an older one would drop them and split equally without a word.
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

Slices 3 to 5 don't show until 6.

## 5. Left out

Half a share for children, setting someone else's number, presets for couples, recalculating saved expenses, and weights inside a part.
