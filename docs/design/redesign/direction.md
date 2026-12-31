# Direction A: the sun

![Home, trip, list, money](a2.png)

**The idea.** A trip is a place, and its sun is the clock. The cover's sun carries the countdown and sinks toward the hills as the days run out ([a2-sun.png](a2-sun.png)). The same landscape tells the other two stories: on the list the group walks along the ridge to the tent as things get covered; in money, people stand on hills above the water or in it.

## Principles

1. The illustration means something on every tab: time, progress, balance. It is never only decoration.
2. One question leads each screen: what's next, what is missing, where I stand.
3. At most one filled violet button. The list has none until something is typed.
4. Missing things first, gear and shopping together. Settled things fold into one line with faces.
5. Say it once. A count is always "חסר" or "חסרים"; there are no "3/7".
6. Text sits on paper with no card. White means "you can act here": the next step, a pill, the input.
7. Nothing floats over content.
8. Item and people names wrap. They are never cut.

## Navigation

- Home: the whole scene and the title open the trip ("לטיול"). "3 אצלך", when and where, and one missing item can be used without opening it.
- In a trip, one bar: הטיול, הרשימה, הכסף, החברים. A tent stands above the current one. The yellow number is everything missing.
- The list has one row: **חסר | להביא | לקנות | אצלי**. It opens on חסר: 11 = 6 to bring + 5 to buy, under two headings. להביא and לקנות show the full lists by category ([a2-segments.png](a2-segments.png)).
- The ••• menu holds חלוקה, going shopping, sharing, new category and copying from a trip.

## Tokens

Colours that exist stay. New: `night #1F1752` (nav bar), `sun #FAE4A4`, `tent #F7D15C`, `water #2F45C0` (money).

| Style | Size/line, weight | Use |
| --- | --- | --- |
| headline | 29/34, 900 | List. Money 31/36; 27/36 when I owe; 25/36 (21/36) under 360px |
| trip title | 36/38, 27/31, 22/26, all 900 | Up to 18 characters, up to 30, longer. Three lines at most |
| home title | 33/38, 27/31, 22/26, all 900 | Same steps |
| next step | 22/27, 800 | The item in the white card |
| section | 18/24, 800; 16/22 on the list | |
| row | 17/22, 700 | Names |
| action | 15/22, 700 | Pills and text actions |
| caption | 14/20, 400 | 12 or 13 only for labels in the money picture |

Weight 900 (`Rubik_900Black`) must be added to the app's fonts.

- **Surfaces.** Paper `#F6F2EA`, no outline. White without a border, radius 24, for the next step only. Dividers 1px `#DDD5C7`.
- **Buttons.** Filled: height 52, `primary`, 17/700. Pill: height 44, white, radius 22, `primaryStrong` text, no border; only on items nobody has, and for "קיבלתי" / "העברתי". Everything else is text with a 44px target.
- **Rows.** At least 56px on the list, 58 elsewhere; side padding 20. A dashed ring (28px, `inkMuted`) means missing.
- **Nav bar.** 64px plus the safe area, `night`, a hill line on top. Labels 16px white, the current one at 800.
- **Input bar.** 46px white field, 1px `#8E8B9C`, violet plus, no filled button. Once something is typed, a filled 44px button appears at the end.
- **Large text.** Rows and lists grow freely. Text in a scene and the nav bar stops at 1.15×, because it sits on a drawing.

## Scene rules

- Heights: home 394, trip 328, list 78, money picture 256 under a 58px headline row. Under 360px wide: home 338, trip 310. Add the safe area on top.
- Every cover is split into sky, disc and land. The land is placed so that its horizon is 128px above the bottom (trip). The disc is drawn behind the land: radius 66 on the trip, 104 on home.
- Horizon and highest object behind the disc are measured per cover. The disc stops above trees and roofs, so its text is never on a leaf.
- **No sun:** bonfire's crescent becomes a full moon (`#FFF1C9`), and winter gets a pale disc (`#F7F8FE`). The countdown is always a disc.
- What hangs in the sky (clouds, rain, bunting, stars, the ski lift) is left out of the header. The plane moves down to the clouds. City sits 44px lower and forest 56px, so that the tower and the peak clear the title.
- Title is `ink` on 19 covers and white on bonfire ([a2-covers.png](a2-covers.png)).
- The list strip and the money picture keep one sunset palette on all covers; their shapes carry data.

## Money picture

- Highest balance on the right, lowest on the left. Up to five people have a name and an amount; six to nine have an initial and a rounded amount, with full names below. Ten or more scroll sideways. I am always "אני"; my amount is the headline.
- The scale never goes under ₪100, so ₪8 doesn't look like a mountain ([a2-money-cases.png](a2-money-cases.png)).
- Under it, "מי מעביר לך" lists only transfers to me. "ועוד ₪47.90 ליואב" explains why Tom's ₪229.30 becomes ₪181.40.

## Motion

- Only `transform` and `opacity`. On opening a trip the disc sinks once from yesterday's place to today's (600ms, ease out).
- Taking an item: the ring fills (150ms), the row folds away, the group takes a step (400ms). The tent moves between tabs (250ms).
- When everything is covered, the group reaches the tent, once.
- Reduced motion: everything is in its final place, with a 150ms fade. No loops and nothing animated per row while scrolling.

## The five tasks, in taps from home

Baseline: measured in today's app (organizer / guest). After: counted on the drawings, not yet tested. Typing isn't counted.

| Task | Today | After |
| --- | --- | --- |
| Open a trip | 1 | 1 |
| Invitation ready to send | 2 | 2 |
| Take something to bring | 2 + a scroll, or 5 / 2 | 1 for the item shown; 3 for a chosen one |
| See everything missing | 4 + 2 scrolls / 3 + 2 scrolls | 2 + 1 scroll |
| Add an expense | 6 / 5 | 3 |
| When and where | 1 / 0 | 0 |

- Joining by link keeps today's screen and taps.
- Three taps for an expense need a form that opens on the amount, moves to "על מה" with the keyboard, and keeps the defaults. It must say in one sentence who paid and who shares: "שילמתי, מתחלקים: דנה, יואב, מאיה ועוד 2". Names, not "8 אנשים, מתחלקים ל־6".
- A guest who wants one specific item needs 3 taps against 2 today. The fix is in the build: show the first three missing items on the trip screen, if there is room.
