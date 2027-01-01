# Meals: what we eat and who cooks

A group that cooks together still settles the menu in a chat, and finds out at the campsite that nobody planned breakfast. Here a trip has meals: a day, a name, and who cooks. Later their ingredients go on the lists, where someone takes them, buys them and splits the cost, as with everything else.

**Once it ships:** plan every meal of the trip together, see who cooks, and turn its ingredients into items that people take.

## 1. A meal

- **When:** a day of the trip and one of ארוחת בוקר, צהריים, ערב or נשנוש. There can be several at the same time.
- **What:** a name, like "פויקה".
- **Who cooks:** nobody, one or several members. Anyone adds or removes themselves in one tap, and can also set others.
- Every active member can add, change and delete meals, like items. It isn't an organizer's job.
- Everyone sees a change live.

## 2. What happens when

| Case                                      | Result                                                                      |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| The trip moves, same length               | Its meals move with it, in the same change                                  |
| The trip's dates change in another way    | Meals keep their date. Those outside the trip show under "מחוץ לתאריכים"    |
| A cook leaves or is removed               | They stop cooking. The meal stays, without a cook if they were the only one |
| Two people add themselves at once         | Both cook: a change says who joins and who leaves, never the whole list     |
| A meal is added again after a lost answer | It's the same meal: the app chooses its id                                  |
| The API is older than the app             | No meals anywhere                                                           |
| The trip has ended                        | Meals stay to read                                                          |

## 3. Data and routes

- `trip_meals`: `id`, `trip_id`, `day`, `slot`, `name`, `created_by`, `created_at`, `updated_at`. `slot` is checked in the API only, so another one needs no change to the table.
- `meal_cooks`: (`meal_id`, `user_id`).
- Both go in `deleteTrip`, `USER_COLUMNS` and `USER_KEYED`.
- `POST /trips/:tripId/meals` with an optional `clientId`; `PATCH …/:mealId` with the changed fields and `cooks: { add, remove }`; `DELETE`, where repeating it is harmless. A create with an id that was deleted gets 410.
- The member rows are locked first, then the meal's `updated_at` is written, as for a car. The trip's row isn't locked.
- `meals` is part of `GET /trips/:tripId`, and not of the home list.
- `items.meal_id`: the meal an item is an ingredient of. No foreign key: an API from before it couldn't delete a meal with ingredients. Deleting a meal clears it, and reading a trip hides one whose meal is gone.
- `POST …/items/bulk` takes a `mealId`. An item the lists already have is linked (`linked` in the answer) if no meal has it, and skipped if one does. Adding or editing one item takes a `mealId` too. If the meal was deleted meanwhile, the items go in without it.
- Activity: linking what was there is `meal_items_linked`; `items_added` names the meal.
- Each meal says `takesItems: true`, so the app can tell an older API.
- Activity: `meal_added`, `meal_updated`, `meal_deleted`, `meal_cook_added` and `meal_cook_removed`, with the cook in `toUser` and never in the payload.

## 4. Slices

1. **meals-api:** the tables, the routes, the domain types and the reducer. Nothing shows.
2. **meals-plan:** the screens in [design.md](design.md).
3. **meal-ingredients:** `items.meal_id`. Items added from a meal carry its name on the lists. Deleting the meal keeps them.
4. **today-card:** on the trip's days, one card with the meeting place, my ride and today's meals.
5. **menu-share:** the menu as a WhatsApp message.
6. **meal-gaps:** what has no cook stands out, with one tap to take it.

## 5. Left out

Recipes, food preferences, events that aren't meals, and an hour for a meal: research calls a schedule "nice, not core" ([competitors-and-next-features.md](../../research/competitors-and-next-features.md)). Date polls, RSVP and chat stay in WhatsApp.

## 6. Accepted when (slices 1 and 2)

- A member adds, changes and deletes a meal with its day, time, name and cooks, and another member sees it without refreshing.
- Two people who start cooking at once are both there. A repeated add makes one meal.
- Leaving a trip, linking a guest to an account, and deleting a trip all handle meals, with tests.
- Moving a trip by three days moves its meals by three days.
- With an API from before meals, the app shows none and nothing breaks.
