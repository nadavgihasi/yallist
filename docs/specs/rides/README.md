# Rides: who goes with whom ("מי נוסע עם מי?")

The first part: offering a car and taking a seat. Built, as [plan.md](plan.md) says.

Changed since this design, and the plan wins: no "עוד N רכבים" cap, the card doesn't open itself after adding a car, nothing fades or turns, riders' names are shown in full, and every toast waits for the API. An English place lines up on the right, beside its pin; an English name that wraps doesn't, so that its "…" shows. After the trip only taken seats are drawn.

No new colors or dependencies. Two new paths in `components/Icon.tsx`, both Lucide: `car` and `chevronDown`.

```
car: ['M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2', 'M9 17h6']
CIRCLES.car: [{cx:7,cy:17,r:2},{cx:17,cy:17,r:2}]
chevronDown: ['M6 9l6 6 6-6']     // up = the same icon rotated 180°
```

## 1. Where and when

Before the trip and on its days the card shows only once the ride row above it is tapped ([before-trip.md](../before-trip.md), [today.md](../meals/today.md)). What follows is how it looks after the trip, where it shows only for someone in a car with a rider (for its fuel), closed, under the recap card ([trip-recap.md](../trip-recap.md)).

- New `features/trip/RidesCard.tsx`.
- Phone and tablet: in the trip screen, right after `{!desktop && !compact && hero}` (after `JoinedPrompt` and hero, above the tabs). Page gap stays `COLUMN_GAP`.
- Desktop: in the side column, right under `{hero}`.
- Phone money tab (`compact`): hidden, like the hero.
- Phone's pinned bar: unchanged; the card scrolls away with the hero.
- Shown when: there is at least one car, **or** (the trip hasn't ended **and** active members ≥ 2). After the trip: only when my car has a rider.
- After the trip (`countdown().phase === 'after'`): read-only.
- During the trip: fully editable.
- A car belongs to an active member. A driver who leaves or is removed: their car is deleted. A rider who leaves or is removed: their seat is freed.

## 2. Compact by default

The card is **collapsed to one row** (78–96px) whatever the number of cars, so the packing list stays the main thing. Tapping the header row expands the cars inline.

- `open` state lives in the trip screen (next to `filter`), default `false`. It survives tab switches and is not persisted.
- After my own "add car" is sent, set `open = true`.

## 3. Layout

### Card

`Card` with `gap={space[3]}` and `style={{ padding: space[4] }}`.

**Header row** (`flexDirection: row`, `alignItems: center`, gap `space[2]`, `minHeight: space.touch`):

- `Icon car` 24, `inkMuted`. Hidden when window width < 360.
- Texts (`flex: 1, minWidth: 0`):
  - title: `type.itemTitle`, `ink`, `accessibilityRole="header"`.
  - status: `type.caption`, `inkMuted`, `numberOfLines={2}`.
- End, one of:
  - Undecided, a free seat exists, collapsed: `PillButton variant="soft" size="sm"` "בחירה" (expands).
  - Otherwise, with cars: `Icon chevronDown` 20 `inkMuted` in a 44×44 box; rotated 180° when open.
  - No cars: `PillButton variant="soft" size="sm"` "יש לי רכב" (opens the sheet). No toggle.
- With cars, the whole row is one `Pressable` (pressed opacity 0.75). "בחירה" is drawn inside it as a visual only (not a nested button); the row is the single control.

### Car tile (not a nested Card)

`View`: `backgroundColor: colors.ground`, `borderRadius: radius.input`, `padding: space[3]`, `gap: space[2]`, `borderWidth: 2`, `borderColor: 'transparent'`.
**My car** (I drive it or sit in it): `backgroundColor: primaryTint`, `borderColor: primary`.

1. Driver row (`alignItems: flex-start`, gap `space[2]`):
   - `Avatar` `avatarSize.md` (32).
   - Name: `type.itemTitle`, `ink`, `numberOfLines={2}`, wrapped in `isolate()`. Me: "אני".
   - Details (only if set): a wrapping row, `columnGap: space[3]`, `type.caption`, `inkMuted`: `Icon pin` 14 + place (`isolate`, `numberOfLines={2}`); `Icon clock` 14 + time `ltr('09:00')` (24h, leading zero, as stored).
2. Seats row (`flexWrap: wrap`, `alignItems: center`, `justifyContent: space-between`, gap `space[2]`):
   - Circles (`flex: 1 1 120`, wrap, gap `space[1]`): one per offered seat. Taken: `Avatar size={avatarSize.xs} ring={false}`. Free: 24px circle, 2px dashed `inkMuted`, no fill. Taken first, in joining order. At 320px 8 circles wrap to two lines.
   - Button at the end (`marginStart: auto`), `PillButton size="sm"`.
3. Riders line, only when someone is seated: "ברכב: נועה, יונתן ו־Maya", `type.caption`, `inkMuted`, `numberOfLines={2}`. Me: "אני".

Tile button:

| Situation                             | Label                          | Variant |
| ------------------------------------- | ------------------------------ | ------- |
| My car (I drive)                      | "עריכה", icon `pencil` 16      | `card`  |
| I drive, someone else's car           | none                           |         |
| My seat is here                       | "ביטול המקום"                  | `card`  |
| Free seat; I'm undecided or on my own | "אני בפנים"                    | `soft`  |
| Free seat; I sit in another car       | "מעבר לכאן"                    | `soft`  |
| Full, not mine                        | "מלא", `disabled` (opacity .4) | `soft`  |
| After the trip                        | none                           |         |

### Order and cap

- Cars in creation order (`createdAt`, then id). Never re-sorted, so a tap doesn't move the row under the finger.
- More than 4 cars: show the first 3, plus my car if it isn't among them, then `PillButton variant="quiet" wide` "עוד 3 רכבים · 6 פנויים". Tapping shows all. Closing the card resets the cap.

### Footer (expanded, not after the trip)

In this order:

1. "בלי הסעה: …" (`caption`, `inkMuted`): **all** active members who aren't driving, seated or on their own; me first as "אני"; wraps freely. Hidden when nobody.
2. If someone is on their own: "מגיעים לבד: …", same style. (Without this line, marking "אגיע לבד" makes a person vanish.)
3. Buttons row (`flexWrap`, gap `space[2]`, each `flexGrow: 1`, size `md`):
   - Not driving: "יש לי רכב" (`soft`, `Icon car` 18 `primaryStrong`).
   - Undecided: also "אגיע לבד" (`quiet`).
   - On my own: also "בעצם רוצה טרמפ" (`quiet`), which returns me to undecided.
   - Driving: no buttons.
4. Driving and 2+ cars: hint (`caption`, `inkMuted`) "כדי לנסוע עם מישהו אחר, מוחקים קודם את הרכב שלך."

## 4. States (status line)

`n` = people with no ride (includes me if undecided); `free` = free seats across all cars.

**Group headline `H`:**

- `n = 0`: "כולם מסודרים"
- `n ≥ 1`: `missing(n)` = "חסר טרמפ אחד" / "חסרים {n} טרמפים"

| State                   | Status line                                                       |
| ----------------------- | ----------------------------------------------------------------- |
| No cars (empty)         | "באים עם רכב? מציעים מקומות" + button "יש לי רכב"                 |
| Undecided, `free > 0`   | "{H} · מקום פנוי אחד" / "{H} · {free} פנויים"                     |
| Undecided, `free = 0`   | "{H} · אין מקום פנוי"                                             |
| Driving, nobody yet     | "הרכב שלך · מקום פנוי אחד" / "הרכב שלך · {seats} פנויים"          |
| Driving, some taken     | "הרכב שלך · {taken} מתוך {seats} תפוסים" (full: "הרכב שלך · מלא") |
| Seated                  | "ברכב של {driver}"                                                |
| On my own               | "אגיע לבד · {H}"                                                  |
| Everyone sorted         | covered by `H`; driving/seated keep their own line                |
| Full car                | tile only: "מלא" disabled                                         |
| After the trip, I drove | "הרכב שלך"                                                        |
| After, I rode           | "ברכב של {driver}"                                                |
| After, otherwise        | "רכב אחד" / "{n} רכבים"                                           |

**Sending:** no spinner. All changes go through `useTripAction`: shown at once (seat fills, button flips to "ביטול המקום"), queued offline like other changes, rolled back if refused. After a refusal, refetch the trip so the card is fresh. The sheet closes as soon as save is pressed.

One state per person: `joinCar` moves me from any seat or "on my own". Offering a car clears my seat or "on my own". Deleting a car leaves its riders undecided.

## 5. Offer / edit sheet

Route `trips/[tripId]/car` (register with `options={sheet}` in `_layout.tsx`), using `Sheet`. Edit mode when I already drive. If the trip has ended, close it.

Title: new "יש לי רכב", edit "הרכב שלי". Body gap 20 (default). No autofocus, so the keyboard doesn't cover the form.

1. **Seats.** Label (`fieldStyles.label`) "כמה מקומות פנויים?" + hint (regular, `inkMuted`) "בלי המקום שלך". Stepper styled exactly like `ClaimStepper` (44 high, `primaryTint`, `alignSelf: flex-start`; plus at start, minus at end). Range `max(1, taken)`…8, default 3; disabled button at opacity .3.
   - At the minimum with riders, hint under it (`caption`, `inkMuted`): "מקום אחד כבר תפוס, אז אי אפשר פחות" / "{taken} מקומות כבר תפוסים, אז אי אפשר פחות".
2. **Place.** `TextField` label "מאיפה יוצאים?", hint "לא חובה", placeholder "למשל: תל אביב", `maxLength={40}`, trimmed; empty = none. Enter saves.
3. **Time.** New `components/TimeField.tsx` + `TimeField.web.tsx`, copies of `DateField` (same tile, `clock` icon 20). Native: `DateTimePickerAndroid` `mode: 'time'`, `is24Hour: true`. Web: `<input type="time">`. Label "שעת יציאה · {start date as `formatShort`}"; value "09:00" or "לא חובה" (`inkMuted` when unset); picker opens at 09:00. When set, under it a `PillButton variant="quiet" size="sm"` "בלי שעה" clears it.
4. When I'm seated (new only): `caption` "המקום שלך ברכב של {driver} יתפנה."

Footer: `PillButton size="lg" wide` "הוספת הרכב" / "שמירת השינויים". Never disabled: every value is valid by construction. Edit mode adds `PillButton variant="danger" wide` "מחיקת הרכב".

**Delete confirmation** replaces the footer (same pattern as deleting an expense):

- "למחוק את הרכב?" (`itemTitle`)
- `caption`: 0 riders "אפשר להציע רכב שוב בכל רגע." · 1 "אדם אחד יחזור להיות בלי הסעה." · n "{n} אנשים יחזרו להיות בלי הסעה."
- "כן, למחוק" (`danger`), "ביטול" (`quiet`).

## 6. Toasts (`showToast`)

| Event                            | Text                                 | Tone    |
| -------------------------------- | ------------------------------------ | ------- |
| Joined or moved (on API success) | "יש לך מקום ברכב של {driver}"        | success |
| Cancelled my seat                | "המקום התפנה"                        | neutral |
| Added car                        | "הרכב שלך ברשימה"                    | success |
| Saved edit                       | "הרכב עודכן"                         | success |
| Deleted car                      | "הרכב נמחק"                          | neutral |
| Join refused, full (409)         | "הרכב התמלא"                         | error   |
| Join refused, car gone (404)     | "הרכב כבר לא ברשימה"                 | error   |
| Lowering seats refused (409)     | "בינתיים נתפסו עוד מקומות, בדקו שוב" | error   |
| Anything else                    | `he.errors.failed`                   | error   |

"אגיע לבד" and its undo: no toast; the card shows it.

## 7. Copy (`he.rides`)

```ts
rides: {
  title: 'מי נוסע עם מי?',
  empty: 'באים עם רכב? מציעים מקומות',
  offer: 'יש לי רכב',
  choose: 'בחירה',
  join: 'אני בפנים',
  move: 'מעבר לכאן',
  cancelSeat: 'ביטול המקום',
  full: 'מלא',
  edit: 'עריכה',
  onOwn: 'אגיע לבד',
  wantRide: 'בעצם רוצה טרמפ',
  allSorted: 'כולם מסודרים',
  missing: (n) => (n === 1 ? 'חסר טרמפ אחד' : `חסרים ${n} טרמפים`),
  free: (n) => (n === 0 ? 'אין מקום פנוי' : n === 1 ? 'מקום פנוי אחד' : `${n} פנויים`),
  myCar: 'הרכב שלך',
  taken: (k, n) => (k === n ? 'מלא' : `${k} מתוך ${n} תפוסים`),
  inCarOf: (name) => `ברכב של ${isolate(name)}`,
  riders: (names) => `ברכב: ${names}`,
  cars: (n) => (n === 1 ? 'רכב אחד' : `${n} רכבים`),
  moreCars: (n, free) => `${n === 1 ? 'עוד רכב אחד' : `עוד ${n} רכבים`}${free === 0 ? '' : ` · ${he.rides.free(free)}`}`,
  noRide: (names) => `בלי הסעה: ${names}`,
  ownWay: (names) => `מגיעים לבד: ${names}`,
  deleteFirst: 'כדי לנסוע עם מישהו אחר, מוחקים קודם את הרכב שלך.',
  sheet: {
    newTitle: 'יש לי רכב', editTitle: 'הרכב שלי',
    seats: 'כמה מקומות פנויים?', seatsHint: 'בלי המקום שלך',
    atMin: (k) => (k === 1 ? 'מקום אחד כבר תפוס, אז אי אפשר פחות' : `${k} מקומות כבר תפוסים, אז אי אפשר פחות`),
    place: 'מאיפה יוצאים?', optional: 'לא חובה', placePlaceholder: 'למשל: תל אביב',
    time: (date) => `שעת יציאה · ${date}`, clearTime: 'בלי שעה',
    leavesSeat: (name) => `המקום שלך ברכב של ${isolate(name)} יתפנה.`,
    add: 'הוספת הרכב', save: 'שמירת השינויים',
    delete: 'מחיקת הרכב', confirmTitle: 'למחוק את הרכב?',
    confirmText: (n) => (n === 0 ? 'אפשר להציע רכב שוב בכל רגע.' : n === 1 ? 'אדם אחד יחזור להיות בלי הסעה.' : `${n} אנשים יחזרו להיות בלי הסעה.`),
    confirmDelete: 'כן, למחוק', cancel: 'ביטול',
  },
}
```

## 8. Screen readers

- Header row (with cars): `button`, label "מי נוסע עם מי? {status}", `accessibilityState={{ expanded }}` (`aria-expanded` on web).
- Each tile is a group, label: "הרכב של {driver}, {יציאה מ{place}}, {בשעה 09:00}, {k} מתוך {n} מקומות תפוסים" (omit unset parts; my car: "הרכב שלך, …"). Seat circles are hidden from screen readers; the riders line is read.
- Tile buttons: "הצטרפות לרכב של {driver}" · "מעבר לרכב של {driver}" · "ביטול המקום ברכב של {driver}" · "הרכב של {driver} מלא" (disabled) · "עריכת הרכב שלך".
- Stepper: "מקום אחד יותר" / "מקום אחד פחות"; the number: "{n} מקומות פנויים", `aria-live="polite"`.
- Time tile: "שעת יציאה: {09:00 | לא נבחרה}".
- Focus stays on the pressed tile's button when its label changes.

## 9. testIDs

`rides-card`, `rides-toggle`, `rides-status`, `rides-offer` (empty state and footer), `rides-car-{driverId}`, `rides-join-{driverId}` (also move and full), `rides-leave-{driverId}`, `rides-edit`, `rides-own`, `rides-want`, `rides-more`, `rides-no-ride`, `car-seats-plus`, `car-seats-minus`, `car-seats-count`, `car-place`, `car-time`, `car-time-clear`, `car-save`, `car-delete`, `car-delete-confirm`, `car-delete-cancel`.

## 10. Motion

- Expand: the cars fade in over `motion.fast` (150ms, `easing.out`); the chevron rotates in the same time. No height animation. Collapse is instant.
- Seat changes: no animation.
- Reduced motion (`useReducedMotion`): no fade, no rotation animation.

## 11. 320px

- Car icon in the header hidden (< 360).
- Status, names and places wrap to two lines; then ellipsis.
- Seat circles wrap; the tile button drops to its own line at the end if needed.
- Footer buttons share a row, wrapping if they don't fit.

## 12. Sending the rides to the group

The last thing in the open card's footer, for every member until the trip ends: `PillButton` `quiet` `sm`, start-aligned, share icon 16, "שליחת ההסעות בוואטסאפ", testID `rides-share`. It opens WhatsApp with each car (driver, free seats, place, time), who has no ride (up to 5 names) and the invite link; `ridesMessage` in `lib/share.ts` has the wording. The last line asks for what is missing: taking a seat, offering another car when all are full, or neither. Riders and people on their own aren't listed, to keep it short; the card shows them.

## 13. Notes for the build

- The trip payload changes shape: update `CACHE_SHAPE`.
- Nothing from the "left out" list: no way back, people without phones, seating others, stops, maps, approvals, notifications, cargo, fuel (splitting a car's fuel came later: [fuel.md](fuel.md)).
