# Split the shopping too

[Splitting what's left](split-whats-left.md) hands out the gear in one tap, but saying who buys what still takes about ten taps, and it was the worst part of a whole trip. One draft should share out both lists, so whoever brings more buys less.

First slice of the milestone "Sorted in one go". It replaces "the buy list is out" in [splitting what's left](split-whats-left.md); everything else there still holds.

## Done when

- One draft hands out what's missing on both the equipment and the shopping list, marked apart.
- It opens from either list, including a trip where only shopping is missing.
- Applying it saves both in one request, and the message to send shows what each person brings and buys.
- Running it twice gives nobody a second copy.

## Rules

- On the buy list, what counts is a `single` or `qty` item that nobody has said they'll buy in full, that no shopping run holds and that isn't bought.
- Shopping goes by category: what's left of a category goes to one person, so one person gets the drinks and not one bottle of them. A quantity goes whole with it. Items with no category go one by one.
- If someone already has something in a category, the rest of it goes to them; with several, to the one who has most.
- A person's load is everything they hold on both lists, weighed by party size as today. Gear is handed out first, then shopping.
- A line moves alone, as today: a category can be broken up in the draft.
- Nothing about money: saying you'll buy creates no expense. The shopping run does, as today.
- An older app's draft, with gear only, still applies.

## Edge cases

- Someone else took or bought the item while the draft was open: it is skipped and counted, as today.
- Someone given an item to buy can release it; until then another person's run can't take it, as with any "I'll buy".
- One category larger than a fair share still goes whole; the draft is there to change it.
- Over 200 lines: as today, the first 200, and a second draft takes the rest.
- `each` items on either list stay everyone's own.

## Out

Splitting one list only, grouping by shop, prices and budgets, weighing categories by cost, starting a shopping run from the draft, reminders.

## Design

**Entry.** The same `חלוקה` button (soft, small, `split-open`), at the end of the filter row on both the equipment and the shopping tab, wrapping under it at 320px. Shown while either list has something missing, so a trip with only shopping missing has it too. Label for screen readers: `חלוקת מה שחסר בין המשתתפים`, as today.

**Sheet head.** Title by what the draft holds: gear only `מי מביא מה?`, shopping only `מי קונה מה?`, both `מי מביא ומי קונה?` (may wrap at 320px, never cut). Subtitle unchanged: `טיוטה: אפשר לשנות לפני השיבוץ`.

**Inside a person.** Header as today; `N פריטים` and `ועוד N מקודם` count both lists. Gear lines first, with no caption. Then, if they buy anything, a caption `לקנות`: 18px `cart` icon and `type.label` in `inkMuted`, `gap: space[1]`, `marginTop: space[2]`, a header for screen readers, `split-buy-${userId}`. It shows also when they have no gear, and in a shopping-only draft. No colors, chips or extra cards.

- A shopping line is a gear line. A single item with a written amount shows it where the quantity goes (`2 ק״ג`); names get two lines.
- Picker title `מי קונה?`. Line label: `{item}, {n}, לקנייה אצל {name}. להעברה למישהו אחר`. Take out, put back and leave out are unchanged; a moved line stays under the new person's `לקנות`.
- Button unchanged: `שיבוץ N פריטים`, over both lists. Cap, offline, failed, retry and emptied lines unchanged.

**Result.** `השיבוץ נשמר` over `כך זה מתחלק עכשיו`. Per person (me first): name, the gear on one line, then `לקנות: …` on its own line, with amounts; either line may be absent. Below, `עוד חסר: …` from both lists. `שליחה לקבוצה בוואטסאפ` and `סגירה` as today.

**Message.** Same format as today, one line a person:

- `נועה: אוהל גדול, גזייה · לקנות: קולה ×6`
- `יואב, לקנות: חלב, פחמים (2 ק״ג)`
- A line keeps its six-item limit, but shopping gets at least two of the six (gear the rest), so a long gear list never hides all of it: `…, ועוד 3`.

**Empty and partial.**

- Nothing missing on either list: no button. A draft with no lines closes, as today.
- Nothing given: `לא שובץ כלום`, `הרשימה השתנתה בינתיים`, `טיוטה חדשה`.
- Some skipped or cut: today's `…לא נעשה, כי הרשימה השתנתה בינתיים` lines, then the result.
- Gear only or shopping only: the other list leaves no caption, heading or empty state.

**Accessibility.** Each person's name stays a header and `לקנות` a sub-header, so the list a line belongs to is heard without color or icon. The icon is decorative. Targets stay 44px; focus and announcements as today.

**testIDs.** Existing ones unchanged; new `split-buy-${userId}`.

**320px.** The caption and lines fit as gear lines do; the name shrinks first, the quantity and X never.
