# My next step, on the home screen

The home screen says how the next trip stands, not what to do about it.

Part of the milestone "We leave tomorrow".

## Done when

- The next trip's card shows one thing I should do, and pressing it opens where it's done.
- The day before, it says `מחר יוצאים`.
- No new request and no API change.

## Rules

- Only the first upcoming card (`home-next-trip`).
- Decided from `GET /trips` alone: the trip's dates, meeting place and hour, the members with their roles, `itemCount` and `glance`. It has no packing or ride data, so the card never says to pack or to pick a ride.
- One step: the first row below that applies. Days are by the device's date.
- "No hour" means `meetupTime` is null. A missing field (an older API or saved copy) asks nothing.

| #   | When                                     | First line                | Opens    |
| --- | ---------------------------------------- | ------------------------- | -------- |
| 1   | The day before                           | `מחר יוצאים · 08:30`      | the trip |
| 2   | The first day                            | `היום יוצאים · 08:30`     | the trip |
| 3   | No items                                 | `מוסיפים מה להביא`        | the trip |
| 4   | I'm the only member                      | `מזמינים חברים`           | `invite` |
| 5   | Organizer, no place, 7 days or less      | `קובעים איפה נפגשים`      | `meetup` |
| 6   | Organizer, no hour, 3 days or less       | `קובעים באיזו שעה נפגשים` | `meetup` |
| 7   | Something is missing and nothing is mine | `בוחרים מה להביא`         | the trip |

Rows 3 to 7 are only before the trip. Without an hour, rows 1 and 2 drop it and the `·`. They have a second line with the place, when it has a name (not a pasted link).

## States

| State                                | The card                                   |
| ------------------------------------ | ------------------------------------------ |
| No row applies                       | As today: no extra row, and no "all done"  |
| During the trip, after the first day | As today                                   |
| Past trips and other upcoming cards  | As today                                   |
| Offline or loading                   | From the saved list; the skeleton as today |

## Out

Packing and rides (they need fields the list doesn't send), money (the card already shows my balance), dismissing a step, more than one step.

## Design

A row at the bottom of the card, inside its surface, above a `hairline`. It is a **sibling** of the card's link, not inside it, so screen readers reach both.

- At least 48px, padding `space[3]` `space[5]`; text at the start, `chevronEnd` (16) at the end. testID `home-next-step`.
- Rows 3 to 7: `itemTitle` in `primaryStrong`.
- Rows 1 and 2: `illo-sky` fill, `itemTitle` in `ink`; the place below in `caption` `ink`, one line, cut at the end, so it can't push the hour off at 320px. The hour is wrapped in `ltr`.
- Read as its visible text, both lines.
- The card's countdown and glance line stay.

## Plan

App only. `nextStep` (`features/home/nextStep.ts`) decides from the trip's summary, and `NextStepRow` shows it under the card's link.

- A step with a sheet opens the trip first and the sheet over it, so closing the sheet leads to the trip.
- A place that is only a link is left out as in [the message](tomorrow-message.md) (`readable` in `lib/share.ts`).
