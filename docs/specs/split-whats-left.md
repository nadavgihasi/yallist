# Split what's left

Missing gear is chased by hand, one person at a time. One tap proposes who brings what is still missing; someone looks it over, changes what doesn't fit, and hands it out.

First slice of the milestone "Everyone carries their share".

## Who and where

Any active member, as with giving someone an item today. On the equipment list, while something shared is missing, at least two people are on the trip and it hasn't ended.

## The draft

- It covers missing `single` and `qty` items of the bring list. The buy list belongs to shopping runs, and `each` items are everyone's own.
- It opens grouped by person. A line can move to someone else or be taken out, and a person can be left out of this draft.
- Nothing is saved until it is applied, and existing claims never shrink or move. One may grow, when its owner is given more of the same thing.
- It doesn't reshuffle while it is open, even if the trip changes underneath.

The app can't know who owns a tent, so this is always a draft to edit and never automatic.

## The rule

- A person's load is the number of shared bring items they hold. Each next item goes to the lowest (load + 1) ÷ (1 + half of the people they bring): a family takes more than one person does, but it doesn't have four times the hands, and by heads alone it got nearly every single item. Ties go to whoever joined first, then to the lower id.
- A quantity goes round in turns of up to the size of the person's party, so a family of four gets four chairs, and ten chairs don't all go to the family.
- The same trip always gives the same draft, in list order.

## Applying

- One request in one transaction, at most 200 lines of item, person, how many they held in the draft and how many to add. Knowing what they held makes it safe to send again.
- Each line is checked again: it adds only what is still missing, and skips an item that was deleted or covered and a person who is no longer active. The answer says how many were skipped.
- Each applied line is logged as an ordinary claim, so it reads "שובץ לך על ידי …" and its owner can release it. One realtime event is published.
- Afterwards it offers to send who brings what on WhatsApp.

## Edge cases

- An ended trip: the app hides the entry by the device's date. The API doesn't refuse, as no other write does.
- Someone leaves: their claims are dropped as today and the items are missing again. Nothing is handed out by itself.
- People without the app raise the share of whoever brings them and are never given an item.
- People waiting for approval and former members are left out.
- Older Android builds see ordinary claims given by someone.

## Out

The buy list, who owns what, weighing items by size or cost, accepting or declining, push, saved drafts, splitting again by itself, and one undo for all of it: the draft is the confirmation.

# Design

A new sheet at `trips/[tripId]/split`. Strings live under `he.split`.

## Entry

- A soft small `PillButton`, `חלוקה`, at the end of the הכול/חסר filter row, so it adds no height; at 320px it may wrap. It stays inside `controlsRef`, or the add button covers it. Label: `חלוקת מה שחסר בין המשתתפים`.
- Shown only on the shared view, when the trip hasn't ended, two or more active members are in, and a saved `single` or `qty` item is missing.

## The draft

- `Sheet` with a pinned header and footer. Title `מי מביא מה?`, under it `טיוטה: אפשר לשנות לפני השיבוץ`. The draft is computed once, when it opens; with nothing to split it closes.
- Groups: me first, then by joining order, only people with lines. A group has the avatar, the name (`אני` for me), the `+2` mark as in `SharePicker`, and a quiet pill `לא הפעם`. Under the name: `פריט אחד` / `{n} פריטים`, and ` · ועוד אחד מקודם` / ` · ועוד {k} מקודם` when they already hold some.
- A line is 48px: the name; for a quantity `×4`, or `×4 מתוך 8` when it is split; a chevron; and a 44px X.
- Tapping a line opens `PersonPicker` under it (`מי מביא?`), one at a time. Picking someone moves the whole chunk, and joins their line for the same item. If that line was taken out, they get only what was moved. The open line's name is bold and its chevron turned.
- X leaves the line in place, muted, with `לא משובץ` and a pill `החזרה`.
- `לא הפעם` hands out only that person's lines, by the same rule over the draft's loads, and never to someone whose line for that item was taken out. It is hidden when one person is left. People left out sit at the bottom under `לא בחלוקה הזו · נגיעה מחזירה` as `PersonChip`s; tapping one brings them back with the lines that moved off them and weren't changed since.
- The footer's button counts different items: `שיבוץ פריט אחד` / `שיבוץ {n} פריטים`. Past 200 lines: `מוצגות 200 השורות הראשונות`. Closing discards without asking.

## States

| State        | What shows                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| Applying     | `משבצים…`, everything disabled                                                                                 |
| Offline      | The button is disabled, above it `אין חיבור. הטיוטה תחכה כאן`                                                  |
| Failed       | The draft stays. `השיבוץ לא הצליח`, and the button says `לנסות שוב`                                            |
| Emptied      | `שיבוץ` disabled, with `אין מה לשבץ. אפשר להחזיר פריטים`                                                       |
| Applied      | The sheet becomes the result: `השיבוץ נשמר`                                                                    |
| Some skipped | The same, with `שיבוץ אחד לא נעשה, כי הרשימה השתנתה בינתיים` / `{k} שיבוצים לא נעשו, כי הרשימה השתנתה בינתיים` |
| All skipped  | `לא שובץ כלום`, `הרשימה השתנתה בינתיים`, then `טיוטה חדשה` and `סגירה`                                         |

## After applying

Under `כך זה מתחלק עכשיו`, everyone who brings something, me first, with what they bring, then `עוד חסר: …`. Like the message, it is the trip fetched again; until then it says `מעדכנים את הרשימה…`. A line that gave less than the draft said counts with the skipped ones: `שיבוץ אחד לא נעשה במלואו, כי הרשימה השתנתה בינתיים`.

`שליחה לקבוצה בוואטסאפ` and a quiet `סגירה`. The message is built from the trip's real claims after it was fetched again, never from the draft, so it can't promise what was skipped:

```
מי מביא מה לקמפינג בכנרת (12–13 בינואר):
דנה: אוהל, כיסאות ×4
אבי: כיסאות ×4, גזיה
עוד חסר: פנס
כל הרשימה כאן: {link}
```

`עוד חסר` names five and then says how many more; it is left out when nothing is missing.

## Reading and moving

- Labels: a line `{item}, {n}, אצל {name}. להעברה למישהו אחר`; X `להוציא את {item} מהטיוטה`; back `להחזיר את {item}`; `להוציא את {name} מהחלוקה`; `להחזיר את {name} לחלוקה`.
- Said politely: `{item} עבר אל {name}`, `הפריטים של {name} חולקו בין האחרים`.
- Focus follows: a moved line, `החזרה` after X, the line after putting back, the title on the result.
- Only `FadeIn` for the picker and the result, and none under reduced motion.
