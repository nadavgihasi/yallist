import { describe, expect, it, vi } from 'vitest';

import { he } from '@/i18n/he';

import { isolate, rtl } from './bidi';
import {
  againMessage,
  coveredMessage,
  inviteMessage,
  menuMessage,
  missingMessage,
  partsMessage,
  tomorrowMessage,
  openWhatsApp,
  recapMessage,
  ridesMessage,
  settleMessage,
  summaryMessage,
} from './share';

const LRI = '⁦';
const PDI = '⁩';
const RLM = '\u200f';
const trip = { name: 'קמפינג בכנרת', startsOn: '2026-11-08', endsOn: '2026-11-09' };
const link = 'https://yallist.app/j/abc';

describe('missingMessage', () => {
  it('names what is missing, isolating the dates and the link', () => {
    expect(missingMessage(trip, ['אוהלים', 'קפה', 'קרח'], link)).toBe(
      `חסרים לקמפינג בכנרת (${LRI}8–9${PDI} בנובמבר): אוהלים, קפה, קרח. מי מביא? ${LRI}${link}${PDI}`,
    );
  });

  it('lists up to five names, then how many more', () => {
    const missing = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח'];
    expect(missingMessage(trip, missing, link)).toContain(': א, ב, ג, ד, ה ועוד 3. מי מביא?');
  });

  it('writes one-day and month-spanning trips', () => {
    const day = { ...trip, startsOn: '2026-11-21', endsOn: '2026-11-21' };
    expect(missingMessage(day, ['קרח'], link)).toContain('(21 בנובמבר)');
    const span = { ...trip, startsOn: '2026-10-31', endsOn: '2026-11-02' };
    expect(missingMessage(span, ['קרח'], link)).toContain('(31 באוקטובר – 2 בנובמבר)');
  });
});

describe('coveredMessage', () => {
  const lines = (...text: string[]) => text.map((l) => `${RLM}${l}`).join('\n');
  const title = 'הכול מכוסה לקמפינג בכנרת! 🎉';
  const count = `12 מתוך 12 מסודרים (${LRI}8–9${PDI} בנובמבר)`;
  const who = `מי מביא מה: ${LRI}${link}${PDI}`;

  it('counts the items, thanks who took them and links to the trip', () => {
    expect(coveredMessage(trip, 12, ['דנה', 'נועה'], link)).toBe(
      lines(title, count, 'תודה: דנה ונועה', who),
    );
  });

  it('names up to five, then how many more', () => {
    const names = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז'];
    expect(coveredMessage(trip, 12, names, link)).toContain('תודה: א, ב, ג, ד, ה ועוד 2\n');
  });

  it('thanks no single person', () => {
    expect(coveredMessage(trip, 12, ['דנה'], link)).toBe(lines(title, count, who));
    expect(coveredMessage(trip, 12, [], link)).toBe(lines(title, count, who));
  });

  it('puts a hyphen before an English name said last', () => {
    expect(coveredMessage(trip, 12, ['דנה', 'Alex'], link)).toContain('תודה: דנה ו־Alex\n');
  });

  it('writes a one-day trip', () => {
    const day = { ...trip, startsOn: '2026-11-21', endsOn: '2026-11-21' };
    expect(coveredMessage(day, 3, [], link)).toContain('3 מתוך 3 מסודרים (21 בנובמבר)');
  });
});

describe('ridesMessage', () => {
  const alone = (name: string) => ({ name, companions: 0 });
  const url = `${LRI}${link}${PDI}`;
  const lines = (...text: string[]) => text.map((l) => (l ? `${RLM}${l}` : '')).join('\n');

  it('lists each car, who has no ride, and where to take a seat', () => {
    const cars = [
      { driver: 'Maya', companions: 0, free: 3, place: '5 Herzl St', leavesAt: '06:30' },
      { driver: 'רון', companions: 0, free: 1, place: 'תל אביב' },
      { driver: 'נועה', companions: 0, free: 0, leavesAt: '09:00' },
      { driver: 'גיל', companions: 0, free: 2 },
    ];
    expect(ridesMessage(trip.name, cars, [alone('Alex'), alone('דנה')], link)).toBe(
      lines(
        'מי נוסע עם מי לקמפינג בכנרת:',
        '',
        '🚗 הרכב של Maya: יש 3 מקומות פנויים',
        `יציאה: ${isolate('5 Herzl St')}, בשעה ${LRI}06:30${PDI}`,
        '',
        '🚗 הרכב של רון: יש מקום פנוי אחד',
        `יציאה: ${isolate('תל אביב')}`,
        '',
        '🚗 הרכב של נועה: מלא',
        `יציאה בשעה ${LRI}09:00${PDI}`,
        '',
        '🚗 הרכב של גיל: יש 2 מקומות פנויים',
        '',
        'בלי הסעה: Alex ודנה',
        '',
        `בוחרים מקום כאן: ${url}`,
      ),
    );
  });

  it('asks for another car when all are full, naming up to five people', () => {
    const text = ridesMessage(
      trip.name,
      [{ driver: 'רון', companions: 0, free: 0 }],
      ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז'].map(alone),
      link,
    );
    expect(text.split('\n').slice(4)).toEqual([
      `${RLM}בלי הסעה: א, ב, ג, ד, ה ועוד 2`,
      `${RLM}כל הרכבים מלאים. יש עוד רכב?`,
      '',
      `${RLM}מציעים מקומות כאן: ${url}`,
    ]);
  });

  it('says so when everyone has a way to get there', () => {
    const text = ridesMessage(trip.name, [{ driver: 'רון', companions: 0, free: 1 }], [], link);
    expect(text.split('\n').slice(4)).toEqual([
      `${RLM}כולם מסודרים 🎉`,
      '',
      `${RLM}כל הפרטים כאן: ${url}`,
    ]);
  });

  const car = (free: number, companions = 0) => ({ driver: 'Maya', companions, free });
  const two = (name: string) => ({ name, companions: 1 });

  it('counts who comes with each, and the seats of those left out of the names', () => {
    const text = ridesMessage(
      trip.name,
      [car(2, 2)],
      [alone('אבי'), two('Maya'), ...['ג', 'ד', 'ה'].map(alone), two('ו'), alone('ז')],
      link,
    );
    expect(text.split('\n')[2]).toBe(`${RLM}🚗 הרכב של Maya ${LRI}+2${PDI}: יש 2 מקומות פנויים`);
    expect(text).toContain(`בלי הסעה: אבי, Maya ${LRI}+1${PDI}, ג, ד, ה ועוד 3`);
  });

  it.each([
    ['some car has room for some party', [car(0), car(2)], ['בוחרים מקום כאן']],
    [
      'the free seats fit nobody',
      [car(1), car(1)],
      ['אין רכב עם מספיק מקומות ביחד. יש עוד רכב?', 'מציעים מקומות כאן'],
    ],
    ['no seat is free', [car(0)], ['כל הרכבים מלאים. יש עוד רכב?', 'מציעים מקומות כאן']],
  ])('ends by what can be done when %s', (_, cars, ending) => {
    const text = ridesMessage(trip.name, cars, [two('א'), two('ב')], link);
    const last = text.split('\n').filter(Boolean).slice(-ending.length);
    last.forEach((line, i) => expect(line).toContain(ending[i]));
  });
});

describe('openWhatsApp', () => {
  const url = 'https://wa.me/?text=%D7%97%D7%A1%D7%A8%20%D7%A7%D7%A8%D7%97';

  it('opens a new tab on web, keeping the app in its own', async () => {
    const openURL = vi.fn(() => Promise.resolve());
    const win = { open: vi.fn(() => null) };
    await openWhatsApp('חסר קרח', 'web', openURL, win);
    expect(win.open).toHaveBeenCalledWith(url, '_blank', 'noopener');
    expect(openURL).not.toHaveBeenCalled();
  });

  it('opens the WhatsApp app on native', async () => {
    const openURL = vi.fn(() => Promise.resolve());
    const win = { open: vi.fn(() => null) };
    await openWhatsApp('חסר קרח', 'android', openURL, win);
    expect(openURL).toHaveBeenCalledWith(url);
    expect(win.open).not.toHaveBeenCalled();
  });

  it('rejects where native cannot open it', async () => {
    const openURL = vi.fn(() => Promise.reject(new Error('no app')));
    await expect(
      openWhatsApp('x', 'android', openURL, { open: vi.fn(() => null) }),
    ).rejects.toThrow();
  });
});

describe('inviteMessage', () => {
  it('names the trip and its dates, and carries the link once', () => {
    const text = inviteMessage(trip, link);
    expect(text).toBe(
      `בואו לקמפינג בכנרת (${LRI}8–9${PDI} בנובמבר)! מצטרפים מהקישור, בלי הורדה, ורואים מי מביא מה: ${LRI}${link}${PDI}`,
    );
    expect(text.split(link)).toHaveLength(2);
  });
});

describe('againMessage', () => {
  it('says we go again, without naming the old trip', () => {
    expect(againMessage(trip, link)).toBe(
      `יוצאים שוב! קמפינג בכנרת (${LRI}8–9${PDI} בנובמבר). מצטרפים מהקישור, בלי הורדה, ורואים מי מביא מה: ${LRI}${link}${PDI}`,
    );
  });
});

describe('settleMessage', () => {
  const one = { from: 'רון', to: 'נועה', amountAgorot: 9000 };
  const two = { from: 'Dana', to: 'רון', amountAgorot: 1235 };

  it('titles the message with the trip, then the transfer', () => {
    expect(settleMessage(trip.name, [one])).toBe(
      `ההתחשבנות של קמפינג בכנרת:\n\n${RLM}₪90 מרון לנועה`,
    );
  });

  it('lists several transfers in order, English names bare', () => {
    expect(settleMessage(trip.name, [two, one]).split('\n').slice(2)).toEqual([
      `${RLM}₪12.35 מDana לרון`,
      `${RLM}₪90 מרון לנועה`,
    ]);
  });

  it('passes a former or unknown member through', () => {
    const gone = { ...one, from: he.unknownPerson };
    expect(settleMessage(trip.name, [gone])).toContain(`₪90 מ${he.unknownPerson} לנועה`);
  });

  it('ends with my phone only when given', () => {
    const without = settleMessage(trip.name, [one]);
    expect(settleMessage(trip.name, [one], { name: 'נועה', phone: '0501234567' })).toBe(
      `${without}\n\nהעברה לנועה בביט או בפייבוקס: 0501234567`,
    );
    expect(without).not.toContain('פייבוקס');
  });

  it('marks each transfer line right to left, and nothing else', () => {
    const lines = settleMessage(trip.name, [one, two], {
      name: 'Noa',
      phone: '0501234567',
    }).split('\n');
    expect(lines.slice(2, 4).every((l) => l.startsWith(RLM))).toBe(true);
    const marks = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g;
    expect(lines.join('\n').match(marks)).toEqual([RLM, RLM]);
  });
});

describe('summaryMessage', () => {
  const people = [
    { name: 'נועה', paidAgorot: 120000, shareAgorot: 63050 },
    { name: 'Dana', paidAgorot: 0, shareAgorot: 56950 },
  ];

  it('titles the message with the trip, then the total and a line per person', () => {
    expect(summaryMessage(trip.name, 120000, people)).toBe(
      [
        'סיכום ההוצאות של קמפינג בכנרת:',
        'סה״כ ₪1,200',
        '',
        `${RLM}נועה: הוצאות ₪1,200, חלק ₪630.50`,
        `${RLM}Dana: הוצאות ₪0, חלק ₪569.50`,
      ].join('\n'),
    );
  });

  it('marks each person’s line right to left, and nothing else', () => {
    const marks = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g;
    expect(summaryMessage(trip.name, 120000, people).match(marks)).toEqual([RLM, RLM]);
  });
});

describe('menuMessage', () => {
  const url = `${LRI}${link}${PDI}`;
  const lines = (...text: string[]) => text.map((l) => (l ? `${RLM}${l}` : '')).join('\n');

  it('lists each day, its meals and cooks, and asks for the cooks still missing', () => {
    const menu = [
      {
        day: 'יום ראשון, 8 בנובמבר',
        meals: [
          { slot: 'צהריים', name: '2 פיצות', cooks: ['Maya'] },
          { slot: 'ערב', name: 'BBQ על האש', cooks: [] },
        ],
      },
      {
        day: 'יום שני, 9 בנובמבר',
        meals: [{ slot: 'בוקר', name: 'שקשוקה', cooks: ['נועה', 'דנה'] }],
      },
    ];
    expect(menuMessage(trip.name, menu, link)).toBe(
      lines(
        'התפריט לקמפינג בכנרת:',
        '',
        'יום ראשון, 8 בנובמבר',
        `צהריים: ${rtl('2 פיצות')}, מבשלים: Maya`,
        `ערב: ${rtl('BBQ על האש')}, מי מבשל?`,
        '',
        'יום שני, 9 בנובמבר',
        `בוקר: ${rtl('שקשוקה')}, מבשלים: נועה ודנה`,
        '',
        `ארוחה אחת מחכה למבשלים. נרשמים כאן: ${url}`,
      ),
    );
  });

  it('counts several without a cook, and celebrates when all have one', () => {
    const day = (...cooks: string[][]) => [
      { day: 'יום שני', meals: cooks.map((c) => ({ slot: 'ערב', name: 'פסטה', cooks: c })) },
    ];
    expect(menuMessage(trip.name, day([], [], ['דנה']), link)).toContain('2 ארוחות מחכות למבשלים');
    const covered = menuMessage(trip.name, day(['דנה'], ['רון']), link);
    expect(covered.split('\n').slice(-3)).toEqual([
      `${RLM}לכולן יש מבשלים 🎉`,
      '',
      `${RLM}כל הפרטים כאן: ${url}`,
    ]);
  });
});

describe('recapMessage', () => {
  const site = 'https://yallist.app';
  const lines = (...text: string[]) => text.map((l) => (l ? `${RLM}${l}` : '')).join('\n');
  const title = `קמפינג בכנרת (${LRI}8–9${PDI} בנובמבר): היה טיול!`;
  const end = `גם לכם יש טיול בדרך? מתכננים אותו כאן: ${LRI}${site}${PDI}`;

  it('says who came, who took what, the total and where to plan one', () => {
    const people = { names: ['דנה', 'Maya', 'רון'], total: 3, count: '3 משתתפים' };
    const took = [
      { name: 'דנה', items: ['אוהל'] },
      { name: 'Maya', items: ['BBQ', 'קרח', '2 פנסים', 'גיטרה', 'מפה'] },
    ];
    expect(recapMessage(trip, people, took, 64000, site)).toBe(
      lines(
        title,
        'היינו 3 משתתפים: דנה, Maya ורון',
        '',
        'מי לקח מה:',
        `דנה: ${rtl('אוהל')}`,
        `Maya: ${rtl('BBQ')}, ${rtl('קרח')}, ${rtl('2 פנסים')} ועוד 2`,
        '',
        'הוצאנו ביחד ₪640',
        '',
        end,
      ),
    );
  });

  it('counts whoever it does not name: past five, companions, and past four who took things', () => {
    const names = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];
    const took = names.map((name) => ({ name, items: ['קרח'] }));
    const text = recapMessage(trip, { names, total: 8, count: '8 אנשים' }, took, undefined, site);
    expect(text).toContain('היינו 8 אנשים: א, ב, ג, ד, ה ועוד 3');
    expect(text).toContain('ועוד 2 אנשים');
    expect(text).not.toContain(`ה: ${rtl('קרח')}`);
    expect(text).not.toContain('הוצאנו');
  });

  it('leaves out what is not there', () => {
    const alone = { names: [], total: 4, count: '4 אנשים' };
    expect(recapMessage(trip, alone, [], undefined, site)).toBe(
      lines(title, 'היינו 4 אנשים', '', end),
    );
  });
});

describe('tomorrowMessage', () => {
  const one = (name: string) => ({ name, quantity: 1 });
  const nothing = { people: [], each: [], missing: [], covered: false };
  const eve = { ...trip, startsOn: '2026-12-30', endsOn: '2027-01-01' };
  const plain = (text: string) => text.replace(/[\u2066-\u2069\u200f]/g, '').split('\n');

  it('says when, where, who drives and who brings what, with the trip as the first link', () => {
    const parts = {
      people: [
        { name: 'דנה', bring: [one('אוהל')], buy: [{ ...one('פחמים'), amount: '2 ק״ג' }] },
        { name: 'Alex', bring: ['a', 'b', 'c', 'd', 'e'].map(one), buy: ['f', 'g', 'h'].map(one) },
      ],
      each: ['שק שינה'],
      missing: ['גזייה', 'קפה', 'מלח', 'קרח', 'מים'],
      covered: false,
    };
    const cars = [
      { driver: 'נועה', leavesAt: '07:00', place: 'ראש פינה' },
      { driver: 'Alex', place: 'Tel Aviv' },
      { driver: 'רון', place: 'https://maps.app.goo.gl/abc' },
    ];
    const meetup = { meetupText: 'Dugit Beach', meetupTime: '08:30' };
    const text = tomorrowMessage({ ...eve, ...meetup }, cars, parts, link);
    expect(plain(text)).toEqual([
      'מחר יוצאים (רביעי, 30.12): קמפינג בכנרת',
      'שעת מפגש: 08:30',
      'נקודת מפגש: Dugit Beach',
      '',
      '🚗 הרכב של נועה: 07:00 · ראש פינה',
      '🚗 הרכב של Alex: Tel Aviv',
      '🚗 הרכב של רון',
      '',
      'דנה: אוהל · לקנות: פחמים (2\u00a0ק״ג)',
      'Alex: a, b, c, d, e · לקנות: f ועוד 2',
      '',
      'כל אחד מביא לעצמו: שק שינה',
      'עוד חסר: גזייה, קפה, מלח ועוד 2. מי מביא?',
      '',
      `כל הרשימה כאן: ${link}`,
      '',
      'ניווט לנקודת המפגש:',
      'https://waze.com/ul?q=Dugit%20Beach&navigate=yes',
    ]);
    for (const line of text.split('\n').filter(Boolean)) expect(line.startsWith(RLM)).toBe(true);
    expect(text).toContain(`${LRI}07:00${PDI}`);
  });

  it('leaves out what is not there, and says nothing of a trip that is covered', () => {
    expect(plain(tomorrowMessage(eve, [], { ...nothing, covered: true }, link))).toEqual([
      'מחר יוצאים (רביעי, 30.12): קמפינג בכנרת',
      '',
      `כל הרשימה כאן: ${link}`,
    ]);
  });

  it('never prints a place with a link in it, so the trip is previewed', () => {
    const meetupText = 'חניון https://waze.com/ul/abc';
    const text = tomorrowMessage({ ...eve, meetupText }, [], nothing, link);
    expect(text).not.toContain('נקודת מפגש:');
    expect(/https?:\S+/.exec(text)?.[0]).toContain(link);
  });

  it('prints no address before the trip, in a place or an item', () => {
    const cars = [{ driver: 'רון', place: 'www.hof.co.il' }];
    const parts = {
      people: [{ name: 'דנה', bring: [one('אוהל https://shop.example/tent')], buy: [] }],
      each: ['כובע hats.co.il/x'],
      missing: ['https://shop.example/a'],
      covered: false,
    };
    const meetupText = 'waze.com/ul/h123';
    const lines = plain(tomorrowMessage({ ...eve, meetupText }, cars, parts, link));
    expect(lines.slice(1, -3)).toEqual([
      '',
      '🚗 הרכב של רון',
      '',
      'דנה: אוהל',
      '',
      'כל אחד מביא לעצמו: כובע',
      'עוד חסר: קישור. מי מביא?',
      '',
      `כל הרשימה כאן: ${link}`,
    ]);
    // A full stop is no address.
    const place = { ...eve, meetupText: 'St. George, gate 2.5' };
    expect(plain(tomorrowMessage(place, [], nothing, link))[1]).toBe(
      'נקודת מפגש: St. George, gate 2.5',
    );
  });

  it('counts the cars past the fifth', () => {
    const cars = (n: number) => Array.from({ length: n }, (_, i) => ({ driver: `n${i}` }));
    const block = (n: number) => plain(tomorrowMessage(eve, cars(n), nothing, link)).slice(2, -2);
    expect(block(5)).toHaveLength(5);
    expect(block(6).at(-1)).toBe('ועוד רכב אחד');
    expect(block(8).at(-1)).toBe('ועוד 3 רכבים');
  });
});

describe('partsMessage', () => {
  const rli = (text: string) => `\u2067${text}${PDI}`;
  const fsi = (text: string) => `\u2068${text}${PDI}`;
  const one = (name: string) => ({ name, quantity: 1 });
  const nothing = { people: [], each: [], missing: [], covered: false };

  it('sends where we meet, everyone’s part, what is missing and the list', () => {
    const parts = {
      people: [
        {
          name: 'דנה',
          bring: [one('אוהל'), { name: 'כיסאות', quantity: 4 }],
          buy: [{ ...one('פחמים'), amount: '2 ק״ג' }],
        },
        { name: 'Avi', bring: [one('gas stove')], buy: [] },
        { name: 'Alexandra', bring: [], buy: [{ name: 'Coca Cola', quantity: 2 }] },
      ],
      each: ['שק שינה', 'מגבת', 'פנס', 'כוס', 'כובע', 'סוודר', 'נעליים'],
      missing: ['גזייה', 'קפה'],
      covered: false,
    };
    const waze = `https://waze.com/ul?q=${encodeURIComponent('חניון דוגית')}&navigate=yes`;
    expect(partsMessage({ ...trip, meetupText: 'חניון דוגית' }, parts, link)).toBe(
      [
        `${RLM}מי מביא מה לקמפינג בכנרת (${LRI}8–9${PDI} בנובמבר):`,
        `${RLM}נקודת מפגש: ${fsi('חניון דוגית')}`,
        '',
        `${RLM}דנה: ${rli('אוהל')}, ${rli('כיסאות')} ${LRI}×4${PDI} · לקנות: ${rli('פחמים (2\u00a0ק״ג)')}`,
        `${RLM}Avi: ${rli('gas stove')}`,
        `${RLM}Alexandra, לקנות: ${rli('Coca Cola')} ${LRI}×2${PDI}`,
        '',
        `${RLM}כל אחד מביא לעצמו: ${['שק שינה', 'מגבת', 'פנס', 'כוס', 'כובע'].map(rli).join(', ')} ועוד 2`,
        `${RLM}עוד חסר: ${rli('גזייה')}, ${rli('קפה')}. מי מביא?`,
        '',
        `${RLM}כל הרשימה כאן: ${LRI}${link}${PDI}`,
        '',
        `${RLM}ניווט לנקודת המפגש:`,
        `${RLM}${LRI}${waze}${PDI}`,
      ].join('\n'),
    );
  });

  it('says all is covered only when it is, and leaves out what has nothing to say', () => {
    expect(partsMessage(trip, { ...nothing, covered: true }, link)).toContain('הכול מכוסה! 🎉');
    expect(partsMessage(trip, nothing, link).split('\n')).toEqual([
      expect.stringContaining('מי מביא מה'),
      '',
      expect.stringContaining('כל הרשימה כאן'),
    ]);
  });

  it('says when to meet on a line of its own, with a place or without one', () => {
    const top = (meetup: object) =>
      partsMessage({ ...trip, ...meetup }, nothing, link)
        .split('\n\n')[0]!
        .split('\n')
        .slice(1);
    const hour = `${RLM}שעת מפגש: ${LRI}08:30${PDI}`;
    expect(top({ meetupTime: '08:30' })).toEqual([hour]);
    expect(top({ meetupTime: '08:30', meetupText: 'Ein Gedi' })).toEqual([
      hour,
      `${RLM}נקודת מפגש: ${fsi('Ein Gedi')}`,
    ]);
    expect(top({ meetupTime: null })).toEqual([]);
  });

  it('gives only the link of a pasted link or a point with no name', () => {
    const url = 'https://maps.app.goo.gl/abc';
    const place = (meetup: object) => {
      const text = partsMessage({ ...trip, ...meetup }, nothing, link);
      expect(text).not.toContain('נקודת מפגש:');
      return text.split('\n\n').at(-1);
    };
    const way = (to: string) => `${RLM}ניווט לנקודת המפגש:\n${RLM}${to}`;
    expect(place({ meetupText: url })).toBe(way(`${LRI}${url}${PDI}`));
    const point = { lat: 31.5, lng: 35.25 };
    const waze = `${LRI}https://waze.com/ul?ll=31.5,35.25&navigate=yes${PDI}`;
    expect(place({ meetupPoint: point })).toBe(way(waze));
    expect(place({ meetupText: url, meetupPoint: point })).toBe(way(waze));
  });

  it('sets an English trip name apart', () => {
    expect(partsMessage({ ...trip, name: 'Camping' }, nothing, link)).toContain('מה ל־Camping (');
  });
});
