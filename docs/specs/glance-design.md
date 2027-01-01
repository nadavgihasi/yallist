# One clear line: design

The look of slice 2 of [glance.md](glance.md), by the Designer, checked in a static mock at 320 and 390px. Tokens from `@/theme`. All layout start/end.

## Shared rules

- Numbers: `view.glance` (trip), `cardGlance` (home). "חסר 1"/"חסרים N" = `missingCount(n)`; "אצלך N" = `he.status.mineQty(n)`.
- No `numberOfLines` on any string that ends in "ועוד N", and none on the line itself.
- `fitNames(names, total, maxChars)`: take up to 3 names, drop from the end while joined length > maxChars, keep at least 1.
  Suffix "ועוד {total - shown}" (`andMore`), omitted at 0. maxChars by window width (<360 / else) below.
- The ring is removed from the hero, home card and past row.

Before the trip the hero is a row of the plan card ([before-trip.md](before-trip.md)).

## Trip hero (`ReadinessHero`), Card gap space[3]

Row 1: line (flex 1, row, wrap, columnGap space[4]) + share button (unchanged, 44, `trip-hero-share`, at end).

- Each half is its own Pressable: minHeight 44, row, gap space[1], text `type.buttonLg`, then chevronEnd 16 `inkMuted`.
  No "·" on the trip; the chevrons separate. Missing = `ink`; mine = `brandStrong`. Plain text states have no chevron.
- Wraps: at three-digit counts the mine half may drop to a second line; each half stays whole.
- Pressed: opacity 0.75. Web focus: 2px `primary` outline, radius.input.

Row 2 (only when missing > 0 and not solo): names block, `primaryTint`, radius.input.

- Missing on BOTH lists: two rows, each a button, minHeight 44, padding space[1]/space[3], 1px `card` divider:
  [label `להביא:` | `לקנות:`, caption bold `primaryStrong`, no shrink] [names, `type.caption` `ink`, shrink, numberOfLines 1]
  ["ועוד N", no shrink] [chevronEnd 16 `primaryStrong`]. Bring first. N is per list. maxChars 12 / 24.
  Only the names may ellipsize, never the suffix.
- One list only: one row, no label; names and suffix in one Text that wraps (no clamp). maxChars 30 / 45.
- Names in `rtl()` isolation as today.

What taps do

- "חסרים 21" (`trip-hero-missing`): as today, opens the list holding more of the missing (tie: bring), filter חסר.
  The other list is named right below, with its own target (`trip-hero-missing-bring`, `trip-hero-missing-buy`).
- "אצלך 3" (`trip-hero-mine`): `onMine` as today.
- Name rows: that list, filter חסר.

## States

| State            | Row 1                                                               | Below                                                                                                            | Share                                      |
| ---------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Missing and mine | `חסרים 21` · `אצלך 3` targets                                       | names                                                                                                            | yes                                        |
| Nothing mine     | `חסרים 20`                                                          | names                                                                                                            | yes                                        |
| Nothing missing  | `הכול מכוסה` (text, `itemTitle` size as buttonLg, `ink`) + `אצלך 6` | none                                                                                                             | yes                                        |
| Neither          | `הכול מכוסה`                                                        | none                                                                                                             | yes                                        |
| No items         | `עוד אין פריטים` (`itemTitle`, `ink`)                               | none                                                                                                             | no (today it says covered and shares: fix) |
| Only personal    | `כל אחד מביא לעצמו`                                                 | none                                                                                                             | no                                         |
| Alone            | the line as above                                                   | full-width tonal button, userPlus + `הזמנת חברים`, `buttonSm`, minHeight 44 (`trip-hero-invite`). No names block | yes, unless no shared items                |
| Ended            | no line: `openTransfers(n)` or `he.money.settled`, as today         | none                                                                                                             | no                                         |
| Waiting approval | unchanged                                                           |                                                                                                                  |                                            |

Alone with no items or only personal: that text, then the invite button. Replace `he.hero.solo` with `הזמנת חברים`.

## Home card (`TripCard`), next and other

Order: name, dates, balance (unchanged), line, names (next only), avatars. Ring and both Pills go.

- Line: one `Text`, `type.itemTitle`; "חסרים 21" `ink`, " · " `inkMuted`, "אצלך 3" `brandStrong`. Same state copy as above
  (`עוד אין פריטים` / `כל אחד מביא לעצמו` in `caption` `inkMuted`). Use NBSP inside each half, so it breaks only at "·".
- Next trip, missing > 0: names + suffix in one `Text`, `caption` `ink`, gap space[1] under the line, no clamp.
  The API sends at most 3 names across both lists; suffix = missing - shown, so it stays right. maxChars 40 / 55.
  No list labels on home.
- No invite button on home, also when alone.
- No inner targets: the whole card is the link (`home-next-trip`), pressed opacity 0.75, `primary` focus ring.

## Past row (`PastTripRow`)

- Open transfers: `openTransfers(n)` moves into the texts column as a third line (caption bold `brandStrong`);
  at the end it squeezes the name to about 60px at 320.
- Settled: `StatusRing state="done"` label `אין העברות פתוחות`, at the end. What was arranged no longer matters here:
  `pastTripState` loses `partial`. Name wraps; row is one link, at least 44.

## Screen reader labels

- Missing half: `חסרים 21, פתיחת מה שחסר`. Mine: `אצלך 3, פתיחת מה שאצלך` (replaces `he.hero.mineLabel`).
- Name rows: `חסר להביא: מנגל, פחמים ועוד 11` / `חסר לקנות: …` (full shown text), role button. Chevrons hidden.
- Share: `שליחת מה שחסר בוואטסאפ` (existing). Invite: its text.
- Home card link reads name, dates, balance, "חסרים 21, אצלך 3", names, people.

## Also

- DESIGN.md: ProgressRing no longer on hero or card. e2e preview taps `#trip-hero-missing`, which stays.
- 320: floating button must not cover tabs (§6.2): two name rows make the hero taller,
  so check it with a rides card.
