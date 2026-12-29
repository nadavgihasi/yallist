# A number to pay me at

Someone who is owed money and has no payment phone learns it only in `התחשבנות`, from a tip that sends them to the profile. Most of the time they are on `הוצאות`, so the payer finds no number.

## Done when

- Someone who is owed money and has no number is asked for it in both money views, from the first expense that others owe them for.
- They type it and save right there, without leaving the trip. Everyone who pays them sees it.
- They can turn it down on `הוצאות`. In `התחשבנות`, where the money moves, the question stays.
- The payer's row still says that there is no number and offers the message that asks for it.

## Rules

- Asked when a transfer to me is open and my profile has no `paymentPhone`. Not asked while the profile's number is unknown.
- One question per screen. Turning it down holds for this trip on this device.
- The number is the profile's (`PATCH /me`), checked and written as there. No API change.
- It is shown to every trip I'm in, so the text says that my friends see it.

## States

| State    | The card                                                                                                   |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| Resting  | Title, field with its placeholder, the line about who sees it. Save is disabled.                           |
| Typing   | Save is enabled once the field has text. Nothing is checked or written yet.                                |
| Invalid  | On Save or Enter only: the error replaces the line under the field. Typing clears it. Focus stays.         |
| Saving   | The text stays, Save is disabled and says `שומרים…`, `לא עכשיו` is hidden.                                 |
| Saved    | The card goes, a success toast says so, and payers see the number.                                         |
| Refused  | The usual failure toast. The card stays with the typed text, and Save is enabled again.                    |
| Declined | `הוצאות` only: the card goes at once, with no toast or confirm. `התחשבנות` still asks, without the button. |

The profile write is optimistic, so the card stays mounted while its save is pending, although the cached profile already has the number. Leaving the field saves nothing.

## Copy

| Where           | Hebrew                                                       | Key                                   |
| --------------- | ------------------------------------------------------------ | ------------------------------------- |
| Title           | `לאן להעביר לך?`                                             | `he.settle.addPhoneTitle`, as today   |
| Field label     | `טלפון לקבלת כסף`                                            | `he.profile.phone`                    |
| Placeholder     | `050-0000000`                                                | `he.profile.phonePlaceholder`         |
| Under the field | `לביט או לפייבוקס. החברים בכל הטיולים שלך יוכלו לראות אותו.` | `he.settle.addPhoneText`, new text    |
| Save            | `שמירת המספר`                                                | `he.settle.savePhone`                 |
| Saving          | `שומרים…`                                                    | `he.settle.savingPhone`               |
| Turn down       | `לא עכשיו`                                                   | `he.settle.phoneLater`                |
| Saved, toast    | `המספר נשמר`                                                 | `he.settle.phoneSaved`                |
| Invalid         | `מספר נייד ישראלי, למשל 050-1234567`                         | `he.profile.phoneInvalid`             |
| Refused, toast  | `השינוי לא נשמר, נסו שוב`                                    | `he.errors.failed`, from the mutation |

`he.settle.addPhone` goes.

## Design

**Component.** `features/trip/PayNumberAsk.tsx`, in place of the `needsPhone` callout: a `Card` (white, so the field looks as in the profile), not a `Callout`. Inside, `gap: space[3]`: the title, a `TextField`, the line, then a wrapping row with `PillButton size="sm"`: Save (primary) and, on `הוצאות`, `לא עכשיו` (`quiet`). No icon, picture or X. The check, format and write are the profile's `savePhone`, with `useProfile` and `useUpdateProfile`.

**Place.**

- `הוצאות`: right under the totals card, so it follows `מגיע לך … · להתחשבנות`, and above the first day. With no expenses (only payments), it takes the tip's place.
- `התחשבנות`: where the callout is now, under the top card and above the WhatsApp button.

**Turned down.** `useDismissed('pay-number/<tripId>')`, read on `הוצאות` only. While unknown, the card is not shown there.

**Tokens.** Title `type.itemTitle` in `ink`; the line `type.caption` in `inkMuted`; the error as in the profile (`brandStrong`). The field and buttons bring their own.

**Accessibility.** The title is a header. The field is named by its visible label, with `inputMode="tel"`, `autoComplete="tel"`, `returnKeyType="done"`, and digits left to right, aligned right. The error is a polite live region. No autofocus: the keyboard must not open on entering the tab. At 320px the buttons wrap.

**testIDs.** `pay-number-ask` (the card), `pay-number-input`, `pay-number-save`, `pay-number-later`.
