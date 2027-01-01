import { describe, expect, it } from 'vitest';

import { isolate, rtl } from '@/lib/bidi';

import {
  bagLine,
  fitNames,
  he,
  headcount,
  headcountOf,
  joinNames,
  missingNames,
  peopleCount,
  removeWarning,
} from './he';

const RLI = '⁧';
const PDI = '⁩';

// `סוללות AA, 2 גזיות` unisolated: `AA, 2` is one left-to-right run, so the 2 shows next to סוללות.
const names = ['סוללות AA', '2 גזיות'];
const isolated = `\u200F${RLI}סוללות AA${PDI}, ${RLI}2 גזיות${PDI}`;

describe('item names in a sentence', () => {
  it('isolates each name in the home card list', () => {
    expect(missingNames(names, 2)).toBe(isolated);
    expect(missingNames(names, 5)).toBe(`${isolated} ועוד 3`);
  });
});

describe('joinNames', () => {
  it.each([
    [['דנה'], 'דנה'],
    [['Bob'], 'Bob'],
    [['דנה', 'רון'], 'דנה ורון'],
    [['דנה', 'Bob', 'שירה'], 'דנה, Bob ושירה'],
    [['דנה', 'רון', 'Bob'], 'דנה, רון ו־Bob'],
    [['אוהל', '2 גזיות'], 'אוהל ו־2 גזיות'],
  ])('joins %j', (names, expected) => {
    expect(joinNames(names)).toBe(expected);
  });

  it('looks past the direction marks around a name', () => {
    expect(joinNames(['דנה', isolate('רון')])).toBe(`דנה ו${isolate('רון')}`);
    expect(joinNames(['דנה', rtl('Bob')])).toBe(`דנה ו־${rtl('Bob')}`);
  });
});

describe('removeWarning', () => {
  it('just asks when the member is settled', () => {
    expect(removeWarning('נועה', 0)).toBe('להסיר את נועה מהטיול?');
  });

  it('says how much the member owes and that the debt stays', () => {
    const text = removeWarning('נועה', -12000);
    expect(text).toContain('נועה חייב/ת לקבוצה ₪120.');
    expect(text).toContain('החוב נשאר בהעברות של הטיול');
  });

  it('says how much the group owes the member', () => {
    expect(removeWarning('נועה', 4550)).toContain('הקבוצה חייבת לנועה ₪45.5');
  });
});

describe('fitNames', () => {
  it('names up to three', () => {
    expect(fitNames([], 24)).toEqual([]);
    expect(fitNames(['אוהל', 'קפה', 'קרח', 'גז'], 24)).toEqual(['אוהל', 'קפה', 'קרח']);
  });

  it('drops names from the end until they fit, and always keeps one', () => {
    // 'אוהל, קפה' is 9 characters.
    expect(fitNames(['אוהל', 'קפה', 'קרח'], 9)).toEqual(['אוהל', 'קפה']);
    expect(fitNames(['אוהל', 'קפה', 'קרח'], 8)).toEqual(['אוהל']);
    expect(fitNames(['שולחן מתקפל גדול', 'קפה'], 12)).toEqual(['שולחן מתקפל גדול']);
  });
});

describe('bagLine', () => {
  it('says what the bag marked, or offers what nobody brings yet', () => {
    expect(bagLine(5, 0)).toBe('5 פריטים סומנו מהתיק שלך. נשאר רק לארוז.');
    expect(bagLine(0, 3)).toBe('3 פריטים כבר בתיק שלך');
    expect(bagLine(0, 1)).toBe('פריט אחד כבר בתיק שלך');
  });

  it('says both on one line', () => {
    expect(bagLine(5, 3)).toBe('5 סומנו מהתיק · עוד 3 בתיק שלך');
    expect(bagLine(1, 1)).toBe('פריט אחד סומן מהתיק · עוד אחד בתיק שלך');
  });
});

describe('headcount', () => {
  it('counts participants while nobody comes along', () => {
    expect(headcount(1, 0)).toBe('משתתף אחד');
    expect(headcount(2, 0)).toBe('2 משתתפים');
  });

  it('counts people once someone does', () => {
    expect(headcount(1, 3)).toBe('4 אנשים');
    expect(headcount(2, 1)).toBe('3 אנשים');
    expect(headcountOf(2, 5)).toBe('5 אנשים');
    // An API from before the count of people.
    expect(headcountOf(2, undefined)).toBe('2 משתתפים');
  });
});

describe('peopleCount', () => {
  it('counts one person and several', () => {
    expect(peopleCount(1)).toBe('אדם אחד');
    expect(peopleCount(8)).toBe('8 אנשים');
  });
});

describe('he.shop.receipt', () => {
  const t = he.shop.receipt;
  const theirs = t.by('AA 2');

  it('isolates the name of whoever paid', () => {
    expect(theirs).toBe(`בקנייה של ${isolate('AA 2')}`);
    expect(t.mine).toBe('בקנייה שלך');
  });

  it('says the count, the amount and whose, and a description only when there is one', () => {
    expect(t.row(8)).toBe('8 פריטים');
    expect(t.open(8, '₪640', t.mine)).toBe('פרטי הקנייה: 8 פריטים, ₪640, בקנייה שלך');
    expect(t.open(8, '₪640', theirs, 'Shufersal')).toBe(
      `פרטי הקנייה: 8 פריטים, ₪640, ${theirs}, ${isolate('Shufersal')}`,
    );
  });

  it('tells two runs apart by name and amount on the chevron', () => {
    expect(t.show(8, theirs, '₪640')).toBe(`להציג את 8 הפריטים ${theirs}, ₪640`);
    expect(t.hide(8, t.mine, '₪640')).toBe('להסתיר את 8 הפריטים בקנייה שלך, ₪640');
  });
});

describe('a quantity that follows the group', () => {
  it('says the number and why, in the form', () => {
    expect(he.addItem.need(5)).toBe('צריך 5');
    expect(he.addItem.need(1)).toBe('צריך אחד');
    expect(he.addItem.ruleAndPeople(1, 1)).toBe('אחד לכל אדם, ויש אדם אחד בטיול');
    expect(he.addItem.answer(5, 2, 9)).toBe('צריך 5, אחד לכל 2 אנשים, ויש 9 בטיול');
  });

  it('says them on the item, and when more is taken than needed', () => {
    expect(he.item.ruleLine(2, 9, 5)).toBe('אחד לכל 2 אנשים · 9 אנשים בטיול, צריך 5');
    expect(he.item.ruleLine(3, 1, 1)).toBe('אחד לכל 3 אנשים · אדם אחד בטיול, צריך אחד');
    expect(he.item.overClaimed(6, 4)).toBe('יש כבר 6, וצריך 4');
    expect(he.item.overClaimed(2, 1)).toBe('יש כבר 2, וצריך אחד');
    expect(he.bulk.qtyByPeople(1)).toBe('כמות: 1 · לפי מספר האנשים');
  });
});
