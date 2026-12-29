# Duplicate trip: "יוצאים שוב"

A finished trip starts the next one. Data and API: [the plan](duplicate-trip-plan.md); where they differ, this wins.

## The button

- `יוצאים שוב`: `PillButton` `card` `lg` `wide`, `calendar` icon (20, `ink`), test id `trip-again`.
  White and outlined, so the settle row stays the one tinted thing to tap.
- Directly under the recap card, before the rides card and the tabs. Desktop: under the card in the side panel.
- Every active member sees it, the same. Read out as `יוצאים שוב: טיול חדש עם הרשימות של <name>`.
- Opens `/trips/new?from=<id>`.

## The form

The new trip form, with these changes:

| Part          | With `from`                                                                            |
| ------------- | -------------------------------------------------------------------------------------- |
| Title         | `יוצאים שוב`                                                                           |
| Cover preview | As today, starting from the old cover and name, so the old trip is recognized at once  |
| Name          | As typed last time. A whole-word year equal to the old trip's becomes the new one      |
| Dates         | See below, with the hint `אותם ימים בשבוע. יש חג באמצע? כדאי לבדוק` (`caption`)        |
| Meeting place | Empty. If the old trip had one, a chip under it: `כמו בפעם הקודמת: <place>`, tap fills |
| Template      | Tiles, template preview and tip are gone                                               |
| What comes    | A card under the fields, above the cover picker                                        |
| Button        | `יצירת הטיול`, `יוצרים את הטיול…` while sending, floating on a phone as today          |

**Dates:** the old start plus 364 days until it isn't past, same length, so the weekdays stay. This replaces the
plan's `nextDates` rule. **What comes** (`new-trip-from`, the preview card's style):

- Heading `מה עובר לטיול החדש`.
- `12 פריטי ציוד · 8 לקניות · 4 קטגוריות` (`body`). A zero part is left out; one is `פריט ציוד אחד`,
  `פריט אחד לקניות`, `קטגוריה אחת`.
- `בלי מי שלקח מה, בלי כסף ובלי הסעות. הכמויות כמו בפעם הקודמת.` (`caption`, `inkMuted`).
- No items and no categories: `בטיול ההוא לא היו רשימות, אז עוברים רק השם והכיסוי.` in place of both lines.

After creating: with a last group, replace to the new trip and open its invite sheet over it, once; without one,
just the trip. Nobody is added, invited or notified by the app.

## Invite sheet with a last group

Shows whenever the new trip has a `lastGroup` (plan §5), at first or days later. Above the message bubble:

- `AvatarStack` (`max` 5, size 32) with no label beside it, then `מ״<old trip>״: נועה, משה ועוד 2`
  (`itemTitle`; `fitNames`, 30 characters, 22 under 360px; `ועוד N` apart and never cut).
- `אף אחד עוד לא נוסף. שולחים לקבוצה בוואטסאפ, וכל אחד מצטרף מהקישור.` (`caption`, `inkMuted`).

Footer, in this order:

1. `שליחה בוואטסאפ`: solid `lg`, `share` icon, `shareToWhatsApp`. The person picks the chat there.
2. `שיתוף בדרך אחרת`: `quiet`, today's `share()`.
3. Web: `העתקת הקישור בלבד`, as today.

Message for all three: `יוצאים שוב! <name> (<dates>). מצטרפים מהקישור, בלי הורדה, ורואים מי מביא מה: <link>`.
It doesn't name the old trip.

As some join, the block shows only the others, then goes. It never says who "hasn't joined": a guest on a new
browser looks like a new person.

## States

- Loading the old trip: the existing loading `StateScreen`, never the blank form first. Gone or not mine:
  not found, leading home. Offline with nothing saved: the offline screen. With it saved, the form fills.
- Creating fails: toast `he.errors.failed`, everything typed stays, and a retry still makes one trip. Over the
  copy limit (409): `הרשימות גדולות מדי להעתקה`.
- `GET /trips` not loaded yet: the plain invite sheet; the block appears when it loads.

## Narrow screens, desktop, names, motion

- 320px: no sideways scroll; the chip is one line, cut at its end; the sheet's body scrolls above its footer.
  Desktop: the form's two columns, and the sheet as its centered dialog.
- English names: `writingDirection: 'ltr'` when `startsLtr`, isolated inside Hebrew. A group of one: same layout.
- The "what comes" card fades in and rises `space[2]` over `motion.base` once loaded; not with reduced motion.

## The recap's share button (later, `recap-share`)

- At the end of the card's band: a 44px (`size.buttonSm`) circle, `colors.card`, the existing `share` icon at 20
  in `primaryStrong`, with `ShareMissing`'s pressed and focus states. The title takes `flex: 1`.
- Icon only, read out as `שיתוף סיכום הטיול בוואטסאפ`. No WhatsApp logo or green: the other share buttons have neither.
- What it sends leaves out the settle row.
