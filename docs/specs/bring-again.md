# Bring again: "בפעם הקודמת לקחת"

On a trip started from an old one ([duplicate-trip](duplicate-trip.md)), each person who was on the old one can take again, in one tap, what they brought. App only: no API, column or cache change.

## Who and what

- Shown to me when `trip.startedFrom` is in my `GET /trips` (so I'm a member of the old trip) and this trip hasn't ended. That covers the organizer who started it and anyone who joins. Nobody else sees anything, and no one sees what another person took.
- The old trip is read with its own trip query (`GET /trips/:startedFrom`).
- Last time = my claims there on live `bring` items of kind `single` or `qty`. Not "each" items (everyone brings their own), not the buy list.
- Match to this trip's `bring` items with `sameItem` (packages/domain), one to one in list order. Renamed or deleted: no match, not mentioned.
- Offered: a match I hold nothing of and `claimCap` > 0, for `min(last time's quantity, claimCap)`. "Each" items never. Computed on every render, so others' claims drop out live.
- Taken: a match I hold nothing of with `claimCap` 0.
- Nothing offered, no card (also when everything is taken).

## The card

In ציוד, view `משותף`, directly under the view switch and above the progress line, on any filter. `Callout`, fading in once the old trip is loaded. It gains an optional `onClose`: an X (44px target) at the end of the title row.

| Part                                | Copy                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| Title                               | `בפעם הקודמת לקחת`                                                                    |
| Text                                | `אוהל, גזיה, כיסאות ×2 ועוד 4` (`fitNames`: 30 characters, 22 under 360px)            |
| Second line, only if some are taken | `כבר לקחו: מחצלת, פנס` (one line, the same fitting)                                   |
| Primary                             | 1: `אני אביא` · 2: `אני אביא את שניהם` · 3 and up: `אני אביא את כל ה־7`               |
| Quiet                               | from 2: `בחירה`                                                                       |
| X                                   | dismisses for good on this device, for this trip (`useDismissed('bring-again/<id>')`) |

`×N` shows when the offered quantity is above 1. The words are gender-neutral as written.

## Choosing some

`בחירה` opens a sheet (`Sheet`, route `trips/[tripId]/again`), titled `מה להביא גם הפעם?`.

- A `CheckRow` per offered item, all ticked, in list order. Detail: `×2`; where less is left than last time, `נשארו 2`.
- Below, if any: the heading `כבר לקחו` and the names as plain text.
- Footer `PillButton`: `אני אביא: פריט אחד` / `אני אביא: 3 פריטים`; disabled with none ticked.
- The list scrolls above the footer. An item taken while the sheet is open moves down to `כבר לקחו`. Closing changes nothing.

## After taking

- One `setClaim` per item through `useTripAction`: shown at once, sent in order, also offline. Both ways of taking dismiss the offer; unticked items aren't offered again.
- The card becomes, in the same place: `<name> אצלך` for one, `3 פריטים אצלך` for more, with a quiet `ביטול`.
- `ביטול` sets those claims to 0 (a packed one stays) and brings the offer back (`useDismissed` gains `restore`).
- The done card goes when the screen is left or the tab changes; with claims still waiting to be sent, it is there on the way back, and goes the next time. Later, release an item from its row, as usual.

## When it goes away

Taken (from the card or one by one in the list, until nothing is offered), dismissed, or the trip ended.

## States and edges

- Old trip loading, failed, gone or offline with nothing saved: no card, no spinner, no error. Saved on the device: works offline.
- A claim refused (someone was first) rolls back with the usual toast. The done card counts only what I hold; with none, the offer returns without that item.
- With `JoinedPrompt`: both show (it is above the tabs). Its pick button lands on the list, where the card is.
- 320px: buttons wrap, names are cut, `ועוד N` and `×N` never. English names are isolated (`startsLtr`, `writingDirection: 'ltr'`).
- Screen readers: the primary reads every name (`אני אביא: אוהל, גזיה…`); the X is `לא להציג את ההצעה`; the done card is a polite live region.

## testIDs

`again-offer`, `again-offer-accept`, `again-offer-pick`, `again-offer-close`, `again-offer-done`, `again-offer-undo`, `again-pick-${itemId}`, `again-pick-save`.

## Done when

- Both the starter and a joiner from the old trip see it and take everything in one tap; a new person never does.
- Unit tests for the matching: taken, partly taken, renamed, deleted, two of one name, "each", already mine.
