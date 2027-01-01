# Fuel: split a car's costs between the people in it

Builds on [rides](README.md) and [splitting by people](../split-by-people.md). It opens the usual expense form, filled in for one car (`features/trip/carSplit.ts`).

## 1. What it does

- **Where:** a button on a car's tile on the rides card, for the people in that car only (the driver and the riders), once there is at least one rider. A driver with only people of their own would owe it all to themselves. It stays after the trip ends: that is when people settle, and why the rides card stays for the car's people, under the recap card.
- **The form opens with** the description "דלק", the driver as the payer, and the car's people ticked. Everything stays editable, and nothing is saved until the amount is typed and saved.
- **The weights** are 1 plus who comes with each one, the driver's too. This holds also when the trip doesn't split by people: in a car, a seat is what costs. With nobody in the car bringing anyone, the split is equal. Someone else who is ticked weighs with their people too.
- **What I haven't touched follows the car** while the form is open, as in any new expense. If the car is deleted meanwhile, the form keeps the last people it had. A driver who left the trip stays ticked and the payer. The API takes neither from a former member, so the form says who left, under the payer and under the split, and doesn't save until that is changed. Any new expense does the same.
- **It is an ordinary expense.** Nothing ties it to the car, so a car that changes later doesn't change it, and two people can each add one.
- **My next expense doesn't start from it.** `lastSplit` skips an expense called "דלק" that is shared by exactly the people of a car, unless they are the whole trip. Other expenses between them count: a couple in one car may split everything. Once the car changes, or the expense is renamed, it can't be told apart any more, and counts again; that is accepted.

## 2. Screens and words

**The button** in `CarTile`: "חלוקת דלק", `PillButton` `variant="card"` `size="sm"`, `Icon` `receipt` (16, `ink`). Read as "חלוקת דלק ברכב של רועי", or "חלוקת דלק ברכב שלך" for the driver.

- It is the last thing in the tile, under the riders line, on a row of its own at the start (`alignSelf: 'flex-start'`). The same at 390 and 320px, for the driver and a rider, before and after the trip.
- "עריכה" and "ביטול המקום" stay where they are. It is never `soft` or `solid`: taking a seat stays the loudest thing on the card.

**The form** is the usual one, with the usual title "הוצאה חדשה".

- "על מה?" holds "דלק" as real text, not a placeholder. The keyboard opens on the amount, as in any new expense.
- In "מי שילם?" the driver comes right after me, so a long row of people doesn't hide who is picked.
- Under "מתחלק בין", as `SharePicker`'s `note`: "מסומנים מי שברכב של רועי", or "מסומנים מי שברכב שלך". The name goes through `isolate()` and may wrap to a second line.
- The line shows while the ticks are exactly the car's, on "שווה" and "לפי אנשים" ("חלקים" has no ticks). Changing a tick hides it; ticking back shows it again. The line about the last expense (`lastSplit`) never shows here.

**When someone in the car brings others**, the form opens on "לפי אנשים" and everything else is [split by people](../split-by-people.md)'s, with today's words:

- Above `WeightList`: "לפי מספר האנשים: מי שמביא אנשים משלם גם עליהם."
- Under it: "4 אנשים · ₪25 לאדם".
- Once a weight is changed: the button "חזרה לפי מספר האנשים" in place of the line above. It restores the weights, not the ticks.

**When nobody brings anyone**, the form opens on "שווה". The car's line under "מתחלק בין" is the only explanation.

**New testIDs:** `rides-fuel-${driverId}`, `expense-split-car`, `expense-payer-left`, `expense-shares-left`.

## 3. Edges

- Only active members are ticked. A driver who left has no car, so there is no button.
- A link to a car that doesn't exist, or that I'm not in, opens the usual empty form.
- An API without rides: no card, so no button. One without companions: an equal split.
- No API, data or cache change.

## 4. Plan (as built)

- `features/trip/carSplit.ts` (new, pure): `carSplit(data, view, driverId, me)` gives `{ payer, shares, people }` or undefined. `people` is the `People` of `peopleSplit.ts`, made from everyone's companions whatever the trip's setting. `isCarShares(shares, data)` for `lastSplit`.
- `expenses/new.tsx` reads `car` from the route and passes it to `ExpenseForm`. The form takes its first description, payer, shares and `people` from it, in place of `lastSplit` and `peopleSplit`. The payer follows the car's driver, so it needs no state of its own until picked.
- `lastSplit.ts`: skip a car's expense when looking for my last one.
- `RidesCard.tsx`: the button in `CarTile`. Mind that a tile's label on the web is a group.
- Tests: `carSplit.test.ts` (riders, companions with the setting off, former members, not my car, no companions from the API), `lastSplit.test.ts` (a fuel expense is skipped; one shared by the whole trip isn't), and ₪100 between a driver with 2 more and one rider: 75 and 25.

## 5. Left out

Working out the price from the distance, tolls, the way back, a mark on the expense that it belongs to a car, and a reminder that someone already added it.
