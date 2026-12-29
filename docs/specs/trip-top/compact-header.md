# The slim header on the list and manage tabs

Phone and tablet. Extends the money tab's bar, so a tab's first rows show without scrolling (on a trip's own days the tabs now sit at the very bottom of a 320px screen). Desktop is unchanged. App only, no new strings.

## Which tabs

| Tab                        | Top of the page                                                  |
| -------------------------- | ---------------------------------------------------------------- |
| ציוד (`bring`, both views) | As today: cover, title, dates, plan / today / recap, hero, rides |
| קניות, כסף, ניהול          | The slim header, then the tabs                                   |

`compact = !desktop && tab !== 'bring'`. The same before, during and after the trip.

## The slim header

- Back, the trip's name (one line, cut at its end), and `countdown(...).label` (`עוד 20 ימים`, `יום 2 מתוך 3`, `הסתיים`), which is never cut. Then the tabs. Nothing else.
- It has exactly the pinned bar's geometry: `paddingTop: space[2] + insets.top` (today `space[6]`), the same gaps. So the tabs sit at the same height on all three, pinned or not, and nothing moves between them.
- `trip-title` and `trip-back` stay on it.
- Not on it: invite (ניהול has its own card), album (ניהול has its section), cover change, the meetup row, the plan, today, recap, hero and rides cards. The people count is the title of ניהול's member list. All of these are one tap away on ציוד.
- `JoinedPrompt` shows on ציוד only. It isn't dismissed by switching away.

## Switching

- No animation: the cover folds away at once, as the money tab does today.
- קניות, כסף and ניהול open at the top (offset 0), whether or not the last tab was scrolled or pinned.
- ציוד remembers its offset: leaving it saves it, returning restores it (0 the first time). The restore waits for the content to be laid out and isn't animated.
- A tab picked by a button (plan card, recap, welcome card, a sheet's reveal) keeps its own scrolling (`focusList`, `revealOffset`), which wins over the two rules above.
- Set `pinned` in `pickTab` too, not only in `onScroll`. On a slim tab the bar pins only once `y > 0`.
- The short-tab `minHeight` and the floating button's `addClears` stay as they are.
- A link or reload with `?tab=buy|money|people` opens slim.

## Done when

- At 390×844 and 320×844, on a trip ahead, today and finished: קניות and ניהול show their first row or card without scrolling.
- Between קניות, כסף and ניהול the tabs don't move a pixel, from the top and from scrolled down.
- ציוד → קניות → ציוד returns to the same offset.
- A long name leaves the countdown whole at 320px.
- Specs that read `#trip-caption` or `#trip-recap` while on a slim tab switch to ציוד first (`two-members.spec.ts`, `past-trip.spec.ts` after saving the dates). Maestro `trip-links` and `trip-cover` still pass.
- `DESIGN.md` says which tabs have the cover.
