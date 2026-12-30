# Trip picture

A story-sized picture of the trip: its cover art, name, dates and who's in, shared in one tap. It never holds
money, debts, items, the meeting place, the invite link or a QR code.

## Where the button is

| When            | Place                                        | Look              | testID           |
| --------------- | -------------------------------------------- | ----------------- | ---------------- |
| Before          | Invite sheet, footer, under the send buttons | quiet `wide` pill | `invite-picture` |
| The trip's days | End of `TodayCard`                           | quiet `sm` pill   | `today-picture`  |
| Over            | `RecapCard`, under the faces and head count  | soft `sm` pill    | `recap-picture`  |

The label is `תמונה לסטוריז` with the image icon. Any member. There is no preview screen: the tap opens the
system share sheet with a PNG and no text.

## States

| State                          | What shows                                                   |
| ------------------------------ | ------------------------------------------------------------ |
| Ready                          | the label                                                    |
| Preparing                      | `מכינים תמונה…`, disabled                                    |
| Share sheet closed             | nothing                                                      |
| Web without file sharing       | the PNG downloads (`trip.png`); toast `התמונה נשמרה בהורדות` |
| Failed                         | error toast `לא הצלחנו להכין את התמונה, נסו שוב`             |
| App build without file sharing | no button                                                    |
| Offline                        | works, from the saved trip                                   |

Start drawing when the button appears, not on the tap: web sharing needs the tap to be fresh.

## The picture: one SVG, 1080×1920

Story apps cover about 250px at the top and bottom, so all text and faces sit between y 250 and 1670.
Flat shapes only: no blur, shadow, filter or emoji. Everything is centered on x 540 with `direction="rtl"`.

| Layer  | Geometry                            | Style                                                                  |
| ------ | ----------------------------------- | ---------------------------------------------------------------------- |
| Art    | nested `svg`, 0,0 1080×1100         | `SCENES[cover]`, viewBox `crop(FOCUS[cover], 1080, 1100, 0.62)`, slice |
| Panel  | rect 0,940 1080×1044, `rx` 64       | `ground` (bottom corners fall off the canvas)                          |
| Kicker | pill 340,270 400×96, `rx` 48        | `card`; text 44 ExtraBold `ink`, baseline 334                          |
| Name   | see below, width at most 920        | ExtraBold `ink`                                                        |
| Dates  | baseline 1230                       | 44 Regular `inkMuted`, `formatRange`                                   |
| Faces  | between y 1270 and 1516             | see below                                                              |
| Count  | baseline 1566                       | 48 Bold `ink`, `headcount(active, extra)`                              |
| Logo   | lockup, height 56, y 1600, centered | `yallist-lockup.svg` paths, inline                                     |

Font: Rubik (800, 700, 400). Colors are theme tokens.

**Name.** Strip emoji (`\p{Extended_Pictographic}` and its joiners) from it and from people's names.

- Up to 16 characters: one line, 96px, baseline 1124.
- Longer: two lines broken at a space, 80px, baselines 1056 and 1150, up to 20 characters each. A single
  longer word is broken; what doesn't fit ends the second line with `…`.
- A Latin name uses `direction="ltr"`.
- The counts are a starting point: check with 40 wide letters (`מ`, `W`) that nothing leaves x 80–1000, and
  lower them if it does.

**Faces.** Active members, me first, in RTL order (first at the right). A circle in the person's avatar color
(`primary` with a white initial if none), the initial ExtraBold at 45% of the diameter. **Never photos**:
only trip-mates may see them, and this picture goes anywhere.

| People | Layout                                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 1–5    | one row, diameter 144, gap 32, center y 1350; under each the first name, 32 Bold, baseline 1474, cut at 8 characters with `…` |
| 6–10   | diameter 112, gap 24, rows of 5 at center y 1330 and 1456, each row centered; no names                                        |
| 11+    | the same, 9 faces and a `+{n}` circle (`primaryTint`, `primaryStrong`)                                                        |

The count includes companions, as elsewhere (`8 אנשים`).

## Before, during, after

| Phase (`countdown`) | Kicker         | Kicker pill        |
| ------------------- | -------------- | ------------------ |
| before              | `יוצאים!`      | `card`             |
| during              | `אנחנו בטיול!` | `card`             |
| after               | `היה טיול!`    | `illustration.sun` |

Nothing else changes: no countdown (it goes stale in a story), and once over still no money or items. The
recap's WhatsApp text stays as it is, beside this.

## Accessibility

- The button's name: `שיתוף תמונה של הטיול`. Busy is announced (`aria-busy`).
- A shared PNG carries no alt text. Nothing in it is information the screen doesn't also give.
- Targets at least 44px. `ink` on `ground` and `card` passes contrast; no text sits straight on the art.

## 320px

The picture is a fixed canvas, the same on every phone. Buttons are one line and fit; the invite sheet's
footer grows by one button, so check that its message still scrolls at 320×640.

## testIDs

`invite-picture`, `today-picture`, `recap-picture`.

## Decided for the build

Where these differ from the sections above, these win.

- **A sheet with a preview**, not a direct share. The button opens `/(app)/trips/[tripId]/picture`, titled `תמונה לסטוריז`. It draws the picture on opening and shows it, with one wide button under it, `שיתוף` (testID `picture-share`). So a browser still counts the tap as fresh, and people see what they are about to post. The picture has testID `picture-preview` and the text of its name, dates and count as its label.
- **1080×1920**, as designed.
- Emoji stay in names: the canvas draws them. A phone version has to check them again.
- The name's size and where it breaks follow its measured width, not a count of letters: 96px on one line, then 80, 64 and 56px, on two lines of about the same width. Only then is it cut.
- The count's baseline is 1586 and the logo starts at 1614, away from a second row of faces. Where a person's name is cut follows its measured width too.
- **Android waits.** Nothing installed can share an image file there, and it needs `expo-sharing` and a new app build. Until then the buttons don't show on a phone build, and the web version ships alone.
- **On the web** the cover's SVG is drawn on a canvas, and the text straight on the canvas with `direction = 'rtl'`: an SVG turned into an image loses the Rubik font.
- What goes in the picture and where is worked out by a pure function that is given no money, items, place or token, so none of them can get in.
- The picture says when people are away from home. It is their choice to post it; it adds no place.
