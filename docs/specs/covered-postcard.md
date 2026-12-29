# Covered postcard: "הכול מכוסה!"

When the last missing shared thing is taken, the top of the trip marks it once: everyone's faces and a button that tells the group. Then it settles into the usual row. App only: no API, column, cache or dependency change.

## When

**Covered:** `glance.shared` has items, `glance.missing` is empty (claimed or bought, ציוד and קניות; not "each" items), and no change to this trip is still being sent, so a refused claim is never celebrated.

- 2+ active members and 3+ shared items, before the trip or on its days: the postcard once, then the settled row.
- 1–2 shared items: the settled row only, not marked as seen, so a longer list gets its turn.
- Alone or nothing shared: as today. Ended: nothing, the recap card has the faces. While `JoinedPrompt` shows: wait.

## Once, then small

- Each person sees the postcard once per device and trip: `useDismissed('covered/<tripId>/<userId>')`, set when the animation starts. It stays for that visit (tab switches included, no replay) and is the settled row from the next.
- Whoever takes the last item sees it right away if the top of ציוד is in view, after `motion.slow`, so the row's check is seen first. A sheet over the screen counts as not in view: it starts when the sheet closes.
- Not in view (scrolled down, or on קניות): nothing above the list changes, so it never jumps under a finger. A toast
  says `הכול מכוסה!` with the action `לראות`, which opens ציוד at its top. Without the tap, it plays on the next visit
  to the top. The toast shows only for a change seen live, and only while the postcard is unseen.
- A change seen live, in view: the page scrolls by the room the postcard takes, so the rows stay under the finger. Where that would push its top off the screen, it counts as not in view. When it goes, the page scrolls back the same way.
- The toast goes as soon as the postcard is up or something is missing again.
- Everyone else gets it the next time they're at the top of ציוד (or live, if they're there).
- Something missing again: the postcard or faces go at once, and the missing row is back. Covered again: the settled row, with no animation or toast for anyone who has seen it.

## Where

Before the trip: its own card above `PlanCard` (`space[2]` between), which hides its lists row meanwhile. On trip days: in `ReadinessHero`'s place, under the today card. Desktop: the same, in the side panel. "אצלך N" is left out that one visit; the list is right below.

## The postcard

Built like `RecapCard`, so the two feel related: a band, then faces. The band is `sun`, not `sky`, as the today card above it is already `sky`. `Card`, `padding: 0`, `overflow: hidden`.

- **Band:** `colors.illustration.sun`, min height `space.touch`, sides `space[4]`, top and bottom `space[2]`.
  `הכול מכוסה!` (`type.sectionTitle`, `ink`, header) at the start. At the end the **stamp**: a 32px `brand` circle
  with a white 18px `check`, tilted -8°.
- **Body:** one row, `space[3]` top and bottom, `space[4]` sides, gap `space[3]`. Faces at the start, overlapping by
  `space[2]`, me first, active members only, at most 5 circles with the `+N` among them. At the end a soft `sm`
  `PillButton`: share icon and `לקבוצה`.
- **Faces:** `avatarSize.lg` from 390px; `md` below that and in the desktop panel, so the row fits at 320px.
- Height is about 114px. On trip days that's about 30px more than the hero. Before the trip it's about 70px more, once: at 320×640 the tabs start near 605px that one visit.

## The settled row

The lists row (or hero line) as it is: `הכול מכוסה` with an `AvatarStack` under it (`avatarSize.xs`, max 5). The round share button stays and sends the message below; "אצלך N" is back. The plan card gets no taller, the hero about 16px.

## Animation

Once, about 900ms, curve `motion.easing.out`:

1. 0ms: the card fades in (`motion.base`).
2. 150ms: the faces pop in from the start side one by one, scale 0.6 → 1 with opacity, `motion.base` each, 60ms apart.
3. 650ms: the stamp lands, scale 1.6 → 1 with opacity, `motion.base`.

Reduced motion: the finished card at once, stamp included. Read the setting before starting (the hook says `false` until it knows).

## WhatsApp message

Replaces `he.share.allCovered`. Four lines, each starting with RLM; the link is the invite link in `ltr`; names bare:

`הכול מכוסה ל{trip}! 🎉` / `{n} מתוך {n} מסודרים ({dates})` / `תודה: {names}` / `מי מביא מה: {link}`

`{names}`: active members with a shared claim, up to 5, then `ועוד N`. With fewer than 2, no `תודה` line.

## Screen reader and testIDs

- Web: the card is a group named `הכול מכוסה`, announced politely once as `הכול מכוסה!`. The stamp is hidden.
- Faces are one element reading `peopleNames(...)` of all active members. Button: `שליחה לקבוצה בוואטסאפ`. Settled row: `הכול מכוסה. {names}`.
- `covered-postcard`, `covered-faces`, `covered-share`, `covered-row-faces`; the settled row keeps `plan-lists` and `trip-hero-share`. Check flows that reach a covered trip with 3+ items and 2+ people: the first visit has the postcard.

## Edges

- Offline: a claim of mine waits until it's sent. A trip opened from the saved copy shows the settled row; the postcard waits for the API's answer.
- Long names don't matter: the card shows faces only. A long title wraps beside nothing but the stamp.
- A shopping run that claims the last items counts; cancelling it brings the missing row back.
- A second device, or storage cleared: the postcard shows once more there.

## Left out

Confetti, sound, haptics, a push or bell entry, credit for who took the last thing, a shareable picture, the home list.
