# Rides: "+N with me" (באים איתי)

Adds to [the rides design](README.md): a member says how many people without the app (kids, a partner) come with them. **Built** ([plan](companions-plan.md)), except §10. Not yet checked on Android.

## 1. Rules

- `N` is 0–7, no names. It belongs to the person, whatever their ride, can be set before there are cars, and stays when a car goes away.
- A member **needs `1+N` seats**. Every count on the card, in the status and in WhatsApp is in seats.
- Seated: takes `1+N`, never split between cars. No ride: counts `1+N` in "חסרים". On their own way: shown, not counted.
- Driver: their `N` takes none of the offered seats, but is shown.
- Not enough free seats: joining, moving or raising `N` is refused and nothing changes. A driver can't offer fewer seats than are taken.
- After the trip: read-only.

## 2. Setting it

The same block also sits under my row in the manage tab ([headcount](../headcount.md)). In the rides card it is **right under the header**, above the cars, so it is read before the first "אני בפנים". It shows when the card is open, or has no cars (there is nothing to open). A collapsed card with cars doesn't change.

- **`N = 0`:** a text button, `plus` 16 + "יש איתי עוד מישהו" (`buttonSm`, `primaryStrong`, no fill, start-aligned, 44 high). It echoes "יש לי רכב", and costs someone who comes alone one quiet line. A tap sets `N = 1`, shows the stepper and focuses its plus; in a full car it stays 0 and focuses the note that says why.
- **`N ≥ 1`:** a row: "באים איתי" (`itemTitle`, `ink`) over "בלי האפליקציה" (`caption`, `inkMuted`), and at the end the stepper: `StepButton` + `stepperStyles` from `ClaimStepper.tsx`, as in `car.tsx` (44 high, `primaryTint`, plus at the start).
- Range 0–7; a disabled button is at opacity .3. Back at 0, the stepper stays until the trip screen is left, so the control doesn't vanish under the finger.
- Under the row, `caption` `inkMuted`, at most one of:
  - Seated and the car has no free seat (plus disabled): "ברכב של {driver} אין עוד מקום".
  - Driving and `N ≥ 1`: "לא על חשבון המקומות שהצעת ברכב".
- Not in the offer sheet: one control, and it works without a car.

## 3. Cars

### Seat circles

One circle per offered seat, as now. A rider with `N ≥ 1` is **one capsule**: `flexDirection: row`, `gap: space[1]`, `radius.pill`, filled with their avatar color (`primary` if none). Inside: their `xs` avatar, then `N` slots of `avatarSize.xs` with a person icon 14 (`ink`; `onPrimary` on `primary`). It is exactly as wide as `1+N` circles.

- The fill and the riders line say whose they are. Free seats stay dashed circles, outside.
- The capsule is one item, so it wraps whole. The largest, 8 seats (220px), fits a 320px tile (about 228px).
- New path in `Icon.tsx`, Lucide `user`: `['M5 21a7 7 0 0 1 14 0']`, `CIRCLES.user: [{cx:12,cy:8,r:4}]`.

Tried as mocks and dropped: a dot in each slot (doesn't read as people), and separate colored circles (two people with one color run together).

### Names

`named(name, n)` = `isolate(name)`, and if `n ≥ 1`, a space and `ltr('+n')`. Both isolates are needed: an English name and "+2" must not reorder each other. Used in the riders, no-ride and own-way lines: "ברכב: נועה +2, יונתן ואני +1".

In the driver's row "+N" is **its own `Text`** beside the name (`flexShrink: 0`, gap `space[1]`; the name `flexShrink: 1`), so a name cut at two lines never takes the count with it. A long English name gets `writingDirection` by `startsLtr`; when it wraps, its lines start on the left of their box, because lining them up on the right pushes the "…" out of view.

### The tile button

With `need = 1+N` and the car's `free`:

| Situation                           | Shows                                                                                        |
| ----------------------------------- | -------------------------------------------------------------------------------------------- |
| `free ≥ need`, undecided or own way | "אני בפנים", or "אני בפנים +2"                                                               |
| `free ≥ need`, seated elsewhere     | "מעבר לכאן", or "מעבר לכאן +2"                                                               |
| `0 < free < need`                   | no button; in its place, end-aligned, 44 high, `caption` `inkMuted`: "אין כאן מקום ל־{need}" |
| `free = 0`, not mine                | "מלא", disabled, as now                                                                      |
| My seat is here                     | "ביטול המקום", or "ביטול המקומות" when `N ≥ 1`                                               |
| My car                              | "עריכה", as now                                                                              |

The reason is plain text, not a dimmed button, so it is readable before any tap. "+2" is `ltr`.

## 4. Status and footer

Seats, with `waiting` = the sum of `1+N` over those with no ride:

| State                           | Status                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| Group headline                  | "כולם מסודרים" / "חסר טרמפ אחד" / "חסרים {waiting} טרמפים"                                          |
| Undecided or own way            | as now, with that headline                                                                          |
| Seated, `N = 0`                 | "ברכב של {driver}"                                                                                  |
| Seated, `N ≥ 1`, before the end | "{need} מקומות ברכב של {driver}" (the count first: a cut line loses the name's end, not the number) |
| Driving                         | "הרכב שלך · {taken} מתוך {seats} תפוסים", in seats; "מלא" when `taken ≥ seats`                      |
| No cars, after the trip         | as now                                                                                              |

- "בחירה" in the collapsed header only if some car has `free ≥ need`; otherwise the chevron.
- Own-way line: "מגיעים לבד: אני +2". The footer buttons don't change.

## 5. Driver's sheet

- Seats hint when `N ≥ 1`: "בלי המקום שלך ושל מי שאיתך". At 0, as now.
- A new car starts at `max(1, 3 − N)`.
- `atMin` and the minimum use seats taken. The delete confirmation counts `1+N` per rider: they are all people.
- "leavesSeat" when `N ≥ 1`: "המקומות שלכם ברכב של {driver} יתפנו."

## 6. WhatsApp (`ridesMessage`)

- `🚗 הרכב של Maya +2: יש 2 מקומות פנויים` (the count before the colon, `ltr`).
- `בלי הסעה: אבי +1, Maya +2 ויונתן`. Still 5 names; the "ועוד" number is the rest's seats.
- Ending: nobody waiting, as now. Some car has room for some waiting member's `1+N`: "בוחרים מקום". Free seats but none fits anyone: "אין רכב עם מספיק מקומות ביחד. יש עוד רכב?" + "מציעים מקומות". No free seat: as now.

## 7. States

| State                                              | What happens                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| No cars                                            | Header as now, then the button or stepper of §2.                                                 |
| One active member, no cars                         | The card stays hidden; it is set from the manage tab ([headcount](../headcount.md)).             |
| `N` fits no car                                    | Tiles say why; "יש לי רכב" and "אגיע לבד" stay.                                                  |
| After the trip                                     | No button, stepper or reasons. "+N" and capsules stay.                                           |
| Offline or waiting                                 | Shown at once (`useTripAction`), queued, no spinner. Each tap sends the number, not a step.      |
| Join, move or raise refused                        | Rolled back, trip refetched, error toast "אין מספיק מקום ברכב" ("הרכב התמלא" stays for `N = 0`). |
| More taken than seats (an old API during a deploy) | Draw all who are in, "מלא", free is 0.                                                           |
| API sends no `companions`                          | No button, stepper or "+N"; the card is as today.                                                |

Toasts when `N ≥ 1`: "יש לכם מקום ברכב של {driver}", "המקומות התפנו". Changing `N` has no toast.

## 8. Accessibility and testIDs

- Add button: label "יש איתי עוד מישהו בלי האפליקציה". Stepper: "להוסיף אדם שבא איתי" / "להוריד אדם שבא איתי"; the number: "באים איתי: {n}", `aria-live="polite"` only where it was last pressed ([headcount §7](../headcount.md)).
- Capsules are hidden with the circles. Name lines are read as "נועה ועוד 2", through their `accessibilityLabel`; so is the driver in the tile label. "{k} מתוך {n} מקומות תפוסים" counts seats.
- "אני בפנים +2" is labelled "הצטרפות לרכב של {driver}, {need} מקומות"; move likewise. The no-room text is read as written.
- testIDs: `rides-companions-add`, `rides-companions-plus`, `rides-companions-minus`, `rides-companions-count` (in the manage tab, `people-companions-*`), `rides-noroom-{driverId}`.

## 9. Notes for the build

- Store it on the membership: `trip_members.companions`, nullable integer, no default (`trip_rides` has no row for someone undecided). A migration of its own additive column.
- Payload: `rides.companions`, `{ [userId]: n }`, active members, nonzero only; `{}` when nobody. Update `CACHE_SHAPE`.
- `PUT /trips/:tripId/rides/companions` `{ count }`, in `transact`, lock order members → car → riders. When seated, `lockCar` and count the others. `takeSeat`, `offerCar` and `seatsTaken` sum `1+coalesce(companions, 0)`. Log `companions_changed`; no notification for now.
- Older app builds draw one seat per rider, so they can offer a seat that isn't there; the API refuses it with their "הרכב התמלא".
- Tests: two parties racing for the last seats; raising `N` against a join.

## 10. Later: managing someone else

Any member adds, moves or takes out a member who has no ride or is seated, and sets their number. Not drivers, nor those on their own way. Recommendation: tap their name (in "בלי הסעה" or under a car) to open a sheet with this stepper and the cars. To leave room now: the server's seat and companion functions take the member's id apart from the actor's (`/rides/mine` and `/rides/companions` pass both as me; the later route is `/rides/:userId`), and the stepper takes a number and a callback, not "me". The log already has `actor`; the person moved should be told.
