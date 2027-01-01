import { formatShekel, meetupTarget, parseMapLink, type LatLng } from '@yallist/domain';

import { andMore, he, joinNames } from '@/i18n/he';

import { isolate, ltr, rtl } from './bidi';
import { formatShort, parseDate } from './dates';

const MAX_NAMES = 5;
/** People listed by what they took, as on the recap card. */
const MAX_TOOK = 4;
/** What a person's line names, the cars and the missing things, the evening before. */
const MAX_ITEMS = 6;
const MAX_CARS = 5;
const MAX_MISSING = 3;

/** `8–9 בנובמבר` / `21 בנובמבר` / `31 באוקטובר – 2 בנובמבר`, number runs isolated. */
function days(startsOn: string, endsOn: string): string {
  const a = parseDate(startsOn);
  const b = parseDate(endsOn);
  const month = (d: Date) => he.dates.months[d.getMonth()];
  if (startsOn === endsOn) return `${a.getDate()} ${month(a)}`;
  if (a.getMonth() === b.getMonth()) return `${ltr(`${a.getDate()}–${b.getDate()}`)} ${month(a)}`;
  return `${a.getDate()} ${month(a)} – ${b.getDate()} ${month(b)}`;
}

/**
 * The WhatsApp message for what's still missing (#51): `חסרים לקמפינג בכנרת (8–9 בנובמבר): אוהלים,
 * קפה, קרח ועוד 10. מי מביא? {link}`, up to 5 names.
 */
export function missingMessage(
  trip: { name: string; startsOn: string; endsOn: string },
  missing: string[],
  link: string,
): string {
  const names = missing.slice(0, MAX_NAMES).join(', ');
  const more = missing.length > MAX_NAMES ? ` ${andMore(missing.length - MAX_NAMES)}` : '';
  return he.share.missing(
    trip.name,
    days(trip.startsOn, trip.endsOn),
    `${names}${more}`,
    ltr(link),
  );
}

/** `אוהל, כיסאות ×4`: what someone brings, in the message and on the split's result. */
export const splitItems = (items: { name: string; quantity: number }[]) =>
  items
    .map(({ name, quantity }) =>
      quantity > 1 ? `${rtl(name)} ${he.split.times(quantity)}` : rtl(name),
    )
    .join(', ');

/** Up to 5 names and then how many more. */
function someNames(names: string[], max = MAX_NAMES) {
  const more = names.length > max ? ` ${andMore(names.length - max)}` : '';
  return `${names.slice(0, max).map(rtl).join(', ')}${more}`;
}

/** `עוד חסר: …`, on the split's result. */
export const splitMissingLine = (missing: string[]) => he.split.missing(someNames(missing));

/** `פחמים (2 ק״ג), קרח ×2`: what someone buys. The amount is inside the name's own run, in one piece. */
export const buyItems = (items: { name: string; quantity: number; amount?: string }[]) =>
  items
    .map((i) =>
      i.amount ? rtl(`${i.name} (${i.amount.replaceAll(' ', '\u00a0')})`) : splitItems([i]),
    )
    .join(', ');

interface MeetingTrip {
  name: string;
  startsOn: string;
  endsOn: string;
  meetupText?: string;
  meetupPoint?: LatLng;
  /** Missing from an older API. */
  meetupTime?: string | null;
}

interface MessageParts {
  people: {
    name: string;
    bring: { name: string; quantity: number }[];
    buy: { name: string; quantity: number; amount?: string }[];
  }[];
  each: string[];
  missing: string[];
  covered: boolean;
}

/** When and where we meet: the hour has its own line, so an English place never shares it. */
const meeting = (trip: MeetingTrip, place: string | undefined) => [
  ...(trip.meetupTime ? [he.share.parts.time(ltr(trip.meetupTime))] : []),
  ...(place ? [he.share.parts.place(isolate(place))] : []),
];

/**
 * The end of a message with everyone's part: the trip's link, then the way to the meeting place.
 * In that order: WhatsApp previews the first link, and that should be the trip.
 */
function links(trip: MeetingTrip, link: string) {
  const target = meetupTarget(trip.meetupText, trip.meetupPoint);
  return [
    [he.share.parts.link(ltr(link))],
    target ? [he.share.parts.navigate, ltr(target.url)] : [],
  ];
}

const inBlocks = (blocks: string[][]) =>
  blocks
    .filter((lines) => lines.length > 0)
    // The right-to-left mark keeps the order also where a line has English in it.
    .map((lines) => lines.map((line) => `\u200f${line}`).join('\n'))
    .join('\n\n');

/**
 * The WhatsApp message with everyone's part: when and where we meet, what each brings and buys,
 * what everyone brings for themselves, what's still missing and the links. People's names go in
 * bare, as in `settleMessage`. `covered`: nothing is missing, also not what isn't sent here.
 */
export function partsMessage(trip: MeetingTrip, parts: MessageParts, link: string): string {
  const words = he.share.parts;
  const { people, each, missing, covered } = parts;
  // A pasted link is no name to read.
  const place = trip.meetupText && !parseMapLink(trip.meetupText) ? trip.meetupText : undefined;
  return inBlocks([
    [words.title(trip.name, days(trip.startsOn, trip.endsOn)), ...meeting(trip, place)],
    people.map((p) => words.person(p.name, splitItems(p.bring), buyItems(p.buy))),
    [
      ...(each.length > 0 ? [words.each(someNames(each))] : []),
      ...(missing.length > 0
        ? [words.missing(someNames(missing))]
        : covered
          ? [words.covered]
          : []),
    ],
    ...links(trip, link),
  ]);
}

/** An address a chat makes a link of, also without its https: only common endings, so "St. George" isn't one. */
const ADDRESS =
  /https?:\/\/|\bwww\.|[a-z0-9-]\.(?:com|net|org|il|io|co|gl|app|info|me|page|link)(?![a-z0-9-])/i;

/** An item's name without the addresses in it. */
const unlinked = (name: string) =>
  ADDRESS.test(name)
    ? name
        .split(/\s+/)
        .filter((word) => !ADDRESS.test(word))
        .join(' ') || he.share.tomorrow.onlyLink
    : name;

/** A place to print, unless it has a link: the trip's must stay the message's first. */
export const readable = (place: string | undefined) =>
  place && !ADDRESS.test(place) && !parseMapLink(place) ? place : undefined;

/**
 * The WhatsApp message on the evening before (docs/specs/tomorrow-message.md): when and where we
 * meet, the cars, then everyone's part in short. Someone with no car and nothing to bring isn't
 * named. Drivers' names go in bare, like everyone's.
 */
export function tomorrowMessage(
  trip: MeetingTrip,
  cars: { driver: string; place?: string; leavesAt?: string }[],
  parts: MessageParts,
  link: string,
): string {
  const words = he.share.tomorrow;
  const { person, each, missing } = he.share.parts;
  const named = <T extends { name: string }>(items: T[]) =>
    items.map((i) => ({ ...i, name: unlinked(i.name) }));
  return inBlocks([
    [
      words.title(trip.name, formatShort(trip.startsOn)),
      ...meeting(trip, readable(trip.meetupText)),
    ],
    [
      ...cars.slice(0, MAX_CARS).map((car) => {
        const place = readable(car.place);
        const details = [car.leavesAt && ltr(car.leavesAt), place && isolate(place)];
        return words.car(car.driver, details.filter(Boolean).join(' · '));
      }),
      ...(cars.length > MAX_CARS ? [words.moreCars(cars.length - MAX_CARS)] : []),
    ],
    parts.people.map((p) => {
      const bring = p.bring.slice(0, MAX_ITEMS);
      const buy = p.buy.slice(0, MAX_ITEMS - bring.length);
      const more = p.bring.length + p.buy.length - bring.length - buy.length;
      const line = person(p.name, splitItems(named(bring)), buyItems(named(buy)));
      return more > 0 ? `${line} ${andMore(more)}` : line;
    }),
    [
      ...(parts.each.length > 0 ? [each(someNames(parts.each.map(unlinked)))] : []),
      ...(parts.missing.length > 0
        ? [missing(someNames(parts.missing.map(unlinked), MAX_MISSING))]
        : []),
    ],
    ...links(trip, link),
  ]);
}

/**
 * The WhatsApp message once everything shared is taken: how many items, a thank you to those who
 * took them (none to a single person) and the invite link. Names go in bare, as in `settleMessage`.
 */
export function coveredMessage(
  trip: { name: string; startsOn: string; endsOn: string },
  count: number,
  names: string[],
  link: string,
): string {
  const words = he.share.covered;
  const rest = names.length - MAX_NAMES;
  const who =
    rest > 0 ? `${names.slice(0, MAX_NAMES).join(', ')} ${andMore(rest)}` : joinNames(names);
  return (
    [
      words.title(trip.name),
      `${he.trip.coveredCount(count, count)} (${days(trip.startsOn, trip.endsOn)})`,
      ...(names.length > 1 ? [words.thanks(who)] : []),
      words.link(ltr(link)),
    ]
      // The right-to-left mark keeps the order also where a line has English in it.
      .map((line) => `\u200f${line}`)
      .join('\n')
  );
}

/**
 * The WhatsApp message for settling up: every open transfer, then my payment phone if it's given.
 * Names go in bare, so what people copy is clean.
 */
export function settleMessage(
  tripName: string,
  transfers: { from: string; to: string; amountAgorot: number }[],
  myPhone?: { name: string; phone: string },
): string {
  // The right-to-left mark keeps the amount first also where a chat shows text left to right.
  const lines = transfers.map(
    (t) => `\u200f${he.share.transfer(formatShekel(t.amountAgorot), t.from, t.to)}`,
  );
  const phone = myPhone ? ['', he.share.phone(myPhone.name, myPhone.phone)] : [];
  return [he.share.settle(tripName), '', ...lines, ...phone].join('\n');
}

/**
 * The WhatsApp message for what the trip cost: the total, then what each person paid and their
 * share of it. Names go in bare, as in `settleMessage`.
 */
export function summaryMessage(
  tripName: string,
  totalAgorot: number,
  people: { name: string; paidAgorot: number; shareAgorot: number }[],
): string {
  // The right-to-left mark keeps the name first also when it's in English.
  const lines = people.map(
    (p) =>
      `\u200f${he.share.summaryPerson(p.name, formatShekel(p.paidAgorot), formatShekel(p.shareAgorot))}`,
  );
  const total = he.share.summaryTotal(formatShekel(totalAgorot));
  return [he.share.summary(tripName), total, '', ...lines].join('\n');
}

/**
 * The WhatsApp message for who goes with whom: each car and its free seats, then who has no ride
 * and the trip's link, to take a seat or offer a car. Names go in bare, as in `settleMessage`.
 * A place doesn't: "5 Herzl St" would show its number at the wrong end. `companions`: how many
 * come with each without the app, who count as seats.
 */
export function ridesMessage(
  tripName: string,
  cars: {
    driver: string;
    companions: number;
    free: number;
    place?: string;
    leavesAt?: string;
  }[],
  noRide: { name: string; companions: number }[],
  link: string,
): string {
  const words = he.share;
  const url = ltr(link);
  const departure = (place?: string, leavesAt?: string) => {
    const time = leavesAt && ltr(leavesAt);
    if (place) return [words.ridesFrom(isolate(place), time)];
    return time ? [words.ridesAt(time)] : [];
  };
  const withCount = (name: string, n: number) => (n ? `${name} ${ltr(`+${n}`)}` : name);
  const all = noRide.map((p) => withCount(p.name, p.companions));
  const left = noRide.slice(MAX_NAMES).reduce((sum, p) => sum + 1 + p.companions, 0);
  const names =
    noRide.length > MAX_NAMES
      ? `${all.slice(0, MAX_NAMES).join(', ')} ${andMore(left)}`
      : joinNames(all);
  const someoneFits = noRide.some((p) => cars.some((c) => c.free > p.companions));
  let ending: string[];
  if (noRide.length === 0) ending = [`${he.rides.allSorted} 🎉`, '', words.ridesDetails(url)];
  else if (someoneFits) ending = [he.rides.noRide(names), '', words.ridesTakeSeat(url)];
  else {
    const why = cars.some((c) => c.free > 0) ? words.ridesNoneFit : words.ridesFull;
    ending = [he.rides.noRide(names), why, '', words.ridesOfferCar(url)];
  }
  return (
    [
      words.rides(tripName),
      '',
      ...cars.flatMap((c) => [
        words.ridesCar(withCount(c.driver, c.companions), c.free),
        ...departure(c.place, c.leavesAt),
        '',
      ]),
      ...ending,
    ]
      // The right-to-left mark keeps the order also where a line has English in it.
      .map((line) => (line ? `\u200f${line}` : ''))
      .join('\n')
  );
}

/**
 * The WhatsApp message for the menu: each day's meals and who cooks, then how many still wait for
 * a cook, with the trip's link to take one. Cooks' names go in bare, as in `settleMessage`; a
 * meal's doesn't, as it may hold a number.
 */
export function menuMessage(
  tripName: string,
  menu: { day: string; meals: { slot: string; name: string; cooks: string[] }[] }[],
  link: string,
): string {
  const words = he.share;
  const url = ltr(link);
  const waiting = menu.flatMap((d) => d.meals).filter((m) => m.cooks.length === 0).length;
  const total = menu.reduce((sum, d) => sum + d.meals.length, 0);
  const ending =
    waiting > 0
      ? [words.menuWaiting(waiting, url)]
      : [`${he.meals.covered(total)} 🎉`, '', words.ridesDetails(url)];
  return (
    [
      words.menu(tripName),
      '',
      ...menu.flatMap(({ day, meals }) => [
        day,
        ...meals.map((m) =>
          words.menuMeal(
            m.slot,
            rtl(m.name),
            m.cooks.length > 0 ? he.meals.cooks(joinNames(m.cooks)) : he.meals.whoCooks,
          ),
        ),
        '',
      ]),
      ...ending,
    ]
      // The right-to-left mark keeps the order also where a line has English in it.
      .map((line) => (line ? `\u200f${line}` : ''))
      .join('\n')
  );
}

/**
 * The WhatsApp message for a finished trip, which friends who weren't there may read: who came, a
 * few of the things they took, and the total. No one's debts, and the site's link rather than the
 * trip's. `people.names` may be fewer than `total`, who include companions without a name.
 */
export function recapMessage(
  trip: { name: string; startsOn: string; endsOn: string },
  people: { names: string[]; total: number; count: string } | undefined,
  took: { name: string; items: string[] }[],
  totalAgorot: number | undefined,
  site: string,
): string {
  const words = he.share;
  const list = (names: string[], total: number, max: number) => {
    const shown = names.slice(0, max);
    const rest = total - shown.length;
    return rest > 0 ? `${shown.join(', ')} ${andMore(rest)}` : joinNames(shown);
  };
  const who = people && [
    people.names.length > 0
      ? `${words.recapWho(people.count)}: ${list(people.names, people.total, MAX_NAMES)}`
      : words.recapWho(people.count),
  ];
  const rest = took.length - MAX_TOOK;
  const things = took.length > 0 && [
    '',
    `${he.recap.took}:`,
    ...took
      .slice(0, MAX_TOOK)
      .map((p) => words.recapTook(p.name, list(p.items.map(rtl), p.items.length, 3))),
    ...(rest > 0 ? [he.recap.morePeople(rest)] : []),
  ];
  return (
    [
      words.recap(trip.name, days(trip.startsOn, trip.endsOn)),
      ...(who || []),
      ...(things || []),
      ...(totalAgorot !== undefined ? ['', words.recapSpent(formatShekel(totalAgorot))] : []),
      '',
      words.recapSite(ltr(site)),
    ]
      // The right-to-left mark keeps the order also where a line has English in it.
      .map((line) => (line ? `\u200f${line}` : ''))
      .join('\n')
  );
}

/**
 * Opens WhatsApp with `text` ready to send: on web in a new tab, since following the link the way
 * expo-linking does would replace the app's own page; on native, in the WhatsApp app. Rejects
 * where native can't open it, so the caller can fall back to the share sheet.
 */
export async function openWhatsApp(
  text: string,
  os: string,
  openURL: (url: string) => Promise<unknown>,
  win: Pick<Window, 'open'> = window,
): Promise<void> {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (os === 'web') {
    win.open(url, '_blank', 'noopener');
    return;
  }
  await openURL(url);
}

/**
 * The invite message, exactly as the invite sheet shows it and shares it: `בואו לקמפינג בכנרת
 * (8–9 בנובמבר)! מצטרפים מהקישור, בלי הורדה, ורואים מי מביא מה: {link}`. The link once, inside it.
 */
export function inviteMessage(
  trip: { name: string; startsOn: string; endsOn: string },
  link: string,
): string {
  return he.invite.message(trip.name, days(trip.startsOn, trip.endsOn), ltr(link));
}

/** The invite for a trip started from another, while its last group has yet to join. */
export function againMessage(
  trip: { name: string; startsOn: string; endsOn: string },
  link: string,
): string {
  return he.invite.againMessage(trip.name, days(trip.startsOn, trip.endsOn), ltr(link));
}
