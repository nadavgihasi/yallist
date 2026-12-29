# Before the trip: one plan card

Before the trip's days, the meeting place row, `ReadinessHero`, `RidesCard` and `MealsCard` push the tabs to about 728 of
844px. One `PlanCard`, built like [the today card](meals/today.md), replaces the four. App only, no API or cache change.

**When:** `now < startsOn`; on and after the trip's days nothing changes. Dates are `notNull`, so there is no "no dates" state.
**Where:** under the dates and the welcome card (desktop: top of the side panel). For an organizer only row 1 differs.

**Anatomy:** `Card`, padding 0 with `space[2]` top and bottom, gap `space[2]`, `testID plan-card`. No band (the sky band
means "we're out") and no dividers. Rows: min height 44, sides `space[4]`, icon 20 `inkMuted`, first line `itemTitle`
`ink`, second `caption` `inkMuted`, and at the end a soft `sm` pill, `chevronEnd` 16 where it leads elsewhere, or `chevronDown` 20 where it opens in place. Below 360 the icons go,
the pin too. A row and a button beside it are siblings, never nested.

## Rows, in order

**1. Place** (`MeetupRow bare`): `נקודת מפגש` over the place, with `Waze` / `מפה`. Tapping the place opens ניהול, as today.
No place: organizer gets `איפה נפגשים?` with pill `הוספה` (`trip-bar-add-meetup`, opens the meetup sheet, label
`הוספת נקודת מפגש`). Member: no row.

**2. Lists** (icon `bag`):

| State         | First line          | Second line                  | Tap                            |
| ------------- | ------------------- | ---------------------------- | ------------------------------ |
| No items      | `עוד אין פריטים`    | `מוסיפים מה להביא ומה לקנות` | ציוד tab                       |
| Only personal | `כל אחד מביא לעצמו` |                              | my own list                    |
| Missing       | `חסרים 21`          | `להביא: אוהלים, קפה ועוד 9`  | that list, filtered to missing |
| All covered   | `הכול מכוסה`        |                              | ציוד, shared (else קניות)      |

- Mine: `אצלך 3` (`itemTitle` `brandStrong`), its own 44 target beside the row (`trip-hero-mine`), as the hero's does today.
- Share: the hero's 44 round button at the end, only when something is shared. Keep the three `trip-hero-*` testIDs.
- Names come from the list that misses more, one line, `fitNames` (18 characters; 12 below 360, in the desktop panel and with a label). Its `להביא:` / `לקנות:`
  shows only when both lists miss something, and not below 360, where it's only read out. `ועוד N` is its own text, never cut.

**3. Rides** (icon `car`): the words of the today card's ride row (`todayRide` with `firstDay`).

| State                  | First line        | Second line                      | End         |
| ---------------------- | ----------------- | -------------------------------- | ----------- |
| No cars                | `מי נוסע עם מי?`  | `באים עם רכב? מציעים מקומות`     | `יש לי רכב` |
| Nothing said           | `עוד אין לך הסעה` | `חסרים 2 טרמפים · 3 פנויים`      | `בחירה`     |
| Nothing said, all full | `עוד אין לך הסעה` | `חסרים 2 טרמפים · אין מקום פנוי` | chevron     |
| Passenger              | `ברכב של {name}`  | `08:30 · תל אביב`                | chevron     |
| Driving                | `הרכב שלך`        | `ברכב: {names}`, or `3 פנויים`   | chevron     |
| Own way                | `אגיע לבד`        | `חסרים 2 טרמפים`                 | chevron     |

- When nobody waits, a waiting count reads `כולם מסודרים`.
- Tap: `RidesCard` (`brief`) opens right under the plan card, fading in; tap again to hide it. Its own header does the same.
- `יש לי רכב` goes straight to the car sheet; the rest of the row opens the card. While open, the row drops `בחירה`; `יש לי רכב` stays, as nothing under it offers a car.
  With no cars, only who comes with me opens there; where that can't show, the row goes to the car sheet.
  `בחירה` shows only where a car has room for me and whoever comes with me. Alone with no cars, or an old API: no row.

**4. Meals** (icon `utensils`): `מה אוכלים?` over `mealsStatus`. No meals: `מתכננים יחד מי מבשל מה` (alone:
`מתכננים את התפריט`), pill `תכנון`. Partial: `3 ארוחות · 2 מחכות למבשלים`. Full: `3 ארוחות · לכולן יש מבשלים`. Mine: add
`אצלך 1` after a dot (`brandStrong`, the number of meals I cook). Tap: the meals page (`meals-card`). Old API: no row.

## Who and when

- **Just joined:** `JoinedPrompt` stays above the card and owns "how many come with me". While it shows, hide the lists row
  and keep `control={shown.ridesControl}` false on `RidesCard`. No row has a stepper, so the control never shows twice.
- **Alone:** place, lists and meals. No invite row: `הזמנת חברים` is already on the cover. **Loading:** cover, title, a card skeleton with four 44 rows, tabs. One query, so no row loads alone.
- **Long and English names:** `isolate()` every name, place and item; a line that may open in English starts with RLM; a
  name after Hebrew words is its own one-line text, cut at its end. The ride's second line may take two lines, time first.

## Floating button and height

It must not cover the filter chips or `shop-start`. Today `addClearsTabs` checks only the tabs. Measure instead the bottom of
the last control above the list (the filter chips; with none, `shop-start`, else the tabs) and show the button only when
`bottom - scrollY <= viewport - insetBottom - 88`. Pinned, it behaves the same. `pin.test.ts` covers it.

**Height:** the tabs' top is at most **500 at 390×844** (place, ride, meals, one-line title; was about 728) and **560 at 320×640** (two-line
title), so the whole tab control shows without scrolling.

## Screen reader and motion

- Web: the card is a group named `לקראת הטיול`.
- Lists: `חסרים 21, פתיחת מה שחסר. להביא: …`; `אצלך 3, פתיחת מה שאצלך`; `שליחת מה שחסר בוואטסאפ`.
- Rides: `ההסעה שלי: {line}. {second}`; no cars: `מי נוסע עם מי? באים עם רכב? מציעים מקומות`. With its expanded state.
  Meals: `מה אוכלים? {status}`, with `אצלך 1` when mine. Pills are read by their own text. The card doesn't animate; `RidesCard` fades in `motion.base`, not with reduced motion.

## What is lost, and where it goes

The hero's large counts and tinted block become one row; the second list's names are on its tab; its invite button is the
cover's (desktop: top bar); the rides card's status is the rides row; with no cars, "who comes with me" is one tap further
(and in ניהול); `לתפריט` is the row's chevron. Update `DESIGN.md`, [trip-top](trip-top/README.md) and the e2e flows that
use `rides-card` or `rides-toggle` before the trip.
