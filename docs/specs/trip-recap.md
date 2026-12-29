# Trip recap: "היה טיול!"

The trip screen once a trip is over: a closing moment that fits one screenshot. It shows only what was recorded,
and no one's debts but the viewer's own.

## When

- `countdown(...).phase === 'after'`: from the day after `endsOn`, by the device's date.
- Derived on every render, with nothing stored. Moving the dates forward brings planning back as it was.

## The screen

Top to bottom (desktop: the card is first in the side panel):

1. Cover, without the countdown, album pill or invite (the desktop top bar's too). Back and the organizer's cover button stay.
2. Name and dates. No avatars, headcount or meeting place: the card has the people.
3. **The recap card**, in place of the readiness, today, rides and meals cards and the joined prompt.
4. The tabs, as today.

Under the card, closed, the rides card stays for someone in a car with a rider: its `דלק` is the only way to add
the car's fuel, which [rides/fuel.md](rides/fuel.md) keeps after the trip. Desktop drops the side panel's money
card (same total, and a share this screen doesn't want), and the panel doesn't stick: the recap can be taller
than the window.

One `Card` (`trip-recap`), `padding: 0`, `space[4]` between blocks. Its band is like the today card's
(`colors.illustration.sky`, `space[4]` at the sides, at least `space.touch` high) with `היה טיול!` in
`type.sectionTitle`, `ink`, as a header. The two are never on screen together. The body has `space[4]` padding.

### 1. People

- `Avatar` `lg` for active members, me first, wrapping with `space[2]`, at most 6 circles (5 under 360px), a `+N` among them.
- Under them, `headcount(active, extra)`: `5 משתתפים`, or `8 אנשים` when companions were recorded. A missing count
  is 0, and nobody is estimated. Read out as the names, then the count.

### 2. מי לקח מה

- A claim says who took something on, not that it arrived, hence `לקח`.
- Shared items (`kind !== 'each'`) claimed by active members: all from ציוד, and from קניות only those bought
  (with a linked expense).
- One row per person who has any, in member order (no ranking), at most 4: avatar `sm`, the name (`itemTitle`, one
  line), and under it the first items (`fitNames`, 30 characters, 22 under 360px) with `ועוד N` apart, never cut.
- Then one link (`space.touch`): `לרשימה המלאה`, or `ועוד 3 אנשים · לרשימה המלאה`. Opens `tab=bring&part=shared`, or קניות when nothing from ציוד was taken. Tabs open in place (`router.setParams`).

### 3. Money

- `ההוצאות בטיול` (`caption`) over the total (`type.stat`, `FitAmount`). No share or average per person.
- **Settle row** (`trip-recap-settle`): the whole row is one button, at least 56px, `radius.input`,
  `colors.ground` with a `colors.hairline` border (`owed` is too faint on a tint), with `להתחשבנות` and a chevron at the end. It opens
  `/trips/<id>?tab=money&part=settle`. Its text is the first that applies:

| State                     | Text                                                        | Color         |
| ------------------------- | ----------------------------------------------------------- | ------------- |
| I owe                     | `עליך להעביר ₪120` (all my transfers together)              | `brandStrong` |
| I'm owed                  | `מגיע לך ₪80`                                               | `owed`        |
| I'm square, others aren't | `החשבון שלך סגור · העברה אחת פתוחה` / `… · 2 העברות פתוחות` | `ink`         |
| Nothing open              | `כולם מסודרים`, after a small `brand` done check            | `ink`         |

Transfers of mine that net to zero but are open take the "I'm square, others aren't" row.

### 4. Album

- Set: a tonal `lg` pill with the image icon, `פתיחת האלבום`.
- Unset, organizer: `אלבום משותף לתמונות מהטיול ב־Google Photos` and a tonal `sm` pill `הוספת אלבום`.
- Unset, everyone else: nothing.

If the trip has meals, a quiet `לתפריט` link ends the card, so the meals page stays reachable.

## Lists and money below

- ציוד and קניות stay, with their rows and who took each. A row still opens its item. Gone: filter chips,
  progress and missing counts, packing (the row's ring and `ארוז`), claim buttons, the category ✎, the bag's
  offers, suggestions, copy from a trip, every add button (floating too), invite.
- A row starts with its icon. Nobody took it: no status line. Taken, all or in part: only who had it (`אצל דנה`).
  Per person: `3 מתוך 5` with no `עוד לא`. A quantity says how many there were (`×6`), not `2/6`.
- Two things stay because nothing else does their job: `הרשימה שלי` still offers to add what I brought to my
  bag, and a shopping run I left open keeps its banner, the only way to finish or cancel it.
- An empty list says `לא היו פריטים ברשימה`.
- כסף is unchanged, adding expenses and payments included: receipts turn up late. The phone's money tab has no
  recap card, as it has no card; it and the pinned bar still say `הסתיים`.
- ניהול is unchanged: dates, album and members are managed there.

## Edges

| Case                                  | What shows                                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| No expenses, no open transfers        | No total or settle row. One link to כסף: `לא נרשמו הוצאות`                                     |
| Payments or transfers but no expenses | The settle row, no total                                                                       |
| No claims that count                  | No "מי לקח מה" block                                                                           |
| Alone                                 | No faces, headcount (unless companions) or "מי לקח מה"; no settle row without a transfer       |
| Former members                        | Not among faces, count or claims. Their open transfers count, and my sum includes them         |
| English names                         | `writingDirection: 'ltr'` when `startsLtr`, cut at their end; `ועוד N` stays apart             |
| 320px                                 | No sideways scroll. The settle text wraps; `להתחשבנות` drops below it; amounts are never cut   |
| Offline                               | Draws from the saved trip, as of the last answer. With none saved, the offline screen as today |
| Loading                               | The existing trip skeleton. Never show planning cards first                                    |

## Motion

The faces fade in and rise `space[2]` over `motion.base`, once per trip per app session (not again when tabs
switch). None with reduced motion. No confetti, sound or looping.

## Sharing

- At the end of the band: `ShareButton`, 44px, `colors.card`, read out as `שיתוף סיכום הטיול בוואטסאפ`. Any member.
  Hidden when there are no people, claims or expenses to tell of.
- A WhatsApp text: `<name> (<dates>): היה טיול!`, the head count and up to 5 names, what up to 4 people took (3
  things each), the total, and a link to the site. Friends who weren't there may read it, so it never holds a
  debt or the invite link.

## Going again

`יוצאים שוב` sits under the card, above the tabs ([duplicate-trip.md](duplicate-trip.md)).

## Home: past trips

`PastTripRow` stays one compact row under `טיולים שהיו`, and the whole row opens the recap.

- A 56px square of the trip's `Cover` scene (`radius.icon`) replaces `TripTile`, so the row and recap match.
- Name; then `דצמבר · 5 משתתפים`, with the year when it isn't this one. The count is
  everyone coming, as on the card (`4 אנשים` once someone brings others; [headcount.md](headcount.md)).
- Third line, only while I have an open transfer, as on an upcoming card: `עליך להעביר ₪120` (`brandStrong`) or
  `מגיע לך ₪80` (`owed`). If they net to zero, `openTransfers(n)`.
- With none, the done check as today. No `היה טיול!` on rows: the heading says it.

## Build notes

- Replaces the `after` branch of `ReadinessHero`. New copy goes in `he.ts`. No API or cache change.
- Update `DESIGN.md`: the `illo-sky` band, the recap card, and past rows using `Cover` rather than `TripTile`.
