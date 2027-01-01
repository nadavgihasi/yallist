# Meals: design (slice 2, meals-plan)

The look of slice 2 of [README.md](README.md), by the Designer, checked in a static mock at 320 and 390px. Planning a
feast together: warm and quick, not a table. Tokens from `@/theme`. All layout start/end.

## Placement

- A fifth tab doesn't fit at 320, and a sub-tab under קניות hides the plan inside shopping.
- Merging into the rides card saves only ~25px and tangles two cards that open and change differently.
- **Chosen: a slim card right under the rides card, opening a meals page** (78px, 96 when the status wraps). It can show today's meals (later the today card), and the page holds ingredients and share.

## Entry: `MealsCard`

Since replaced: before the trip it's a row of the plan card, with the same words ([before-trip.md](../before-trip.md)), on its days the today card has the meals, and after it the recap card ends with `לתפריט` when there are meals ([trip-recap.md](../trip-recap.md)). There is no `MealsCard` any more; what follows is its first design.

Where `RidesCard` shows (phone: under it; desktop: side column, under it; hidden on the compact money tab).
`Card`, row, gap space[2], minHeight 44: [icon `utensils` 24 `inkMuted`, new in `Icon`; none under 360]
[title `itemTitle` `ink` header; status `caption` `inkMuted`, numberOfLines 2] [tonal `sm` pill].
The whole card is one button (the pill is a plain View, as `choose` in `RidesCard`), pressed 0.75, `primary` focus ring.
Title always `מה אוכלים?`.

| State                                            | Status                                                         | Pill     |
| ------------------------------------------------ | -------------------------------------------------------------- | -------- |
| No meals                                         | `מתכננים יחד מי מבשל מה` (alone: `מתכננים את התפריט`)          | `תכנון`  |
| Before, some without a cook                      | `5 ארוחות · 2 מחכות למבשלים` (`ארוחה אחת`, `אחת מחכה למבשלים`) | `לתפריט` |
| All have a cook                                  | `5 ארוחות · לכולן יש מבשלים` (one: `ארוחה אחת · יש מי שמבשל`)  | `לתפריט` |
| Alone                                            | `5 ארוחות`                                                     | `לתפריט` |
| A trip day with meals today                      | `היום: פויקה, שקשוקה` (slot order)                             | `לתפריט` |
| Ended, with meals                                | `5 ארוחות`                                                     | `לתפריט` |
| Ended, none; or `data.meals` undefined (old API) | no card                                                        |          |

Waiting count: during the trip, only meals from today on. Label: `מה אוכלים? {status}`. testIDs `meals-card`, `meals-status`.

## Page: `trips/[tripId]/meals/index`

A full page like `shop/index`, `column`, gap space[4]. Header: round back 44 (`he.trip.back`, `meals-back`), then
`מה אוכלים?` (`sectionTitle`, header) over the trip name (`caption` `inkMuted`, one line).

- One `Card` per trip day, gap space[4]. Heading `יום רביעי, 30 בדצמבר` (`itemTitle`, extraBold, header); today adds `Pill` primary `היום`.
- Inside: meals by slot (בוקר, צהריים, ערב, נשנוש), same slot by `createdAt`. Rows are spaced space[4], not divided.
- Then one wrapping row of `SuggestionChip`s (44) for the empty main slots: `בוקר` `צהריים` `ערב` (each with its +).
  Label `הוספת ארוחת {בוקר|צהריים|ערב}, יום …`; testID `meal-slot-<day>-<slot>`. No נשנוש chip. So an empty day is ~110px.
- During the trip the page opens scrolled to today. Past days stay, with no chips.
- Meals outside the dates: a last card `מחוץ לתאריכים`; the slot line reads `שישי, 2.1 · ארוחת ערב`; no chips.
- Ended: only days that had meals.
- One day: one card. Long trips (10+ days): the same cards, nothing collapses.
- `FloatingAction` `ארוחה חדשה` (label `הוספת ארוחה`, `meals-add`), with `FLOATING_CLEARANCE` below the list.
- No meals yet: the day cards and their chips are the empty state; above them one `caption` `inkMuted`:
  `מתחילים מארוחה אחת, והשאר מצטרפים`.

## Meal row

1. Slot: `ארוחת בוקר` | `ארוחת צהריים` | `ארוחת ערב` | `נשנוש`, `caption` `inkMuted`.
2. Name `itemTitle` `ink` (flex 1, wraps, no clamp, `rtl()`), chevronEnd 16 `inkMuted` as its own icon at the end.
3. Cooks (flex 1) and the button at the end, row, gap space[2].

- Lines 1–2 are one Pressable (minHeight 44) that opens the edit sheet: `עריכת {slot}, {name}`, `meal-row-<id>`.
  The button is its sibling, never inside it.
- Cooks: `AvatarStack` (sm, max 3) and `peopleNames` (`caption` `inkMuted`, wraps). Screen reader: `מבשלים: …`.
- No cook: `מי מבשל?` in `caption` bold `ink`: orange is for what's mine.
- Button (`meal-cook-<id>`): `אני אבשל`, tonal `sm`, gender-neutral like `אני אביא`. When I cook it is the selected chip:
  solid `primary`, `onPrimary`, check 16 before the text; tap again to stop. `aria-pressed`;
  label `אני אבשל: {name}`. One tap, no confirm, no toast: the row is the answer.
- Alone (one active member): no line 3.

## Sheet: `meals/new` and `meals/[mealId]`

Titles `ארוחה חדשה` / `עריכת ארוחה`. Modal routes like `items/new`. Top to bottom, gap 20:

1. `TextField` `מה אוכלים?`, placeholder `למשל: פויקה`, autofocus when new, max as the domain's, `meal-name`.
2. While the name is empty, `SuggestionChip`s by slot (tap fills the name): בוקר `שקשוקה` `ביצים וסלט` `לחם וממרחים`;
   צהריים `פיתות וחומוס` `כריכים` `פסטה`; ערב `על האש` `פויקה` `פסטה`; נשנוש `אבטיח` `קפה ועוגה` `מרשמלו`.
3. `באיזה יום?` one horizontal scrolling row of chips `ד׳ 30.12` (radio group; selected solid `primary`, scrolled into view).
   A meal outside the dates adds its own date first. Hidden on a one-day trip with nothing outside. `meal-day-<date>`.
4. `איזו ארוחה?` `SegmentedControl` on a `ground` track: `בוקר` `צהריים` `ערב` `נשנוש` (fits at 320). `meal-slot`.
5. `מי מבשל?` `PersonChip`s of active members, me first as `אני`, wrapping. Hidden alone. `meal-cooks-<userId>`.

Footer (as `car.tsx`): `הוספת הארוחה` / `שמירת השינויים` (`lg`, wide, `meal-save`); when editing, `מחיקת הארוחה`
(danger, trash, `meal-delete`). Confirm in the footer: `למחוק את הארוחה?` · `כן, למחוק` (`meal-delete-confirm`) · `ביטול`.

- Defaults: from a chip, its day and slot. From the FAB, the first empty main slot from today (before the trip: day 1);
  none left: נשנוש on today, else day 1. Cooks: nobody. Changing the slot keeps the name.
- Validation: an empty trimmed name on save shows `כותבים מה אוכלים` under the field and focuses it. Save is never disabled.
- Save closes at once (`useTripAction`), sends only changed fields and cooks `add`/`remove`, then scrolls to the row and flashes it.
- Deleted or deleting: toasts `הארוחה נמחקה`; if someone else deletes the open meal, the sheet closes with it.
- Ended trip: rows aren't pressable, no chips, button, FAB or `מי מבשל?`; both sheet routes close. No meals at all
  (by URL): `EmptyState` `לא נרשמו ארוחות`.

## Loading, offline, old API

- Loading: two `Skeleton.Card`s with two lines. Not found and no-cache offline: the trip screen's states.
- Offline with cache: all works as items do (queued, shown at once, rolled back with the usual error toast).
- `data.meals` undefined: no card; the three routes close to the trip.

## Motion, sizes, bidi

- Cook toggle: the check fades and scales in, `motion.fast`. A new row fades in `motion.base` with the reveal flash.
  Reduced motion: no scale or fade, scrolling jumps.
- Every target at least 44. At 320 the button stays on line 3; names and cooks wrap beside it.
- A line of joined `rtl()` names that starts with an English one renders left to right on web (`dir=auto`):
  start `היום: …` with its Hebrew word (as here) and the `AvatarStack` names with `‏` (RLM).
- Long English names read in their own direction inside the right-aligned column.

## testID and DESIGN.md

The e2e flow: `meals-card` → `meal-slot-…` → `meal-name` → `meal-save` → `meal-cook-<id>`. Add `MealsCard` and the
selected tonal pill to DESIGN.md when they ship.

## Menu message

The meals page sends the menu to WhatsApp (slice 5). A `card` `sm` pill with the share icon and a hairline,
under the header and above the days, at the start: `שליחת התפריט בוואטסאפ` (`meals-share`). Hidden when the trip is over or
there is no meal from today on within the trip's dates. Alone, it shows.

```
התפריט לקמפינג בכנרת:

יום שלישי, 29 בדצמבר
צהריים: פיתות וחומוס, מבשלים: יובל
ערב: פויקה, מי מבשל?

יום רביעי, 30 בדצמבר
בוקר: שקשוקה, מבשלים: נועה ודנה

ארוחה אחת מחכה למבשלים. נרשמים כאן: {link}
```

- Several waiting: `3 ארוחות מחכות למבשלים. נרשמים כאן: {link}`. None: `לכולן יש מבשלים 🎉`, an empty line,
  `כל הפרטים כאן: {link}`.
- Days in order, meals in slot order, snacks included. Days before today, meals outside the dates, empty days and empty
  slots are left out. Every cook is named (`joinNames`), never "אני".
- `menuMessage` in `lib/share.ts`, words in `he.share`. As `ridesMessage`: every non-empty line starts with RLM, cooks' names
  go in bare, meal names are `rtl()`, the link is `ltr(tripInviteUrl(...))`.
