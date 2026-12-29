# The message the day before

The evening before, the group chat asks when, where, with whom and who brings what. [The message with everyone's part](send-everyones-part.md) answers the last. The day before, it answers all four.

Third item of the milestone "We leave tomorrow", after [the card](tomorrow-card.md).

## Done when

- On the day before, the message opens with `מחר יוצאים`, then the hour and the place.
- It lists the cars with their leaving times and places.
- The invite is its first link and the map link its last.
- It names up to three missing things, and nobody who has neither an item nor a car.
- It is one tap from the card the day before.

## Rules

- "The day before" is as on the card. Other days send today's message.
- Built on the device from the trip as shown, so it works offline. Unsaved items are left out.
- Any active member can send it, with at least two active members. Alone there is no button.
- People: only those with an item, in joining order, up to six items each, then `ועוד N`.
- Cars: drivers only, up to five, then `ועוד רכב אחד` or `ועוד N רכבים`. Riders, free seats and people without a ride are [the rides message](../../apps/mobile/src/lib/share.ts)'s job.
- A meeting or car place with an address in it, also without `https://`, is never printed, and addresses are cut out of item names, so the invite stays first.
- Something to buy that a person marked as already with them is listed as something they bring, on every day.
- `each` items: up to five names. Missing: up to three.

## The message

```
מחר יוצאים (רביעי, 30.12): קמפינג בכנרת
שעת מפגש: 08:30
נקודת מפגש: חניון חוף דוגית

🚗 הרכב של נועה: 07:00 · ראש פינה
🚗 הרכב של רון: 07:30 · חיפה

דנה: אוהל, כיסאות ×4 · לקנות: פחמים (2 ק״ג)
רון: צידנית
נועה, לקנות: קרח ×2

כל אחד מביא לעצמו: שק שינה, מגבת, פנס
עוד חסר: גזייה, קפה, מלח ועוד 4. מי מביא?

כל הרשימה כאן: https://…/join/…

ניווט לנקודת המפגש:
https://waze.com/ul?q=…&navigate=yes
```

No cars, no hour and no place:

```
מחר יוצאים (רביעי, 30.12): קמפינג בכנרת

דנה: אוהל

כל הרשימה כאן: https://…/join/…
```

English names:

```
מחר יוצאים (רביעי, 30.12): Kinneret Weekend
שעת מפגש: 08:30
נקודת מפגש: Dugit Beach Parking

🚗 הרכב של Alex: 07:00 · Tel Aviv

Alex: Coleman cooler, Gas stove

כל הרשימה כאן: https://…/join/…
```

Every non-empty line starts with U+200F; times and links are wrapped in `ltr`, places in `isolate`. A car with no time or no place drops that part and the `·`; with neither, the line is `🚗 הרכב של נועה`.

## States

| State                                    | The message                                                    |
| ---------------------------------------- | -------------------------------------------------------------- |
| No hour, or no place                     | That line is left out; with no place, the navigation block too |
| Place is only a pasted link or map point | No place line; the navigation block stays                      |
| No cars, or an older API                 | No car block                                                   |
| Nobody has an item                       | No people block; the missing line stays                        |
| Nothing missing                          | No missing line                                                |
| Two members, nothing else set            | Title and invite                                               |
| Offline                                  | Built from the cached trip                                     |

## Out

Sending by itself, reminders, choosing what goes in, riders' names, meals and money.

## Design

### The button

The card's band gets it at its end, styled like the today card's menu link: share icon and `לקבוצה` (`buttonSm`, `ink`, 44px target), testID `tomorrow-share`, read as `שליחת התוכנית למחר בוואטסאפ`. It adds no height and shows with the band, also while the welcome card or the postcard shows.

On that day the lists row loses its round share button, so one button sends one message. The split result's `שליחה לקבוצה בוואטסאפ` sends this message too. The covered postcard's `לקבוצה` stays.

New strings go in `he.share.tomorrow`; item and person lines reuse `he.share.parts`.

## Plan

App only. `tomorrowMessage` in `lib/share.ts` shares its blocks with `partsMessage`; `partsText` picks between them by the day, so the split's result sends the right one too. `derivePlan` says whether the band has the button (`send`). Someone alone has no group, so their lists row keeps its share button.
