# A refused expense or payment keeps what was typed

The form closes and says "saved" before the API answers. If it refuses, the expense and its receipt photo are gone and have to be typed again. Not built yet.

## Done when

- After a refusal, the person can get back to a form with everything they typed, the photo included.
- "Saved" is never said for something that was refused.
- Saving still feels immediate, also with no signal.

## Design

### Chosen: keep a draft until the API takes it

Closing stays instant. What was typed lives in a small app-level store until the API answers. A refusal turns it
into a card on the כסף tab that reopens the form filled in.
Rejected: keeping the sheet open for the answer (hangs offline); a toast button alone (gone in 6 s).

### Draft

- `state/moneyDrafts.ts`, a `useSyncExternalStore` store like the receipt upload one. In memory only, as queued
  changes are not persisted either. Cleared on sign-out.
- Holds the raw form, not the request: amount text, what, payer, day, mode, shares, weights, amounts, `here`,
  `itemId`, receipt uri; for payments from, to, amount; for a run also parts and runId. Keeps the client id, so a
  resend of a request that did arrive can't record it twice (410/409 means refused again, never a second row).
- Set on save, then `awaitAnswer(action, { onSaved: drop, onError: markRefused })` before `act`.
- Same for edits of an expense (reopens that expense with the typed values).

### Flow and toasts (never "נשמר" before onSaved)

| Moment                         | Expense                                                   | Payment                          |
| ------------------------------ | --------------------------------------------------------- | -------------------------------- |
| Tap, online                    | neutral `שומרים…`                                         | neutral `שומרים…`                |
| Tap, offline (`onlineManager`) | neutral `אין חיבור. יישלח כשיחזור`                        | same                             |
| onSaved                        | success: today's `savedMine` / `saved` / `עודכנה`         | `נרשם תשלום של ₪X` with its undo |
| onError                        | error toast `ההוצאה לא נשמרה` + `לתיקון` (`toast-action`) | `התשלום לא נרשם` + `לתיקון`      |

For these actions `useTripAction`'s generic `refusalText` toast is replaced, not stacked. A run finished at the till:
`הקנייה לא נשמרה`. A failed receipt upload stays as today (the expense exists; the money tab retries).

### Card (top of כסף, one per draft, newest first)

`Card`, `Icon alert` in `brandStrong`; title `itemTitle`/`ink`; line `caption`/`inkMuted`.

- Title: `לא נשמר: <what> · ₪400` · payment: `לא נרשם: תשלום ₪80 מדנה לרון` · run: `לא נשמרה: הקנייה · ₪230`
- Line: `מה שהקלדת נשמר כאן עד שסוגרים את האפליקציה.` With a photo add ` כולל תמונת הקבלה.`
- Buttons: `PillButton soft sm` `לתיקון`; `quiet sm` `מחיקה`, which arms to `danger` `למחוק?` (as PeopleTab).
- The כסף tab label needs no badge; the toast and card are enough.

### Reopening

- `expenses/new?draft=<id>`, `payments/new?draft=<id>`: every `useState` starts from the draft. A reason line
  above the save button (`caption`, `brandStrong`): `השרת לא קיבל את זה. בדקו ושמרו שוב.`
- If someone in it left, the existing `payerLeft` / `sharesLeft` lines already say so.
- Run: still active → `shop/finish?draft=`; over → the expense form with total, shares, receipt and what `קניות`,
  plus `הקנייה כבר נסגרה. החלקים הנפרדים לא עוברים.`
- Closing the reopened form keeps the draft. Saving drops it and follows the same flow.
- Offline and the app closed: the draft is lost with the queued change (unchanged; out of scope).

### Accessibility

- Error toast is already `role="alert"`; `לתיקון` read as `לתיקון ההוצאה שלא נשמרה` (needs `accessibilityLabel` on
  the toast action).
- Card buttons: `לתיקון: <what>, ₪400` and `מחיקת הטיוטה: <what>, ₪400`; arming announces `למחוק את הטיוטה?`.
- testIDs: `money-draft`, `money-draft-fix`, `money-draft-drop`.

### Tests

A refused POST (route 409): no "נשמר" toast, card shown, reopen has amount, what, split and receipt. Fails today.
