# An hour for the meeting place

The app says where the group meets, but not when: a leaving time exists only inside each car. Without an hour the plan goes back to the chat.

First item of the milestone "We leave tomorrow": the evening before, everyone knows when and where to meet, who they ride with and what is still theirs to pack or buy, and can send it to the group.

## Done when

- An organizer sets an hour in the meeting place's sheet, and can clear it.
- Every member sees it on the plan card before the trip, on the today card on the trip's first day, and in the message with everyone's part.
- An hour without a place works.
- An app from before it never clears it, and a copied trip doesn't have it.

## Rules

- `trips.meetup_time`: nullable, `HH:MM`, wall clock, on the trip's first day. Moving the trip keeps it.
- The same permission as the place: organizers. It goes with `PATCH /trips/:tripId` as `meetupTime`. Left out, it stays; null clears it.
- Independent of the place (removing one keeps the other) and of the cars' leaving times.

## States

| Place | Hour | What shows                           |
| ----- | ---- | ------------------------------------ |
| Yes   | Yes  | Both                                 |
| No    | Yes  | The hour, with no way to a map       |
| Yes   | No   | As today                             |
| No    | No   | As today: organizers can add a place |

With an API from before the hour, the field never arrives and nothing shows.

## Out

The new-trip form, home cards, reminders, several meeting points, and suggesting it for the cars. Also the invite page, which anyone with the link can open: [SPEC.md](../SPEC.md) limits what it shows.

## Design

To do, by the Designer: the field in the sheet, the plan and today cards, the line in the message, with Hebrew copy, at 390 and 320px.

## Plan

1. API: the column (migration 0035, which may need regenerating if another pull request's migration merges first), `PATCH`, and the trip's data. Ships alone: nothing shows.
2. App: the sheet, the cards and the message.
