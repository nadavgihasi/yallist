# Add the trip to a calendar

The dates, the place and the hour can't leave the app, so people type them into their calendar by hand.

## Done when

One tap, by any member, opens a filled-in event in Google Calendar, on the web and on the phone, with no new dependency.

## Rules

- A link to `https://calendar.google.com/calendar/render?action=TEMPLATE`, built by a pure function in the app.
- An all-day event over all the trip's days. Google's end date is the day after the last one.
- The title is the trip's name.
- The location is where the group sleeps, if that is set ([stay-details.md](stay-details.md)), and otherwise the meeting place. A pasted map link or a point goes in the description: a calendar can't search for it.
- The description has the meeting hour and place, the check-in hour, and a link to the trip for its members. Never the invite link, the note about the booking, phone numbers or money: calendars are often shared.
- Not shown once the trip is over.
- Moving the trip doesn't move the event. The app doesn't say otherwise.

## Out

A calendar file for Apple's calendar, syncing, reminders, and an event for each meal or car.

## Design

### Where

One button, in the ניהול tab, directly under the meeting and stay sections and above the album: the tab that holds
when and where. Not on the plan or today card: they are dense, and this is done once. Not on the invite sheet.
Before and during the trip, organizers and members alike; once the trip is over it isn't drawn.

### The button

- `PillButton`, `variant="soft"`, `wide`, label `הוספה ליומן Google`, `testID="trip-calendar"`. The label says which
  calendar, so an Apple user isn't surprised. Icon: the existing `calendar`, 18px, `primaryStrong`.
- Accessibility label: `הוספת הטיול ליומן Google`.
- The tap calls `openLink(url)` at once (new tab on web, the Calendar app or browser on the phone). No sheet, toast
  or loading state: the URL is built from the saved trip, so it also builds offline (Google itself needs a network).

### The event

| Parameter  | Value                                                                                  |
| ---------- | -------------------------------------------------------------------------------------- |
| `text`     | the trip's name                                                                        |
| `dates`    | `YYYYMMDD/YYYYMMDD`, the second the day after `endsOn`                                 |
| `location` | the stay place if set, else the meeting place; left out if that one is a link or point |
| `details`  | the lines below, joined by `\n`; an unset one is left out                              |

```
שעת מפגש: 08:00
נקודת מפגש: חניון עין גדי
ניווט לנקודת המפגש: https://…
כניסה ללינה: 15:00
ניווט ללינה: https://…
לטיול ב־Yallist: https://<web>/trips/<id>
```

- Each line starts with U+200F; hours are wrapped in `ltr`; a URL ends its line.
- The `ניווט` lines appear only for a pasted link or a map point (the same links the app's buttons open).
- The trip link is the members' page, built on the same web origin as `tripInviteUrl`. Never `/join/…`.
- The builder takes only name, dates, the two places, the point, the two hours and the id, so the note, money and
  phone numbers can't get in. A test builds it from a trip with a note and expects none of it in the URL.

### States

| State                      | Event                                                        |
| -------------------------- | ------------------------------------------------------------ |
| Nothing set                | name, all days, the trip link; no location                   |
| No stay fields (older API) | meeting place and hour only                                  |
| Stay is a map link         | no location; `ניווט ללינה` in the details                    |
| Long or English names      | encoded as they are, never cut                               |
| One day                    | `dates` ends on the next day, across a month or year as well |
| Trip over                  | no button                                                    |

At 320px the label is one line in a full-width button.
