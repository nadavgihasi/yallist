# Send everyone their part

The night before a trip, people ask in the chat what they said they'd bring, when and where. One button sends a message with everyone's part, so nobody has to install or open anything.

Part of the milestone "Everyone carries their share", after [splitting what's left](split-whats-left.md), whose message this one extends.

## Done when

- One button shares a Hebrew message grouped by person, with quantities.
- It also says what is still missing, the dates and, when one is set, the meeting place.
- Former members and people waiting for approval don't appear.
- It ends with the invite link.
- There is no button once the trip has ended.

## The message

In this order, a part left out when it has nothing to say:

1. The title, with the trip's name and dates.
2. The meeting place: its name with a map link. A pasted link goes in as it is, and a point with no name is only the link.
3. A line per person who has something, in joining order: what they bring, then what they buy. A quantity shows from 2 up. Not what a shopping run already bought.
4. What everyone brings for themselves: up to five names, then how many more.
5. What is still missing on both lists: up to five names, then how many more.
6. The invite link.

Someone with nothing isn't named: the message reminds, it doesn't point at anyone. Rides and the menu have messages of their own, and no money appears.

## Rules

- Any active member can send it, as with the other messages.
- The button shows when at least two people are on the trip, someone has a shared item, and the trip hasn't ended.
- It is built on the device from the trip as it is shown, so it also works offline. Items that aren't saved yet are left out.
- Splitting what's left ends with the same message, so there is one message for who brings what.

## Out

Sending to each person on their own, reminders at a set time, push, and choosing what goes in.

## Plan

App only: no API, database or cache change, so older builds aren't affected.

- `features/trip/split.ts`: `whoBrings` becomes `everyonesPart(data)`, which also returns what each person buys, the `each` items and what is missing on both lists.
- `lib/share.ts`: `splitMessage` becomes `partsMessage`, with the place (`meetupLinks`) and the new lines. Its strings stay in `he.ts`, moved to `he.share.parts`.
- `split.tsx` uses both. The result it shows on screen stays the bring list only.
- The button, as the design says.
- Tests: the message in full, with English names and items, one person, over five missing, each kind of place, bought items, former and pending members; when the button shows.
