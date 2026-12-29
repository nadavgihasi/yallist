# The top of the trip: when and where

Built. The top of the trip shows when it is and where people meet, with Waze one tap away, and a place can be given when creating the trip.

## 1. The cover

- Phone and tablet: 128px high (was 80). Desktop stays 220. The buttons at the top are unchanged. The cover itself can't be tapped.
- A row at the bottom, inset `space[3]`, space-between:
  - Start: `Countdown` inline, the `onCover` pill with a `colors.hairline` border. Once the trip ended the row is gone, album too: the recap card has it ([trip-recap.md](../trip-recap.md)). It leaves `ReadinessHero`.
  - End: the album, a 28px pill (`primaryTint`, `primaryStrong`, image icon 16, `type.buttonSm`) inside a 44px `Pressable`: `אלבום`. Violet says it can be tapped; the white countdown can't. On desktop it sits beside "כיסוי". It behaves as the album button does today.

128 and not 144, and the album on the cover and not in a row of its own, so the tabs don't move far down.

## 2. The place

Before the trip the place is a row of the plan card, for an organizer also when there is none ([before-trip.md](../before-trip.md)). What follows is the row under the dates, which no longer shows once the trip is over.

On the trip's own days the place is a row of the today card instead, and only an organizer of a trip without one still gets the add button here ([today.md](../meals/today.md)).

Below the dates, `marginTop` `space[1]`: a `surface` row, `minHeight` 60, padding `space[2]`, start padding `space[3]`, gap `space[2]`. Pin 20 `inkMuted`, `נקודת מפגש` in `type.caption` `inkMuted` over the text below in `type.itemTitle` up to 2 lines, and `PillButton` `soft` `sm`, which keeps its width.

| State                      | Text           | Button                           |
| -------------------------- | -------------- | -------------------------------- |
| A named place              | the place      | `Waze`                           |
| A point or link, no name   | `מיקום במפה`   | `Waze`                           |
| A pasted link, not of Waze | as above       | `מפה`, opens that link           |
| No place, organizer        | none           | `הוספת נקודת מפגש` (`card` `sm`) |
| No place, member           | nothing at all | none                             |

- The place has a line of its own in its own direction (`startsLtr`), so a long English one is cut at its end. The caption stays: a bare name reads as the destination.
- Tapping the place opens the manage tab, for everyone. That tab is unchanged: Waze, Maps and editing are there.
- The add button opens the meetup sheet.
- The pinned bar is unchanged. On a phone only the first tab has the cover: [compact-header.md](compact-header.md).

## 3. The hero without its countdown

Later replaced by the line at a glance, with no ring: [glance-design.md](../glance-design.md).

## 4. New trip

An optional field under the dates: label `נקודת מפגש (לא חובה)`, placeholder `שם מקום או קישור`, `MEETUP_MAX`. A place, or a Maps or Waze link; no map picker. A bad link shows `he.links.badMeetup` and disables both create buttons. An empty field is left out of the request.

`POST /trips` takes an optional `meetupText`, checked as in `PATCH`. No migration, and no change to a response or to `CACHE_SHAPE`. Older Android builds leave it out. For a few minutes in a deploy, an old API may drop it.

## 5. Labels and testIDs

| Element   | Label                                      | testID                |
| --------- | ------------------------------------------ | --------------------- |
| Countdown | its text                                   | `trip-countdown`      |
| Place     | `נקודת מפגש: {place}. פתיחה בלשונית ניהול` | `trip-bar-meetup`     |
| Waze      | `ניווט ב־Waze`                             | `trip-bar-waze`       |
| Map       | `פתיחת המיקום במפה`                        | `trip-bar-map`        |
| Add       | its text                                   | `trip-bar-add-meetup` |
| Album     | `פתיחת האלבום`                             | `trip-bar-album`      |
| Field     | its label                                  | `new-trip-meetup`     |

## 6. Done when

- At 320px the cover, dates, countdown, place and Waze all show, for an organizer and a member.
- Waze opens the right target for a name, a point and a Waze link.
- With no place, only an organizer of a trip that hasn't ended sees the add button.
- A trip created with a place shows it at once; the API tests cover that and a bad link (400).
- `trip-links.yaml` and `trip-cover.yaml` still pass, and `docs/SPEC.md` and `DESIGN.md` (`Cover`, `Countdown`) are up to date.

Built in two parts: the top of the trip (app only), then the place on a new trip (API and app).

Left out: a map picker or meeting time on a new trip, and the place on home cards or in messages.
