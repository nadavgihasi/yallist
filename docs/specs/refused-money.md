# A refused expense or payment keeps what was typed

The form closes and says "saved" before the API answers. If it refuses, the expense and its receipt photo are gone and have to be typed again.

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
  resend of a request that did arrive can't record it twice. If the row that arrived differs from what was corrected
  since, day and split included, an edit follows it, itself a draft until it's taken. A payment can't be edited: the
  first one is deleted, and only then the corrected one is recorded. A 410 (added, then deleted) gives the draft a new id, or it could never be saved.
- A refused new draft whose row turns up with the same values when the trip loads again was saved, and only its answer
  got lost: the card goes by itself, says so, and sends its photo (`draftState.ts`, `arrived`). A refused edit never goes
  by itself: the API may hold any of what it sent, and the trip's copy can't tell. Saving it again sends every field that it
  sent before, even one put back as it was, because the API may have it already.
- Set on save, then `awaitAnswer(action, { onSaved: drop, onError: markRefused })` before `act`.
- Same for edits of an expense (reopens that expense with the typed values).

### Flow and toasts (never "נשמר" before onSaved)

| Moment                         | Expense                                                   | Payment                     |
| ------------------------------ | --------------------------------------------------------- | --------------------------- |
| Tap, online                    | neutral `שומרים…`                                         | neutral `שומרים…`           |
| Tap, offline (`onlineManager`) | neutral `אין חיבור. יישלח כשיחזור`                        | same                        |
| onSaved                        | success: today's `savedMine` / `saved` / `עודכנה`         | `נרשם תשלום של ₪X`          |
| onError                        | error toast `ההוצאה לא נשמרה` + `לתיקון` (`toast-action`) | `התשלום לא נרשם` + `לתיקון` |

The same `אין חיבור` toast follows when the tap looked online and the request then got no answer.

For these actions `useTripAction`'s generic `refusalText` toast is replaced, not stacked. A run finished at the till:
`הקנייה לא נשמרה`, and no toast on the tap or when it's saved, as today: the list shows it. A failed receipt upload stays as today (the expense exists; the money tab retries).

### Card (top of כסף, one per draft, newest first)

`Card`, `Icon alert` in `brandStrong`; title `itemTitle`/`ink`; line `caption`/`inkMuted`.

- Title: `לא נשמר: <what> · ₪400`, where what is `תשלום מדנה לרון` for a payment and `קניות` for a run.
- Line: `מה שהקלדת נשמר כאן עד שסוגרים את האפליקציה.` With a photo add ` כולל תמונת הקבלה.`
- Buttons: `PillButton soft sm` `לתיקון`; `quiet sm` `מחיקה`, which asks `למחוק את מה שהקלדת?` and becomes `danger` `כן, למחוק`, with a `ביטול`.
- The כסף tab label needs no badge; the toast and card are enough.

### Reopening

- `expenses/new?draft=<id>`, `payments/new?draft=<id>`: every `useState` starts from the draft. A reason line
  above the save button (`caption`, `brandStrong`): `זה לא נשמר. בודקים ושומרים שוב.`
- If someone in it left, the existing `payerLeft` / `sharesLeft` lines already say so.
- An edit of an expense that was deleted meanwhile opens as a new one.
- Run: still active → `shop/finish?draft=`. Over, and I have an expense for its items → that expense's edit form with
  the typed total and split, its parts as what each person pays, so it's never counted twice, and the photo goes to it. Otherwise a new expense with total, split, receipt and what `קניות`,
  plus `הקנייה כבר נסגרה. בודקים כמה כל אחד משלם ושומרים שוב.`
- Closing the reopened form keeps the draft. Saving drops it and follows the same flow.
- Offline and the app closed: the draft is lost with the queued change (unchanged; out of scope).

### Accessibility

- Error toast is already `role="alert"`; `לתיקון` read as `לתיקון ההוצאה שלא נשמרה` (needs `accessibilityLabel` on
  the toast action).
- Card buttons: `לתיקון: <what>, ₪400` and `מחיקה: <what>, ₪400`; the question is an alert.
- testIDs: `money-draft`, `money-draft-fix`, `money-draft-drop`.

### Tests

`draftState.test.ts`, and `e2e/preview/money-draft.spec.ts`: a refused expense, edit and payment, and answers that
got lost.
