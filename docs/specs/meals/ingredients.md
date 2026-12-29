# Ingredients (slice 3, meal-ingredients)

Extends [design.md](design.md). Say what goes in the פויקה, and it's on the shopping list for someone to take.
An ingredient is an ordinary item with `mealId`. Tokens from `@/theme`, all layout start/end.

## Meal row: line 4

The row stays short at any count: a summary here, the items in a sheet. Its own Pressable (minHeight 44), sibling of the others.

- **None:** quiet text button, plus 16 + `מצרכים` (`caption` bold `primaryStrong`).
- **Some:** [`cart` 18 `inkMuted`] [status `caption` bold `ink`, wraps; under it the names, `caption` `inkMuted`,
  1 line, ellipsis, oldest first] [chevronEnd 16]. 3 and 15 are the same height.

| Items                                    | Status                                                        |
| ---------------------------------------- | ------------------------------------------------------------- |
| Some still missing someone (all or part) | `3 מצרכים · חסרים 2` (`מצרך אחד · חסר`, `3 מצרכים · אחד חסר`) |
| All taken or bought                      | `3 מצרכים · יש מי שמביא הכול` (`מצרך אחד · יש מי שמביא`)      |
| All bought                               | `3 מצרכים · הכול נקנה` (`מצרך אחד · נקנה`)                    |
| Alone, not all bought; or trip ended     | `3 מצרכים` (`מצרך אחד`)                                       |

"Missing" is what the lists' `חסרים` counts. Label: `מצרכים: {meal}. {status}`. testID `meal-ingredients-<mealId>`.

## Sheet: `meals/[mealId]/ingredients`

Title `מצרכים`, subtitle `{meal} · {slot}, {day}`. A modal route like the others. No footer.

1. **Field first**, so it and the newest rows stay above the keyboard: `Input` with a 44 round `primary` plus at the end
   (`ingredient-input`, `ingredient-add`). Placeholder `למשל: 2 ק״ג תפוחי אדמה`. Label `הוספת מצרך: {meal}`; plus: `הוספה`.
2. One feedback line (`caption`, live region, `ingredient-note`); before the first add: `מוסיפים אחד אחד, או כמה עם פסיק ביניהם`.
3. The meal's items as **`ItemRow`**, newest first, without the meal line: nobody / who takes it / bought, with the same
   one-tap claim, stepper and price as on the lists (an ingredient bought in a run of several has
   no price of its own, only the status line). Tap opens the item sheet over this one; closing comes back.

- Enter or plus adds, clears the field and **keeps focus and keyboard** (`submitBehavior="submit"`; the plus must not blur).
  Empty: nothing happens. No toast: the row is the answer. No `maxLength` on the field; a name over 80 keeps the text and says `שם ארוך מדי`.
- Autofocus only when there are no ingredients; otherwise the states show first.
- Empty, after the hint: nothing else.

### What an added item gets

Parse as bulk add does (`parseBulkText` + `bulkItemFor(line, 'buy')`): quantity or amount as typed, else the catalog's,
else one. Category: the catalog's (made if the trip lacks it), else none. **List: קניות**, since that's where cost is
split; a name the catalog puts on ציוד (`מנגל`) goes there, and the note says `בציוד: מנגל`. Nobody has it.

### Already on a list (`sameItem`, both lists)

| The item is     | What happens                                   | Note                                                     |
| --------------- | ---------------------------------------------- | -------------------------------------------------------- |
| On no meal      | **Linked** to this one, nothing else changed   | `כבר ברשימה, וקושר לארוחה: בצל`                          |
| On this meal    | Nothing added, its row flashes                 | `כבר כאן: בצל`                                           |
| On another meal | Nothing added; pill `להוסיף עוד` adds a second | `כבר ברשימה, עבור שקשוקה: בצל` (`ingredient-add-anyway`) |

Linking is what typing it here means, and it's undone in the item's edit form. Field clears in all three.
Several names at once with a comma: one note, the last that needs one.

## On the lists and in the item

- **`ItemRow`:** the note's line starts with `utensils` 14 `inkMuted` and the meal's name; a note follows as
  `פויקה · {note}`. One line, `caption` `inkMuted`, so it costs no height where there's already a note.
  Not a target of its own. Screen reader: `לארוחה: פויקה`. testID `item-meal`.
- **Item sheet:** under the status, a 44 row: utensils 18, `עבור: פויקה · ארוחת ערב`, chevronEnd. Opens that meal's
  ingredients (`item-meal-open`); if already on top of it, closes back.
- **Edit form** (existing items, when the trip has meals): under the category, `לאיזו ארוחה?`, one horizontal row of
  chips like `DayPicker` (radio group): `בלי ארוחה`, then `פויקה · ד׳ 30.12` by day and slot. This changes, removes, or
  links any item. Testids `item-form-meal-none`, `item-form-meal-<id>`. The new-item form has no such field.
- Moving an item between lists or categories keeps the link. Copy to another trip doesn't carry it.

## Delete, ended, alone, offline, old API

- **Deleting a meal** with items adds under the confirm title: `המצרכים נשארים ברשימות` (`caption` `inkMuted`).
  Items stay, without the name. A `mealId` with no meal shows nothing anywhere. The open ingredients sheet closes with `הארוחה נמחקה`.
- **Ended:** line 4 only on meals with items; the sheet has no field or note; rows behave as on the lists.
- **Alone:** all the same, the list is still a shopping list.
- **Offline:** adds, links and claims queue in order and show at once, also on a meal made offline. A refusal rolls back
  with the usual toast. If the meal was deleted meanwhile, the items go in without a link.
- **Old API:** the new API marks each meal `takesItems: true`. Without it: no line 4, meal field or route (it closes
  to the meals page). Items with no `mealId` are simply unlinked.

## Data, for the builder

- `items.meal_id`, nullable. Add and edit item take `mealId`; so does `items/bulk`, which **links** an existing
  unlinked same-name item instead of only skipping it (safe to replay).
- Typing goes through one `useTripAction` action (`addIngredients`: meal and parsed lines) sent to `items/bulk`,
  which resolves categories by name, so quick adds never make two. `להוסיף עוד` is a plain `addItem`.
- Clear `meal_id` when its meal is deleted (bounded by the meal's items).

## Motion, sizes, bidi

- A new row fades in `motion.base` with the reveal flash; reduced motion: neither fade nor slide.
- Every target at least 44. At 320 the status and notes wrap; the plus stays beside the field.
- `isolate()` every item and meal name; the joined names line and notes that could open in English start with RLM.
  A typed English name reads in its own direction (as `meal-name` does).

## Can wait

`אני אקנה הכול`, picking existing items from the sheet, catalog suggestions under the field, ideas per meal,
the meal name in shopping runs and share messages.
