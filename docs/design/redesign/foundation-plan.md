# Foundation: technical plan

For the backlog item `redesign-foundation`. The look is in [direction.md](direction.md) and [DESIGN.md](../DESIGN.md); this says how to build it. Nothing here changes the API, the cached data or `CACHE_SHAPE`, and nothing needs a new dependency. Where this and direction.md disagree on a size, direction.md wins.

**Branch.** Work on `claude/autopilot-redesign`, started from the tip of `claude/autopilot` (the drawings and this plan aren't in `main` yet) and not before 1 January 2027, 20:57 UTC. From then on nothing goes on `claude/autopilot`.

## 1. What "done" means on every screen

**New skin everywhere, old order of content where a later item owns it.** Skin is colour, type, surfaces, buttons, rows, headers, the main action's place, sheets, focus and motion. It is never mixed: the branch merges only when the skin gate (commit 12) passes and every screen has been looked at.

| Screen                                                            | In foundation                                                                                                                      | Waits                                                                                                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Trip (הטיול)                                                      | Scene, sun, collapsing header, nav bar, the panel on wide; today's plan, today, recap, rides and readiness blocks as rows on paper | `redesign-trip`: one white card with my own gap and one item to take (three on wide), their order; the evening scene once it's over; on wide, the one lead of the evening before, the days and after |
| List                                                              | Strip, nav bar, one segment row (להביא, לקנות, אצלי), new rows, field-shaped add button that opens today's form                    | `redesign-lists`: חסר, the sentence headline, folding, ••• menu, typing in the field, walking friends, evening                      |
| Money                                                             | Strip, nav bar, action bar, today's two views as segments                                                                          | `redesign-money`: the headline, hills and water (on wide, in the panel), transfers, one page without segments; "המצב של כולם" closed while I owe, on wide too                       |
| People (החברים)                                                   | Strip, nav bar, rows; also gets "change cover" from the old header                                                                 | Its own item                                                                                                                        |
| Home                                                              | Logo row, paper rows, `Cover` without outline, action bar                                                                          | `redesign-home`: the full scene and its rows; on wide the panel, with "לטיול" filled under the trip's name                          |
| Bag, shopping, meals, profile, new trip, feedback, delete account | `ScreenHeader`, paper rows, action bar                                                                                             | Their own items                                                                                                                     |
| Join, login, privacy, error, not found                            | Type, buttons, surfaces; join keeps its cover                                                                                      | Join stays as it is                                                                                                                 |
| All 30 sheets                                                     | New shell, fields, buttons, rows                                                                                                   | Order of fields: PR 239, and the money form's own item                                                                              |

The shared layer reaches all of these because old names are **deleted, not aliased**: TypeScript then lists every place left. Later items change what is on a screen, never how a button looks.

**Wide, so that nothing looks half done.** The foundation builds one form of the panel, the trip's cover with its sun, and shows it on all four places. Money keeps its numbers in the content, as today, until `redesign-money` gives the panel its hills and water with my number. A trip that ended keeps its cover, with the disc half set and no words on it, until `redesign-trip` draws the evening form (phone and panel); `redesign-lists` reuses that when everything is covered. Home has no scene on any width until `redesign-home`. On the evening before, the days and after, הטיול shows today's blocks in two equal columns, with no lead, until `redesign-trip`.

## 2. Component APIs

Files are under `apps/mobile/src`. Each component appears in `/dev/components` in all its states.

```ts
// theme/index.ts
fonts.black = 'Rubik_900Black';
colors.scene = { night: '#1F1752', sun: '#FAE4A4', tent: '#F7D15C', water: '#2F45C0' };
type = { … };                             // the table under commit 1
space.screen = 20; radius.card = 24; size.button = 52; motion.sun = 600;

// components/Surface.tsx: what a child is drawn on. Default 'paper'; Sheet and NextCard set 'white'.
<Surface on="paper" | "white">; const on = useSurface();

// components/Tap.tsx: the only Pressable in the app.
<Tap label? role? state? onPress once? minSize={44} testID style>   // state: { selected, checked, expanded, pressed, disabled }

// components/PillButton.tsx: same props, new variants.
variant: 'solid' | 'pill' | 'text' | 'danger'; size: 'md' (44) | 'lg' (52)

// components/Controls.tsx: replaces SubTabs. Words over a 3px line, no fill; for the list and money.
<Segments options value onChange testID />

// components/Rows.tsx: replaces Card and ListGroup.
<Group title? count? action? gap?>          // rows on paper under a section heading; no box
<Row start? title quantity? caption? end? onPress? expanded? minHeight={58}>   // two targets: the row, and `end`.
                                           // `expanded`: the row opens in place, with a chevron ("המצב של כולם")
<NextCard>                                 // the one white card; radius 24, no outline
<Box>                                      // a `ground` box inside a sheet
<RadioGroup label value onChange>          // equal people, one button under them acts on the chosen one
<RadioRow value start? title caption? />   // the whole row is the target; 28px radio at the end; first used by redesign-money

// components/ActionBar.tsx: replaces FloatingAction. In the layout, never over it; ends 30px above the nav bar.
<ActionBar label accessibilityLabel? onPress testID look="solid" | "field" />

// components/ScreenHeader.tsx
<ScreenHeader title onBack? end? />

// components/NavBar.tsx
<NavBar places={{ id, label, count?, spoken? }[]} value onChange vertical? />

// components/scene/
<Scene cover days height horizon disc={{ r, x, top }} width animate />
<Strip tent>{children}</Strip>             // phone only; children: the walking friends, later
<Panel picture title dates top ground={314}>{children}</Panel>  // wide only. picture: <Scene> now; hills or evening later.
                                           // top: the arrow (home: the logo). children: on the night ground

// features/trip/TripHeader.tsx
<TripHeader place trip days scrollY collapsed onBack action? />   // action: { label, icon, onPress }.
                                           // The invitation; redesign-trip changes it to הוצאה and סיכום לקבוצה
```

Old to new, as one mechanical pass that can be repeated after a merge:

| Old                                                              | New                                              |
| ---------------------------------------------------------------- | ------------------------------------------------ |
| `pageTitle`, `sectionTitle`, `itemTitle`, `buttonLg`, `buttonSm` | `headline`, `section`, `row`, `button`, `action` |
| `soft`, `card` / `quiet` / `size="sm"`                           | `pill` / `text` / `md`                           |
| `Card`, `ListGroup`, the `surface` spread, `hairline`            | `Group`, `NextCard` or `Box`, by hand            |
| `accessibilityState`, `hitSlop`                                  | `Tap`'s `state` and `minSize`                    |

A `pill` is white on paper and paper-coloured on white, through `useSurface`, so no caller chooses.

## 3. Header and scrolling

```
View (flex 1, ground)
├─ View (flex 1)
│  ├─ Animated.ScrollView key={place} contentOffset={saved[place]}
│  │    contentContainerStyle: paddingTop = max(place) + 8
│  └─ TripHeader (absolute, top 0, height max, box-none)
│     ├─ SceneLayer   translateY(-c)
│     ├─ StripLayer   height min, opacity s, pinned at the top
│     └─ BackButton   one element, over both layers
├─ ActionBar (list, money)
└─ NavBar
```

- `min = 100 + inset`; the back arrow's centre is 30px under the inset on every place. `max` on הטיול is `328 + inset` (310 under 360px wide, 14 more at large text); elsewhere `max = min`. Money's picture is later a bigger `max` (240) and its own layer.
- `c = clamp(scrollY, 0, max - min)`. The header moves at the speed of the content, so its wave stays glued to the first row, and it stops when only `min` is left. `s` goes from 0 to 1 over the last 20% of the way. The strip is opaque, so rows vanish under its wave. No height, margin or font size is ever animated.
- `scrollY` is one shared value, written by `useAnimatedScrollHandler`. React hears only about `collapsed`, on crossing the end (`useAnimatedReaction`). No `setState` per scroll event: `placeAdd`, `placeCard` and `setPinned` go.
- The countdown's text and the trip's title fade with `1 - s`. `collapsed` decides which copy is a heading, and which has `aria-hidden` and `tabIndex={-1}`; ids stay on the scene's copy, as with today's pinned bar.
- The header lets touches through (`box-none`) so a drag on the sky scrolls. Once `collapsed`, the strip takes touches, or a tap on it would reach a hidden row.
- Switching places mounts only the new one. Its offset is kept in a ref per place; a layout effect sets `scrollY` and the web offset before paint. Tapping the current place scrolls to the top.
- `measure` stays only for the postcard slot and for `reveal`; `coveredTop` is now `min`. The bars are in the layout, so nothing computes clearance: `addClears`, `tabsMinHeight`, `pinOffset`, `FLOATING_CLEARANCE` and `openStrips`' use here are deleted.
- The status bar is light only over bonfire's open scene.
- **Wide, from 744px** (`useWide()` in `theme/breakpoint.ts`; `useBreakpoint` stays for sheets). No collapsing header and no `Strip`: `Panel` is the only picture, full height at the start side, 290px wide, 340 from 1024 ([a4-wide.png](a4-wide.png)). It has the arrow, the title and dates, the sun, then the vertical `NavBar` and the invitation on a night ground 314px high. Only the paper beside it scrolls.
- The first heading on the paper is level with the trip's name, 62px from the top. In the foundation הטיול has two columns from 1024px; the list, money and people are one column of at most 640px under their place's name in `headline`, with the `ActionBar` at its foot. Their own items bring the second column, and `redesign-money` moves its action beside "הוצאות".
- What those items draw on wide, so that nothing here blocks it:
  - **Money** ([a4-money-wide.png](a4-money-wide.png)). When I owe: my white card, then "המצב של כולם" as one closed row, balances and other people's transfers inside it, as on the phone. When I'm owed: the transfers and WhatsApp show, and only "היתרה של כל אחד" is a closed row. Both are a `Row` with `expanded`.
  - **The evening before, the days, after** ([a4-days-wide.png](a4-days-wide.png)). One lead in `wideLead` on the line of the trip's name, with what belongs to it in a wide column, and a second column of 356px with a 24px gap. Tablet: the same order in one column. So the page's columns take a width for the second one; they aren't always equal.
- `redesign-home` reuses `Panel`: the logo instead of the arrow, "לטיול" filled right under the name, and a ground of 146px with only the faces and the head count ([a4-home-wide.png](a4-home-wide.png)). When the trip opens from there, the ground rises to 314 and the places fade in.
- A window under 600px high (a phone on its side) gets the phone layout. From 600 to 767px high, as on a small laptop, the panel follows "Low windows" in direction.md ([a4-low.png](a4-low.png)): rows of 44px on a ground of 206, `hz = height - 298` (270 in money, 184 on home), and the disc's radius comes from what is left under the dates. The panel's action (the invitation, "הוצאה" or "סיכום לקבוצה") moves to the arrow's line, so it is one element with two places.

### Tried on the web

A throwaway page with this tree and 60 plain rows, in a production build with the React Compiler, in Chromium at 390px, scrolled with the wheel and by script. Android and Safari haven't been tried.

- With Reanimated the scene stayed on the first row in every frame. With `Animated.event` it was up to 18px off, the distance of one wheel step: a gap would open under the wave.
- Scrolling renders nothing. React renders only when `collapsed` changes.
- A wheel over the open scene scrolls the list, and a tap on the collapsed strip doesn't reach the row under it.
- `contentOffset` does nothing on the web, so the layout effect that restores a place's offset is needed there.
- A script or browser test must set `scrollTop`: react-native-web replaces the element's own `scrollTo`.

### Places and links

`features/trip/place.ts`, pure: `placeOf(params)` and `paramsFor(place, segment)`.

| URL                       | Place  | Segment          |
| ------------------------- | ------ | ---------------- |
| none, or an unknown `tab` | trip   |                  |
| `tab=bring`, `tab=buy`    | list   | להביא, לקנות     |
| `tab=bring&part=mine`     | list   | אצלי             |
| `tab=money` with `part`   | money  | הוצאות, התחשבנות |
| `tab=people`              | people |                  |

- The app never writes a new `tab` value, so a link from the new app opens correctly in an older Android build. הטיול is written as no `tab`.
- One change of meaning: a link without `tab` opens הטיול, not the gear list.
- Without money's segments, after `redesign-money`, `part` on `tab=money` is ignored, so old links still open.
- The bar remembers the last segment of the list. `reveal`, `plan`, `recap` and `tomorrow` keep their targets, so their tests stay.

## 4. Scenes

**Data.** `coverScenes.tsx` changes from one drawing per cover to parts; `SCENES[id]` (thumbnails, picker, shared picture) is built from them.

```ts
interface CoverParts {
  sky: string;
  disc?: { cx; cy; r; fill }; // none on winter; bonfire's is its crescent
  whole: ReactNode; // today's drawing, disc included, in today's order
  land: ReactNode; // without sky, disc and what hangs in the sky
  horizon: number;
  top: number; // from source/hz.json
  ground: string;
  drop: number; // drop: city 60, forest 56, picnic 26, ski 18, others 0
  sun: string;
  dark?: true; // dark: bonfire
}
```

`whole` and `land` share the same constants for their paths, so nothing is drawn twice in the source and the paint order of the whole cover can't change. `source/scene.cjs.txt` says what each `land` leaves out; flight also moves its plane (`translate(46 118) scale(.8)`).

**Layers**, back to front, each a sibling view:

1. Sky: a `View` with a background colour.
2. Disc: two round `View`s (glow at 1.34 r, disc). No SVG, so moving it costs nothing.
3. Land and wave: one memoised `Svg`, drawn once per cover and width. It takes no shared value and no day.
4. Countdown text, above the land, because on the last day the disc is half set. It moves with the disc.

**Geometry** in `scene/geometry.ts`, pure and ported from `source/a4lib.cjs.txt`: `sunY`, title steps, and the land's transform. With `hz = height - 128`, the land is at `translate((W - 390·s)/2, hz + drop - horizon·s) scale(s)`, `s = clamp(W/390, 1, 1.4)`. In the panel `hz = height - 418` (314 of ground and 104 of land), with no wave; the radius is 74, or 84 above 1000px of height, and `top` is 172 or 230 (`panel` in the source). The scale stays 1, so no cover is stretched or mirrored.

**The strip** (phones only) is one fixed sunset drawing (`walk` in the source) with ridge and tent; the dotted path comes with the friends in `redesign-lists`.

## 5. Motion

| What                      | How                                                                               | Reduced motion       |
| ------------------------- | --------------------------------------------------------------------------------- | -------------------- |
| Header                    | Follows the finger; not timed                                                     | The same             |
| Sun, on opening a trip    | `translateY` from `sunY(days + 1)` to 0, 600ms, once per mount                    | In place, 150ms fade |
| Tent in the nav bar       | `translateX` by a quarter of the width, 250ms; in the panel `translateY` by a row | Jumps                |
| Place change              | New content fades in, 150ms                                                       | The same             |
| Panel's ground, from home | `translateY`, 250ms; waits for `redesign-home`                                    | In place             |
| Sheet                     | `translateY` 24 to 0 with opacity, 250ms; the route's fade stays                  | Fade only            |
| Ring                      | Scale and opacity of the check, 150ms, only on the row just tapped                | Final state          |

Hooks live in `lib/motion.ts` (`useEnter`, `useMoveTo`) and read `useReducedMotion`, which must start from the real value, not `false`. Transforms aren't mirrored in RTL: the tent moves by `-index * width / 4`. With the React Compiler on, shared values use `.get()` and `.set()`. Gesture handler isn't needed.

## 6. Accessibility

- `lib/a11y.ts` turns `state` into `aria-selected`, `aria-checked`, `aria-expanded` and `aria-disabled`, which React Native maps itself, plus `aria-pressed` on web.
- `Tap` gives a real 44px box: `minWidth`/`minHeight` with negative margins where the drawing is smaller, as the item ring does now.
- **Double tap.** `lib/open.ts`: `open(href)` replaces `router.push`. The first call takes a lock, which opens when the screen gets focus again or after 700ms. `Tap once` uses the same lock for saves and claims. `useCloseSheet` and `justClaimed` stay.
- **One focus ring**, in `public/index.html`: 2px `primary`, offset 2; white inside `[data-ground="night"]`. Rings drawn by components go.
- Nav bar: `tablist` of `tab`s; the number is spoken as "הרשימה, חסרים 11 דברים".
- Scene text and the bar have `maxFontSizeMultiplier={1.15}`; everything else grows.

## 7. Commits

Each is one Engineer session, passes the four checks and works when run. Commits 1–11 (8b too) may look mixed between them, so the branch is ready to take only after 12.

**1. Tokens and type.** In this order:

1. `theme/index.ts`: `fonts.black`, `colors.scene`, `motion.sun`, `space.screen` 20 and `radius.card` 24 as in section 2; `size.buttonLg` (56) becomes `size.button` (52), and `size.buttonSm` stays. `colors.illustration`, `hairline` and `surface` stay for now: commit 3 removes the last two.
2. `app/_layout.tsx`: load `Rubik_900Black` from `@expo-google-fonts/rubik/900Black`, like the other three.
3. The styles. Rename in every user (72 files, found by TypeScript) and delete the old names. `headline` and `tripTitle` have a `letterSpacing` of -1% of their size, `wideLead` -1; `label` keeps its own, and the rest have none.

| New                                      | Size/line, weight           | Was                                 |
| ---------------------------------------- | --------------------------- | ----------------------------------- |
| `headline`                               | 29/34, 900                  | `pageTitle`                         |
| `section`, `sectionSm`                   | 18/24 and 16/22, 800        | `sectionTitle`                      |
| `row`, `action`, `button`                | 17/22, 15/22 and 17/24, 700 | `itemTitle`, `buttonSm`, `buttonLg` |
| `tripTitle.lg`, `.md`, `.sm`             | 36/38, 27/31 and 22/26, 900 | new; first used in commit 8         |
| `wideLead.lg`, `.sm`                     | 48/54 and 36/38, 900        | new; first used in `redesign-trip`  |
| `nextStep`                               | 20/25, 800                  | new; also correct DESIGN.md's 22/27 |
| `body`, `bigNumber`                      | 16/22, 400; 52/58, 900      | same names                          |
| `caption`, `label`, `stat`, `stepNumber` | as today                    | same names                          |

Show every style in `/dev/components`. Test: `theme/theme.test.ts`, with `react-native` mocked as in `lib/tripInviteUrl.test.ts`, checks 4.5:1 for `ink`, `inkMuted`, `primary`, `primaryStrong`, `brandStrong` and `owed` on `ground` and on `card`, for `onPrimary` on `primary`, and for white and `scene.tent` on `scene.night`. `inkFaint` is for placeholders and isn't checked. Look at: no fallback font on web; names, now 17px, that wrap at 320px. Android's font is checked on the phone in commit 8 and doesn't hold this one up. `sectionTitle` becomes `section` everywhere; `sectionSm` has no user until commit 3. Sizes that a screen sets over a style stay until the commit that owns that screen.

**2. Tap, buttons, focus.** `Tap`, `PillButton`, `Surface`, `Segments`, `lib/a11y.ts`, `lib/open.ts`, `Chips`, `Controls`, `CheckRow`, the 20 files with `accessibilityState` and 6 with `hitSlop`, the 32 with `router.push`, `public/index.html`. Tests: the lock with a fake clock; `a11y`; a preview test that double clicks "new expense" and finds one form. Look at: every button state on paper and on white, focus ring by keyboard.

**3. Surfaces and rows.** `Rows.tsx`, the radio row included (on the dev page only, for now); remove `ListGroup.tsx`; all blocks in `features/` and `app/` that are cards. Two sessions if needed: trip blocks, then the rest. Look at: every screen at 320 and 390px; no white box left except in sheets, no row under 56px.

**4. Sheet shell.** `Sheet.tsx`: radius 24, `Surface on="white"`, title in `section`, sized to its content up to the top gap (today a short sheet opens full height), footer pinned, entrance. `Fields`, `AmountField`, `DateField`, `TimeField`, `Toast`, `Callout`. Ids and Escape stay. Look at: a short sheet, the longest one, the keyboard open on Android, a dialog at 1280px.

**5. Headers and action bars outside the trip.** `ScreenHeader`, `ActionBar`; home, bag, shopping, meals, profile, new trip, feedback, delete account. Look at: the last row fully visible above each bar, with a safe area.

**6. Scenes.** `components/scene/*`, `coverScenes.tsx`, a page of 20 scenes at 0, 1, 2, 8 and 21 days in `/dev/components`. Tests: geometry against the drawings' numbers for all covers (the disc stays under the top bar and above `top`; the land covers the bottom at 320–743px and in the panel, 600 to 1200px high); every cover's `land` is a subset of its `whole`. Look at: the picker pixel for pixel as before; the 20 scenes beside [a3-covers.png](a3-covers.png) and [a3-sun.png](a3-sun.png).

**7. Split the trip screen, without a visible change.** `trips/[tripId]/index.tsx` (1,173 lines) into `features/trip/places/TripPlace`, `ListPlace`, `MoneyPlace`, `PeoplePlace` and `useTripScreen` (reveal, covered card, params). Add `place.ts` with its tests. Look at: screenshots before and after are the same.

**8. Nav bar and collapsing header, on phones.** Wide shows the same in a centred 448px column until 8b. `NavBar`, `TripHeader`, the tree in section 3, segments on the list and money, cover editing moved to החברים, the album and faces to rows. Delete `pin.ts`'s pinning and `FloatingAction`. Move the e2e ids (section 9). The check that `useAnimatedScrollHandler` drives a sibling is done on web (section 3, "Tried on the web"); on Android it still needs a phone. Look at: scroll at 0, half, 80%, 100%; all places at 320, 390 and 743px; a long name; bonfire; a past trip; the joined card; back from a sheet at the same offset.

**8b. The panel, from 744px.** `Panel`, the vertical `NavBar`, `useWide`, the columns in section 3. Tests: the ids in section 9 exist once on wide too. Look at: all places at 744, 820, 1024 and 1280px, and 600, 768 and 1180px high; a long name; bonfire; a trip that ended; resizing across 744px keeps the place.

**9. Fast rows.** `features/trip/itemRowModel.ts` (pure: everything a row shows, from the trip) and `ItemRow` as `memo` over that model with stable handlers taking an id. `ListTab` builds the models once per change. Tests: the model for every state in today's `ItemRow`; a claim on one item changes only that model. Look at: every row state in the dev page.

**10. Motion.** `lib/motion.ts`, sun, tent, sheet, ring, reduced motion. Look at: a video of opening a trip and of switching places; the same with reduced motion.

**11. States.** Loading, error, offline and empty on the scene and strip; `Skeleton`, `EmptyState`, `Loader`, `StateScreen`. Look at: first load offline, a trip that 404s, an empty new trip.

**12. Gate and docs.** `src/skin.test.ts` reads the sources and fails on `hairline`, `accessibilityState`, `hitSlop`, `Pressable` outside `Tap`, `router.push` outside `open`, hex colours outside `theme` and drawings, and removed names. DESIGN.md loses "until then a screen may still look as in the previous version". Screenshots of every route and sheet at 390px, side by side, checked by the designer.

## 8. Limits

Measured on the web export with 4× CPU throttling, a trip of 150 items and 12 people, and once on a mid-range Android phone.

- Scrolling: no React render per scroll event (checked with the profiler), no frame over 32ms, 95% under 16.7ms.
- Taking an item re-renders its row, its heading and the bar; not the other rows. Tap to a changed row: under 100ms.
- Switching places: under 150ms. If the list misses this at 150 items, `ListPlace` becomes a `SectionList` over the same row models; that is why the model comes first. Reveal then uses the row's index.
- At most two `Svg` elements in the header, none re-rendered by scroll or by the clock's hour. Android bitmap: under 6MB per scene.
- The web bundle may grow by 180KB gzipped, and the new font file by about 210KB raw. Reanimated alone is 140KB of it (702KB before, 842KB after), measured on a page that imports it. We pay it: with React Native's own `Animated.event`, which adds nothing, the header runs a frame behind the rows (section 3).

## 9. Tests and ids

**Unit tests that stay as they are:** `reveal`, `plan`, `recap`, `tomorrow`, `today`, `covered`, `parts`, `rowActions`, `labels`, `coverCrop`, `cacheBuster`. `missingTab.test.ts` stays for the segments. `pin.test.ts` keeps only `cardInView`; the rest moves to `geometry.test.ts` and `place.test.ts`.

| Id                                                                              | After                                                                                                                                                               |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trip-tab-money`, `trip-tab-people`                                             | On the nav bar; no test changes                                                                                                                                     |
| `trip-tab-trip`, `trip-tab-list`                                                | New, on the nav bar                                                                                                                                                 |
| `trip-tab-bring`, `trip-tab-buy`                                                | On the list's segments; tests tap `trip-tab-list` first, through one helper `openList`                                                                              |
| `trip-part-mine`                                                                | The אצלי segment, same id                                                                                                                                           |
| `trip-part-shared`                                                              | Gone; tests use `trip-tab-bring`                                                                                                                                    |
| `money-part-expenses`, `money-part-settle`                                      | Same ids on the money segments; both go when `redesign-money` drops the segments, with their taps in `expense.yaml`, `pay-number.spec.ts` and `two-members.spec.ts` |
| `trip-add`                                                                      | On the action bar of the list and money; not on הטיול                                                                                                               |
| `trip-title`, `trip-back`, `trip-invite`, `trip-countdown`, `trip-hero-cover-*` | On the header, or the panel on wide; `trip-back` exists once, `trip-pinned-back` goes                                                                               |
| `trip-cover-edit`                                                               | On החברים; `trip-cover.yaml` goes there first                                                                                                                       |
| `trip-caption`                                                                  | The head count on החברים; `two-members.spec.ts` opens it first                                                                                                      |
| `trip-people`                                                                   | Gone; `two-members.spec.ts` uses `trip-tab-people`                                                                                                                  |
| `item-*`, `expense-*`, `sheet-close`, `toast-action`, `money-draft*`            | Unchanged                                                                                                                                                           |

- A new trip opens on הטיול, so `common/add-item.yaml`, `bulk-add`, `catalog`, `mine-each`, `helpers.ts` and the specs that tap `trip-add` first open the list.
- `take-many.spec.ts` asserts that the button hides while numbers are open. Nothing is covered any more, so it asserts instead that the button stays and that the double tap still takes one item.
- `counts.spec.ts` and [counts.md](../../specs/counts.md) also cover the bar: its number is gear and shopping together, zero shows nothing, and an ended trip has none.
- The UI flows run only on a preview or in CI: say so in the pull request.

## 10. Risks

| Risk                                                                              | What we do                                                                                                                                                             |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reanimated isn't proven on Android in this app (on web it is, with the React Compiler) | Check on a phone in commit 8; the fallback keeps the same tree and drawings                                                                                                 |
| The branch is wide and `main` moves                                               | The mechanical pass is a table that can be repeated; merge `main` in before every session (never rebase); screens with logic change only in 7–9 |
| Old and new skin meet on a rare screen                                            | Old names deleted, the gate, and screenshots of all routes before the pull request                                                                                     |
| Text on 20 covers loses contrast at some width or day                             | Geometry tests over covers × days × widths; the dev page; title `ink`, white on bonfire only                                                                           |
| Header eats taps, or taps reach hidden rows                                       | `box-none` open, solid when collapsed; a preview test taps the strip and expects no item sheet                                                                         |
| Restoring a scroll offset jumps on Android                                        | `contentOffset` on a keyed scroll view; check on a device, not only on web                                                                                             |
| Flat rows make groups hard to tell apart                                          | `section` headings and 28px between groups; a `line` only where the designer asks for one                                                                              |

## 11. Open pull requests

Neither is ours to merge; if both are in `main` before commit 3, that saves work.

- **239** (item sheet and form) touches `ItemForm.tsx`, `items/[itemId].tsx`, `Sheet.tsx` (3 lines), `Icon.tsx`, `he.ts`. We only change names and surfaces there. On conflict take its version, then repeat the mechanical pass. It owns the order of fields.
- **241** (calmer lists) touches `ItemRow.tsx`, `ListTab.tsx`, `labels.ts`, `parts.ts`, `he.ts`, `theme/index.ts`, `DESIGN.md`. It overlaps commits 3, 8 and 9. Its "לא ארוז" filter belongs to אצלי and must survive; the row model takes its row states. If it is still open at commit 9, build on `main` and list the conflict on the state page.
