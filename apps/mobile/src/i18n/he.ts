import { formatShekel } from '@yallist/domain';

import { isolate, ltr, rtl } from '@/lib/bidi';

/** A rule, `אחד לכל 2 אנשים`, and the number it gives (per-person-quantities.md). */
const perPeopleRule = (n: number) => (n === 1 ? 'אחד לכל אדם' : `אחד לכל ${n} אנשים`);
const needText = (need: number) => `צריך ${need === 1 ? 'אחד' : need}`;
const ruleAndPeople = (n: number, people: number) =>
  `${perPeopleRule(n)}, ויש ${people === 1 ? 'אדם אחד' : people} בטיול`;

/** All user-facing strings. Hebrew only for v1; another locale is a sibling file with the same shape. */
export const he = {
  appName: 'Yallist',
  version: (v: string) => `גרסה ${v}`,
  close: 'סגירה',
  unknownPerson: 'לא ידוע',
  invalidAmount: 'סכום לא תקין',
  amountTooBig: (max: string) => `הסכום גבוה מדי: עד ${max}`,
  me: 'אני',
  errors: {
    claimTaken: 'מישהו כבר לקח את זה, הרשימה עודכנה',
    failed: 'השינוי לא נשמר, נסו שוב',
    itemEditRefused: 'אי אפשר לשנות ככה: כבר לקחו או קנו את הפריט',
    runOver: 'הקניות האלה כבר נסגרו, הרשימה עודכנה',
    categoryExists: 'כבר יש קטגוריה בשם הזה',
    retry: 'לנסות שוב',
    signIn: 'הכניסה לא הצליחה, נסו שוב',
    sessionExpired: 'צריך להיכנס שוב',
  },
  /** Loading, empty and error states (EmptyState, Loader, Skeleton). */
  states: {
    loading: 'טוען',
    /** The Loader's one line, after two seconds. */
    boot: 'מעמיסים את הרכב…',
    joinLoading: 'פותחים את ההזמנה…',
    offline: { title: 'אין קליטה, כמו בנחל', text: 'בודקים את החיבור ומנסים שוב.' },
    notFound: { title: 'השביל הזה לא מסומן', text: 'אולי הקישור ישן, אולי טעות הקלדה.' },
    crash: {
      title: 'משהו השתבש',
      text: 'נתקלנו בתקלה אצלנו. אפשר לנסות שוב, או לחזור לטיולים.',
    },
    toTrips: 'לטיולים שלי',
    tip: 'כדאי לדעת',
  },
  login: {
    title: 'מי מביא מה?',
    subtitle: 'רשימה אחת לכל הטיול. פותחים, שולחים בוואטסאפ, וכולם רואים מה עוד חסר.',
    /** The sample list card (login.html). */
    sample: {
      label: 'דוגמה לרשימת ציוד',
      trip: 'קמפינג בכנרת',
      meta: '8 חברים · 14 מתוך 20 מסודרים',
      members: ['א', 'נ', 'מ', 'ש', 'ד', 'י', 'ר', 'ע'],
      done: 'ארוז',
      items: [
        ['אוהל ל־4', 'איתי מביא · ארוז'],
        ['חומוס ×3', 'נועה מביאה · ארוז'],
      ],
      open: ['מצננת', 'עוד אין מי שמביא'],
      claim: 'עליי',
    },
    withName: 'מתחילים עם שם',
    nameLabel: 'איך קוראים לך?',
    namePlaceholder: 'איך קוראים לך?',
    start: 'יאללה',
    starting: 'נכנסים…',
    otherWays: 'דרכים אחרות להיכנס',
    google: 'המשך עם Google',
    privacy: 'מדיניות פרטיות',
  },
  dates: {
    /** Screen-reader hint on a date field. */
    pickHint: 'פותח לוח שנה',
    weekdays: ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'],
    weekdayLetters: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'],
    /** With the ב- prefix, as used after a day number. */
    months: [
      'בינואר',
      'בפברואר',
      'במרץ',
      'באפריל',
      'במאי',
      'ביוני',
      'ביולי',
      'באוגוסט',
      'בספטמבר',
      'באוקטובר',
      'בנובמבר',
      'בדצמבר',
    ],
  },
  countdown: {
    ended: 'הסתיים',
    today: 'היום',
    tomorrow: 'מחר!',
    twoDays: 'עוד יומיים',
    days: (n: number) => `עוד ${n} ימים`,
    day: (n: number, of: number) => `יום ${n} מתוך ${of}`,
    /** On the sun over a trip, in three lines: "עוד / 8 / ימים", "יום / 2 / מתוך 3", or one word. */
    sun: {
      in: 'עוד',
      days: 'ימים',
      tomorrow: 'מחר',
      today: 'היום!',
      day: 'יום',
      outOf: (days: number) => `מתוך ${days}`,
    },
  },
  home: {
    title: 'הטיולים שלי',
    /** On a trip's card: where I stand with money. */
    owedToMe: (amount: string) => `מגיע לך ${amount}`,
    iOwe: (amount: string) => `עליך להעביר ${amount}`,
    newTrip: 'טיול חדש',
    /** Opens the nearest trip, beside its name. */
    toTrip: 'לטיול',
    later: 'אחר כך',
    where: { more: 'לאן עוד יוצאים?', next: 'לאן יוצאים עכשיו?' },
    past: 'טיולים שהיו',
    /** A past trip's check, read out. */
    pastSettled: 'אין העברות פתוחות',
    noItems: 'עוד אין פריטים',
    /** The next trip's card: the one thing I should do (docs/specs/home-next-step.md). */
    step: {
      today: 'היום יוצאים',
      items: 'מוסיפים מה להביא',
      invite: 'מזמינים חברים',
      place: 'קובעים איפה נפגשים',
      hour: 'קובעים באיזו שעה נפגשים',
      choose: 'בוחרים מה להביא',
    },
  },
  firstHome: {
    title: 'לאן יוצאים?',
    text: 'פותחים טיול, שולחים קישור לחברים, ובוחרים ביחד מי מביא מה.',
    or: 'או מתחילים מרשימה מוכנה',
    cta: 'פתיחת טיול ראשון',
  },
  newTrip: {
    title: 'טיול חדש',
    back: 'חזרה לטיולים שלי',
    kind: 'איזה סוג טיול?',
    kindHint: 'מתחילים מרשימה מוכנה ועורכים אחר כך',
    name: 'שם הטיול',
    namePlaceholder: 'למשל: קמפינג בכנרת',
    fallbackName: 'הטיול שלנו',
    when: 'מתי',
    from: 'יוצאים',
    to: 'חוזרים',
    meetup: 'נקודת מפגש (לא חובה)',
    meetupPlaceholder: 'שם מקום או קישור',
    preview: 'מה נכנס לרשימות',
    previewBring: 'ציוד: ',
    previewBuy: 'קניות: ',
    previewBlank: 'מתחילים מאפס ומוסיפים פריטים אחרי היצירה.',
    /** Curated highlights per template (NewTripV2), not the first N items. */
    previews: {
      camp: ['אוהלים, שקי שינה, גזייה, פנסי ראש ועוד', 'בשר, ביצים, מים, קפה ועוד'],
      grill: ['מנגל, פחמים, צידנית, כיסאות מתקפלים ועוד', 'בשר, פיתות, סלטים, שתייה ועוד'],
      zimmer: ['משחקי קופסה, רמקול, מגבות ועוד', 'ארוחת בוקר, יין, נשנושים ועוד'],
      beach: ['צילייה, מחצלות, צידנית, מטקות ועוד', 'אבטיח, קרח, מים, כריכים ועוד'],
      hike: ['תיק יום, בקבוק מים, כובע, נעלי הליכה ועוד', 'כריכים, פירות, חטיפים, מים ועוד'],
      trek: ['תרמיל, שק שינה, אוהלים, גזייה ועוד', 'ארוחות מוכנות, פתיתים, אגוזים, מים ועוד'],
      flight: ['דרכון, ביטוח נסיעות, מזוודה, מתאם חשמל ועוד', 'נשנושים ומים לטיסה'],
      ski: ['מעיל ומכנסי סקי, כפפות, משקפי סקי ועוד', 'ארוחת בוקר, שוקו, יין ועוד'],
    },
    /** In cold months, for the templates that change then (`templateFor`). */
    coldPreviews: {
      camp: ['אוהלים, שקי שינה, גזייה, בגדים חמים ועוד', 'בשר, ביצים, מים, קפה ועוד'],
      grill: ['מנגל, פחמים, כיסאות מתקפלים, בגדים חמים ועוד', 'בשר, פיתות, סלטים, תה ועוד'],
      zimmer: ['משחקי קופסה, רמקול, מגבות ועוד', 'ארוחת בוקר, יין, שוקו ועוד'],
      beach: ['מחצלות, צידנית, מטקות, בגדים חמים ועוד', 'כריכים, פירות, מים, תה ועוד'],
      hike: ['תיק יום, בקבוק מים, נעלי הליכה, מעיל גשם ועוד', 'כריכים, פירות, חטיפים, תה ועוד'],
    },
    create: 'יצירת הטיול',
    creating: 'יוצרים את הטיול…',
    templates: {
      camp: 'קמפינג',
      grill: 'על האש',
      zimmer: 'צימר',
      beach: 'יום בחוף',
      hike: 'טיול',
      trek: 'טרק',
      flight: 'טיסה',
      ski: 'סקי',
      blank: 'רשימה ריקה',
    },
    blankHint: 'מוסיפים לבד',
    tip: 'רשימה מוכנה, לא סגורה: מוסיפים, מוחקים ומשנים פריטים ביחד עם כולם.',
  },
  /** "Go again": a new trip from a finished one (specs/duplicate-trip.md). */
  again: {
    button: 'יוצאים שוב',
    buttonLabel: (trip: string) => `יוצאים שוב: טיול חדש עם הרשימות של ${isolate(trip)}`,
    title: 'יוצאים שוב',
    datesHint: 'אותם ימים בשבוע. יש חג באמצע? כדאי לבדוק',
    lastMeetup: 'כמו בפעם הקודמת:',
    comes: 'מה עובר לטיול החדש',
    gear: (n: number) => (n === 1 ? 'פריט ציוד אחד' : `${n} פריטי ציוד`),
    shopping: (n: number) => (n === 1 ? 'פריט אחד לקניות' : `${n} לקניות`),
    categories: (n: number) => (n === 1 ? 'קטגוריה אחת' : `${n} קטגוריות`),
    stays: 'בלי מי שלקח מה, בלי כסף ובלי הסעות. הכמויות כמו בפעם הקודמת.',
    noLists: 'בטיול ההוא לא היו רשימות, אז עוברים רק השם והכיסוי.',
  },
  /** On a trip started from another: what I brought then. */
  bringAgain: {
    title: 'בפעם הקודמת לקחת',
    others: 'כבר לקחו:',
    take: (n: number) =>
      n === 1 ? 'אני אביא' : n === 2 ? 'אני אביא את שניהם' : `אני אביא את כל ה־${n}`,
    takeLabel: (names: string) => `אני אביא: ${names}`,
    close: 'לא להציג את ההצעה',
    // The mark: a line that starts with an English name would run left to right on web.
    doneOne: (name: string) => `\u200F${isolate(name)} אצלך`,
    done: (n: number) => `${n} פריטים אצלך`,
    undo: 'ביטול',
    pick: 'בחירה',
    sheetTitle: 'מה להביא גם הפעם?',
    times: (n: number) => ltr(`×${n}`),
    left: (n: number) => (n === 1 ? 'נשאר אחד' : `נשארו ${n}`),
    takenTitle: 'כבר לקחו',
    pickSave: (n: number) =>
      n === 0 ? 'אני אביא' : n === 1 ? 'אני אביא: פריט אחד' : `אני אביא: ${n} פריטים`,
  },
  trip: {
    back: 'חזרה לכל הטיולים',
    /** The people count under the name, read out: it opens the ניהול tab. */
    whoComes: (count: string, names: string) => `${count}: ${names}. מי בא, ומי בא איתי`,
    /** The bar at the bottom of a trip. */
    places: { trip: 'הטיול', list: 'הרשימה', money: 'הכסף', people: 'החברים' },
    /** Over the plan, beside the panel of a wide window. */
    beforeLeaving: 'לפני שיוצאים',
    also: 'עוד בטיול',
    /** The list's views: the group's gear, the shopping, then what's mine. */
    segments: { missing: 'חסר', bring: 'להביא', buy: 'לקנות', mine: 'אצלי' },
    /** Looks like the field that opens from it. */
    addField: 'מה עוד צריך?',
    filters: { all: 'הכול', missing: 'חסר', mine: 'אצלי' },
    /** The equipment tab's two views: what the group shares, then my own list. */
    parts: { shared: 'משותף', mine: 'הרשימה שלי' },
    /** My list's progress: `ארזת 3 מתוך 9`. */
    minePacked: (packed: number, total: number) => `ארזת ${packed} מתוך ${total}`,
    allCovered: 'הכול מכוסה',
    /** Nothing in the trip is shared, so there's nothing to cover. */
    onlyPersonal: 'כל אחד מביא לעצמו',
    claimBring: 'אני אביא',
    claimBuy: 'אני אקנה',
    release: 'ביטול',
    releaseLabel: 'שחרור הפריט',
    have: 'יש לי',
    pack: 'סימון כארוז',
    unpack: 'סימון כלא ארוז',
    /** The dashed ring of an unclaimed row: "אני אביא: כיסאות". */
    ringClaim: (action: string, name: string) => `${action}: ${name}`,
    coveredCount: (done: number, total: number) => `${done} מתוך ${total} מסודרים`,
    plusOne: 'אני אביא עוד אחד',
    /** In place of the first button once I have some of it and more is missing. */
    more: { bring: 'אביא עוד', buy: 'אקנה עוד' },
    minusOne: 'אחד פחות',
    /** Taking several of an item at once, and what a claim says when its row goes. */
    take: {
      howMany: { bring: 'כמה להביא?', buy: 'כמה לקנות?' },
      all: (n: number) => `הכול (${n})`,
      one: (action: string, name: string) => `${action}: ${name}`,
      some: (action: string, n: number, name: string) => `${action} ${n}: ${name}`,
      allLabel: (action: string, n: number, name: string) =>
        `${action} את כל מה שחסר, ${n}: ${name}`,
      taken: (item: string) => `אצלך: ${item}`,
      takenUnit: (item: string, n: number, unit: string) => `אצלך: ${item}, ${n} ${unit}`,
      released: (item: string) => `כבר לא אצלך: ${item}`,
      undo: 'ביטול',
      undone: 'בוטל',
    },
    empty: {
      missing: { title: 'אין כאן מה שחסר', text: 'כל הפריטים ברשימה הזו מכוסים.' },
      mine: { title: 'עוד לא לקחת כלום', text: 'בוחרים פריט חסר ולוחצים על ״אני אביא״.' },
      mineBuy: { title: 'עוד לא לקחת כלום', text: 'בוחרים פריט חסר ולוחצים על ״אני אקנה״.' },
      all: { title: 'הרשימה ריקה', text: 'מתחילים מהצעות או מוסיפים לבד.' },
      mineList: {
        title: 'הרשימה שלך ריקה',
        text: 'כאן יופיע מה שכל אחד מביא לעצמו, ומה שלקחת מהציוד המשותף.',
      },
      toMissing: 'מה עוד חסר',
    },
    uncategorized: 'ללא קטגוריה',
    addCategory: 'קטגוריה חדשה',
    addToCategory: 'הוספת פריט',
    addToCategoryLabel: (name: string) => `הוספת פריט לקטגוריה ${name}`,
    editCategory: (name: string) => `עריכת הקטגוריה ${name}`,
    fab: {
      bring: 'הוספת פריט להבאה',
      buy: 'הוספת פריט לקנייה',
      money: 'הוספת הוצאה',
      payment: 'רישום תשלום',
    },
    /** Visible floating-button labels; `fab` stays the accessible name. */
    fabShort: { bring: 'פריט חדש', buy: 'פריט חדש', money: 'הוצאה חדשה', payment: 'רישום תשלום' },
    invite: 'הזמנת חברים',
    tabCount: (label: string, n: number) => `${label} · ${n}`,
  },
  status: {
    missing: 'חסר',
    mine: 'אצלך',
    covered: 'מכוסה',
    inProgress: 'בטיפול',
    bought: 'נקנה',
    at: (names: string) => `אצל ${names}`,
    mineQty: (n: number) => `אצלך ${n}`,
    notYet: (names: string) => `עוד לא: ${names}`,
    of: (have: number, total: number) => `${have} מתוך ${total}`,
    boughtBy: (amount: string, name: string) => `${amount}, ${name}`,
    boughtByMe: (amount: string) => `${amount}, שילמת`,
    /** A shopping run's item: the amount is the whole run's, so it says so. */
    boughtInRun: (name: string, items: number, amount: string) =>
      `בקנייה של ${name}: ${items} פריטים, ${amount}`,
    boughtInMyRun: (items: number, amount: string) => `בקנייה שלך: ${items} פריטים, ${amount}`,
    forEach: 'לכל אחד',
    packed: 'ארוז',
    packedOf: (packed: number, claims: number) => `ארזו ${packed} מתוך ${claims}`,
  },
  hero: {
    /** Before the missing names, when both lists miss something. */
    list: { bring: 'להביא:', buy: 'לקנות:' },
    /** The same rows, read out. */
    missingIn: {
      bring: (names: string) => `חסר להביא: ${names}`,
      buy: (names: string) => `חסר לקנות: ${names}`,
    },
    /** The two counts, read out: `חסרים 21, פתיחת מה שחסר`. */
    openMissing: (count: string) => `${count}, פתיחת מה שחסר`,
    openMine: (count: string) => `${count}, פתיחת מה שאצלך`,
    invite: 'הזמנת חברים',
    share: 'שליחת מה שחסר בוואטסאפ',
  },
  /** Everything the group shares is taken (docs/specs/covered-postcard.md). */
  covered: {
    /** The postcard's heading, and the toast that says it's there. */
    title: 'הכול מכוסה!',
    /** The postcard's name as a group. */
    label: 'הכול מכוסה',
    see: 'לראות',
    toGroup: 'לקבוצה',
    /** The faces in the settled row, read out. */
    said: (names: string) => `הכול מכוסה. ${names}`,
    share: 'שליחה לקבוצה בוואטסאפ',
  },
  share: {
    missing: (trip: string, dates: string, names: string, link: string) =>
      `חסרים ל${trip} (${dates}): ${names}. מי מביא? ${link}`,
    /** Once nothing is missing, a line each. */
    covered: {
      title: (trip: string) => `הכול מכוסה ל${trip}! 🎉`,
      thanks: (names: string) => `תודה: ${names}`,
      link: (link: string) => `מי מביא מה: ${link}`,
    },
    /** Everyone's part, a line per person (docs/specs/send-everyones-part.md). */
    parts: {
      button: 'שליחת ״מי מביא מה״ בוואטסאפ',
      title: (trip: string, dates: string) =>
        `מי מביא מה ל${/^[א-ת]/.test(trip) ? '' : '־'}${trip} (${dates}):`,
      time: (time: string) => `שעת מפגש: ${time}`,
      place: (place: string) => `נקודת מפגש: ${place}`,
      navigate: 'ניווט לנקודת המפגש:',
      person: (name: string, bring: string, buy: string) =>
        !buy
          ? `${name}: ${bring}`
          : bring
            ? `${name}: ${bring} · לקנות: ${buy}`
            : `${name}, לקנות: ${buy}`,
      each: (names: string) => `כל אחד מביא לעצמו: ${names}`,
      missing: (names: string) => `עוד חסר: ${names}. מי מביא?`,
      covered: 'הכול מכוסה! 🎉',
      link: (link: string) => `כל הרשימה כאן: ${link}`,
    },
    /** The evening before (docs/specs/tomorrow-message.md); the rest is as in `parts`. */
    tomorrow: {
      button: 'שליחת התוכנית למחר בוואטסאפ',
      title: (trip: string, date: string) => `מחר יוצאים (${date}): ${trip}`,
      car: (driver: string, details: string) =>
        `🚗 הרכב של ${driver}${details ? `: ${details}` : ''}`,
      /** An item whose whole name is a link: the invite must stay the first one. */
      onlyLink: 'קישור',
      moreCars: (n: number) => (n === 1 ? 'ועוד רכב אחד' : `ועוד ${n} רכבים`),
    },
    /** The settle-up message: its title, a line per open transfer, and where to pay me. */
    settle: (trip: string) => `ההתחשבנות של ${trip}:`,
    /** The amount first: after an English name, one at the end of the line jumps to the middle. */
    transfer: (amount: string, from: string, to: string) => `${amount} מ${from} ל${to}`,
    phone: (me: string, phone: string) => `העברה ל${me} בביט או בפייבוקס: ${phone}`,
    /** What the trip cost: its title, the total, then a line per person. */
    summary: (trip: string) => `סיכום ההוצאות של ${trip}:`,
    summaryTotal: (amount: string) => `סה״כ ${amount}`,
    summaryPerson: (name: string, paid: string, share: string) =>
      `${name}: הוצאות ${paid}, חלק ${share}`,
    /** The rides: a title, each car, then who still has no ride and where to sort it out. */
    rides: (trip: string) => `מי נוסע עם מי ל${trip}:`,
    /** Words before the number: a digit right after an English name and a colon jumps. */
    ridesCar: (driver: string, free: number) =>
      `🚗 הרכב של ${driver}: ${
        free === 0 ? 'מלא' : free === 1 ? 'יש מקום פנוי אחד' : `יש ${free} מקומות פנויים`
      }`,
    ridesFrom: (place: string, time?: string) =>
      time ? `יציאה: ${place}, בשעה ${time}` : `יציאה: ${place}`,
    ridesAt: (time: string) => `יציאה בשעה ${time}`,
    ridesFull: 'כל הרכבים מלאים. יש עוד רכב?',
    ridesNoneFit: 'אין רכב עם מספיק מקומות ביחד. יש עוד רכב?',
    ridesTakeSeat: (link: string) => `בוחרים מקום כאן: ${link}`,
    ridesOfferCar: (link: string) => `מציעים מקומות כאן: ${link}`,
    ridesDetails: (link: string) => `כל הפרטים כאן: ${link}`,
    /** The menu: its title, each day's meals with their cooks, then who's still missing. */
    menu: (trip: string) => `התפריט ל${trip}:`,
    menuMeal: (slot: string, meal: string, cooks: string) => `${slot}: ${meal}, ${cooks}`,
    menuWaiting: (n: number, link: string) =>
      `${n === 1 ? 'ארוחה אחת מחכה' : `${n} ארוחות מחכות`} למבשלים. נרשמים כאן: ${link}`,
    /** A finished trip: who came, who took what and the total, also for friends who weren't there. */
    recap: (trip: string, dates: string) => `${trip} (${dates}): היה טיול!`,
    recapWho: (count: string) => `היינו ${count}`,
    recapTook: (person: string, items: string) => `${person}: ${items}`,
    recapSpent: (amount: string) => `הוצאנו ביחד ${amount}`,
    recapSite: (link: string) => `גם לכם יש טיול בדרך? מתכננים אותו כאן: ${link}`,
  },
  /** The invite sheet: every "invite friends" button opens it. */
  invite: {
    title: 'הזמנת חברים',
    subtitle: 'זו ההודעה שתישלח, עם הקישור לטיול',
    message: (trip: string, dates: string, link: string) =>
      `בואו ל${trip} (${dates})! מצטרפים מהקישור, בלי הורדה, ורואים מי מביא מה: ${link}`,
    send: 'שליחת ההזמנה',
    copyLink: 'העתקת הקישור בלבד',
    messageCopied: 'ההודעה הועתקה, אפשר להדביק בוואטסאפ',
    /** With the group of the trip this one started from still to join. */
    againMessage: (trip: string, dates: string, link: string) =>
      `יוצאים שוב! ${trip} (${dates}). מצטרפים מהקישור, בלי הורדה, ורואים מי מביא מה: ${link}`,
    lastGroup: (trip: string) => `מ״${isolate(trip)}״:`,
    nobodyAdded: 'אף אחד עוד לא נוסף. שולחים לקבוצה בוואטסאפ, וכל אחד מצטרף מהקישור.',
    whatsApp: 'שליחה בוואטסאפ',
    otherShare: 'שיתוף בדרך אחרת',
  },
  deleteTrip: {
    action: 'מחיקת טיול',
    title: 'למחוק את הטיול?',
    warning: 'אי אפשר לבטל את זה. הטיול יימחק לכל המשתתפים, עם הרשימות, ההוצאות והקבלות.',
    nameLabel: 'כדי לאשר, הקלידו את שם הטיול',
    confirm: 'מחיקה לצמיתות',
    deleted: 'הטיול נמחק',
    /** A trip open on screen stopped loading with a 404: deleted, or we were removed from it. */
    gone: 'הטיול נמחק או שכבר אין לך גישה אליו',
  },
  leaveTrip: {
    action: 'יציאה מהטיול',
    confirm: 'כן, לצאת מהטיול',
    warning: 'הפריטים שלקחת יחזרו להיות חסרים. ההוצאות והתשלומים שלך נשארים בטיול.',
    left: 'יצאת מהטיול',
    /** The trip's only organizer: there'd be no one to run it. */
    lastOrganizer: 'את/ה המארגן/ת היחיד/ה של הטיול, אז אי אפשר לצאת ממנו. אפשר למחוק אותו.',
    /** The same, with others on the trip who could take the role. */
    onlyOrganizer:
      'אין לטיול מארגנים נוספים, אז כדי לצאת צריך קודם להוסיף עוד אדם למארגנים. אפשר גם למחוק את הטיול.',
  },
  people: {
    inviteTitle: 'עוד חברים מצטרפים?',
    inviteText: 'שולחים את הקישור בוואטסאפ, וכל אחד מצטרף מהדפדפן.',
    copied: 'הקישור הועתק',
    pending: 'מחכים לאישור',
    splitTitle: 'מתחלקים לפי מספר האנשים',
    splitText: 'בהוצאה חדשה, מי שמגיע עם עוד אנשים משלם גם עליהם. הוצאות שכבר נשמרו לא משתנות.',
    splitOnNote: 'בטיול הזה מתחלקים לפי מספר האנשים',
    organizersOnly: 'רק מארגנים יכולים לשנות את זה',
    approve: 'אישור',
    decline: 'דחייה',
    confirmRemove: 'כן, להסיר',
    confirmDecline: 'לדחות?',
    removed: (name: string) => `${name} כבר לא בטיול`,
    /** A member's "more" menu, for organizers. */
    options: (name: string) => `אפשרויות: ${isolate(name)}`,
    optionLabel: (name: string, option: string) => `${isolate(name)}: ${option}`,
    makeOrganizer: 'הוספה למארגנים',
    makeMember: 'חזרה להשתתפות רגילה',
    removeFromTrip: 'הסרה מהטיול',
    makeOrganizerWarning: (name: string) =>
      `להוסיף את ${isolate(name)} למארגנים? עם התפקיד אפשר לערוך ולמחוק את הטיול, לאשר ולהסיר משתתפים, ולבחור מי המארגנים.`,
    confirmMakeOrganizer: 'כן, להוסיף',
    madeOrganizer: (name: string) => `${isolate(name)} עכשיו בין המארגנים`,
    makeMemberWarning: (name: string) =>
      `להחזיר את ${isolate(name)} להשתתפות רגילה? כבר לא יהיה אפשר לערוך או למחוק את הטיול, לאשר או להסיר משתתפים, ולבחור מי המארגנים.`,
    confirmMakeMember: 'כן, להחזיר',
    madeMember: (name: string) => `${isolate(name)} שוב בהשתתפות רגילה`,
    noItems: 'עוד בלי פריטים',
    organizer: 'מארגן/ת',
    bring: (n: number) => `${n} להבאה`,
    buy: (n: number) => `${n} לקנייה`,
  },
  money: {
    /** The money tab's two views: the expenses, then who pays whom. */
    parts: { expenses: 'הוצאות', settle: 'התחשבנות' },
    payTo: (names: string) => `להעביר ל${names}`,
    share: (mine: string, total: string) => `החלק שלך ${mine} מתוך ${total}`,
    /** The hero's one step when I'm owed: the money arrived, so record it. */
    receivedFrom: (amount: string, name: string) => `קיבלתי ${amount} מ${name}`,
    /** A transfer row's button: anyone records it, for its whole amount. */
    transferPaid: 'שולם',
    /** In the top card, beside each person who owes me. */
    received: 'קיבלתי',
    betweenOthers: 'בין האחרים',
    othersSquare: 'אין העברות פתוחות בין האחרים',
    paymentsCount: (n: number) => `תשלומים שנרשמו · ${n}`,
    transferPaidLabel: (from: string, to: string, amount: string) =>
      `רישום תשלום של ${amount} מ${from} ל${to}`,
    recordedToast: (amount: string) => `נרשם תשלום של ${amount}`,
    /** After recording one: the toast names it, with a way to take it back. */
    recordedPair: (from: string, to: string, amount: string) => `נרשם: ${from} ← ${to} ${amount}`,
    undo: 'ביטול',
    undone: 'התשלום בוטל',
    recordOther: 'רישום תשלום אחר',
    recordHint: 'כל אחד בטיול יכול לרשום תשלום, והוא נכנס מיד.',
    payments: 'תשלומים שנרשמו',
    /** Under a recorded payment: `נרשם ע״י דנה · 14 בנוב׳, 10:20`. */
    recordedBy: (name: string, when: string) => `נרשם ע״י ${name} · ${when}`,
    recordedByMe: (when: string) => `נרשם על ידך · ${when}`,
    openPayment: (from: string, to: string, amount: string) =>
      `פרטי התשלום: ${from} ל${to}, ${amount}`,
    transfers: 'מי מעביר למי',
    /** One section for what's open and what was paid (M8). */
    settling: 'מסדרים חשבון',
    noneOpen: 'אין העברות פתוחות',
    /** Under the top card: every open transfer, to the group. */
    shareSettle: 'שליחת ההתחשבנות בוואטסאפ',
    shareSettleLabel: 'שליחת ההתחשבנות בוואטסאפ: כל ההעברות הפתוחות',
    /** Under the transfers: why someone may pay a person who never paid for them. */
    fewestTransfers: 'חישבנו כמה שפחות העברות, אז אפשר שתעבירו למי שלא שילם עליכם ישירות.',
    /** The hero when I'm square. */
    allSquare: 'החשבון שלך סגור',
    allSquareText: 'אין לך מה להעביר ואין מה שמגיע לך.',
    /** The expense log, by day. */
    today: (date: string) => `היום · ${date}`,
    yesterday: (date: string) => `אתמול · ${date}`,
    wholeTrip: 'כל הטיול',
    myShare: 'החלק שלך',
    /** Under an expense's total. */
    myPart: (amount: string) => `חלקך ${amount}`,
    /** I paid it: what the others owe me for it. */
    lent: (amount: string) => `מגיע לך ${amount}`,
    ownExpense: 'רק שלך',
    notInIt: 'לא בהוצאה הזאת',
    /** A payment in the log: `נועה ← רון`. */
    paidPair: (from: string, to: string) => `${from} ← ${to}`,
    /** The expense log's link to settling up, coloured like the balance. */
    balanceLink: (state: string, amount: string) => `${state} ${amount} · להתחשבנות`,
    settledText: 'כולם מסודרים.',
    expenses: 'הוצאות',
    noExpenses: 'עוד אין הוצאות',
    noExpensesText: 'מוסיפים הוצאה, ויאליסט מחשב מי מעביר למי.',
    addExpense: 'הוספת הוצאה',
    tip: 'מצלמים את הקבלה כשמוסיפים הוצאה, וכולם בטיול יכולים לראות אותה.',
    total: (amount: string) => `סה״כ ${amount}`,
    sharedBy: (n: number) => `${n} מתחלקים`,
    /** An equal split that doesn't divide to the agora: some pay an agora more. */
    oneOf: (smaller: string, larger: string) => `${smaller} או ${larger}`,
    /** Who shares an expense: `בין דנה ורון`, a part as `אלכוהול ₪120: דנה ורון`. */
    between: (names: string) => `בין ${names}`,
    part: (label: string, amount: string, names: string) => `${label} ${amount}: ${names}`,
    rest: (names: string) => `השאר: ${names}`,
    /** Split by each person's amount: `דנה ₪120`. */
    amount: (name: string, amount: string) => `${name} ${amount}`,
    /** Some pay for several people: `לפי מספר האנשים: דנה 2, רון 3`. */
    byWeight: (who: string) => `לפי מספר האנשים: ${who}`,
    // Without `×`, which counts things. The number stays after the name, also an English one.
    weighted: (name: string, weight: number) => `${isolate(name)}\u00a0${ltr(String(weight))}`,
    everyone: 'כולם',
  },
  /** The money history: who added, changed or deleted an expense or payment. */
  history: {
    title: 'היסטוריית כסף',
    /** Under a row, by kind: my own, then someone else's. */
    by: {
      expense_added: { mine: 'הוספתי', other: (name: string) => `נוספה ע״י ${name}` },
      expense_edited: { mine: 'ערכתי', other: (name: string) => `נערכה ע״י ${name}` },
      expense_deleted: { mine: 'מחקתי', other: (name: string) => `נמחקה ע״י ${name}` },
      payment_added: { mine: 'רשמתי', other: (name: string) => `נרשם ע״י ${name}` },
      payment_deleted: { mine: 'מחקתי', other: (name: string) => `נמחק ע״י ${name}` },
      unknown: { mine: 'שינוי שלי', other: (name: string) => `ע״י ${name}` },
    },
    unknownTitle: 'שינוי בכסף',
    unnamed: 'הוצאה',
    previous: (amount: string) => `קודם ${amount}`,
    changes: (list: string) => `שינוי: ${list}`,
    parts: { payer: 'מי ששילם', split: 'החלוקה', details: 'השם או התאריך' },
    sameBalances: 'היתרות לא השתנו',
    empty: { title: 'עוד אין היסטוריה', text: 'כאן יופיעו הוצאות ותשלומים שנוספו, שונו או נמחקו.' },
    failed: { title: 'לא הצלחנו לטעון את ההיסטוריה', text: 'אפשר לנסות שוב.' },
    offline: { title: 'אין קליטה, כמו בנחל', text: 'צריך חיבור לאינטרנט כדי לראות את ההיסטוריה.' },
    more: 'עוד שינויים',
    moreLoading: 'טוען…',
    moreFailed: 'לא הצלחנו לטעון עוד',
  },
  /** Settling one debt (MoneyTab's pay rows): pay it in Bit or PayBox, then mark it. */
  settle: {
    copyAmount: 'העתקת הסכום',
    copyPhone: 'העתקת המספר',
    copied: 'הועתק',
    markPaid: 'סימון כשולם',
    otherAmount: 'שילמתי סכום אחר',
    howMuch: 'כמה שילמת?',
    markPart: (amount: string) => `סימון ${amount} כשולם`,
    overOwed: 'יותר ממה שנשאר להעביר',
    cancel: 'ביטול',
    noPhone: (name: string) => `ל${name} אין עדיין מספר לביט או לפייבוקס`,
    askPhone: 'לבקש מספר',
    askPhoneMessage: (name: string, amount: string, trip: string) =>
      `היי ${name}, רוצה להעביר לך ${amount} על ${trip}. לאיזה מספר לשלוח בביט או בפייבוקס?`,
    payIn: 'מעבירים בביט או בפייבוקס, ואז מסמנים כאן',
    addPhoneTitle: 'לאן להעביר לך?',
    addPhoneText: 'לביט או לפייבוקס. החברים בכל הטיולים שלך יוכלו לראות אותו.',
    savePhone: 'שמירת המספר',
    savingPhone: 'שומרים…',
    phoneLater: 'לא עכשיו',
    phoneSaved: 'המספר נשמר',
  },
  item: {
    inBring: 'ברשימת ההבאה',
    inBuy: 'ברשימת הקניות',
    releaseMine: 'לא אני, לשחרר',
    /** A rule item's quantity: `אחד לכל 2 אנשים · 9 אנשים בטיול, צריך 5`. */
    ruleLine: (n: number, people: number, need: number) =>
      `${perPeopleRule(n)} · ${peopleCount(people)} בטיול, ${needText(need)}`,
    /** More is taken than the rule needs: `יש כבר 6, וצריך 4`. */
    overClaimed: (claimed: number, need: number) => `יש כבר ${claimed}, ו${needText(need)}`,
    whoBrings: 'מי מביא?',
    whoBuys: 'מי קונה?',
    assignHint: 'בוחרים מי לוקח את זה. לחיצה נוספת מבטלת',
    assignFull: 'כל הכמות כבר חולקה. כדי להעביר, מורידים קודם ממישהו',
    assignedBy: (name: string) => `שובץ לך על ידי ${name}`,
    assignInRun: (name: string) => `בקנייה של ${name} עכשיו. אפשר לשנות רק מהקנייה`,
    price: 'כמה זה עלה?',
    splitBetween: 'מתחלק בין',
    perPerson: (amount: string) => `${amount} לכל אחד`,
    /** On a trip split by people, where some who share it bring others. */
    perHead: (amount: string) => `${amount} לאדם`,
    byPeople: 'לפי מספר האנשים',
    splitHint: (n: number, total: number) => `${n} מתוך ${total} משתתפים`,
    enterAmount: 'רושמים סכום ורואים כמה יוצא לכל אחד',
    pickSomeone: 'בוחרים לפחות משתתף אחד',
    note: 'הערה',
    markBought: 'סימון כנקנה',
    unmarkBought: 'ביטול הסימון כנקנה',
    edit: 'עריכת הפריט',
    delete: 'מחיקת הפריט',
    confirmDelete: 'למחוק? לוחצים שוב לאישור',
  },
  category: {
    newTitle: 'קטגוריה חדשה',
    editTitle: 'עריכת קטגוריה',
    name: 'שם הקטגוריה',
    placeholder: 'למשל: ארוחת בוקר',
    add: 'הוספת הקטגוריה',
    save: 'שמירה',
    moveUp: 'הזזה למעלה',
    moveDown: 'הזזה למטה',
    color: 'צבע',
    colorNames: ['סגול', 'טורקיז', 'כתום', 'פטל', 'זהב', 'תכלת'],
    delete: 'מחיקת הקטגוריה',
    confirmDelete: 'למחוק את הקטגוריה?',
    keepsItems: (n: number) => `${itemsCount(n)} יעברו ל״ללא קטגוריה״`,
  },
  editItem: {
    title: 'עריכת פריט',
    save: 'שמירת השינויים',
  },
  catalog: {
    results: 'הצעות מהקטלוג',
    categories: 'קטגוריות בקטלוג',
    more: (left: number) => `עוד ${left} פריטים`,
    moreCategories: (left: number) => `עוד ${left} קטגוריות`,
    fewerCategories: 'פחות קטגוריות',
  },
  addItem: {
    title: 'פריט חדש',
    what: 'מה צריך?',
    placeholder: { bring: 'למשל: מחצלת', buy: 'למשל: אבטיח' },
    howMany: 'כמה צריך?',
    kinds: {
      single: ['אחד', 'פריט אחד לכולם'],
      qty: ['כמות', 'מתחלקים בכמות'],
      each: ['לכל אחד', 'כל אחד מביא משלו'],
    },
    total: 'כמה בסך הכול',
    /** The switch for a quantity that follows who's coming, and how a screen reader names it. */
    byPeople: 'לפי מספר האנשים',
    byPeopleSwitch: 'כמות לפי מספר האנשים',
    perPeople: 'אנשים לכל אחד',
    morePerPeople: 'עוד אדם לכל אחד',
    lessPerPeople: 'אדם פחות לכל אחד',
    need: needText,
    ruleAndPeople,
    /** The answer as one line for a screen reader. */
    answer: (need: number, n: number, people: number) =>
      `${needText(need)}, ${ruleAndPeople(n, people)}`,
    amount: 'כמות',
    amountPlaceholder: 'למשל: 2',
    unit: 'יחידה',
    wholeAmount: 'ביחידה הזאת רק מספר שלם',
    badAmount: 'כמות לא תקינה: רק מספר, למשל 2',
    maxAmount: 'עד 9,999',
    noAmount: 'חסרה כמות ליחידה שנבחרה',
    more: 'עוד אחד',
    less: 'אחד פחות',
    category: 'קטגוריה',
    newCategory: 'קטגוריה חדשה',
    claimBring: 'אני אביא את זה',
    claimBuy: 'אני אקנה את זה',
    claimEach: 'יש לי כבר',
    /** Characters typed out of the most a name takes: `72/80`. */
    count: (n: number, max: number) => `${n}/${max}`,
    /** A typed name the catalog knows: `מהקטלוג: פנס ראש · תאורה וניווט`. */
    fromCatalog: (name: string, category: string) => `מהקטלוג: ${name} · ${category}`,
    /** The list already has it, maybe by another name: `כבר יש ״מנגל״ ברשימת ההבאה`. */
    duplicate: (name: string, list: 'bring' | 'buy') =>
      `כבר יש ״${name}״ ב${list === 'bring' ? 'רשימת ההבאה' : 'רשימת הקניות'}`,
    openExisting: 'לפריט הקיים',
    addAnyway: 'להוסיף בכל זאת',
    failed: 'הפריט לא נשמר. מה שכתבת נשאר כאן, אפשר לנסות שוב.',
    cta: (name: string, list: 'bring' | 'buy') =>
      name
        ? `הוספת ״${name}״ ל${list === 'bring' ? 'רשימת ההבאה' : 'רשימת הקניות'}`
        : 'הוספה לרשימה',
  },
  /** Beside Save: who an equal split leaves out (PeopleLine). */
  peopleOffer: {
    missed: (people: number, shares: number) => `${people} אנשים, מתחלקים ל־${shares}`,
    count: (people: number) => `לחלק ל־${people}`,
    countLabel: (people: number) => `לחלק ל־${people} אנשים, לפי מספר האנשים של כל אחד`,
    byPeople: (people: number) => `מתחלקים ל־${people}, לפי אנשים`,
    wholeTrip: 'לכל הטיול',
    wholeTripLabel: 'להפעיל חלוקה לפי אנשים לכל הטיול',
    forTrip: 'מעכשיו הטיול לפי אנשים',
    undo: 'ביטול',
  },
  addExpense: {
    title: 'הוצאה חדשה',
    amount: 'כמה?',
    what: 'על מה?',
    whatPlaceholder: 'למשל: קרח ופחמים',
    fromList: 'מרשימת הקניות:',
    paidBy: 'מי שילם?',
    save: 'שמירת ההוצאה',
    saved: (amount: string) => `ההוצאה נשמרה: ${amount}`,
    /** After saving one I share: what it costs me. */
    savedMine: (mine: string) => `נשמר · החלק שלך ${mine}`,
    when: 'מתי?',
    date: 'תאריך',
    otherDay: 'תאריך אחר',
    /** The calculator at the till: add another amount to the sum. */
    addToSum: 'עוד סכום',
    /** In parts mode, Splitwise's exact amounts: each person's part, typed. */
    amountsHint: 'רושמים כמה החלק של כל אחד. מי שלא משלם נשאר ריק.',
    amountOf: (name: string) => `החלק של ${name}`,
    amountsLeft: (left: string) => `נשארו ${left} לחלק`,
    amountsOver: (over: string) => `${over} יותר מהסכום`,
    amountsDone: 'מסתדר בדיוק עם הסכום',
    sumTotal: (total: string) => `ביחד ${total}`,
    today: 'היום',
    yesterday: 'אתמול',
    /** The split picker starts from the last expense I added, which left some people out. */
    lastSplit: (leftOut: number) =>
      `כמו בהוצאה הקודמת שלך · ${leftOut === 1 ? 'משתתף אחד' : `${leftOut} משתתפים`} לא\u00a0בחלוקה`,
    /** What an expense opened from a car on the rides card is for. */
    fuel: 'דלק',
    /** The split picker starts from a car's people; no name for my own car. */
    carSplit: (driver?: string) =>
      driver === undefined ? 'מסומנים מי שברכב שלך' : `מסומנים מי שברכב של ${isolate(driver)}`,
    /** Tapping save with a field still empty says which. */
    needAmount: 'רושמים כמה זה עלה',
    needWhat: 'רושמים על מה',
    needShares: 'בוחרים לפחות משתתף אחד',
    /** They left the trip while the form was open. The name isn't first: it may be in English. */
    payerLeft: (name: string) => `כבר לא בטיול: ${isolate(name)}. צריך לבחור מישהו אחר ששילם.`,
    sharesLeft: (names: string[]) =>
      `כבר לא בטיול: ${joinNames(names.map(isolate))}. צריך להוריד מהחלוקה.`,
    /** How it's split: equally, by how many people each one pays for, or each person's part typed. */
    splitHow: 'איך מחלקים?',
    split: { equal: 'שווה', weights: 'לפי אנשים', parts: 'חלקים' },
    weightsHint: 'כמה אנשים כל אחד משלם עליהם. למשל זוג: 2.',
    weightLess: (name: string) => `פחות אנשים ל${name}`,
    weightMore: (name: string) => `יותר אנשים ל${name}`,
    /** On a trip split by people, where the weights start from. */
    byPeople: 'לפי מספר האנשים: מי שמביא אנשים משלם גם עליהם.',
    resetWeights: 'חזרה לפי מספר האנשים',
    savedAsIs: 'כך נשמר. שינוי במספר האנשים לא משנה הוצאה קיימת.',
    /** `8 אנשים · ₪50 לאדם` */
    peopleTotal: (n: number, per: string) => `${peopleCount(n)} · ${per} לאדם`,
    weightOf: (name: string, n: number) => `${isolate(name)}: משלמים על ${peopleCount(n)}`,
  },
  /** An expense's own screen: what it was, what each person's part is. */
  expense: {
    paidBy: 'מי שילם',
    addedBy: 'מי הוסיף',
    addedAt: 'מתי נוסף',
    /** Under the amount: `נוסף ע״י רון · שישי, 20 בנובמבר · 10:06`. */
    addedByAt: (name: string, when: string) => `נוסף ע״י ${name} · ${when}`,
    spentOn: 'מתי',
    owed: 'כמה כל אחד',
    mine: 'החלק שלך',
    parts: 'חלקים',
    rest: 'השאר',
    items: 'מה נקנה',
    deletedItems: (n: number) =>
      n === 1 ? 'ועוד פריט שנמחק מהרשימה' : `ועוד ${n} פריטים שנמחקו מהרשימה`,
    edit: 'עריכת ההוצאה',
    delete: 'מחיקת ההוצאה',
    confirmTitle: 'למחוק את ההוצאה?',
    confirmText: 'היא תיעלם לכולם, והיתרות יחושבו מחדש.',
    confirmDelete: 'כן, למחוק',
    cancel: 'ביטול',
    deleted: 'ההוצאה נמחקה',
    openReceipt: 'פתיחת הקבלה',
    open: (description: string) => `פרטי ההוצאה: ${description}`,
  },
  /** Each person's balance (התחשבנות) and what it's made of. */
  balances: {
    title: 'היתרה של כל אחד',
    shareSummary: 'שליחת הסיכום בוואטסאפ',
    hint: 'כולל התשלומים שנרשמו. לוחצים על מישהו כדי לראות ממה זה מורכב.',
    /** Above the amount, without gendered forms: what's left to do with it. */
    gets: 'לקבל',
    owes: 'להעביר',
    settled: 'סגור',
    /** Under a name: `הוצאות ₪1,200 · חלק ₪630`. */
    // No-break spaces keep each label with its amount when the line wraps.
    paidAndShare: (paid: string, share: string) => `הוצאות\u00a0${paid} · חלק\u00a0${share}`,
    open: (name: string, amount: string, state: string) => `היתרה של ${name}: ${amount}, ${state}`,
    /** The sheet. */
    mine: 'היתרה שלך',
    of: (name: string) => `היתרה של ${name}`,
    getsMine: 'מגיע לך',
    owesMine: 'עליך להעביר',
    paid: 'הוצאות ששילם/ה',
    share: 'פחות החלק בהוצאות',
    sent: 'ועוד תשלומים ששלח/ה',
    received: 'פחות תשלומים שקיבל/ה',
    paidList: 'מה ששילם/ה',
    /** The same lines on my own sheet. */
    paidMine: 'הוצאות ששילמת',
    sentMine: 'ועוד תשלומים ששלחת',
    receivedMine: 'פחות תשלומים שקיבלת',
    paidListMine: 'מה ששילמת',
    shareList: 'החלק בכל הוצאה',
    payments: 'תשלומים',
    /** An expense line: `שישי, 13.11 · 4 מתחלקים` / `דנה שילמה ₪1,200`. */
    paidBy: (name: string, amount: string) => `${name} · ${amount}`,
    paymentTo: (name: string) => `ל${name}`,
    paymentFrom: (name: string) => `מ${name}`,
    nothing: 'עוד אין הוצאות או תשלומים',
  },
  /** Recording a payment (anyone, for any two people) and opening one to delete it. */
  payment: {
    title: 'רישום תשלום',
    /** Above the amount: `תשלום מנועה לרון`, `תשלום ממני לרון`, `תשלום מנועה אליי`. */
    sentence: (from: string, to: string) => `תשלום ${from} ${to}`,
    fromMe: 'ממני',
    fromName: (name: string) => `מ${name}`,
    toMe: 'אליי',
    toName: (name: string) => `ל${name}`,
    from: 'מי שילם',
    to: 'למי',
    amount: 'כמה',
    open: (amount: string) => `נשאר להעביר ${amount}`,
    noneOpen: 'אין ביניהם העברה פתוחה',
    needAmount: 'כמה שולם?',
    save: (amount: string) => `רישום ${amount}`,
    saveEmpty: 'רישום',
    hint: 'נכנס מיד, בלי אישור. כולם רואים מי רשם, ואפשר למחוק תשלום שנרשם בטעות.',
    detail: 'תשלום',
    recordedBy: 'מי רשם',
    recordedAt: 'מתי נרשם',
    delete: 'מחיקת התשלום',
    confirmTitle: 'למחוק את התשלום?',
    confirmText: 'הוא יימחק לכולם, והיתרות יחזרו להיות כמו לפניו.',
    confirmDelete: 'כן, למחוק',
    cancel: 'ביטול',
    deleted: 'התשלום נמחק',
  },
  editExpense: {
    title: 'עריכת הוצאה',
    save: 'שמירת השינויים',
    saved: (amount: string) => `ההוצאה עודכנה: ${amount}`,
  },
  /** A money form the API didn't take, kept to fix and send again. */
  drafts: {
    sending: 'שומרים…',
    waiting: 'אין חיבור. יישלח כשיחזור',
    /** In place of the buttons that change or delete it. */
    onItsWay: 'עוד לא נשלח. אחרי שיישלח אפשר יהיה לשנות או למחוק.',
    refused: {
      expense: 'ההוצאה לא נשמרה',
      payment: 'התשלום לא נרשם',
      run: 'הקנייה לא נשמרה',
    },
    /** The answer got lost, but the trip has it. */
    arrived: {
      expense: 'ההוצאה נשמרה בסוף',
      payment: 'התשלום נרשם בסוף',
      run: 'הקנייה נשמרה בסוף',
    },
    fix: 'לתיקון',
    fixSpoken: {
      expense: 'לתיקון ההוצאה שלא נשמרה',
      payment: 'לתיקון התשלום שלא נרשם',
      run: 'לתיקון הקנייה שלא נשמרה',
    },
    title: (what: string, amount: string) => `לא נשמר: ${isolate(what)} · ${amount}`,
    kept: 'מה שהקלדת נשמר כאן עד שסוגרים את האפליקציה.',
    keptPhoto: 'מה שהקלדת נשמר כאן עד שסוגרים את האפליקציה, כולל תמונת הקבלה.',
    drop: 'מחיקה',
    dropAsk: 'למחוק את מה שהקלדת?',
    dropYes: 'כן, למחוק',
    dropNo: 'ביטול',
    reason: 'זה לא נשמר. בודקים ושומרים שוב.',
    runOver: 'הקנייה כבר נסגרה. בודקים כמה כל אחד משלם ושומרים שוב.',
  },
  /** Shopping runs (PACKING_SHOPPING_SPEC §6.5–6.8). */
  /** The trip's white card: what is open, and who could settle it. */
  next: {
    nobodyBrings: 'עוד אף אחד לא מביא',
    nobodyBuys: 'עוד אף אחד לא קונה',
    seats: (n: number) => (n === 1 ? 'מקום פנוי אחד' : `${n} מקומות פנויים`),
    howMany: 'כמה?',
    all: (n: number) => (n === 1 ? 'לרשימת החסרים' : `כל ${n} החסרים`),
    /** "שישי בערב: על האש" */
    meal: (day: string, slot: 'breakfast' | 'lunch' | 'dinner' | 'snack', name: string) =>
      `${day} ${{ breakfast: 'בבוקר', lunch: 'בצהריים', dinner: 'בערב', snack: 'לנשנוש' }[slot]}: ${isolate(name)}`,
    cooks: (names: string) => `על הבישול: ${names}`,
    youCook: 'הבישול עליך',
    nobodyCooks: 'עוד אין מי שמבשל',
    money: {
      owed: (amount: string) => `מגיע לך ${amount}`,
      owe: (amount: string) => `עליך להעביר ${amount}`,
      even: 'אצלך הכול סגור',
      none: 'עוד אין הוצאות',
      total: (amount: string) => `כל הטיול ${amount}`,
      add: 'הוצאה',
    },
  },
  /** A trip's list: its headline says the one number, and the words under it switch the view. */
  list: {
    headline: {
      missing: (n: number) =>
        n === 0 ? 'הכול מכוסה' : n === 1 ? 'חסר דבר אחד' : `חסרים ${n} דברים`,
      bring: (n: number) =>
        n === 0 ? 'אין מה להביא' : n === 1 ? 'חסר אחד להביא' : `חסרים ${n} להביא`,
      buy: (n: number) =>
        n === 0 ? 'אין מה לקנות' : n === 1 ? 'חסר אחד לקנות' : `חסרים ${n} לקנות`,
      mine: (n: number) => (n === 0 ? 'עוד אין כלום אצלך' : n === 1 ? 'דבר אחד אצלך' : `${n} אצלך`),
      empty: 'מה צריך?',
      ended: 'מה היה איתנו',
    },
    mineCount: (n: number) => `אצלי ${n}`,
    menu: 'מה עושים עם הרשימה',
    split: 'חלוקה בין כולם',
    share: 'שליחה לקבוצה',
    settled: (n: number) => (n === 1 ? 'אחד כבר מסודר' : `${n} כבר מסודרים`),
    /** After the category's name: "כללי הכול מסודר". */
    allSettled: 'הכול מסודר',
    covered: 'לכל דבר יש מי שמביא או קונה אותו.',
  },
  shop: {
    start: 'יוצאים לקנות',
    startCaption: 'מסמנים מה לוקחים, וכולם רואים שזה עליך.',
    picked: (k: number, n: number) => `פנויים · ${k} מתוך ${n} נבחרו`,
    selectAll: 'בחירת הכול',
    clear: 'ניקוי',
    taken: 'כבר של מישהו',
    /** Beside an item I said I'd buy before going. */
    alreadyMine: 'כבר עליך',
    claim: (k: number) => `עליי · ${itemsCount(k)}`,
    pickOne: 'בוחרים לפחות פריט אחד',
    skipped: (item: string, name: string) => `${item} כבר אצל ${name}`,
    mine: (n: number) => `הקניות שלך פתוחות · ${itemsCount(n)}`,
    waiting: 'ממתין לחיבור',
    others: (name: string, n: number) => `${name} בסופר עכשיו · ${itemsCount(n)}`,
    buying: (name: string) => `${name} קונה עכשיו`,
    /** A run's items on the buy list, under one row. `who` is `mine` or `by(name)`. */
    receipt: {
      row: (n: number) => itemsCount(n),
      mine: 'בקנייה שלך',
      by: (name: string) => `בקנייה של ${isolate(name)}`,
      open: (n: number, amount: string, who: string, description?: string) =>
        [`פרטי הקנייה: ${itemsCount(n)}`, amount, who, description && isolate(description)]
          .filter(Boolean)
          .join(', '),
      show: (n: number, who: string, amount: string) => `להציג את ${n} הפריטים ${who}, ${amount}`,
      hide: (n: number, who: string, amount: string) => `להסתיר את ${n} הפריטים ${who}, ${amount}`,
    },
    title: 'בסופר',
    subtitle: (trip: string) => `קניות ל${trip}`,
    back: 'חזרה לטיול',
    everyoneSees: 'כולם רואים שהקניות האלה עליך',
    inCart: (c: number, n: number) => `${c} מתוך ${n} בעגלה`,
    toCart: (name: string) => `סימון ${name} בעגלה`,
    fromCart: (name: string) => `הוצאת ${name} מהעגלה`,
    addedBy: (name: string) => `נוסף עכשיו ע״י ${name}`,
    alsoMine: 'גם עליי',
    cartSection: 'בעגלה',
    forgot: 'שכחנו משהו?',
    forgotPlaceholder: 'עוד פריט לקנייה',
    forgotAdd: 'הוספה',
    forgotInRun: (name: string) => `${name} כבר ברשימה שלך`,
    dismiss: 'הסתרה',
    checkout: 'סיימתי, לקופה',
    menu: 'עוד אפשרויות',
    cancel: 'ביטול הקניות',
    cancelConfirm: 'כל הפריטים יחזרו לרשימה',
    /** Some or all of them were mine before the run. */
    cancelKeeps: 'מה שהיה עליך לפני הקניות יישאר עליך, וכל השאר יחזור לרשימה',
    cancelYes: 'כן, לבטל',
    keep: 'השארת הקניות',
    finish: {
      title: 'כמה יצא בקופה?',
      /** The run's expense, when it's saved by hand. */
      expense: 'קניות',
      amount: 'סכום אחד לכל הקנייה',
      receipt: 'צילום קבלה · לא חובה',
      bought: (c: number) => (c === 1 ? 'פריט אחד יסומן כנקנה' : `${c} פריטים יסומנו כנקנו`),
      returns: (names: string[]) =>
        `${joinNames(names)} ${names.length === 1 ? 'חוזר' : 'חוזרים'} לרשימה`,
      returnsHint: 'מישהו אחר יכול לקחת',
      stays: (names: string[]) =>
        `${joinNames(names)} ${names.length === 1 ? 'נשאר' : 'נשארים'} עליך`,
      staysHint: 'כמו לפני הקניות',
      perPerson: (amount: string) => `${amount} לכל אחד`,
      enterAmount: 'מזינים סכום',
      split: (k: number, n: number) =>
        k === n ? `מתחלק שווה בין ${n} בטיול` : `מתחלק שווה בין ${k} מתוך ${n} בטיול`,
      /** `לפי מספר האנשים · 8 אנשים` */
      byPeople: (n: number) => `לפי מספר האנשים · ${peopleCount(n)}`,
      partsEqual: 'חלק נפרד מתחלק שווה, בלי מלווים.',
      savedEqual: 'הקנייה נשמרה בחלוקה שווה. אפשר לשנות בעריכת ההוצאה.',
      change: 'שינוי',
      save: 'שמירה',
      empty: 'אין פריטים בעגלה',
      /** Splitting part of the total between other people (alcohol for the drinkers only). */
      byParts: 'מתחלק לפי חלקים',
      addPart: 'חלק שמתחלק אחרת',
      addPartHint: 'למשל אלכוהול או בשר, רק למי שבעניין',
      partName: 'על מה?',
      partPlaceholder: 'למשל: אלכוהול',
      partDefault: (n: number) => `חלק ${n}`,
      partAmount: 'כמה מתוך הסכום?',
      removePart: 'הסרת החלק',
      rest: (amount: string) => `השאר (${amount}) מתחלק בין`,
      partsOver: 'החלקים צריכים להשאיר משהו מהסכום',
      whoPays: 'כמה יוצא לכל אחד',
      whoPaysOf: (total: string) => `כמה יוצא לכל אחד מתוך ${total}`,
    },
  },
  receipt: {
    title: 'קבלה',
    label: 'קבלה (לא חובה)',
    camera: 'צילום',
    gallery: 'מהגלריה',
    choose: 'בחירת תמונה',
    preparing: 'מכינים את התמונה…',
    remove: 'הסרת הקבלה',
    open: 'הקבלה',
    add: 'הוספת קבלה',
    none: 'אין קבלה להוצאה הזאת',
    noneText: 'מצלמים את הקבלה או בוחרים תמונה, וכולם בטיול יוכלו לראות אותה.',
    uploading: (percent: number) => `מעלים את הקבלה… ${percent}%`,
    failed: 'העלאת הקבלה נכשלה',
    retry: 'ניסיון חוזר',
    failedToast: 'ההוצאה נשמרה, אבל הקבלה לא עלתה. אפשר לנסות שוב מההוצאה.',
    delete: 'מחיקת הקבלה',
    confirmDelete: 'למחוק את הקבלה?',
    close: 'סגירה',
    loadFailed: 'לא הצלחנו לטעון את הקבלה',
    noCamera: 'צריך הרשאה למצלמה כדי לצלם קבלה',
  },
  /** Where the group sleeps: a section of the ניהול tab, its sheet, and a row on the trip's cards. */
  stay: {
    title: 'איפה ישנים',
    empty: 'כתובת, שעות כניסה ויציאה והערה',
    addLabel: 'הוספת מקום לינה',
    editLabel: 'עריכת מקום הלינה',
    checkIn: (time: string, date: string) => `כניסה ${ltr(time)} · ${date}`,
    checkOut: (time: string, date: string) => `יציאה ${ltr(time)} · ${date}`,
    row: 'לינה',
    rowHour: { in: 'כניסה', out: 'יציאה' },
    rowLabel: (place: string, hour: { kind: 'in' | 'out'; time: string } | undefined) =>
      `לינה: ${place}${
        hour ? `, ${hour.kind === 'in' ? 'כניסה' : 'יציאה'} בשעה ${ltr(hour.time)}` : ''
      }. פתיחה בלשונית ניהול`,
    navigateWaze: 'ניווט ב־Waze למקום הלינה',
    openOnMap: 'פתיחת מקום הלינה במפה',
    subtitle: 'כל המשתתפים יראו את זה בלשונית ״ניהול״',
    name: 'כתובת או שם המקום',
    nameHint: 'או קישור מ־Google Maps או Waze',
    namePlaceholder: 'צימר הגפן, ראש פינה',
    checkInField: (date: string) => `כניסה · ${date}`,
    checkOutField: (date: string) => `יציאה · ${date}`,
    checkInValue: (time: string | null) => `שעת כניסה: ${time ? ltr(time) : 'לא נבחרה'}`,
    checkOutValue: (time: string | null) => `שעת יציאה: ${time ? ltr(time) : 'לא נבחרה'}`,
    clear: 'בלי שעה',
    clearIn: 'בלי שעת כניסה',
    clearOut: 'בלי שעת יציאה',
    note: 'הערה',
    noteHint: 'קוד לדלת, מספר הזמנה, איך מוצאים. רק מי שבטיול רואה',
  },
  /** An event in Google Calendar, filled in from the trip. */
  calendar: {
    add: 'הוספה ליומן Google',
    addLabel: 'הוספת הטיול ליומן Google',
    time: (time: string) => `שעת מפגש: ${time}`,
    place: (place: string) => `נקודת מפגש: ${place}`,
    navigate: (url: string) => `ניווט לנקודת המפגש: ${url}`,
    checkIn: (time: string) => `כניסה ללינה: ${time}`,
    navigateStay: (url: string) => `ניווט ללינה: ${url}`,
    trip: (url: string) => `לטיול ב־Yallist: ${url}`,
  },
  /** The meetup place and the photo album: sections of the ניהול tab and their sheets. */
  links: {
    meetup: 'נקודת מפגש',
    /** A pasted map link or a point on the map stands in for the place's name. */
    mapLink: 'מיקום במפה',
    /** Joins a day and an hour: "שישי, 8.1 ב־09:30". */
    at: 'ב־',
    waze: 'פתיחה ב־Waze',
    maps: 'פתיחה במפות',
    openLink: 'פתיחת המיקום',
    album: 'פתיחת האלבום',
    /** The short labels at the top of the trip, and what they're read as. */
    wazeShort: 'Waze',
    mapShort: 'מפה',
    albumShort: 'אלבום',
    navigateWaze: 'ניווט ב־Waze',
    openOnMap: 'פתיחת המיקום במפה',
    meetupRowLabel: (place: string | undefined, time: string | undefined) =>
      `${
        place
          ? `נקודת מפגש: ${place}${time ? `, בשעה ${ltr(time)}` : ''}`
          : `שעת מפגש: ${time ? ltr(time) : ''}`
      }. פתיחה בלשונית ניהול`,
    /** The hour to meet, on the trip's first day. */
    meetupTime: 'שעת מפגש',
    meetupTimeField: (date: string) => `שעת מפגש · ${date}`,
    meetupTimeValue: (time: string | undefined) => `שעת מפגש: ${time ? ltr(time) : 'לא נבחרה'}`,
    meetupAt: (time: string) => `בשעה ${ltr(time)}`,
    clearMeetupTime: 'בלי שעה',
    addPlace: 'הוספת מקום',
    edit: 'עריכה',
    add: 'הוספה',
    meetupEmpty: 'איפה ומתי כולם נפגשים, עם ניווט ב־Waze או במפות',
    addMeetup: 'הוספת נקודת מפגש',
    editMeetup: 'עריכת נקודת המפגש',
    meetupSubtitle: 'כל המשתתפים יראו את המקום והשעה בראש הטיול ובלשונית ״ניהול״',
    meetupName: 'שם המקום',
    meetupHint: 'או כתובת, או קישור מ־Google Maps או Waze',
    meetupPlaceholder: 'חניון עין גדי',
    badMeetup: 'אפשר להדביק קישור רק מ־Google Maps או מ־Waze',
    albumLabel: 'אלבום תמונות',
    albumEmpty: 'אלבום משותף לתמונות מהטיול ב־Google\u00a0Photos',
    addAlbum: 'הוספת אלבום',
    editAlbum: 'עריכת האלבום',
    albumSubtitle: 'כל המשתתפים יוכלו לפתוח אותו מראש הטיול ומלשונית ״ניהול״',
    albumLink: 'קישור לאלבום',
    albumHint: 'מ־Google Photos',
    badAlbum: 'צריך קישור לאלבום ב־Google\u00a0Photos',
    save: 'שמירה',
    /** The map in the links sheet (MeetupMap). */
    pickOnMap: 'בחירה במפה',
    mapLabel: 'מפה לבחירת נקודת המפגש',
    mapHint: 'הקישו על המפה כדי לסמן את נקודת המפגש',
    pointPicked: 'הנקודה מסומנת. אפשר לגרור את הסיכה כדי לדייק',
    removePoint: 'הסרת הסימון',
    myLocation: 'המיקום שלי',
    locating: 'מאתרים…',
    locationDenied: 'צריך לאשר גישה למיקום כדי לסמן את המיקום הנוכחי',
    locationFailed: 'לא הצלחנו למצוא את המיקום. בדקו ששירותי המיקום פועלים',
    mapFailed: 'המפה לא נטענה. אפשר עדיין לכתוב כתובת או להדביק קישור',
    searchLabel: 'חיפוש במפה',
    searchPlaceholder: 'עין גדי',
    search: 'חיפוש',
    noResults: 'לא מצאנו מקום בשם הזה',
    searchFailed: 'החיפוש לא הצליח, נסו שוב',
  },
  cover: {
    title: 'תמונת כיסוי',
    hint: 'מה שכולם יראו בכרטיס הטיול',
    change: 'החלפת תמונת הכיסוי',
    changeShort: 'כיסוי',
    /** Each cover's accessible name (a short description of its scene). */
    names: {
      camp: 'קמפינג ליד המים',
      beach: 'חוף הים',
      desert: 'מדבר ונגב',
      forest: 'צפון, גליל וגולן',
      zimmer: 'צימר',
      trail: 'מסלול הליכה',
      city: 'ירושלים והעיר',
      picnic: 'פיקניק ופסטיבל',
      winter: 'חורף וגשם',
      flight: 'טיסה לחו״ל',
      ski: 'סקי ושלג',
      dunes: 'הליכה במדבר',
      woods: 'הליכה ביער',
      bonfire: 'מדורה עם חברים',
      kayak: 'קיאקים בירדן',
      waterfall: 'מפל ומעיין',
      bike: 'רכיבה על אופניים',
      spring: 'פריחה וכלניות',
      roadtrip: 'טיול בדרכים',
      sail: 'שייט בים',
    },
  },
  renameTrip: {
    title: 'פרטי הטיול',
    hint: 'מה שכולם יראו בכרטיס הטיול',
    edit: 'עריכת פרטי הטיול',
    label: 'שם הטיול',
    placeholder: 'למשל: קמפינג בכנרת',
    save: 'שמירה',
  },
  join: {
    invited: 'הוזמנת לטיול',
    /** Who's already in, under the trip on the join page. */
    whoIsIn: (names: string) => `${names} כבר בטיול`,
    missing: 'מה עוד חסר',
    nameLabel: 'איך קוראים לך?',
    join: 'הצטרפות לטיול',
    joining: 'מצטרפים…',
    /** The button once things are ticked: how many things, not units. */
    joinWith: (n: number) => (n === 1 ? 'הצטרפות, ופריט אחד עליי' : `הצטרפות, ו־${n} פריטים עליי`),
    /** Over what can be ticked before joining. */
    pickHint: 'מסמנים מה לקחת, או פשוט מצטרפים',
    pickGroup: { bring: 'מה להביא', buy: 'מה לקנות' },
    pickLabel: (name: string, left: number) => `${name}, חסרים ${left}`,
    pickedLabel: (name: string, n: number, left: number) => `${name}, ${n} מתוך ${left}`,
    /** The mark first: an English name would turn the line, and its question mark, around. */
    pickAmount: (name: string, question: string) => `\u200F${isolate(name)}: ${question}`,
    noAccount: 'בלי הורדה ובלי סיסמה. אפשר להתקין את האפליקציה אחר כך.',
    /** Joining as a guest under a member's name: it may be them, signed out. */
    sameNameTitle: (name: string) => `כבר יש בטיול ${isolate(name)}`,
    sameNameText:
      'הצטרפת כבר? פותחים את הקישור בדפדפן או במכשיר שבו הצטרפת, או נכנסים עם Google אם חיברת חשבון. הצטרפות מכאן תוסיף לטיול עוד אדם.',
    notMe: 'זה לא אני, להצטרף',
    invalid: 'הקישור לא תקף',
    invalidText: 'אולי הוחלף בקישור חדש. מבקשים מהמארגנים את הקישור העדכני.',
    pendingTitle: 'דפקת בדלת',
    pendingText: (trip: string) =>
      `הבקשה להצטרף ל${trip} נשלחה. המארגנים יאשרו בקרוב, והדף מתעדכן לבד.`,
    pendingTip: 'אפשר להוסיף את הקישור למסך הבית, וחוזרים לטיול בלחיצה.',
    checkNow: 'בדיקה עכשיו',
    checking: 'בודקים…',
    removed: 'אין אפשרות להצטרף לטיול הזה',
    removedText: 'אם זו טעות, כדאי לדבר עם המארגנים.',
    toTrips: 'לטיולים שלי',
    toStart: 'למסך הפתיחה',
    /** Opening the invite link to a trip you're already in, on the way to it. */
    alreadyIn: 'כבר יש לך מקום בטיול הזה',
  },
  /** Who goes with whom: cars, seats in them, and who has no ride. */
  rides: {
    title: 'מי נוסע עם מי?',
    titleAfter: 'מי נסע עם מי',
    empty: 'באים עם רכב? מציעים מקומות',
    offer: 'יש לי רכב',
    choose: 'בחירה',
    join: 'אני בפנים',
    move: 'מעבר לכאן',
    cancelSeat: 'ביטול המקום',
    cancelSeats: 'ביטול המקומות',
    /** In place of the button, where there are seats but too few. */
    noRoom: (need: number) => `אין כאן מקום ל־${need}`,
    full: 'מלא',
    edit: 'עריכה',
    fuel: 'חלוקת דלק',
    /** No name for my own car. */
    fuelLabel: (driver?: string) =>
      driver === undefined ? 'חלוקת דלק ברכב שלך' : `חלוקת דלק ברכב של ${isolate(driver)}`,
    onOwn: 'אגיע לבד',
    wantRide: 'בעצם רוצה טרמפ',
    allSorted: 'כולם מסודרים',
    share: 'שליחת ההסעות בוואטסאפ',
    shareLabel: 'שליחת ההסעות בוואטסאפ: הרכבים, המקומות הפנויים ומי בלי הסעה',
    missing: (n: number) => (n === 1 ? 'חסר טרמפ אחד' : `חסרים ${n} טרמפים`),
    free: (n: number) => (n === 0 ? 'אין מקום פנוי' : n === 1 ? 'מקום פנוי אחד' : `${n} פנויים`),
    myCar: 'הרכב שלך',
    taken: (k: number, n: number) => (k >= n ? 'מלא' : `${k} מתוך ${n} תפוסים`),
    inCarOf: (name: string) => `ברכב של ${isolate(name)}`,
    // The count first: a cut line loses the name's end, not the number.
    inCarSeats: (need: number, name: string) => `${need} מקומות ברכב של ${isolate(name)}`,
    riders: (names: string) => `ברכב: ${names}`,
    cars: (n: number) => (n === 1 ? 'רכב אחד' : `${n} רכבים`),
    noRide: (names: string) => `בלי הסעה: ${names}`,
    ownWay: (names: string) => `מגיעים לבד: ${names}`,
    deleteFirst: 'כדי לנסוע עם מישהו אחר, מוחקים קודם את הרכב שלך.',
    /** Who comes with a member without the app. */
    companions: {
      add: 'יש איתי עוד מישהו',
      addLabel: 'יש איתי עוד מישהו בלי האפליקציה',
      title: 'באים איתי',
      hint: 'בלי האפליקציה',
      more: 'להוסיף אדם שבא איתי',
      fewer: 'להוריד אדם שבא איתי',
      count: (n: number) => `באים איתי: ${n}`,
      carFull: (driver: string) => `ברכב של ${isolate(driver)} אין עוד מקום`,
      notOnSeats: 'לא על חשבון המקומות שהצעת ברכב',
    },
    /** A car, said aloud. `driver` left out: it's mine. `more`: who comes with the driver. */
    carLabel: (
      driver: string | undefined,
      more: number,
      place: string | undefined,
      time: string | undefined,
      taken: number,
      seats: number,
    ) =>
      [
        driver === undefined
          ? `הרכב שלך${more ? `, איתך עוד ${more}` : ''}`
          : `הרכב של ${isolate(driver)}${more ? ` ${andMore(more)}` : ''}`,
        place && `יציאה מ${isolate(place)}`,
        time && `בשעה ${ltr(time)}`,
        `${taken} מתוך ${seats} מקומות תפוסים`,
      ]
        .filter(Boolean)
        .join(', '),
    joinLabel: (driver: string, need: number) =>
      `הצטרפות לרכב של ${isolate(driver)}${need > 1 ? `, ${need} מקומות` : ''}`,
    moveLabel: (driver: string, need: number) =>
      `מעבר לרכב של ${isolate(driver)}${need > 1 ? `, ${need} מקומות` : ''}`,
    cancelSeatLabel: (driver: string) => `ביטול המקום ברכב של ${isolate(driver)}`,
    fullLabel: (driver: string) => `הרכב של ${isolate(driver)} מלא`,
    editLabel: 'עריכת הרכב שלך',
    /** The sheet where a driver offers a car, edits it or deletes it. */
    sheet: {
      newTitle: 'יש לי רכב',
      editTitle: 'הרכב שלי',
      seats: 'כמה מקומות פנויים?',
      seatsHint: 'בלי המקום שלך',
      seatsHintWith: 'בלי המקום שלך ושל מי שאיתך',
      moreSeats: 'מקום אחד יותר',
      fewerSeats: 'מקום אחד פחות',
      seatsCount: (n: number) => (n === 1 ? 'מקום פנוי אחד' : `${n} מקומות פנויים`),
      atMin: (k: number) =>
        k === 1 ? 'מקום אחד כבר תפוס, אז אי אפשר פחות' : `${k} מקומות כבר תפוסים, אז אי אפשר פחות`,
      place: 'מאיפה יוצאים?',
      optional: 'לא חובה',
      placePlaceholder: 'למשל: תל אביב',
      time: (date: string) => `שעת יציאה · ${date}`,
      /** The time field, said aloud. */
      timeValue: (time: string | undefined) => `שעת יציאה: ${time ? ltr(time) : 'לא נבחרה'}`,
      clearTime: 'בלי שעה',
      leavesSeat: (name: string) => `המקום שלך ברכב של ${isolate(name)} יתפנה.`,
      leavesSeats: (name: string) => `המקומות שלכם ברכב של ${isolate(name)} יתפנו.`,
      add: 'הוספת הרכב',
      save: 'שמירת השינויים',
      delete: 'מחיקת הרכב',
      confirmTitle: 'למחוק את הרכב?',
      confirmText: (n: number) =>
        n === 0
          ? 'אפשר להציע רכב שוב בכל רגע.'
          : n === 1
            ? 'אדם אחד יחזור להיות בלי הסעה.'
            : `${n} אנשים יחזרו להיות בלי הסעה.`,
      confirmDelete: 'כן, למחוק',
      cancel: 'ביטול',
    },
    toasts: {
      joined: (name: string) => `יש לך מקום ברכב של ${isolate(name)}`,
      left: 'המקום התפנה',
      joinedMany: (name: string) => `יש לכם מקום ברכב של ${isolate(name)}`,
      leftMany: 'המקומות התפנו',
      added: 'הרכב שלך ברשימה',
      saved: 'הרכב עודכן',
      deleted: 'הרכב נמחק',
    },
    errors: {
      full: 'הרכב התמלא',
      noRoom: 'אין מספיק מקום ברכב',
      gone: 'הרכב כבר לא ברשימה',
      seatsTaken: 'בינתיים נתפסו עוד מקומות, בדקו שוב',
    },
  },
  /** What we eat and who cooks: the trip's card, the meals page and a meal's sheet. */
  meals: {
    title: 'מה אוכלים?',
    start: 'מתכננים יחד מי מבשל מה',
    startAlone: 'מתכננים את התפריט',
    plan: 'תכנון',
    open: 'לתפריט',
    count: (n: number) => (n === 1 ? 'ארוחה אחת' : `${n} ארוחות`),
    waiting: (n: number, total: number) =>
      n === 1 ? (total === 1 ? 'מחכה למבשלים' : 'אחת מחכה למבשלים') : `${n} מחכות למבשלים`,
    covered: (total: number) => (total === 1 ? 'יש מי שמבשל' : 'לכולן יש מבשלים'),
    todayPill: 'היום',
    first: 'מתחילים מארוחה אחת, והשאר מצטרפים',
    outside: 'מחוץ לתאריכים',
    none: 'לא נרשמו ארוחות',
    ended: 'הטיול הסתיים',
    day: (date: string) => `יום ${date}`,
    slots: { breakfast: 'בוקר', lunch: 'צהריים', dinner: 'ערב', snack: 'נשנוש' },
    slotNames: {
      breakfast: 'ארוחת בוקר',
      lunch: 'ארוחת צהריים',
      dinner: 'ארוחת ערב',
      snack: 'נשנוש',
    },
    addTo: (slot: string, day: string) => `הוספת ${slot}, ${day}`,
    add: 'ארוחה חדשה',
    addLabel: 'הוספת ארוחה',
    share: 'שליחת התפריט בוואטסאפ',
    edit: (slot: string, name: string) => `עריכת ${slot}, ${rtl(name)}`,
    whoCooks: 'מי מבשל?',
    cooks: (names: string) => `מבשלים: ${names}`,
    cook: 'אני אבשל',
    cookLabel: (name: string) => `אני אבשל: ${rtl(name)}`,
    sheet: {
      newTitle: 'ארוחה חדשה',
      editTitle: 'עריכת ארוחה',
      placeholder: 'למשל: פויקה',
      nameMissing: 'כותבים מה אוכלים',
      day: 'באיזה יום?',
      slot: 'איזו ארוחה?',
      ideas: {
        breakfast: ['שקשוקה', 'ביצים וסלט', 'לחם וממרחים'],
        lunch: ['פיתות וחומוס', 'כריכים', 'פסטה'],
        dinner: ['על האש', 'פויקה', 'פסטה'],
        snack: ['אבטיח', 'קפה ועוגה', 'מרשמלו'],
      },
      add: 'הוספת הארוחה',
      save: 'שמירת השינויים',
      delete: 'מחיקת הארוחה',
      confirmTitle: 'למחוק את הארוחה?',
      confirmDelete: 'כן, למחוק',
      cancel: 'ביטול',
    },
    deleted: 'הארוחה נמחקה',
    ingredients: {
      title: 'מצרכים',
      open: (meal: string, status: string) => `מצרכים: ${rtl(meal)}. ${status}`,
      // The mark keeps a line that opens with an English meal right to left.
      subtitle: (meal: string, slot: string, day: string) => `\u200F${rtl(meal)} · ${slot}, ${day}`,
      count: (n: number) => (n === 1 ? 'מצרך אחד' : `${n} מצרכים`),
      missing: (n: number, total: number) =>
        total === 1 ? 'חסר' : n === 1 ? 'אחד חסר' : `חסרים ${n}`,
      taken: (total: number) => (total === 1 ? 'יש מי שמביא' : 'יש מי שמביא הכול'),
      bought: (total: number) => (total === 1 ? 'נקנה' : 'הכול נקנה'),
      placeholder: 'למשל: 2 ק״ג תפוחי אדמה',
      field: (meal: string) => `הוספת מצרך: ${rtl(meal)}`,
      add: 'הוספה',
      hint: 'מוסיפים אחד אחד, או כמה עם פסיק ביניהם',
      linked: (name: string) => `כבר ברשימה, וקושר לארוחה: ${rtl(name)}`,
      here: (name: string) => `כבר כאן: ${rtl(name)}`,
      other: (name: string, meal: string) => `כבר ברשימה, עבור ${rtl(meal)}: ${rtl(name)}`,
      gear: (name: string) => `בציוד: ${rtl(name)}`,
      tooLong: 'שם ארוך מדי',
      addAnyway: 'להוסיף עוד',
      onItem: (meal: string) => `לארוחה: ${rtl(meal)}`,
      forMeal: (meal: string, slot: string) => `עבור: ${rtl(meal)} · ${slot}`,
      which: 'לאיזו ארוחה?',
      none: 'בלי ארוחה',
      chip: (meal: string, day: string) => `\u200F${rtl(meal)} · ${day}`,
      staysOnLists: 'המצרכים נשארים ברשימות',
    },
    errors: {
      gone: 'הארוחה כבר נמחקה',
      changed: 'התאריכים או המשתתפים השתנו, בדקו שוב',
    },
  },
  /** The card of a trip's own days: where we meet, who I ride with, what we eat (TodayCard). */
  today: {
    title: (weekday: string) => `היום, יום ${weekday}`,
    lastDay: 'יום אחרון',
    menuLabel: 'לתפריט המלא',
    noRide: 'עוד אין לך הסעה',
    /** The driver's name comes after it, on its own. */
    inCarOf: 'ברכב של',
    rideLabel: (ride: string) => `ההסעה שלי: ${ride}`,
    mine: 'אצלך',
    mineWith: (names: string) => `אצלך · עם ${names}`,
    /** The other cook's name comes after it, on its own. */
    mineAnd: 'אצלך · עם',
    noMeal: 'עוד אין ארוחה להיום',
  },
  /** The trip as a picture for a story. */
  picture: {
    title: 'תמונה לסטוריז',
    subtitle: 'רק השם, התאריכים ומי בטיול. בלי כסף ובלי קישור',
    before: 'יוצאים!',
    during: 'אנחנו בטיול!',
    making: 'מכינים תמונה…',
    share: 'שיתוף',
    saved: 'התמונה נשמרה בהורדות',
    failed: 'לא הצלחנו להכין את התמונה',
  },
  /** A finished trip (RecapCard). */
  recap: {
    title: 'היה טיול!',
    took: 'מי לקח מה',
    fullList: 'לרשימה המלאה',
    morePeople: (n: number) => (n === 1 ? 'ועוד אדם אחד' : `ועוד ${n} אנשים`),
    spent: 'ההוצאות בטיול',
    toSettle: 'להתחשבנות',
    allSettled: 'כולם מסודרים',
    noExpenses: 'לא נרשמו הוצאות',
    noItems: 'לא היו פריטים ברשימה',
    share: 'שיתוף סיכום הטיול בוואטסאפ',
  },
  /** Before the trip: the place, what's missing, my ride and the meals, in one card (PlanCard). */
  plan: {
    label: 'לקראת הטיול',
    place: 'איפה נפגשים?',
    addItems: 'מוסיפים מה להביא ומה לקנות',
  },
  /** The plan card on the evening before (docs/specs/tomorrow-card.md). */
  tomorrow: {
    title: 'מחר יוצאים',
    heading: 'לפני שיוצאים',
    buy: 'לקנות',
    pack: (name: string) => `סימון כארוז: ${name}`,
    /** On something to buy: it records no money. */
    have: (name: string) => `סימון שיש לי: ${name}`,
    untick: (name: string) => `ביטול הסימון: ${name}`,
    more: (n: number) => `ועוד ${n}`,
    moreLabel: (n: number) => `ועוד ${n} פריטים ברשימה`,
    done: 'אין לך מה לארוז או לקנות',
  },
  /** The trip, once, right after joining it: who comes with me, what I'll bring (JoinedPrompt). */
  joined: {
    title: 'ברוכים הבאים לטיול!',
    text: (n: number) =>
      n === 1
        ? 'פריט אחד עוד בלי מישהו שמביא אותו. בוחרים מה מביאים, וכולם רואים.'
        : `${n} פריטים עוד בלי מישהו שמביא אותם. בוחרים מה מביאים, וכולם רואים.`,
    nothingMissing: 'מגיעים איתך עוד אנשים? מוסיפים כאן, וכולם רואים כמה אנשים בטיול.',
    pick: 'בחירת מה להביא',
    later: 'אחר כך',
    done: 'סיימתי',
    /** After ticking things on the join page: what became of them. */
    mine: 'אצלך:',
    someTaken: 'חלק ממה שסימנת כבר נלקח בינתיים.',
    allTaken: 'בינתיים לקחו את מה שסימנת.',
    allTakenNoMore: 'בינתיים לקחו את מה שסימנת, ועכשיו כבר יש מי שמביא הכול.',
    picksFailed: 'ההצטרפות הצליחה, אבל הפריטים לא נרשמו. אפשר לקחת אותם מהרשימה.',
    more: 'עוד מהרשימה',
  },
  profile: {
    title: 'הפרופיל שלי',
    open: 'החשבון שלי',
    back: 'חזרה',
    color: 'צבע',
    colorOption: (n: number) => `צבע ${n}`,
    photo: 'תמונת הפרופיל',
    addPhoto: 'הוספת תמונה',
    changePhoto: 'החלפת תמונה',
    removePhoto: 'הסרת התמונה',
    photoHint: 'רק מי שבטיולים שלך יראו אותה',
    photoFailed: 'העלאת התמונה נכשלה, נסו שוב',
    name: 'שם',
    nameHint: 'כך יראו אותך בטיולים חדשים',
    display: 'תצוגה',
    itemIcons: 'אייקונים לפריטים',
    itemIconsHint: 'ציור קטן ליד כל פריט, כמו להבה ליד מנגל. חל על כל המכשירים שלך.',
    payments: 'תשלומים',
    phone: 'טלפון לקבלת כסף',
    phoneHint: 'כדי שחברים לטיול יוכלו להעביר לך ב-Bit או ב-PayBox',
    phonePlaceholder: '050-0000000',
    phoneInvalid: 'מספר נייד ישראלי, למשל 050-1234567',
    account: 'חשבון',
    guest: 'נכנסת כאורח',
    guestHint: 'הטיולים שמורים רק במכשיר הזה. מחברים חשבון Google כדי לא לאבד אותם.',
    google: 'חשבון Google',
    linked: 'החשבון חובר ל-Google',
    notifications: {
      title: 'התראות בדרך',
      text: 'תזכורת יום לפני הטיול עם מה שעוד חסר, ועדכון כשמישהו לוקח פריט או מוסיף הוצאה.',
    },
    signOut: 'התנתקות',
    signOutConfirm: 'להתנתק?',
    signOutGuest:
      'נכנסת כאורח: אחרי ההתנתקות לא תהיה דרך לחזור לטיולים שלך. כדאי לחבר קודם חשבון Google.',
    signOutYes: 'כן, להתנתק',
    cancel: 'ביטול',
    deleteAccount: 'מחיקת החשבון',
    deleteAccountConfirm: 'למחוק את החשבון?',
    deleteAccountWarning:
      'אי אפשר לבטל את זה. השם, התמונה, הטלפון והמשובים שלך יימחקו, והחשבון ינותק בכל המכשירים.',
    deleteAccountYes: 'כן, למחוק',
    deleteAccountInTrip:
      'אפשר למחוק את החשבון רק כשאין לך טיולים. בלשונית ״ניהול״ של כל טיול אפשר לצאת ממנו, או למחוק טיול שאת/ה המארגן/ת היחיד/ה שלו.',
    deleteAccountDone: 'החשבון נמחק',
    feedback: 'משוב',
    suggest: "הצעת פיצ'ר",
    suggestHint: 'רעיון לשיפור או משהו שלא עובד',
    privacy: 'מדיניות פרטיות',
    privacyHint: 'מה נשמר, מי רואה ואיך מוחקים',
  },
  /** My bag (התיק שלי): what you always have at home, marked by itself in every trip. */
  bag: {
    title: 'התיק שלי',
    intro: 'מה שתמיד יש לך בבית. בכל טיול זה מסומן לבד, ונשאר רק לארוז.',
    /** The profile row: `9 פריטים · מסומנים לבד בכל טיול`. */
    row: (count: string) => `${count} · מסומנים לבד בכל טיול`,
    rowEmpty: 'מה שתמיד יש לך, מסומן לבד בכל טיול',
    back: 'חזרה',
    add: 'הוספת פריט',
    addLabel: 'שם הפריט',
    addPlaceholder: 'למשל: פנס ראש',
    addSave: 'הוספה',
    exists: 'כבר יש בתיק',
    less: (name: string) => `פחות ${name}`,
    more: (name: string) => `עוד ${name}`,
    remove: (name: string) => `הסרת ${name} מהתיק`,
    empty: {
      title: 'התיק עוד ריק',
      text: 'מוסיפים מה שתמיד יש לך, כמו שק שינה או פנס, ובכל טיול זה מסומן לבד.',
    },
    /** Item rows in a trip. */
    inBag: 'בתיק שלך',
    mineFromBag: 'עליך · מהתיק',
    /** A per-person item covered by the bag: `5 פריטים סומנו מהתיק שלך. נשאר רק לארוז.` */
    marked: (n: number) =>
      `${n === 1 ? 'פריט אחד סומן' : `${n} פריטים סומנו`} מהתיק שלך. נשאר רק לארוז.`,
    /** Common items in the bag that nobody brings yet. */
    offerTitle: (n: number) => `${n === 1 ? 'פריט אחד' : `${n} פריטים`} כבר בתיק שלך`,
    /** The bag line, read out: what it says, which items, and that it opens the choice. */
    offerLabel: (line: string, names: string) => `${line}: ${names}. בחירה מה עליך`,
    offerAll: 'הכול עליי',
    offerDismiss: 'לא עכשיו',
    chooseTitle: 'מה עליך?',
    chooseCaption: 'יש לך בתיק, ועוד אין מי שמביא.',
    /** A qty item the bag has only part of: `יש לך 2 מתוך 4`. */
    partOf: (have: number, needed: number) => `יש לך ${have} מתוך ${needed}`,
    chooseSave: (n: number) => (n === 1 ? 'פריט אחד עליי' : `${n} פריטים עליי`),
    pickOne: 'בוחרים לפחות פריט אחד',
    taken: (n: number) => (n === 1 ? 'פריט אחד סומן עליך' : `${n} פריטים סומנו עליך`),
    undo: 'ביטול',
    /** The end of the trip: what you brought that isn't in the bag. */
    endTitle: (n: number) => `הבאת ${n === 1 ? 'דבר אחד' : `${n} דברים`} שעוד לא בתיק שלך`,
    endText: 'בוחרים מה להוסיף לתיק. בטיול הבא זה מסומן לבד.',
    endSave: (count: number) => (count === 1 ? 'הוספה לתיק' : `הוספת ${count} לתיק`),
    endLater: 'לא עכשיו',
    added: 'נוסף לתיק',
  },
  feedback: {
    title: { feature: "הצעת פיצ'ר", bug: 'דיווח על תקלה' },
    kind: 'מה רוצים לשלוח?',
    kinds: { feature: 'רעיון', bug: 'משהו לא עובד' },
    subject: 'כותרת',
    subjectPlaceholder: { feature: 'למשל: תזכורת לפני הטיול', bug: 'למשל: הכפתור לא מגיב' },
    details: 'פרטים',
    optional: '(לא חובה)',
    detailsPlaceholder: 'מה היה עוזר לכם, או מה קרה?',
    publicHint: 'נפתח כ-issue ציבורי ב-GitHub של Yallist, בלי השם או פרטי החשבון שלך.',
    send: 'שליחה',
    sending: 'שולחים…',
    thanks: 'תודה! קיבלנו',
    failed: 'השליחה לא הצליחה, נסו שוב',
    tooMany: 'שלחת הרבה בקשות. אפשר לנסות שוב בעוד שעה.',
  },
  /** Splitting what's left among the people on the trip (specs/split-whats-left.md). */
  split: {
    offer: 'חלוקה',
    offerLabel: 'חלוקת מה שחסר בין המשתתפים',
    title: 'מי מביא מה?',
    titleBuy: 'מי קונה מה?',
    titleBoth: 'מי מביא ומי קונה?',
    subtitle: 'טיוטה: אפשר לשנות לפני השיבוץ',
    notThisTime: 'לא הפעם',
    notThisTimeLabel: (name: string) => `להוציא את ${isolate(name)} מהחלוקה`,
    leftOut: 'לא בחלוקה הזו · נגיעה מחזירה',
    bringBackLabel: (name: string) => `להחזיר את ${isolate(name)} לחלוקה`,
    items: (n: number) => (n === 0 ? 'בלי פריטים' : n === 1 ? 'פריט אחד' : `${n} פריטים`),
    /** How many they hold already, after the count of what the draft gives them. */
    already: (n: number) => (n === 1 ? 'ועוד אחד מקודם' : `ועוד ${n} מקודם`),
    times: (n: number) => ltr(`×${n}`),
    timesOf: (n: number, needed: number) => `${ltr(`×${n}`)} מתוך ${needed}`,
    lineLabel: (item: string, n: number, name: string) =>
      `${isolate(item)}, ${n}, אצל ${isolate(name)}. להעברה למישהו אחר`,
    lineLabelBuy: (item: string, n: number | string, name: string) =>
      `${isolate(item)}, ${n}, לקנייה אצל ${isolate(name)}. להעברה למישהו אחר`,
    /** Over what someone buys, under what they bring. */
    buyHeader: 'לקנות',
    toBuy: (items: string) => `לקנות: ${items}`,
    takeOutLabel: (item: string) => `להוציא את ${isolate(item)} מהטיוטה`,
    unassigned: 'לא משובץ',
    putBack: 'החזרה',
    putBackLabel: (item: string) => `להחזיר את ${isolate(item)}`,
    who: 'מי מביא?',
    whoBuys: 'מי קונה?',
    moved: (item: string, name: string) => `${isolate(item)} עבר אל ${isolate(name)}`,
    movedToMe: (item: string) => `${isolate(item)} עבר אליי`,
    spread: (name: string) => `הפריטים של ${isolate(name)} חולקו בין האחרים`,
    assign: (n: number) => (n === 0 ? 'שיבוץ' : n === 1 ? 'שיבוץ פריט אחד' : `שיבוץ ${n} פריטים`),
    capped: (n: number) => `מוצגות ${n} השורות הראשונות`,
    emptied: 'אין מה לשבץ. אפשר להחזיר פריטים',
    offline: 'אין חיבור. הטיוטה תחכה כאן',
    applying: 'משבצים…',
    failed: 'השיבוץ לא הצליח',
    retry: 'לנסות שוב',
    done: 'השיבוץ נשמר',
    skipped: (n: number) =>
      n === 1
        ? 'שיבוץ אחד לא נעשה, כי הרשימה השתנתה בינתיים'
        : `${n} שיבוצים לא נעשו, כי הרשימה השתנתה בינתיים`,
    /** Some lines gave less than the draft said, or nothing. */
    partly: (n: number) =>
      n === 1
        ? 'שיבוץ אחד לא נעשה במלואו, כי הרשימה השתנתה בינתיים'
        : `${n} שיבוצים לא נעשו במלואם, כי הרשימה השתנתה בינתיים`,
    now: 'כך זה מתחלק עכשיו',
    updating: 'מעדכנים את הרשימה…',
    nothing: 'לא שובץ כלום',
    changed: 'הרשימה השתנתה בינתיים',
    newDraft: 'טיוטה חדשה',
    send: 'שליחה לקבוצה בוואטסאפ',
    missing: (names: string) => `עוד חסר: ${names}`,
  },
  /** Adding many items at once (the add-item sheet's bulk mode). */
  bulk: {
    open: 'הוספת כמה פריטים בבת אחת',
    title: 'כמה פריטים בבת אחת',
    subtitle: 'פריט בכל שורה, או מופרדים בפסיק. כמות: ״כיסאות ×4״ או ״4 כיסאות״.',
    text: 'הפריטים',
    placeholder: 'מחצלת\nכיסאות ×4\nפחמים, מצית',
    suggestions: 'או לסמן מההצעות',
    common: 'נפוצים',
    preview: 'מה ייכנס לרשימות',
    previewEmpty: 'כותבים או מסמנים פריטים, והם יופיעו כאן לפני השמירה.',
    status: { exists: 'כבר ברשימה', repeat: 'מופיע פעמיים', tooLong: 'שם ארוך מדי' },
    each: 'לכל אחד',
    qty: (n: number) => `כמות: ${n}`,
    /** A copied item whose quantity follows who's coming; `need`: this trip's number. */
    qtyByPeople: (need: number) => `כמות: ${need} · לפי מספר האנשים`,
    /** An item the catalog puts on the other list than the one open. */
    toList: { bring: 'יעבור לרשימת ההבאה', buy: 'יעבור לרשימת הקניות' },
    summary: (add: number, skip: number) =>
      [`${itemsCount(add)} ייכנסו`, skip > 0 && `${skip} כבר ברשימה`].filter(Boolean).join(' · '),
    cta: (n: number) => (n === 0 ? 'אין מה להוסיף' : `הוספת ${itemsCount(n)}`),
    tooMany: (max: number) => `אפשר עד ${max} פריטים בפעם אחת. מחלקים לכמה פעמים.`,
    /** `elsewhere`: how many of them went to the other list than the one open, and which. */
    added: (
      added: number,
      skipped: number,
      elsewhere?: { list: 'bring' | 'buy'; count: number },
    ) => {
      if (added === 0) return 'הכול כבר ברשימה';
      const there = elsewhere && `ל${elsewhere.list === 'bring' ? 'רשימת ההבאה' : 'רשימת הקניות'}`;
      const all = elsewhere?.count === added;
      return [
        `${added === 1 ? 'פריט אחד נוסף' : `${added} נוספו`}${all ? ` ${there}` : ''}`,
        !all && elsewhere?.count && `${elsewhere.count} מהם ${there}`,
        skipped > 0 && `${skipped} כבר ברשימה`,
      ]
        .filter(Boolean)
        .join(', ');
    },
    failed: 'ההוספה לא הצליחה. הכול נשאר כאן, אפשר לנסות שוב.',
    /** Copying items from another trip of mine. */
    copy: {
      open: 'העתקה מטיול קודם',
      title: 'העתקה מטיול קודם',
      pickTrip: 'בוחרים טיול, ורואים את הפריטים שלו.',
      hint: 'מועתקים השם, הכמות והקטגוריה. בלי מי לוקח, מה נקנה, מחירים והערות.',
      none: 'אין עוד טיולים עם פריטים להעתיק מהם.',
      back: 'לטיול אחר',
      picked: (k: number, n: number) => `${k} מתוך ${n} נבחרו`,
    },
  },
} as const;

/**
 * The trip's one bag line: `5 פריטים סומנו מהתיק שלך. נשאר רק לארוז.`, `3 פריטים כבר בתיק שלך`,
 * or both at once: `5 סומנו מהתיק · עוד 3 בתיק שלך`.
 */
export function bagLine(marked: number, offers: number): string {
  if (offers === 0) return he.bag.marked(marked);
  if (marked === 0) return he.bag.offerTitle(offers);
  const done = marked === 1 ? 'פריט אחד סומן מהתיק' : `${marked} סומנו מהתיק`;
  const more = offers === 1 ? 'עוד אחד בתיק שלך' : `עוד ${offers} בתיק שלך`;
  return `${done} · ${more}`;
}

/** `ועוד 5`, after a cut-off list. */
export function andMore(n: number): string {
  return `ועוד ${n}`;
}

/** Under the join button when already signed in. */
export function joiningAs(name: string): string {
  return `ההצטרפות תהיה בשם ${name}`;
}

/** `חסר 1` / `חסרים 3` */
export function missingCount(n: number): string {
  return n === 1 ? 'חסר 1' : `חסרים ${n}`;
}

/** The bring list's progress card: `ארוז 1` / `9 ארוזים` */
export function packedCount(n: number): string {
  return n === 1 ? 'ארוז 1' : `${n} ארוזים`;
}

/** `פריט אחד` / `3 פריטים` */
export function itemsCount(n: number): string {
  return n === 1 ? 'פריט אחד' : `${n} פריטים`;
}

/** `פריט אחד חסר` / `11 פריטים חסרים` */
export function missingItems(n: number): string {
  return n === 1 ? 'פריט אחד חסר' : `${n} פריטים חסרים`;
}

/** `משתתף אחד` / `8 משתתפים` */
export function participants(n: number): string {
  return n === 1 ? 'משתתף אחד' : `${n} משתתפים`;
}

/** `אדם אחד` / `8 אנשים` */
export function peopleCount(n: number): string {
  return n === 1 ? 'אדם אחד' : `${n} אנשים`;
}

/** "משתתפים" are those with the app; "אנשים" counts who comes with them too. */
export function headcount(members: number, extra: number): string {
  return extra > 0 ? `${members + extra} אנשים` : participants(members);
}

/** The same from the trip's summary or the invite, where an API from before `people` sends none. */
export const headcountOf = (members: number, people: number | undefined) =>
  headcount(members, (people ?? members) - members);

/** `העברה אחת פתוחה` / `2 העברות פתוחות` */
export function openTransfers(n: number): string {
  return n === 1 ? 'העברה אחת פתוחה' : `${n} העברות פתוחות`;
}

/** `אוהלים, קפה, קרח ועוד 10`: the first missing names out of `missing`. */
export function missingNames(names: string[], missing: number): string {
  const more = missing - names.length;
  const list = names.map(rtl).join(', ');
  // The mark: on web a line takes its direction from its first letter, and a list that starts with
  // an English name would run left to right.
  return `\u200F${more > 0 ? `${list} ${andMore(more)}` : list}`;
}

/**
 * The names there is room for: up to three, fewer while they're over `maxChars` together, but
 * always one, so what's left out can be counted after them instead of being cut off.
 */
export function fitNames(names: string[], maxChars: number): string[] {
  let shown = names.slice(0, 3);
  while (shown.length > 1 && shown.join(', ').length > maxChars) shown = shown.slice(0, -1);
  return shown;
}

/** `דנה, אבי ונועה`, then `דנה, אבי ועוד 2` past three. */
export function peopleNames(names: string[]): string {
  return names.length <= 3
    ? joinNames(names)
    : `${names.slice(0, 2).join(', ')} ${andMore(names.length - 2)}`;
}

/** `דנה` / `דנה ורון` / `דנה, רון ושירה`; before anything but a Hebrew letter, `דנה ו־Bob`. */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  const last = names[names.length - 1]!;
  // The names may come wrapped in the marks of lib/bidi.ts.
  const and = /^[\u200E\u200F\u2066-\u2069]*[א-ת]/.test(last) ? 'ו' : 'ו־';
  return `${names.slice(0, -1).join(', ')} ${and}${last}`;
}

/**
 * Asked before removing a member. With money open, says how much and that it stays: they lose
 * access to the trip, the debt stays in its money.
 */
export function removeWarning(name: string, balanceAgorot: number): string {
  const ask = `להסיר את ${name} מהטיול?`;
  if (balanceAgorot === 0) return ask;
  const amount = formatShekel(Math.abs(balanceAgorot));
  const debt =
    balanceAgorot < 0 ? `${name} חייב/ת לקבוצה ${amount}.` : `הקבוצה חייבת ל${name} ${amount}.`;
  return `${ask} ${debt} החוב נשאר בהעברות של הטיול, אבל ל${name} לא תהיה יותר גישה אליו.`;
}
