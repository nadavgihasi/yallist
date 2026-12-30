# Where we sleep

The address of the cabin, the hours to come and go, and the booking number are looked up in the chat, usually from the road. They belong on the trip.

## Done when

- An organizer writes where the group sleeps: an address or a map link, a check-in hour, a check-out hour, and a note. Each works without the others, and each can be cleared.
- Every member sees it, with one tap to Waze.
- An app from before it never clears it. A copied trip doesn't have it.

## Rules

- Four nullable columns on `trips`: `stay_place` (the rules and length of `meetup_text`), `stay_check_in` and `stay_check_out` (`HH:MM`, wall clock, on the first and the last day), and `stay_note` (up to 500 characters, line breaks kept).
- The same permission as the meeting place: organizers write, members read. It goes with `PATCH /trips/:tripId`. Left out, a field stays; null clears it.
- The note can hold a door code. So it is only in the trip's own data: never on the invite page, the picture, the activity log, a realtime event or a WhatsApp message the app writes.
- A link in the note opens with a tap only when it goes to a known booking site, as the album does. Any other text can be selected and copied.
- Independent of the meeting place. Neither fills the other.

## Out

Several places to sleep in one trip, who sleeps in which room, the price (it is an expense), photos and files, and reminders.

## Design

### Where it shows

| Where                    | When                    | Who sees it                 | Row's hour                             |
| ------------------------ | ----------------------- | --------------------------- | -------------------------------------- |
| ניהול tab, `StaySection` | before, during, after   | all; unset: organizers only | both, with their dates                 |
| Plan card, `StayRow`     | the evening before only | all, when a place is set    | check-in                               |
| Today card, `StayRow`    | every trip day          | all, when a place is set    | first day check-in, last day check-out |

The plan card gets the row only on the eve: that is when the address is looked up, and earlier it is one more row
on a dense card. Neither card asks to add a place, and neither shows the note. A one-day trip shows check-in.

### The section (under `MeetupSection`)

Reuses `Section`: title `איפה ישנים`, icon `pin`, `sheet: 'stay'`, `id="trip-stay"`. Set means any of the four.

- Unset, organizers: hint `כתובת, שעות כניסה ויציאה והערה`; add button read as `הוספת מקום לינה`.
- Edit button read as `עריכת מקום הלינה`.
- Set, in order, each only if set: the place (`text`, `ltr` style when `startsLtr`, selectable, no line limit,
  `trip-stay-place`; a map link reads `מיקום במפה`); the hours (`itemTitle`, `trip-stay-hours`), one line each:
  `כניסה 15:00 · <startsOn, formatShort>`, `יציאה 11:00 · <endsOn>`; then the Waze / maps buttons exactly as
  `MeetupSection` draws them (`trip-stay-waze`, `-maps`, `-link`), from `meetupTarget`/`meetupLinks` with no point;
  then the note (`body`, `ink`, `selectable`, line breaks kept, all of it, `trip-stay-note`).
- A link in the note to a booking host is underlined `primaryStrong`, `accessibilityRole="link"`, and opens with
  `openLink`. Hosts (with the album's https rules): booking.com, www.booking.com, secure.booking.com, airbnb.com,
  www.airbnb.com, he.airbnb.com, www.airbnb.co.il, abnb.me, www.agoda.com. Other links stay plain text.

### The row

Built like the `bare` `MeetupRow` (extract its layout, don't copy it). Caption `לינה`, plus ` · כניסה 15:00` or
` · יציאה 11:00` (the hour part `itemTitle`, `ink`); main line the place, two lines at most. Button `Waze` / `מפה`
with labels `ניווט ב־Waze למקום הלינה` / `פתיחת מקום הלינה במפה` (`stay-bar-waze`, `stay-bar-map`).
The rest of the row opens the ניהול tab: `stay-bar`, read as `לינה: <place>, כניסה בשעה 15:00. פתיחה בלשונית ניהול`.
It follows the meeting row, told apart by its caption. With hours or a note but no place, there is no row.

### The sheet (`trips/[tripId]/stay`, pattern of `meetup.tsx`)

Title `איפה ישנים`, subtitle `כל המשתתפים יראו את זה בלשונית ״ניהול״`. In order:

1. `TextField` `כתובת או שם המקום`, hint `או קישור מ־Google Maps או Waze`, placeholder `צימר הגפן, ראש פינה`,
   error `he.links.badMeetup`, `trip-stay-name`. No map.
2. Two `TimeField`s side by side, stacked below 360px: `כניסה · <date>` (`trip-stay-check-in`) and `יציאה · <date>`
   (`trip-stay-check-out`); empty reads `לא חובה`; spoken `שעת כניסה: 15:00` / `שעת כניסה: לא נבחרה` (same for
   `יציאה`). Under each, once set, quiet `sm` `בלי שעה` (`…-clear`, read as `בלי שעת כניסה` / `בלי שעת יציאה`).
3. `TextField` multiline, 4 lines growing to 8, `maxLength` 500: `הערה`, hint
   `קוד לדלת, מספר הזמנה, איך מוצאים. רק מי שבטיול רואה`, `trip-stay-note-field`.
   Footer `שמירה` (`trip-stay-save`), disabled for a bad link. Only changed fields are sent; an emptied one as null.

### States

| State                                                               | Section                          | Rows                           |
| ------------------------------------------------------------------- | -------------------------------- | ------------------------------ |
| Nothing set                                                         | organizer's add row; member none | none                           |
| Hours or note only                                                  | what is set, no map buttons      | none                           |
| Map link only                                                       | `מיקום במפה` and `פתיחת המיקום`  | `מיקום במפה` with `מפה`/`Waze` |
| Long or English address                                             | wraps in full                    | two lines, cut at its own end  |
| API without the fields                                              | hidden, organizers too           | none                           |
| Offline / refused                                                   | shown at once / rolled back      | same                           |
| At 320px the row drops its pin icon and the section's buttons wrap. |
