# Fuel: split a car's costs between the people in it

Builds on [rides](README.md) and [splitting by people](../split-by-people.md). It opens the usual expense form, filled in for one car. Not built yet.

## 1. What it does

- **Where:** a button on a car's tile on the rides card, for the people in that car only (the driver and the riders), once there is at least one rider or the driver brings someone. It stays after the trip ends: that is when people settle.
- **The form opens with** the description "דלק", the driver as the payer, and the car's people ticked. Everything stays editable, and nothing is saved until the amount is typed and saved.
- **The weights** are 1 plus who comes with each one, the driver's too. This holds also when the trip doesn't split by people: in a car, a seat is what costs. With nobody bringing anyone, the split is equal.
- **What I haven't touched follows the car** while the form is open, as in any new expense. If the car is deleted meanwhile, the form keeps the last people it had.
- **It is an ordinary expense.** Nothing ties it to the car, so a car that changes later doesn't change it, and two people can each add one.
- **My next expense doesn't start from it.** `lastSplit` skips an expense shared by exactly the people of a car, unless they are the whole trip.

## 2. Screens and words

To be written by the Designer.

## 3. Edges

- Only active members are ticked. A driver who left has no car, so there is no button.
- A link to a car that doesn't exist, or that I'm not in, opens the usual empty form.
- An API without rides: no card, so no button. One without companions: an equal split.
- No API, data or cache change.

## 4. Plan

- `features/trip/carSplit.ts` (new, pure): `carSplit(data, view, driverId, me)` gives `{ payer, shares, people }` or undefined. `people` is the `People` of `peopleSplit.ts`, made from the car's companions whatever the trip's setting. `isCarShares(shares, data)` for `lastSplit`.
- `expenses/new.tsx` reads `car` from the route and passes it to `ExpenseForm`. The form takes its first description, payer, shares and `people` from it, in place of `lastSplit` and `peopleSplit`. The payer follows the car's driver, so it needs no state of its own until picked.
- `lastSplit.ts`: skip a car's expense when looking for my last one.
- `RidesCard.tsx`: the button in `CarTile`. Mind that a tile's label on the web is a group.
- Tests: `carSplit.test.ts` (riders, companions with the setting off, former members, not my car, no companions from the API), `lastSplit.test.ts` (a fuel expense is skipped; one shared by the whole trip isn't), and ₪100 between a driver with 2 more and one rider: 75 and 25.

## 5. Left out

Working out the price from the distance, tolls, the way back, a mark on the expense that it belongs to a car, and a reminder that someone already added it.
