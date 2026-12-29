# Today card (slice 4, today-card)

Extends [design.md](design.md). On the trip's own days one card answers: where we meet, who I ride with, what we eat
and who cooks. App only, no API change. Tokens from `@/theme`, all layout start/end.

`deriveToday(data, view, rides, now)` is pure; `now` is the local day and hour (re-read like `useToday`, and on
foreground). It returns nothing outside `startsOn…endsOn`.

**Where:** phone and tablet, under the dates (and the joined card), above the hero; desktop, top of the side panel. Not
in the compact money tab or the pinned bar.

## Anatomy

`Card`, padding 0, `overflow: hidden`, `testID today-card`. Rows have `space[4]` sides, no dividers, `space[2]` at the bottom and between all rows, so no pill touches another or the band.

1. **Band**, 44, `colors.illustration.sky`: the one warm fill on the screen, so it reads as "we're out", not as another
   form. Start: `היום, יום שלישי` (`itemTitle` `ink`, about 10:1, `today-title`, header). Last day of several:
   `היום, יום רביעי · יום אחרון`. End: `לתפריט ›` (`buttonSm` `ink`, 44 target, `today-menu`). Add this use of
   the illustration color to DESIGN.md.
2. **Place**, min 44: `MeetupRow` without its own surface or margin: pin 20, `נקודת מפגש` over the place (up to 2
   lines), `Waze` / `מפה` pill. Same taps, labels and testIDs as today.
3. **Ride**, min 44, one target (`today-ride`): car 20 `inkMuted`, one line `itemTitle`, maybe a second `caption`
   `inkMuted` of up to 2 lines, and chevronDown 20.
4. **Meals**, min 44 each (`today-meal-<id>`): `ערב · פויקה` (slot `caption` `inkMuted`, name `itemTitle`, one line),
   under it the cooks (`caption` `inkMuted`, up to 2 lines). At the end a pill only where it's needed (below).

## Ride states

| Me                   | Line              | Second line                                                           |
| -------------------- | ----------------- | --------------------------------------------------------------------- |
| Passenger            | `ברכב של {name}`  | First day: `{time} · {place}`, whichever is set                       |
| Driving, with riders | `הרכב שלך`        | `ברכב: {names}`                                                       |
| Driving, empty       | `הרכב שלך`        | `he.rides.free(seats)`                                                |
| Own way              | `אגיע לבד`        |                                                                       |
| Nothing said         | `עוד אין לך הסעה` | `he.rides.missing(waiting)`; a `בחירה` pill look replaces the chevron |

- In the first four, `he.rides.missing(waiting)` joins the second line with `·` when someone waits.
- No ride row: an API without rides, `ridesShown` false, or after the first day with nothing said and no cars.

## Meal states

- **Which:** today's, in slot order, without those that are over: breakfast from 11:00, lunch from 16:00; dinner and
  snack stay. All over: the last one. That is all the time of day does; no highlight and no "now" label.
- **How many:** two rows; one where there is no rides card to replace (alone, no rides). The rest are in `לתפריט`.
- **No cook:** second line `מי מבשל?` (`ink` bold: orange is for what's mine), soft `sm` pill `אני אבשל` (`today-cook-<id>`).
- **Me:** second line `אצלך`, or `אצלך · עם {names}` (`brandStrong` bold), and the solid pill with the check, as on
  `MealRow`; the same tap takes it back. No toast.
- **Others:** their names (`peopleNames`), no pill. Joining is in the menu.
- **With an English name among the cooks:** the first name stands apart on one line, cut at its end, then `ועוד N`.
- **None today:** one row `עוד אין ארוחה להיום` with a soft `sm` pill `הוספה` (`today-add-meal`), which opens a new
  meal on today, on the first main meal that isn't over.
- **Alone:** no cooks line and no pill. **Old API** (no `meals`): no meal rows and no `לתפריט`.

## Whole card

- **First day:** with where and when the ride leaves; later days without. A **one-day trip** is a first day, with no
  `יום אחרון`. **No place:** no place row; only the organizer keeps `הוספת נקודת מפגש` under the dates.
- **Nothing to show** (no place, ride row or `meals`): no card, and the screen is as before.

## What opens, and the rest of the trip screen

- Meal rows and `לתפריט` open the meals page. The ride row shows the rides card, open, right under this one; again,
  or its header, hides it. Place and Waze: as today.
- `MeetupRow` under the dates is left out when the card has the place. `MealsCard` is hidden, meals today or not.
- **`RidesCard` is hidden until the ride row asks for it** (`ridesOpen`). This goes further than dropping its status:
  a collapsed card with only a title costs 94px and says nothing. All its actions stay, one tap away. Its status
  line is left out, since the row above says it. Where there is no ride row, it behaves as today.
- Cover countdown, hero and tabs don't change. **Height:** band 44 + place 44 + ride 44 + two meals 88, with 8 before each, replaces about 270px of place, rides and meals.

## Labels

`לתפריט`: `לתפריט המלא`. Ride: `ההסעה שלי: {line}. {second}`, with its expanded state. Meal: `{slot}, {name}.
{cooks line}`. Pill: `he.meals.cookLabel(name)`, pressed state. Add: `הוספת ארוחה`. A meal row and its pill are
siblings, never one inside the other.

## 320px, bidi, motion

- Below 360 the car icon goes (the pin stays with `MeetupRow`). Pills keep their width; texts cut at the end.
- `isolate()` every name, meal and place; lines that may open in English start with RLM; times in `ltr()`.
  An English place keeps `MeetupRow`'s own direction, and an English meal or driver is
  a text of its own, so it is cut at its end and not its start.
- The card doesn't animate in. The rides card fades in `motion.base`; the check pops as on `MealRow`.
  Reduced motion: neither. A meal passing its hour just drops out on the next read.

## Done when

`deriveToday` has unit tests for the states, hours, last and only day and both old APIs. At 390, with a place, a
ride and two meals, the tabs sit no lower than the day before. At 320 nothing overlaps and targets are at least 44.
The `trip-top` spec and `DESIGN.md` say where the place and rides go on trip days.

**Can wait:** tomorrow’s plan in the evening, the drive home, sharing the card, weather, the card on home.
