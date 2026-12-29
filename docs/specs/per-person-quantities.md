# Quantities that follow who's coming

An organizer asks for 8 chairs, then two families join and the list still says 8. A quantity can follow the group instead: one for every so many people.

Done when:

- An item with a quantity can be set to one for every N people. It is off by default, and templates keep their fixed numbers (D3 in the [roadmap](../plans/roadmap.md)).
- How many are needed is everyone coming, companions included, divided by N and rounded up.
- When someone joins, leaves or changes how many come with them, the number changes on every screen, and so does the most that can be claimed.
- Older Android builds get the number, worked out, in `quantityNeeded`.
- A lower number never takes a claim away.
- A trip started from an old one keeps the rule, and counts its own people.

## Rules

- **Who counts:** every active member, plus the companions each one said they bring. This is the count the top of the trip shows.
- **N** is a whole number from 1 to 20. One each is N = 1, two to a tent is N = 2.
- **At least one** is always needed.
- **Only a quantity** (`qty`) can follow the group. An item for each person (`each`) already does, and a single item has nothing to count. Changing an item to another kind drops the rule.
- **More claimed than needed** happens when people leave. The item is covered, everyone keeps what they said they'd bring, and nobody is asked to bring less. Nobody can add to it, and a shopping run takes what the shopper already had.
- **A fixed number still wins.** Someone who types a number turns the rule off. When an older build saves an item, the rule stays unless it sends another number, of 2 or more. A form left open there while someone joins sends the old number, and turns the rule off.
- **An ended trip** keeps the number for the people who are in it.
- **The trip's history** gets no entry when a number changes by itself: the person joining is already there.

## Design

### The item form

Only with `כמות` chosen, inside the quantity box (`qtyRow`: `ground`, radius 20), so it shows where kinds do. A fixed number takes the same taps as today.

**Off** (the default), the box holds two rows:

1. `כמה בסך הכול` and its stepper, as today.
2. A 44px row, the whole row toggling, as the claim row does: `לפי מספר האנשים` in `caption`, `inkMuted`, and a `Switch` at the end.

**On**, row 1 is replaced and the answer is added under the switch:

1. `אנשים לכל אחד` and the same stepper (`qtyButton`, `qtyValue`), from 1 to 20.
2. The switch row.
3. `צריך 5` in `itemTitle`, `ink`, and under it `אחד לכל 2 אנשים, ויש 9 בטיול` in `caption`, `inkMuted`. Both change with each tap, and when someone joins while the form is open.

It starts at N = 1. Turning it off goes back to the number the item had, or leaves the worked-out one if it had none, raised to 2 and to what is claimed if needed. Losing `כמות` drops the rule, whichever list it is on.

At 320px labels may wrap; the 44px buttons don't shrink.

### The list row

Nothing new, here or on the meal sheet: `3/5`, the status and the stepper. A mark on every such row would explain what few people question.

### The item sheet

Under the status, one `caption` line in `inkMuted` with the rule and the number. It may wrap at the `·`. It isn't a button (`עריכה` changes it), and it stays on an ended trip.

### More claimed than needed

The row reads `6/4` and `מכוסה`, with the holders. The sheet adds a second line. No warning, no orange, no request to anyone.

`+` is disabled and `−` works. Today's cap (what others leave free) would refuse or cut a claim lowered from 3 to 2, so the cap must never be under what the person already has. Saving an edit must not be refused for claims above a worked-out number.

A worked-out number can be 1. A `qty` item with a rule must allow it, on screen (`1/1`) and in the API, which asks for 2 today.

### Copy and bulk add

Copying from another trip keeps the rule; its preview line shows this trip's number. Bulk add has no control: `כיסאות ×4` is fixed.

### Screen reader

- The switch is `כמות לפי מספר האנשים`, on or off.
- The stepper's buttons are `עוד אדם לכל אחד` and `אדם פחות לכל אחד`, disabled at 20 and 1.
- The answer is one polite live region: `צריך 5, אחד לכל 2 אנשים, ויש 9 בטיול`.
- The sheet's lines are plain text, read after the status.

### Copy

`need` is the worked-out number, `n` is N, `people` is everyone coming.

| Where           | One                                | Many                                                   |
| --------------- | ---------------------------------- | ------------------------------------------------------ |
| Switch row      | `לפי מספר האנשים`                  |                                                        |
| Stepper label   | `אנשים לכל אחד`                    |                                                        |
| Answer          | `צריך אחד`                         | `צריך {need}`                                          |
| The rule        | `אחד לכל אדם`                      | `אחד לכל {n} אנשים`                                    |
| People, in form | `ויש אדם אחד בטיול`                | `ויש {people} בטיול`                                   |
| Sheet line      | `{rule} · אדם אחד בטיול, צריך אחד` | `{rule} · {people} אנשים בטיול, צריך {need}`           |
| Over-claimed    |                                    | `יש כבר {claimed}, וצריך {need}` (need 1: `וצריך אחד`) |
| Copy preview    | `כמות: 1 · לפי מספר האנשים`        | `כמות: {need} · לפי מספר האנשים`                       |

### States

A new item starts off; editing a rule item starts on, with its N. When someone joins or leaves, the number changes in place with no toast. Offline, it is worked out from the cached people.

## Out

Different weights for children and adults. Amounts in kilos or packs that scale (`displayQty`). Setting the rule for many items at once. Turning it on in a template.

The plan is [per-person-quantities-plan.md](per-person-quantities-plan.md).
