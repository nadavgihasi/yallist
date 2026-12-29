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

The API sends null when no hour is set. With an API from before the hour, the field never arrives and nothing shows.

## Out

The new-trip form, home cards, reminders, several meeting points, and suggesting it for the cars. Also the invite page, which anyone with the link can open: [SPEC.md](../SPEC.md) limits what it shows.

## Design

### The sheet (`meetup.tsx`)

The hour goes **first**, above the place name: below the map it would be off the sheet's first screen. Title and save button stay.

- `TimeField` as in `car.tsx`, label `שעת מפגש · <startsOn, formatShort>`, testID `trip-meetup-time`. Empty, the tile reads `לא חובה`.
- The field is read aloud as `שעת מפגש: 08:00` / `שעת מפגש: לא נבחרה` (digits in `ltr`). `TimeField` says `שעת יציאה` today, so it takes the spoken text as a prop.
- With an hour, a quiet small button `בלי שעה` (`trip-meetup-time-clear`) as in `car.tsx`. It clears the field; `שמירה` saves it.
- A bad place link still disables `שמירה`, also when only the hour changed.

Copy that now covers both: `meetupSubtitle` is `כל המשתתפים יראו את המקום והשעה בראש הטיול ובלשונית ״ניהול״`, and `meetupEmpty` is `איפה ומתי כולם נפגשים, עם ניווט ב־Waze או במפות`.

### The meeting row (`MeetupRow`)

It shows the hour before the trip and on its first day, never after. The hour sits on the caption line, above the place, so a long name (two lines at most) can't push it off.

| Set                  | Caption line                         | Main line   | Button                                                            |
| -------------------- | ------------------------------------ | ----------- | ----------------------------------------------------------------- |
| Place and hour       | `נקודת מפגש · ` **`08:00`**          | the place   | `Waze` / `מפה`                                                    |
| Hour only, organizer | `שעת מפגש`                           | **`08:00`** | `הוספת מקום` (soft, small, `trip-bar-add-place`), opens the sheet |
| Hour only, member    | `שעת מפגש`                           | **`08:00`** | none                                                              |
| Place only           | as today                             | as today    | as today                                                          |
| Neither              | the organizer's add button, as today |             |                                                                   |

- The hour is `itemTitle` in `ink` (the rest of the caption stays `inkMuted`), testID `trip-bar-meetup-time`.
- The row is read as `נקודת מפגש: <place>, בשעה 08:00. פתיחה בלשונית ניהול`, or `שעת מפגש: 08:00. פתיחה בלשונית ניהול`.
- The plan card shows the row when there's a place **or** an hour. With neither, the organizer's `איפה נפגשים?` row stays.
- The today card does the same on the first day. On later days it shows the place without the hour.

### The manage tab (`MeetupSection`)

Set means a place **or** an hour, so members see an hour on its own. Under the title: `בשעה 08:00` (`itemTitle`, `trip-meetup-hour`), then the place and its buttons as today. With no place, only the hour; the organizer adds the place with `עריכה`. The hour stays here after the first day, as the place does.

### The WhatsApp message (`partsMessage`)

The hour gets its own line (`he.share.parts.time`) above the place, so an English name never shares a line with digits. Every line already starts with U+200F; the hour is wrapped in `ltr`.

```
מי מביא מה לכנרת (…):
שעת מפגש: 08:00
נקודת מפגש: Ein Gedi Camping
```

Without a place (or with only a pasted link or map point), the `נקודת מפגש` line is left out and the hour stays. The `ניווט לנקודת המפגש` block is as today.

## Plan

1. API: the column (migration 0035, which may need regenerating if another pull request's migration merges first), `PATCH`, and the trip's data. Ships alone: nothing shows.
2. App: the sheet, the cards and the message.
