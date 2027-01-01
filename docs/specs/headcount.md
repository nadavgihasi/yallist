# Headcount: say "we're 4" once, and the trip counts people

Builds on ["+N with me"](rides/companions.md). Same number (0–7, `rides.companions`, `PUT /rides/companions`, `useTripAction`), set in three places. No new endpoint, field or card. **Built** ([plan](headcount-plan.md)). Not yet checked on Android.

## 1. Rules and words

- **People** = active members + their companions. **"משתתפים" always means members** (those with the app).
- Only I set my number. Others see "+N". Pending members don't count.
- `headcount(members, extra)` in `he.ts`, used by the trip header caption and the `PeopleTab` list title:

| Companions of all active members | Reads                                                       |
| -------------------------------- | ----------------------------------------------------------- |
| 0                                | `participants(members)`, as today: "2 משתתפים", "משתתף אחד" |
| 1 or more                        | "{members + extra} אנשים" (alone with +3: "4 אנשים")        |

- Everything else stays members: avatars, pending, personal items, money (unless the trip is [split by people](split-by-people.md)), WhatsApp.
- The home list's past trips and the join page count people too: the API sends `peopleCount` beside the members (`headcountOf`). Who is already in, by name, stays members.

## 2. The control, the same everywhere

Reuse `CompanionsRow` through RidesCard's `Companions` (moved beside it and exported): same N=0 button, N≥1 row, 0–7, full car and focus.

- **N = 0:** `plus` 16 + "יש איתי עוד מישהו", text button, start-aligned, 44 high. A tap sets 1 and shows the stepper.
- **N ≥ 1:** "באים איתי" over "בלי האפליקציה", stepper at the end. Back at 0 the stepper stays in the place that was tapped until it unmounts; each place keeps its own flag.
- **Words outside the rides card:** the button, title and hint fit as they are. So does the full-car note, "ברכב של {driver} אין עוד מקום": it says why the plus is off, so show it everywhere. At N=0 in a full car the tap opens the stepper at 0 with the note.
- **"לא על חשבון המקומות שהצעת ברכב" shows in the rides card only.** It answers a question the seat circles raise. Elsewhere there is no note for a driver and no replacement words.
- **testIDs:** new prop `idPrefix`, giving `{idPrefix}-add`, `-plus`, `-minus`, `-count`. Values: `rides-companions` (unchanged), `joined-companions`, `people-companions`.

## 3. Welcome card (`JoinedPrompt`)

Order: header (icon and texts), `Companions`, buttons; `Card gap={space[3]}` as now. The row spans the card's content, not indented under the icon.

| Case                                                          | Title                 | Text                                                               | Row          | Buttons                                    |
| ------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------ | ------------ | ------------------------------------------ |
| Items missing                                                 | "ברוכים הבאים לטיול!" | as today (`joined.text(n)`)                                        | yes          | "בחירת מה להביא" (grows), "אחר כך" (quiet) |
| Nothing missing                                               | same                  | "מגיעים איתך עוד אנשים? מוסיפים כאן, וכולם רואים כמה אנשים בטיול." | yes          | "סיימתי" (primary, grows), `joined-done`   |
| Already set (N≥1)                                             | as the two above      | as above                                                           | stepper at N | as above                                   |
| No `companions` from the API, or finished trip, items missing | as today              | as today                                                           | no           | as today                                   |
| Same, nothing missing                                         | no card               |                                                                    |              |                                            |

- Changing the number saves at once and **doesn't close the card**. Skipping is just pressing a button. Both "סיימתי" and the two old buttons dismiss for good on this device (`close`, as now).
- If the last missing item is taken while the card is open, it turns into "Nothing missing" rather than vanishing (and back, if one appears).
- The live region stays on the header only, so a count change doesn't re-read the welcome.
- While this card is on screen with its row, the rides card right below hides its own control, so the joining screen asks once. It comes back when the card is dismissed.

## 4. Manage tab (`PeopleTab`)

**List title:** `headcount(...)`.

**Member rows:** name, "+N", then the organizer badge.

- Name and count share an inner row that never wraps: `flexDirection: row`, `alignItems: flex-start`, `gap: space[1]`, `flexShrink: 1`, `minWidth: 0`. The badge stays outside it, in the wrapping `nameRow` (`space[2]`), so it drops to the next line first.
- "+N" is its own `Text`, `ltr('+n')`, `itemTitle` `ink`, `flexShrink: 0` (as the driver in a car tile). The name `flexShrink: 1`, wraps in full (no line limit, as now), `writingDirection` by `startsLtr`. So a long or English name never takes or reorders the count.
- My row reads "אני +2". N=0: no "+0", as today. Pending rows: never.

**My control:** inside my member block, after the row (`member` gap `space[2]`), also when I'm the only member.

- `paddingStart: 44 + space[3]`, under my name, like the confirm blocks. Below 360 wide: no indent (at 320 the indent leaves about 75px for the stepper's words, too little for "בלי האפליקציה").
- No card, divider or heading: at N=0 it is one violet line under "עוד בלי פריטים".
- `PeopleTab` needs `ended` from the screen.

## 5. Rides card and header

- Rides card: unchanged, apart from `idPrefix`, the live region below, and hiding its control while the welcome card has one (§3).
- Header caption: "{dates} · {headcount}". The avatar stack beside it still shows members, at most 4.

## 6. States

| State                       | What happens                                                                                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offline or waiting          | Stepper, "+N" and both counts change at once; queued, no spinner or note. Sent in order on reconnect (lost if the app closes first, like any change). |
| API refuses                 | Rolled back everywhere, toast "אין מספיק מקום ברכב". A dismissed card stays dismissed.                                                                |
| Car full                    | Plus off, with the note (§2). Minus works.                                                                                                            |
| Finished trip               | No control in any place. "+N" and "אנשים" stay.                                                                                                       |
| API sends no `companions`   | Count members; no control, no "+N".                                                                                                                   |
| Removed, left or back again | The number is cleared by the API, so it starts at 0.                                                                                                  |

## 7. When the count changes, and accessibility

- **Seen:** the number, my "+N", the list title and the header caption change together. No toast, no animation.
- **Heard:** only "באים איתי: {n}", once. Two steppers can be mounted, so the count is `aria-live="polite"` only in the row whose button I pressed last, and `off` in the others. Caption and title are not live.
- Button and step labels as in [companions §8](rides/companions.md): "יש איתי עוד מישהו בלי האפליקציה", "להוסיף אדם שבא איתי", "להוריד אדם שבא איתי".
- A member row's name and count are one element, labelled "נועה ועוד 2" (`andMore`); mine "אני ועוד 2". The badge is read after it. The ⋮ label keeps the name only.
- Keyboard and reading order: name, badge, my control, next member.

## 8. At 320px

- Welcome card: about 248px of content; the stepper (108) leaves 132px for its words, and both buttons fit on one line, as today.
- Manage tab: no indent (§4). A long name wraps inside its box with "+N" beside its first line; the badge goes under.
- Header caption may wrap; never truncate it.
