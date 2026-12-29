# The card the day before

The evening before, what matters is when and where to meet, who I ride with and what I still have to pack or buy. Today that is spread over the plan card and the lists.

Second item of the milestone "We leave tomorrow", after [meet-hour](meet-hour.md).

## Done when

- On the day before the trip the plan card leads with `מחר יוצאים`: the hour, the place, Waze and my ride.
- What I said I'd bring and haven't packed, or buy and haven't bought, is listed there and can be ticked.
- With nothing left, it says so.
- Other days don't change.

## Rules

- "The day before" is the device's date, one day before `starts_on`.
- To pack: bring items I claimed and haven't packed, bought or not, and every "each" item I haven't packed (on either list).
- To buy: buy items I claimed that have no purchase and that I haven't marked.
- A tick packs my claim (`setPacked`); on an "each" item with no claim it claims 1 first. On a buy item it means "I have it": it records no money, and the buy list shows `ארוז` as for any packed claim. An item in my open shopping run is also put in the cart, so finishing the run keeps it.
- No API or cache shape change.

## States

| State                        | What the card shows                                                       |
| ---------------------------- | ------------------------------------------------------------------------- |
| Place and hour               | The meeting row of [meet-hour](meet-hour.md), with Waze or the map        |
| No hour                      | The place as today                                                        |
| Hour, no place               | The hour; an organizer gets `הוספת מקום`                                  |
| Neither                      | An organizer gets `איפה נפגשים?`; a member's card starts with the ride    |
| No cars                      | The ride row as today, with its offer to add a car                        |
| Alone                        | The same card; rows that are hidden for someone alone today stay hidden   |
| The trip has no items        | No packing section; the lists row says what to add                        |
| Nothing of mine left         | `אין לך מה לארוז או לקנות`                                                |
| The card after joining shows | No packing section until it's put away: taking things comes first         |
| The covered postcard shows   | The packing section stays (it is mine); the lists row is hidden, as today |

Organizers and members differ only in the meeting place.

## Out

Reminders and notifications, sending the card, prices or receipts from the card, other people's packing.

## Design

The plan card (`plan-card`), in this order:

1. **Band** like the today card's (`illo-sky`, `ink`): `מחר יוצאים`, a header, testID `plan-tomorrow`. The two cards never show together, so it stays the one warm fill.
2. The meeting row, or the organizer's add row.
3. My ride, as today.
4. **My things** (below).
5. The lists row, for what's still missing from everyone, with its share button. The `אצלך N` link beside it is dropped, as section 4 says it.
6. The meals row, as today.

### My things

A caption heading `לפני שיוצאים`, then one row per item, at least 44px:

- A `StatusRing` toggle at the start, the name with its quantity (one line, cut at the end), and at the end a muted `לקנות` on buy items or `לכל אחד` on "each" items. No item icon, to leave room at 320px.
- Order: claimed bring items, claimed buy items, then "each" items; list order inside each.
- testID `tomorrow-item-<itemId>`. Toggle labels: `סימון כארוז: <name>`, on a buy item `סימון שיש לי: <name>`, and when ticked `ביטול הסימון: <name>`, with `aria-pressed`.
- Pressing the rest of the row opens the item, as on the list.
- A ticked row stays, checked, until the screen is left, so a slip is undone where it happened and rows don't move under the finger. A pending item has no toggle.

**Long lists.** Four rows; if only five are left, all five. Under them `ועוד N` (`tomorrow-more`), which opens where most of the hidden ones are (my list, or the buy list filtered to mine) and brings the tabs up. It's read as `ועוד N פריטים ברשימה`. Once all four are ticked, the next four take their place.

**Done.** When nothing is unticked: `אין לך מה לארוז או לקנות` (`tomorrow-done`, caption in `ink`), under any rows just ticked. No confetti: the postcard is the group's moment.

**Height.** By row heights, the full card at 390×844 ends around 700px, so the tabs still start on the first screen. Keep it so: no second lines in the item rows.

## Plan

To do, by the CTO.
