# Yallist

![Yallist](brand/logo/yallist-lockup.svg)

Yallist is a group-trip app for Israel: one shared list for who brings what and what still needs buying. It is Hebrew-first and right-to-left, warm, quick, and a little playful, like the WhatsApp group it replaces.

**The look in one line.** A trip is a place: its illustrated cover fills the top of the screen, its sun counts the days, and everything below is calm warm paper with night ink, sunset violet for what you tap and orange for what's done.

Home, a trip with its list, the wide panel, sheets and the shared components look like this. Money still has its two views and no picture, and friends, shopping, meals, a new trip, joining and login have the new components in their old order, until each gets its turn. The drawings, the exact sizes and the reasons are in [redesign/direction.md](redesign/direction.md).

![Home, trip, list, money](redesign/a4.png)

## Voice

- **Hebrew first, said the way friends say it.** Plural present tense, not commands: “פותחים טיול, שולחים קישור לחברים”, not “פתח טיול”. Buttons are nouns of action: “פתיחת טיול ראשון”.
- **Short.** Titles run to four words, and explanations take one line. The three-step explainer is the model: a bold item-title, then one caption.
- **Real trip stuff in examples.** Hummus ×3, a tent, a speaker, ice. Never lorem ipsum.
- **English mirrors the same tone**: “Who’s bringing what?”, not “Manage your trip inventory.”

## Logo

The Check-Y is a Y whose arms form a checkmark, and it _is_ the Y of the name. The lockup reads “[mark]allist”. Never set the mark next to the full word “yallist”, which doubles the y.

| Use                           | File                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------ |
| Light backgrounds             | `yallist-lockup.svg`: orange mark, ink letters                                       |
| Dark backgrounds              | `yallist-lockup-reversed.svg`: orange mark, white letters                            |
| In-app and web favicon        | `yallist-icon.svg`: orange tile, white mark                                          |
| App Store / Play Store        | `yallist-app-icon-fullbleed.svg`: square, because the OS applies its own corner mask |
| Tight spots, avatars, loaders | `yallist-mark.svg`                                                                   |

- **Clear space.** Keep at least half the mark’s height free on every side of the lockup.
- **Minimum sizes.** The icon works down to 24px. Keep the lockup at least 24px tall.
- **Live reference.** The Logo card below shows both lockups, the icon at real sizes and the clear-space zone, all drawn from the files in Logos.
- **Don’ts.** Don’t recolor the mark, add shadows, or retype the letters. The wordmark is Rubik Bold, outlined in the files.

## Color

Four roles, each with one job:

- **Paper (`surface`, `line`) is for reading on.** Text and rows sit straight on warm paper. White on it means you can act here: the next step, a pill, a field. No cold grays.
- **Night ink (`ink`, `ink-muted`) is for reading.** Headings and text.
- **Sunset violet (`primary`, `primary-tint`, `primary-strong`) means _do something_.** The one solid button, links and text actions, the line under the selected segment (a form's few choices are `Segments` too), the default avatar, step numerals. It is rare: a screen has at most one solid violet button. `primary-tint` is the quiet fill for step circles and tips.
- **Brand orange (`brand`) means _done_ and _Yallist_.** The logo, a done check, progress. Never a button fill, and never text; `brand-strong` is the orange that can be read (“אצלך”, errors, delete).
- **Category accents (`accent-*`)** give each category its own hue, where a category is shown with an icon or a dot (the item sheet, the category picker). On the lists themselves category titles are `ink`. A category uses the accent picked for it when it was edited, else the one at its position, cycling in order. They are decoration; the name always says which category it is.
- **Money has a direction.** What someone owes is `brand-strong`; what someone gets back is `owed`, the teal of `accent-2`. The same two colors mark an expense's effect on me ("החלק שלך" / "הלווית"). In the money picture the direction is a place: above the water or in it. A word always says which way it goes; settled is `ink-muted`.
- **Avatar colors (`avatar-1`…`avatar-7`)** are pale fills with an `ink` initial. Everyone gets one at random when they sign up and can change it in their profile. A profile photo covers it, and then the picker is hidden. An avatar with no color (sample data) falls back to `primary` with a white initial.
- **Illustration.** The `illo-*` sunset palette is for scenes, tiles and covers. Four more colors join it: `night` (`#1F1752`, the navigation bar), `sun` (`#FAE4A4`), `tent` (`#F7D15C`) and `water` (`#2F45C0`, the money picture). Violet and orange are taken from the same evening, which is why the UI and the covers sit together. A cover may be blue, green or brown; the meaning colors above never change with it.

**Contrast to watch.** White on `primary` is 6.6:1; `primary` on paper is 5.9:1. `brand` on white is 3.1:1, fine for the logo and icons but not text: use `brand-strong` (5.9:1 on card, 5.2:1 on paper). Every accent is at least 4.3:1 on card. `owed` is 5.1:1 on card and 4.5:1 on paper, so money in it sits on cards. Avatar fills take an `ink` initial at 13:1 or more. Text on a scene is `ink`, or white on the night cover (`bonfire`); measure it on every cover, with trees and roofs behind it. Placeholders (`ink-faint`) are 3.3:1 on card and are never the only label.

## Type

Rubik covers Latin and Hebrew in one family. Use 900 for headlines and the countdown, 800 for sections and the next step, 700 for names, labels and actions, and 400 for reading.

| Style       | Size/line and weight           | Use                                                     |
| ----------- | ------------------------------ | ------------------------------------------------------- |
| `wideLead` | 48/54, 900 | On wide, before, during and after a trip. 36/38 above 16 characters |
| `headline`  | 29/34, 900                     | The list's sentence; in money the number is 52/58        |
| `tripTitle` | 36/38, 27/31 or 22/26, all 900 | Up to 18 characters, up to 30, longer; three lines most |
| `nextStep`  | 20/25, 800                     | The item to take                                        |
| `section`   | 18/24, 800                     | A heading over rows; 16/22 on the lists                 |
| `row`       | 17/22, 700                     | Names                                                   |
| `action`    | 15/22, 700                     | Pills and text actions                                  |
| `body`      | 16/22, 400                     | Reading                                                 |
| `caption`   | 14/20, 400                     | The line under a name                                   |

- Big titles get slightly tight tracking. Numbers that change use tabular digits.
- Item and people names wrap and are never cut. A quantity stays on the line of the name's last word.
- Text grows with the system setting. Only text on a scene and in the navigation bar stops, at 1.15×.
- Load Rubik with `@expo-google-fonts/rubik`, one file per weight. In React Native each weight is its own family, so the app's styles set `fontFamily` and never `fontWeight`, which makes web synthesize bold and Android fall back to the system font.

## Layout

- **A scene, then paper.** The top of a trip's screens is a scene from its cover, ending in a wave; the content is on paper under it. The first row starts 8px lower than the wave. Heights are in [direction.md](redesign/direction.md).
- **One question leads each screen**: what's next (home and the trip), what's missing (the list), where I stand (money), who comes (friends).
- **One solid button per screen, and nothing floats over content.** The main action has a bar of its own above the navigation, and the list ends above it.
- **At most one row of navigation and one row of controls** above or below a list.
- **One column, at most `content-max` (448px)**, centered on web, with 20px at the sides (8px for the white card, `space-4` for full-width buttons). No card around rows; space separates groups, and a thin `line` where space isn't enough.
- **RTL is the default.** Lay out with start/end, never left/right (`paddingStart`, `marginInlineStart`). Titles sit at the start (right), actions at the end.
- **Touch targets** are at least 44px (`size-avatar`, `size-button-sm`), also when the drawn shape is smaller.
- **Wide screens** (tablet ≥ 600, desktop ≥ 1024): single-column screens cap at `content-max`, and sheets become centered dialogs. In a trip, from 744px, the scene is a full-height panel at the start side with the tabs on its ground, beside one column of content (two on desktop): [a4-wide.png](redesign/a4-wide.png). Home has the same panel for its nearest trip, with “לטיול” as the solid button under its name and the other trips beside it: [a4-home-wide.png](redesign/a4-home-wide.png). The panel is the only picture on a wide screen; in money it becomes the hills and the water.

### Navigation

- **Home** opens the nearest trip from its whole scene and title (“לטיול”). What's mine, when and where, my own open gap and one missing item are usable right there. Later trips are rows under “אחר כך”, past ones under “טיולים שהיו”.
- **In a trip, one bar at the bottom**: הטיול, הרשימה, הכסף, החברים. It is `night` with a hill line on top, white labels, the current one at 800 with a small tent standing above it. The yellow number is everything missing. Screen readers hear the tab as selected and the number with its meaning.
- Everything else opens as a sheet or a pushed screen from the row it belongs to.

### Scenes

- **The countdown is the sun.** It sinks toward the hills as the days run out: “עוד 8 ימים”, “מחר”, “היום!”. On the days it says “יום 2 מתוך 3”, and after them evening falls. Bonfire has a full moon and winter a pale disc, so there is always a disc.
- The disc's text never lies on a tree or a roof, and what hangs in the sky is left out of the header.
- **On the list the friends walk to the tent** along a dotted path; the leader shows how much is covered (on phones: on wide the headline says it alone). When everything is, evening falls and the tent lights up.
- **Money** is hills and water; see [Money](#money). In friends, on phones, everyone who comes stands by the tent.
- Scenes are decoration for a screen reader, except the sentence they say: the countdown, the share covered, the balances.

### Motion

Only `transform` and `opacity` move. The sun sinks once when a trip opens, the friends take a step when something is taken, the tent moves between tabs. Nothing loops and no list row animates while scrolling. With reduced motion everything is simply in place.

## Iconography

Icons are a rounded stroke on a 24px grid (Lucide), in the color of the text beside them. The lists show no item icons beside the ring; the item sheet does. Icons sit before their label, so they land on the right in RTL. No emoji as icons.

## Components

Logo, Header, Button, Card, Steps and Avatar are specified first, and each has a static preview in `reference/components/` (in v2 colors). The rest of the kit follows under [More components](#more-components). Every component lives in `apps/mobile/src/components`, and the dev route `/dev/components` shows them all in their states, in the current colors.

### Logo

The Yallist logo: the orange Check-Y mark standing in for the Y, followed by “allist” in outlined Rubik Bold.

| Where                             | File                             | Notes                                                                                                                      |
| --------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Light grounds (`surface`, `card`) | `yallist-lockup.svg`             | Orange mark, `ink` letters                                                                                                 |
| Dark grounds (`ink` or photos)    | `yallist-lockup-reversed.svg`    | Orange mark, white letters                                                                                                 |
| In-app tile, web favicon          | `yallist-icon.svg`               | `brand` tile, `radius-icon` corners, white mark                                                                            |
| App Store / Play Store            | `yallist-app-icon-fullbleed.svg` | Square. Export it at 1024×1024 for iOS; on Android use the white mark as the adaptive foreground over a `brand` background |
| Loaders, tiny spots               | `yallist-mark.svg`               | The mark alone, `brand` only                                                                                               |

- **Clear space:** half the mark’s height on every side, shown as the dashed zone in the preview.
- **Minimums:** the icon at 24px, the lockup at 24px tall.
- **Never** set the mark beside the full word “yallist”, retype the letters, recolor the mark, or add shadows or outlines.
- The logo is the only place `brand` appears at full size. On screens it marks what's done: a check, a ring.

The consumer provides only placement and size, because the files are final artwork.

### Header

The scene is the header.

- **Home:** the logo at the start, the account avatar (`size-avatar`) at the end, the sun between them and the trip's name on paper below.
- **The trip:** back at the start, “הזמנת חברים” at the end as a paper-colored pill, then the trip's name and dates beside the sun.
- **The list and money:** back (its centre 30px under the safe area on every place) and one line, the trip's name on the list and in friends, and in money “מגיע לך” over the number.
- **Other screens** (profile, new trip, meals) have no scene of their own: back, a title in `headline`, on paper.
- One title per screen, marked as a heading. In RTL it is on the right; build with start/end so it flips by itself.

### Button

| Variant | Height           | Fill      | Label                                    | Use                                                                                      |
| ------- | ---------------- | --------- | ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| Solid   | 52, or 46 in row | `primary` | 17/700 in `on-primary`                   | The one main action                                                                      |
| Pill    | `size-button-sm` | white     | `action` in `primary-strong`, no outline | The act a row asks for: “אני אביא”, “אביא עוד”, “אני אקנה”. One act, one look |
| Text    | 44 target        | none      | `action` in `primary-strong`             | Everything else: Waze, “לארוז”, “+ הוצאה”                                                |
| Danger  | 44 target        | none      | `action` in `brand-strong`               | Leave and delete                                                                         |

- All are `radius-pill`, with no shadow. On a white card the pill is paper-colored and 38px high in its 44px target.
- When two actions compete, the one the person came for is solid and the other turns white. In money, while I owe, the solid button is “העתקת המספר” and then “העברתי”; while I'm owed it is “קיבלתי מרוני”; only when mine is settled is it “הוצאה חדשה”. Equal people get equal rows: a radio chooses the payer, and the one button names them. My own gap comes before the group’s.
- The icon comes before the label, so it sits on the right in RTL. It is a rounded stroke in the label color.
- Labels are actions as nouns (“פתיחת טיול ראשון”) or the person's own words (“אני אביא”), at most three words.
- **A pill that stays on** (“אני אבשל” on a meal): once pressed it has a check before the label, and the same tap takes it back. No confirmation and no toast: the row is the answer.
- Never an orange fill.

The consumer provides the label, an optional leading icon, and the press handler.

### Card

White, `radius` 24, no outline and no shadow, 8px from the screen edges with 12px inside, so its text starts on the same 20px line as the title and the icons. It marks the one thing to act on, so a screen has one at most: the next step on home and on the trip, my transfers in money, who waits for approval in friends. Everything else sits on paper without a card.

- **Next step on home:** a caption (“עוד אף אחד לא מביא”), the item in `nextStep`, the solid “אני אביא” at the end.
- **On the trip:** the same, then one more item with a pill, then “כל 11 החסרים”.
- In sheets, fields and groups may still use a `surface`-filled box. A card never nests another card.

### Steps

A numbered how-it-works list: a circled numeral at the start, then a bold title and a one-line caption.

- Circle is `size-step`, `primary-tint` fill, `radius-pill`. The numeral is `step-number` in `primary`, which passes as large text.
- Title in `item-title`/`ink`, caption in `caption`/`ink-muted`, with `space-1` between them. The circle sits `space-4` from the text.
- Rows are `space-6` apart. Use three steps; four at most.
- Write each step as a plural-present action plus its payoff: “שולחים קישור בוואטסאפ / החברים מצטרפים מהדפדפן”.

The consumer provides the ordered items (title and caption). Numbering is automatic.

### Avatar

A circular badge for a trip member: their photo, else their initial.

- `radius-pill`, at one of the `avatar-*` sizes: `md` (32) by default, `sm` (28) in stacks, `lg` (44) in the header and people rows, `xxl` (96) on the profile.
- The initial is in `ink` on the person's `avatar-*` color, or in `on-primary` on `primary` when there is no color. `dimmed` (someone left out of an expense) is `primary-tint` with a `primary-strong` initial.
- A profile photo covers the badge; the initial shows while it loads or if it fails. Photos are kept on the device, so they show offline.
- `AvatarStack` overlaps up to `max` avatars, each ringed in `card`, with a `+N` bubble in `primary-tint`, and names them beside the stack (“דנה, אבי ונועה”).
- Show the first letter of the Google display name, in whatever script the name uses (Hebrew or Latin).
- As a button it needs an `aria-label` (“החשבון שלי”), because the letter alone says nothing.

The consumer provides the member’s display name.

## More components

The rest of the kit, in `apps/mobile/src/components`. Each is drawn with the tokens above and nothing else.

### Controls

| Component          | Look                                                                                                                                         | Use                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `NavBar` | `night` with a hill line, white 16px labels, a tent above the current one | The four places of a trip |
| `Segments` | One row of words, 17px, the selected one 800 over a 3px `primary` line; no fill | חסר / להביא / לקנות / אצלי on the list |
| `FilterChip`       | No outline: paper on white, white on paper; selected is solid `primary`. An optional count in tabular digits                                 | Filters inside a sheet                                                                |
| `PersonChip`       | No outline: paper on white, with an `ink-muted` name; selected is `primary-tint` with a check                                                           | Who shares an expense                                                                                  |
| `SuggestionChip`   | `surface` fill, a muted “+” and an `ink` label                                                                                               | Quick fills on a card                                                                                  |
| `Switch`           | `primary` track when on, `line` when off, a white knob that moves to the end when on                                                         | Settings and “אני אביא את זה”                                                                          |
| `CheckRow`         | A `primary` checkbox, an `item-title` and a muted detail at the end                                                                          | Picking several items (copy from a trip, take from my bag)                                             |

Every control has a `primary` focus ring on web, and chips in a group are announced as one choice.

### Fields

- **The add field on the list**: a white 46px pill in its own bar above the navigation, with a violet plus and “מה עוד צריך?”. It adds one item; a solid button appears at its end once something is typed, and the full form opens from it.
- **`TextField`**: a bold 15px label over a `surface`-filled box with `radius-input`, `ink` text and an `ink-faint` placeholder. An error line under it is bold 13px `brand-strong`; a hint is `ink-muted`.
- **`AmountField`**: the big “₪ 120” input, in `md` (an item's price) or `lg` (an expense). The ₪ is 800 in `ink-muted`.
- **`DateField`**: a tile with its label over the date and a calendar icon at the end. Hover and press fill it `primary-tint`; keyboard focus outlines it in `primary`.
- Hebrew inputs are pinned right to left on web, where an empty input would otherwise start left to right.

### Status and progress

- **Counts have one meaning**: what's missing, always as “חסר 1” or “חסרים 4”, in `brand-strong` beside a heading. No “3/7”.
- **`StatusRing`**: the mark at the start of a list row, 28px, or 38 with the item's own icon inside it (people can turn the icons off in their profile). Dashed `ink-muted` when nobody has it, a solid `ink-muted` ring when someone does, a filled `brand` circle with a white check when it's done (the states are in [HANDOFF.md](HANDOFF.md)). None once the trip is over.
- **The line at a glance**: “חסרים 11”, “3 אצלך”, how ready a trip is, in words. On home “3 אצלך” is the first row under the title; on the trip “כל 11 החסרים” is a link in the white card. Every state is in [glance-design.md](../specs/glance-design.md).
- **`Progress`**: on the list the walking friends show it. The orange bar on a `line` track stays for sheets.
- **`Pill`**: a badge, not a button: a count or a state (“חסרים 13”, “אצלך 2”, “עוד 14 ימים”) in tabular digits. `neutral` is `surface`/`ink`, `primary` is `primary-tint`/`primary-strong`, and `brand` is `brand-strong` on `card`, because the orange needs white under it. `onCover` is `ink` on `card`.
- **`Stat`**: a `stat` value over its `caption` label. A row of them sits in a plain card.
- **`Countdown`**: the sun of the scene, on home and on the trip. A row of a later trip says it in its caption (“עוד 29 ימים”).

### Containers and overlays

- **`Group` and `Row`** (`Rows.tsx`): rows on paper under a `section` heading, with no box. A row is at least 58px and has two targets at most: itself and what's at its end. **`NextCard`** is the screen's one white card, around what there is to do. **`Box`** is a paper box inside a sheet.
- **`Scene`, `Strip`, `NavBar`, `TripPanel`**: the trip's place, what it folds into, the four places under it, and all of them in one on a wide window.
- **`ActionBar`**: a screen's own action, in the layout under the page, so it covers nothing. Filled where it is the one thing to do, white where something else comes first, and shaped like a field on the list.
- **`Sheet`**: modal routes render one. A white card with a `line` grabber, inset 8 from the screen edges, over `scrim`: the title in `section`, a plain ✕ in a 44px target, and an optional footer pinned at the bottom with at most one solid button. It is as tall as what's in it, up to a gap at the top, and rises 24px as it fades in (250ms; only the fade under reduced motion). On tablet and desktop it becomes a centered dialog. Escape closes it on web.
- **`Toast`**: a short message at the top, on `ink` with white text and `shadow-float`. `success` adds a `brand` check, `error` an alert icon and interrupts screen readers. An action (undo) is in `primary-tint` and keeps it up longer.
- **`Callout`**: one tip per screen, a white card on paper and a paper box on white, with no outline: an info icon, an `ink` title, one `ink-muted` line (or two, each cut rather than wrapped) and an optional button, with a `quiet` one beside it (`AgainOffer`, to undo), or an X at the end of the title row that turns it down (`AgainOffer`).

### States

- **On a trip, empty and error states keep the scene** and replace only the content, with a `headline`, one line and the next action. Being offline is one `sun`-colored line under the scene.
- **`EmptyState`**: empty, error, not-found and waiting states elsewhere, straight on what it's drawn on, with no box. An optional spot (`size-spot`), the title in `section`, one line, and up to two actions, a pill then text. `StateScreen` centers one as a whole screen.
- **`Skeleton`**: the shape of a screen while it loads: lines and circles straight on the paper (`line`; `ground` on white) that pulse, and stay still under reduced motion.
- **`Loader`**: full-screen waits only (app start, the join preview). Nothing for 300ms, then the Check-Y drawing itself in `brand` on a loop, and one line of copy after 2s.

### Lists

- The list opens on **חסר**: everything missing, gear and shopping together, under “להביא” and “לקנות”. The two full lists show categories. Its headline is a sentence (“חסרים 11 דברים”).
- **`ItemRow`**: the ring, the name with its quantity in `ink-muted`, a caption only when it adds something (“חסר 1 · אצלך 1”), and a pill. Tapping the row opens the item.
- **What's covered folds** into one line per category: the faces and “3 כבר מסודרים”. It opens in place.
- Splitting the list, going shopping, sharing, new category and copying are in the ••• menu.

### Money

- My number is the biggest thing on the screen, under “מגיע לך” or “עליך להעביר”; with nothing open it is “הכול סגור”.
- **The picture**: people stand on hills above the water when they get money back, and in the water when they still have to pay. It has faces only, and only the water is labelled (“צריכים להעביר”); names and amounts are in the rows. A side has seven places, the last one “+4” when there are more people. Who pays whom among the others, everyone's balance, sending it on WhatsApp and recording any payment are behind one row on the phone, “המצב של כולם”; on wide the transfers show and the balances are behind a row. Under ₪100 it is drawn small, so ₪8 is not a mountain.
- **Transfers** are the white card: only what comes to me or goes from me ([cases](redesign/a4-money-cases.png), [more](redesign/a4-money-more.png)). When I owe, the card has the number for Bit or PayBox beside the sum and copies it. When I'm owed, it confirms what arrived and asks for my number if I have none. Then the expenses by day, on paper, each with who paid (“אני” for me), my share and its receipt. Where every ability is: [direction.md](redesign/direction.md#where-todays-abilities-are).
- For a screen reader the picture is a list of names, amounts and directions.

### Friends

- The headline counts everyone who comes, with or without the app. Me first with the stepper “באים איתי”, then a row each: name, role, what they bring by name.
- Under them the trip's own rows: details, where we sleep, cover, split setting, leaving and deleting ([a4-friends.png](redesign/a4-friends.png)).

### Trips and items

`PlanCard`, `TodayCard` and `RecapCard` below describe today's app; they become the rows in [a4-days.png](redesign/a4-days.png) with the trip's own redesign.


- **Meal ingredients**: the meal row ends in one 44px line, “+ מצרכים” or a count with how far the shopping is over the names, opening a sheet where the field comes first and keeps focus after each add, over one line of feedback and the items as `ItemRow`s, newest first. On the lists, the meal's name starts the item's note line after a utensils icon ([specs/meals/ingredients.md](../specs/meals/ingredients.md)).
- **The bought card (`ReceiptsCard`)**: on the shopping list, after the categories, `נקנה` titled like a category. A row per shopping run: a done ring, `8 פריטים · ₪640` over who paid (and a description someone wrote), which opens the expense, and a 44px chevron that shows its items as `ItemRow`s with no action or status line. The amount is text, never a price pill, and no item of a run shows one anywhere ([specs/shop-one-receipt.md](../specs/shop-one-receipt.md)).
- **A quantity that follows who's coming** (in the item form, only for `כמות`): inside the quantity box, a 44px switch row `לפי מספר האנשים` under the stepper. On, the stepper is `אנשים לכל אחד` (1–20) and the answer sits under the switch: `צריך 5` as an `item-title` over an `ink-muted` `caption` with the rule and head count. The item sheet says the same in one `caption` line under the status, and a second when more is taken than needed, with no warning color. List rows show nothing new ([specs/per-person-quantities.md](../specs/per-person-quantities.md)).
- **Pick before joining** (`JoinPicks`): the missing things on the invite are chips to tick, in the look of `PersonChip` without the avatar; a long name wraps and is never cut. Where several are missing, a line of `FilterChip` numbers opens under the group. The join button counts what's ticked.
- **Split what's left**: in the list's ••• menu. Its sheet is a draft grouped by person: an avatar, the name and a count, with a quiet `לא הפעם`; under them 48px lines of a name, a quantity, a chevron that opens `PersonPicker` in place and a 44px X; then what they buy, the same lines under a `לקנות` caption with the cart. A line taken out stays, muted, with `החזרה`; people left out are unchecked `PersonChip`s at the bottom. The footer's one button stays in reach, with any trouble said above it ([specs/split-whats-left.md](../specs/split-whats-left.md)).
- **`PlanCard`**: before the trip's days, under the scene (top of the side panel on desktop). No longer a card: rows on paper around the white next-step card, for the same content. A row each for the meeting place and hour, what's missing (with `אצלך 3` and the share button beside it), my ride and the meals. Once nothing shared is missing and two or more are in, the lists row has everyone's faces (`xs`, up to 5) under `הכול מכוסה`, as `ReadinessHero`'s line does ([specs/covered-postcard.md](../specs/covered-postcard.md)). It stands in for the place row and `ReadinessHero`, and its meals row opens the meals page ([specs/meals/design.md](../specs/meals/design.md)); `RidesCard` shows under it once the ride row is tapped. The evening before, an `illo-sky` band `מחר יוצאים` leads it, as on `TodayCard`, with `לקבוצה` at its end in place of the lists row's share button, my ride comes up under the place, and `TomorrowThings` lists what's still mine to pack or buy, each with a `StatusRing` to tick, in place of `אצלך 3` ([specs/tomorrow-card.md](../specs/tomorrow-card.md)). `chevronDown` for what opens in place, `chevronEnd` for what leads elsewhere ([specs/before-trip.md](../specs/before-trip.md)).
- **`CoveredPostcard`**: becomes the lit tent scene of the list, with the same trigger and the same `לקבוצה`; until it is built, as follows. Once everything shared is taken, once per person, device and trip: above `PlanCard` before the trip, in `ReadinessHero`'s place on its days. An `illo-sun` band, the second band color after `illo-sky`, with `הכול מכוסה!` and a 32px `brand` stamp with a white check, tilted; under it the faces (`lg` from 390px, else `md`; 5 circles at most, me first) and a soft `לקבוצה`. It plays once, about 900ms: the card fades in, the faces pop in one by one, the stamp lands; with reduced motion it's there at once ([specs/covered-postcard.md](../specs/covered-postcard.md)).
- **`TodayCard`**: on the trip's own days, under the dates (top of the side panel on desktop): an `illo-sky` band with the day and `לתפריט`, then the meeting place (with its hour on the first day), one row for my ride and up to two of today's meals with their `אני אבשל`. It takes the place row; `RidesCard` shows under it once the ride row is tapped, without its status line ([specs/meals/today.md](../specs/meals/today.md)).
- **`RecapCard`**: a finished trip, under the dates (first in the side panel on desktop): an `illo-sky` band with `היה טיול!` and a white round share button, then up to 6 faces (5 under 360px) and the head count, what up to 4 people took, the total spent over one outlined `ground` row with where I stand (the row opens settling up), the album, and a quiet `לתפריט`. Nothing about anyone else's debts, as people screenshot it ([specs/trip-recap.md](../specs/trip-recap.md)). Under it, `יוצאים שוב`: a white outlined `PillButton`, `lg` and `wide`, so the settle row stays the one tinted thing to tap ([specs/duplicate-trip.md](../specs/duplicate-trip.md)).
- **`Cover`**: a trip's cover scene. There are 20 (`COVER_IDS`), flat layered illustrations in the style of the `illo-*` palette. Each is split into sky, disc and land for the scenes above; rows of later and past trips show it whole in a 76×58 thumbnail. The list strip and the money picture keep one sunset palette on every cover, because their shapes carry data. `CoverPicker` is the grid of thumbnails, five a row, with the picked one outlined in `primary`.
- **`TripTile`**: the rounded icon tile (`radius-icon`) for a trip's template, in an illustration color: tent on `illo-tent`, mountain on `illo-hill`, and so on. Templates use it.
- **`TemplateTile`**: a template to start from, with its tile, name and item count. Selected is `primary-tint` outlined in `primary`.
- **`ItemIcon`**: an item's thin line icon, chosen by its name, in `ink-muted` or its category's accent. It is on the item sheet and in pickers, not on list rows, where the name leads. People can turn item icons off in their profile.
