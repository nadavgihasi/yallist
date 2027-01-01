# Redesign: audit and principles

From the real screenshots at 390×844: one trip (קמפינג בחוף דור), 5 members (7 people), 20 items, 3 expenses.
The three directions drawn from this are in [directions/](directions/) (`a.png`, `b.png`, `c.png`).

## What is wrong, screen by screen

**Everywhere**

- Nothing leads. A place, a missing item, a phone number form and a setting all get the same white outlined card.
- Violet means "tap", but it is on almost every row. The first list screen alone has a selected tab, an underlined tab, a selected filter, tonal buttons and the floating button, all violet.
- The floating button covers content: a category title and the first item (trip), amounts and names (money), the share button (settling up), meal buttons (meals).
- The covers are the most ownable thing we have. They are a 128px strip on one tab, and gone from shopping, money and people.
- Titles go straight from 34 to 16. There is no middle voice, so lists read like settings.

**Trip**

- 742px come before the first category: cover, title, a card with four rows, tabs, a second row of tabs, progress and filters. The first item is at about 812px, half under the floating button. **No item is fully visible.**
- The count of what is missing appears four times (card, tab, sub-tab, filter) with three values: 11, 6 and 6. They are all correct, and nobody can tell why they differ.
- "אצלך 3" beside a share icon looks like one control.
- Leaving the first tab changes the header: the title shrinks, and the cover, people and invitation go away. It feels like another app.

**List and shopping**

- Each row says "missing" three times: a dashed ring, the word "חסר" and a button.
- Covered items take the same room as missing ones, although nobody has to act on them.
- "הוספת פריט" in each category, plus the floating button, plus a pencil in each category: the tools outnumber the content.

**Money and settling up**

- The top of the first tab has three amounts at nearly one size. No picture shows who is up and who is down; only my own balance leads.
- The phone form is the largest thing on the screen and pushes expenses to 680px. It matters once, when someone pays me.
- Expenses and settling up are two tabs for one question.

**Home**

- With one trip, everything below 400px is empty except a version number. The card leads with a balance and names nothing to do.
- When and where we meet, the question asked most on the last day, isn't there.

**People**

- The tab is called "ניהול" (management), but it is about friends. A split setting sits among them.

**Sheets**

- New item: three ways to add, 7 category chips and three quantity cards come before the button. #239 fixes the order.
- Item: name, state, a button and five person chips all ask "who brings it". #239 makes it one control. A short sheet still opens full height with a hole in the middle.
- New expense: suggestions from the shopping list take three rows, above "who paid".
- Invitation: the link appears twice. The one clear button is right.

**Join and new trip**

- Join is the best screen today: cover, name, people, what is missing, one button. The other screens should learn from it.
- In join, the button sits under the name field and stays pale until a name is typed, without saying why.
- New trip: the docked button covers the trip kinds.

## The five tasks today

Counted by the Trip user in the running app at 390×844 on 31 December 2026. Every tap counts, also into a field; typing doesn't. A scroll is one swipe.

| Task | Organizer, from home | Guest | Where they stopped to think |
| --- | --- | --- | --- |
| 1. Open a trip, and join by link | 1 tap; an invitation ready to send: 2 | from the link: 2 | Nowhere. The invitation is the best screen |
| 2. Take something to bring | 2 taps, 1 scroll; by the natural route 5 taps, 1 scroll | 2; while joining, 1 more | "חסרים 9" opened shopping. Moving to gear jumped to the top and dropped the filter |
| 3. See what is still missing | 4 taps, 2 scrolls | 3 taps, 2 scrolls | It says 9 on top and 4 + 5 in the tabs, and there is never one list |
| 4. Add an expense | 6 | 5 | The amount isn't focused, the chosen payer is off the screen, and "8 אנשים, מתחלקים ל־6" doesn't say who |
| 5. Find when and where we meet | 1 | 0 | The hour and the place are there, but not the day |

Their one wish: "חסרים" opens a single list of everything missing, gear and shopping, with buttons to take it.

## What good apps do

From knowledge of these products, not a fresh study; no web sources were used.

- **Travel (TripIt, Airbnb trips, Polarsteps):** the next thing in time is on top and everything else waits. A full-width picture makes a trip a place, not a record.
- **Shared lists (Bring!, Things, AnyList):** one tap does the job on the item itself. Done things fold away. Adding is a field that is always there, not a form.
- **Shared money (Splitwise, Tricount, Settle Up):** a sentence says where I stand before any table. Direction always has a word, not only a colour. Tricount shows everyone's balance as bars around a middle line, which is read faster than a list.
- **Events (Partiful, Luma):** the invitation has a personality, and it stays through the whole event. One answer button.
- **WhatsApp, which we replace:** people already know a field at the bottom and a round button beside it.

## Principles

1. **The trip is a place.** Its illustration is on every tab, not only the first.
2. **One screen, one sentence, one filled button.** If two things want to lead, one of them moves.
3. **What is missing comes first; what is settled folds into one line.** No filter is needed to see what is missing.
4. **Say it once.** A state gets one sign and one word per row.
5. **Violet is rare.** One filled button. Row actions are plain violet text with a 44px target.
6. **Nothing floats.** The main action has its own space at the bottom, and the list ends above it.
7. **Money is a picture first**, then a sentence about me, then rows.
8. **Ask when it matters.** The phone number, split settings and the bag appear at their moment, not always.
9. **Colour comes from the cover; meaning does not.** Violet, orange, teal and the person colours keep their jobs on all 20 covers.
10. **No card unless it can be acted on.** Text and space do the rest.

## The directions

| | A. The sun (`a.png`) | B. Layers (`b.png`) | C. The road (`c.png`) |
| --- | --- | --- | --- |
| Idea | The cover's sun is the countdown; calm paper below the scene | The illustration's layers are the screen, each says one sentence in huge type | The trip is a road through time; items are things in the trunk |
| Navigation | Bottom bar: הטיול, רשימה, כסף, חברים | The same four places as words on the dark ground, a tent marks the current one | No tabs: a road with stops, each opens a full screen |
| List | Rows, missing first | Large type on full colour | Tiles, all 12 items in view |
| Money | Hills above the water, anchors below it | Two equal columns of blocks | Ribbons from who pays to who gets |
| Main risk | The scene takes height on small phones | Text on 20 different sets of cover colours | Tiles don't fit long names; more going back and forth |

## Where today's abilities go in A

- Invitation: a button in the scene on הטיול, and in חברים. Cover, trip details, leaving and deleting: the trip title and חברים.
- Rides and meals: rows on הטיול. Settings for splitting: כסף, under a menu.
- Shared and private lists, the bag: אצלי in רשימה. Going shopping, sharing the list and new category: the menu beside the segments; going shopping is a text action when לקנות is open.
- Splitting the list (חלוקה): beside the segments; in the menu on narrow phones (at 320px it doesn't fit).
- Editing a category: tap its name. Packed: the ring, as in #241.
- Quantity items: "אביא עוד" adds one; tapping the row opens the exact count.
- Phone for payments: asked in כסף when someone owes me and no number is saved; always in the profile.
- Settling up, payment history and export: under the transfers in כסף.
- The field on רשימה adds one item; its "more" opens today's full form (several items, copying, quantity, category).
- The field on כסף opens the expense form with the amount in focus. Payer and split keep today's defaults.
