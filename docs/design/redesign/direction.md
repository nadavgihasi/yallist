# Direction A: the sun

![Home, trip, list, money](a4.png)

**The idea.** A trip is a place, and its sun is the clock. The cover's sun carries the countdown and sinks toward the hills as the days run out ([a3-sun.png](a3-sun.png)). The same landscape tells the other two stories: on the list the group walks along the ridge to the tent as things get covered; in money, people stand on hills above the water or in it; in חברים, everyone who comes stands by the tent.

## Principles

1. The illustration means something on every tab: time, progress, balance, who comes. It is never only decoration.
2. One question leads each screen: what's next, what is missing, where I stand, who comes.
3. At most one filled violet button. The list has none until something is typed. In money, settling leads while a transfer to or from me is open, and "הוצאה חדשה" is white; it is filled only when nothing is open. In חברים, "אישור" is filled while someone waits, otherwise "הזמנת חברים".
4. Missing things first, gear and shopping together. Settled things fold into one line with faces.
5. Say it once. A count is always "חסר" or "חסרים"; there are no "3/7". A name or an amount is in the picture or under it, never both.
6. Text sits on paper with no card. White means "you can act here": the next step, the transfers, a pill, the input.
7. Nothing floats over content.
8. Item and people names wrap. They are never cut.

## Navigation

- Home: the whole scene and the title open the trip ("לטיול"). "3 אצלך", when and where, and one missing item can be used without opening it.
- In a trip, one bar: הטיול, הרשימה, הכסף, החברים. A tent stands above the current one. The yellow number is everything missing.
- The list has one row: **חסר | להביא | לקנות | אצלי**. It opens on חסר: 11 = 6 to bring + 5 to buy, under two headings. להביא and לקנות show the full lists by category ([a3-segments.png](a3-segments.png)).
- On the trip, one white card holds up to two missing items to take, then "כל 11 החסרים". "3 אצלך" is on home and on the list only.
- Home with several trips: the nearest one leads, the others follow as rows under "אחר כך" ([a3-more.png](a3-more.png)).
- The ••• menu holds חלוקה, going shopping, sharing, new category and copying from a trip.

## Tokens

Colours that exist stay. New: `night #1F1752` (nav bar), `sun #FAE4A4`, `tent #F7D15C`, `water #2F45C0` (money).

| Style | Size/line, weight | Use |
| --- | --- | --- |
| headline | 29/34, 900 | List and חברים. Money: a 18/24, 700 line over the number, 52/58 (44 under 360px, 60 on wide) |
| trip title | 36/38, 27/31, 22/26, all 900 | Up to 18 characters, up to 30, longer. Three lines at most |
| home title | 33/38, 27/31, 22/26, all 900 | Same steps |
| next step | 22/27, 800 | The item in the white card on home; 20/25 on the trip, where one more 48px row follows |
| section | 18/24, 800; 16/22 on the list | |
| row | 17/22, 700 | Names |
| action | 15/22, 700 | Pills and text actions |
| caption | 14/20, 400 | 12 or 13 only for labels in the money picture |

Weight 900 (`Rubik_900Black`) must be added to the app's fonts.

- **Surfaces.** Paper `#F6F2EA`, no outline. White without a border, radius 24, for the next step or the transfers only. The first row under a scene starts 8px lower than its wave. Dividers 1px `#DDD5C7`.
- **Buttons.** Filled: height 52, `primary`, 17/700. Pill: height 44, white, radius 22, `primaryStrong` text, no border; on every missing item ("אני אביא", "אביא עוד", "אביא אחת", "אני אקנה": one act, one look). On white, the pill is paper-coloured and 38px high in a 44px target. In a white card the first act is filled, 46px, and the others are pills, also for "קיבלתי" and "העברתי". Everything else is text with a 44px target.
- **Rows.** At least 56px on the list, 58 elsewhere; side padding 20. **One edge**: title, icons (by their drawn shape, not their 24px box) and the text in the white card all start 20px from the side, so the card sits 8px from the screen with 12px inside. It keeps 10px and the row's own padding above it when a place wraps. A dashed ring (28px, `inkMuted`) means missing.
- **Quantity.** It is grey after the name, joined to it so that it never starts a line alone.
- **Nav bar.** 64px plus the safe area, `night`, a hill line on top. Labels 16px white, the current one at 800. The tent stands 11px above the bar; content is cut above the tent and never runs under it.
- **Input bar.** 46px white field, 1px `#8E8B9C`, violet plus, no filled button. Once something is typed, a filled 44px button appears at the end.
- **Large text.** Rows and lists grow freely. Text in a scene and the nav bar stops at 1.15×, because it sits on a drawing.

## Scene rules

- Heights: home 394, trip 328, list 92 (236 when everything is covered), money 236 with the number inside, trip that ended 300. Under 360px wide: home 338, trip 310. Add the safe area on top.
- Every cover is split into sky, disc and land. The land is placed so that its horizon is 128px above the bottom (trip). The disc is drawn behind the land: radius 66 on the trip, 104 on home.
- Horizon and highest object behind the disc are measured per cover. The disc stops above trees and roofs, so its text is never on a leaf.
- **No sun:** bonfire's crescent becomes a full moon (`#FFF1C9`), and winter gets a pale disc (`#F7F8FE`). The countdown is always a disc.
- What hangs in the sky (clouds, rain, bunting, stars, the ski lift) is left out of the header. The plane moves down to the clouds. The land sits lower on city (60px), forest (56), picnic (26) and ski (18), so that nothing crowds the date or "ימים". The disc stays where it is until the last day before the trip, when it sinks to the real horizon.
- Title is `ink` on 19 covers and white on bonfire ([a3-covers.png](a3-covers.png)).
- **List strip.** A dotted path runs from the right edge to the tent. The leader stands where the covered share of the list puts them; the others follow, 26px apart or a little more. Up to five faces, then "+4". They stay 8px under the trip name.
- **Everything covered.** Evening falls, the tent is lit from inside and the friends stand on both sides of it ([a3-states.png](a3-states.png)).
- The list strip and the money picture keep one sunset palette on all covers; their shapes carry data.

## Money

![Owed, owing, nine people, nine opened, settled](a4-money-cases.png)

- My number is the biggest thing on the screen, in the sky on the right. The hills are on the left, highest first, and the water is on the right. Hills shrink together when a face would touch the number.
- The picture has faces only; mine says "אני" and has a white ring. One caption, on the side with room: "על הגבעות: מי שמגיע לו" or "במים: מי שצריך להעביר".
- Under it, a white card with only my transfers, largest first. With a single transfer its amount is the big number, so the row has the name and the phone for payments. More than three: the rest behind "ועוד 2".
- "המצב של כולם" is one closed row, also with two people. It opens in place to names and exact amounts in two columns. So with nine people the expenses are still on the first screen.
- Ten people or more scroll sideways in the picture.
- Nothing open for me: "הכול סגור", everyone on the line over calm water. If others still have transfers, the closed row stays.
- The scale never goes under ₪100, so ₪8 doesn't look like a mountain.

## Friends

![Someone waiting, further down, not an organizer, alone](a4-friends.png)

- The strip has one figure per person: a face for a member, a small dot beside them for each person they bring, and a dashed ring at the edge for someone waiting. The headline counts them all: "7 אנשים באים".
- Order: who is waiting (organizers, white card), me with what I bring and a stepper "באים איתי", then everyone with their role and what they bring by name ("צידנית, מחצלות ועוד 1"). ⋮ is for organizers.
- Then "הטיול": details, where we sleep, the cover, the split setting, leaving and deleting (a word each, `brand-strong`). Others see only where we sleep and leaving; the split setting shows as a sentence when it is on.
- Alone: "מי בא איתך?" and a filled invitation. No split setting and no leaving, only deleting.

## The evening before, the days, and after

![Evening before, during, after](a4-days.png)

- **Evening before:** where and when, a white card "לארוז הערב" with rings to tick (no filled button), my ride, what is still missing, the first meal.
- **During:** the sun says "יום 2 מתוך 3", high on the first day and lower each day. Where we are, today's meals with the next one in bold, one thing still to buy, the ride home. "+ הוצאה" replaces the invitation in the scene.
- **After:** the evening scene, "היה טיול!" and "סיכום לקבוצה". My open sum leads to settling up, without a name, because people screenshot this screen. Then who took what, the total, the album and "יוצאים שוב?".

## Wide

![Tablet and desktop](a4-wide.png)

- From 744px the scene becomes a full-height panel at the start side, 290px wide, 340 from 1024. It carries the name, the sun, the four tabs on its night ground and the invitation. The cover is drawn at its own size, so nothing is stretched or repeated.
- Tablet: one column. Desktop: two: next step and meals with people; להביא and לקנות; transfers and expenses. The money picture and the walk stay on top of the content.
- The trip adds all meals and "מי מביא מה", which on the phone are one tap away.
- Under 744px: the phone layout, at most 448px. Home on wide is not drawn yet.

## Motion

- Only `transform` and `opacity`. On opening a trip the disc sinks once from yesterday's place to today's (600ms, ease out).
- Taking an item: the ring fills (150ms), the row folds away, the group takes a step (400ms). The tent moves between tabs (250ms).
- When everything is covered, the scene opens to its evening (400ms), the friends arrive one by one and the light comes on, about 1.2s, once.
- Reduced motion: everything is in its final place, with a 150ms fade. No loops and nothing animated per row while scrolling.

## The five tasks, in taps from home

Baseline: measured in today's app (organizer / guest). After: counted on the drawings, not yet tested. Typing isn't counted.

| Task | Today | After |
| --- | --- | --- |
| Open a trip | 1 | 1 |
| Invitation ready to send | 2 | 2 |
| Take something to bring | 2 + a scroll, or 5 / 2 | 1 for the item on home; 2 for one of two on the trip; 3 for any other |
| See everything missing | 4 + 2 scrolls / 3 + 2 scrolls | 2 + 1 scroll |
| Add an expense | 6 / 5 | 3 |
| When and where | 1 / 0 | 0 |

- Joining by link keeps today's screen and taps.
- Three taps for an expense need a form that opens on the amount, moves to "על מה" with the keyboard, and keeps the defaults. It must say in one sentence who paid and who shares: "שילמתי, מתחלקים: דנה, יואב, מאיה ועוד 2". Names, not "8 אנשים, מתחלקים ל־6".
- Small phones, long names and large text: [a4-320.png](a4-320.png), [a4-names.png](a4-names.png), [a4-large.png](a4-large.png).
- Offline and failed loads keep the scene: a `sun` line under the strip says changes will be sent later, and an error replaces only the content.
- Contrast, measured on 2,968 pieces of text in the drawings (every cover at today, tomorrow, 2, 8 and 21 days): none under 4.5:1.

## Sources

[source/](source/) holds the scripts that drew these screens, as text so that nothing runs or lints them. `scene.cjs.txt` splits a cover into sky, disc and land, `hz.json` has each cover's measured horizon, and `a4lib.cjs.txt` draws every screen and has the geometry of the money picture and the walk to the tent. They read each cover as an SVG file, exported from the running app's cover picker.
