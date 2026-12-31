# Who comes, up front

My family sits at the bottom of the ניהול tab, below the invite and the album, and a split "by weight: Yael ×4" reads like kilos.

## Done when

- Tapping the people count under the trip's name opens who is coming, with the people I bring first.
- Splits speak of people: `לפי מספר האנשים: יעל 4`.
- A name that wraps keeps its `+2` beside its last word.
- A place tapped on the trip's cards still opens on that place, now that it is lower in the tab.

An expense saved earlier with typed weights (an adult 2, a child 1) reads as people too: a weight is how many people someone pays for. What each one owes doesn't change.

## Design

### Chosen: the count opens the ניהול tab, which starts with people (no new sheet)

### Under the title (`index.tsx`, `trip-caption`)

- Caption becomes a row that wraps: date `·` then a `Pressable` with the headcount and `chevronEnd` 14px, `caption`
  in `primaryStrong`, `hitSlop` to `space.touch`, `testID="trip-people"`. The `AvatarStack` joins the same action.
- Tap: `openPeopleTab`. The place rows on the cards use `openPlace`, which scrolls to the place and tints it.
- Label: `<headcount>: <names>. מי בא, ומי בא איתי` (the stack then gets `accessible={false}`, so names are said once).
- Trip over: no count, as today (the recap has the people).
- Alone in the trip: still tappable (`משתתף אחד`), since that is where to add who I bring.

### ניהול order (`PeopleTab.tsx`)

1. Waiting to join (organizers, only when any)
2. People list, title `headcount`; my `Companions` stays under my row
3. Invite card
4. Split by people switch / note
5. Trip details, meeting, stay, calendar, album
6. Leave / delete

My row is always the first, so the people I bring are in sight in a large group too. The invite stays beside the people it adds to, but after them. A name and its count are one text.

### Splits speak of people, not weight

A weight is how many people someone pays for, so one wording is true for typed and automatic numbers.
No API or data change. `×n` stays for item quantities.

| Where (`he.ts`)                         | New                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `money.byWeight`                        | `לפי מספר האנשים: ${who}`                                                |
| `money.weighted`                        | `${isolate(name)}\u00a0${ltr(String(n))}` → `יעל 4`                      |
| `addExpense.split.weights`              | `לפי אנשים` (fits the three segments at 320)                             |
| `weightsHint`                           | `כמה אנשים כל אחד משלם עליהם. למשל זוג: 2.`                              |
| `weightLess(name)` / `weightMore(name)` | `פחות אנשים ל${name}` / `יותר אנשים ל${name}`                            |
| `weightOf(name, n)`                     | `${isolate(name)}: משלמים על ${peopleCount(n)}`                          |
| `weightsTotal`                          | delete; `perWeightText` always uses `peopleTotal` (`8 אנשים · ₪50 לאדם`) |

- `sharedText`: list everyone with n>1; the rest count as one, as today. With parts it stays last.
- Also update `moneyHistoryText` or any e2e expecting `לפי משקל` / `×`, and `docs/SPEC.md` wording.
- `WeightList` `+3` beside a name stays: it says who comes; the stepper says 4 pay.

### States

| State                     | Result                                                            |
| ------------------------- | ----------------------------------------------------------------- |
| Nobody brings anyone      | `2 משתתפים`; splits say nothing extra                             |
| Someone brings 3          | `5 אנשים` under the title; split line `לפי מספר האנשים: יעל 4`    |
| Older API (no companions) | count opens the tab; no companions control                        |
| Offline                   | count and stepper update at once, roll back if refused (existing) |

### Tests

`runSplit` text test for the new line; e2e: `trip-people` click shows the people list above `trip-rename-edit`.
