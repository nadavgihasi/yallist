# Send everyone their part

The night before a trip, people ask in the chat what they said they'd bring, when and where. One button sends a message with everyone's part, so nobody has to install or open anything.

Part of the milestone "Everyone carries their share", after [splitting what's left](split-whats-left.md), whose message this one extends.

## Done when

- One button shares a Hebrew message grouped by person, with quantities.
- It also says what is still missing, the dates and, when one is set, the meeting place.
- Former members and people waiting for approval don't appear.
- It has the invite link, before any other link.
- There is no button once the trip has ended.

## The message

In this order, a part left out when it has nothing to say:

1. The title, with the trip's name and dates.
2. The meeting place's name, when it has one.
3. A line per person who has something, in joining order: what they bring, then what they buy. A quantity shows from 2 up. Not what a shopping run already bought.
4. What everyone brings for themselves: up to five names, then how many more.
5. What is still missing on both lists: up to five names, then how many more.
6. The invite link.
7. The way to the meeting place: a map link, or a pasted link as it is. It comes last because WhatsApp previews the first link, which should be the trip, and because a Hebrew name makes it long.

Someone with nothing isn't named: the message reminds, it doesn't point at anyone. Rides and the menu have messages of their own, and no money appears.

## Rules

- Any active member can send it, as with the other messages.
- The trip's share button sends it when at least two people are on the trip and someone has a shared item still to bring or buy. Otherwise that button sends what it sends today, and after the trip there is none.
- It is built on the device from the trip as it is shown, so it also works offline. Items that aren't saved yet are left out.
- Splitting what's left ends with the same message, so there is one message for who brings what.

## Out

Sending to each person on their own, reminders at a set time, push, and choosing what goes in.

## Design

### The button

No new control. The round share button that is already on the plan card's lists row (before the trip) and on `ReadinessHero` (on its days) sends this message once it has something to say: at least two active members and someone holds a shared item. It opens no menu, and only [the day before](tomorrow-message.md) changes what it sends: this message already says what's missing and asks who brings it.

Otherwise the button sends what it sends today (what's missing, or all covered), and shows when it does today. The split result's `שליחה לקבוצה בוואטסאפ` sends this message too. The covered postcard's `לקבוצה` stays as it is. Look unchanged: the 44px `primary-tint` circle with the share icon, and no label, pill or row added.

### The message

Every non-empty line starts with a right-to-left mark. Blank lines separate the blocks, and a block with nothing to say goes with its blank line.

```
מי מביא מה לקמפינג בכנרת (8–9 בנובמבר):
נקודת מפגש: חניון דוגית

דנה: אוהל, כיסאות ×4 · לקנות: פחמים (2 ק״ג)
רון: צידנית
Alexandra, לקנות: קרח ×2, Coca Cola

כל אחד מביא לעצמו: שק שינה, מגבת, פנס, כוס, כובע ועוד 2
עוד חסר: גזייה, קפה. מי מביא?

כל הרשימה כאן: https://…/join/…

ניווט לנקודת המפגש:
https://waze.com/ul?q=…&navigate=yes
```

| Part                                 | Line                                                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Title                                | `מי מביא מה ל{trip} ({dates}):`, with `ל־` when the name doesn't start with a Hebrew letter                                  |
| Place with a name                    | `נקודת מפגש: {name}`, and the link in the last block                                                                         |
| Pasted link, or a point with no name | only the last block                                                                                                          |
| The way there                        | `ניווט לנקודת המפגש:`, then the link on its own line (`meetupTarget`, from the point if there is one; a pasted one as it is) |
| No place                             | nothing                                                                                                                      |
| Brings only                          | `{name}: {items}`                                                                                                            |
| Brings and buys                      | `{name}: {items} · לקנות: {items}`                                                                                           |
| Buys only                            | `{name}, לקנות: {items}`                                                                                                     |
| For themselves                       | `כל אחד מביא לעצמו: {names}`, one or many                                                                                    |
| Missing, one or many                 | `עוד חסר: {names}. מי מביא?`; with nothing missing, `הכול מכוסה! 🎉`                                                         |
| Link                                 | `כל הרשימה כאן: {link}`                                                                                                      |

- Items: joined by `, `, in list order, `×N` from 2 up (`splitItems`). The `each` and missing lines take five names, then `ועוד {n}`; a person's line is never cut.
- Both lists' `each` items share one line.
- Direction: item names in `rtl()`, the place's name in `isolate()`, numbers runs and links in `ltr()`. People's names go in bare, each by their display name, also the sender.

### States

| State                                         | What the button does                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| No shared items                               | No button, as today                                                      |
| Nobody has anything                           | Sends today's `חסרים ל…` message                                         |
| One person                                    | Sends today's missing or covered message                                 |
| Two or more, some taken or all covered        | This message                                                             |
| All that was taken is already bought by a run | Today's message: there is no person line                                 |
| Before the trip, and on its days              | The same message, from the plan card and then the hero                   |
| Ended                                         | No button                                                                |
| Offline                                       | Built from the cached trip; unsaved items left out. No notice of its own |

### Screen reader

When it sends this message the button is `שליחת ״מי מביא מה״ בוואטסאפ`; otherwise it keeps today's label (`he.hero.share`, `he.covered.share`). The label and the message follow the same test, so they can't disagree. New strings go in `he.share.parts`.

## Plan

App only: no API, database or cache change, so older builds aren't affected.

- `features/trip/split.ts`: `whoBrings` stays, for the split's result on screen. A new `everyonesPart(data)` returns each person's brings and buys, the `each` names and what is missing on both lists. `inListOrder` takes the list.
- Missing is `isDone`, as on the trip's card: counting claims alone would call something bought by nobody in particular missing. Anything with a linked expense was bought, in a run or not, and is left out of a person's line.
- A buy item's amount is its `displayQty` (`פחמים (2 ק״ג)`), which `splitItems` drops today. Not on a quantity item, where it's the whole group's: there each person's `×N` shows, as on the lists.
- `lib/share.ts`: `splitMessage` becomes `partsMessage`. `splitItems` and `splitMissingLine` are also shown on screen, so `מי מביא?` is added only in the message. Blank lines get no right-to-left mark, as in `ridesMessage`.
- The place is `meetupTarget`. A point with a pasted link as its text has no name.
- `הכול מכוסה` isn't said while a shared item that isn't saved yet is missing.
- `ShareMissing` picks the message and its label by one test.
- Unchanged: `coveredMessage`, `missingMessage`, the postcard and the `trip-hero-share` id.
- Tests: the message in full, with English names and items; someone who only buys; more than needed; an English trip name (`ל־`); former and pending members; everything bought; one member; over five missing; each kind of place.
