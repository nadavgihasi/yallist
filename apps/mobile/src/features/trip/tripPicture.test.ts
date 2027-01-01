import { describe, expect, it } from 'vitest';

import { ltr } from '@/lib/bidi';

import { cutTo, nameLines, PICTURE_W, tripPicture, type PictureInput } from './tripPicture';

const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    userId: `u${i}`,
    displayName: i === 1 ? 'Alexandra Smith' : `דנה ${i}`,
    ...(i > 0 && { color: '#fff' }),
  }));
const input = (more: Partial<PictureInput> = {}): PictureInput => ({
  cover: 'camp',
  name: 'סוף שבוע בגליל',
  dates: 'שישי, 8 בינואר',
  phase: 'before',
  members: people(3),
  me: 'u2',
  extra: 0,
  ...more,
});

describe('tripPicture', () => {
  it('puts me first, on the right, with first names', () => {
    const { faces } = tripPicture(input());
    expect(faces.map((f) => f.name)).toEqual(['דנה', 'דנה', 'Alexandra']);
    expect(faces.map((f) => f.x)).toEqual([716, 540, 364]);
    expect(faces[0]!.color).toBe('#fff');
    expect(faces[1]!.color).toBeUndefined();
  });

  it('names someone by the first word that is one', () => {
    const named = (displayName: string) =>
      tripPicture(input({ members: [{ userId: 'u', displayName }] })).faces[0]!.name;
    expect(named('🦄 Moon')).toBe('Moon');
    expect(named('🦄')).toBe('🦄');
  });

  it.each([1, 5, 6, 10, 11, 40])('keeps %i people inside the picture', (n) => {
    const picture = tripPicture(input({ members: people(n) }));
    const circles = [...picture.faces, ...(picture.more ? [picture.more] : [])];
    expect(circles).toHaveLength(Math.min(n, 10));
    for (const { x, y, size } of circles) {
      expect(x - size / 2).toBeGreaterThanOrEqual(80);
      expect(x + size / 2).toBeLessThanOrEqual(PICTURE_W - 80);
      // Between the dates and the count.
      expect(y - size / 2).toBeGreaterThan(1250);
      expect(y + size / 2).toBeLessThan(1520);
    }
    expect(picture.faces.every((f) => (f.name === undefined) === n > 5)).toBe(true);
    expect(picture.more?.text).toBe(n > 10 ? ltr(`+${n - 9}`) : undefined);
  });

  it('counts who comes along without the app', () => {
    expect(tripPicture(input({ extra: 4 })).count).toBe('7 אנשים');
    expect(tripPicture(input()).count).toBe('3 משתתפים');
  });

  it('says where the trip is in time', () => {
    const kicker = (phase: PictureInput['phase']) => tripPicture(input({ phase })).kicker;
    expect(kicker('tomorrow')).toBe('יוצאים!');
    expect(kicker('today')).toBe('אנחנו בטיול!');
    expect(kicker('after')).toBe('היה טיול!');
  });
});

it('cuts a text to a width, and only when it must', () => {
  const letters = (t: string) => [...t].length;
  expect(cutTo('Alexandra', 9, letters)).toBe('Alexandra');
  expect(cutTo('Alexandra', 8, letters)).toBe('Alexand…');
  expect(cutTo('🦄🦄🦄', 2, letters)).toBe('🦄…');
});

describe('nameLines', () => {
  // Every letter half as wide as the font is tall: 19 letters at 96, 23 at 80, 28 at 64, 32 at 56.
  const widthOf = (text: string, size: number) => ([...text].length * size) / 2;

  it('keeps a short name on one large line', () => {
    expect(nameLines('  סוף שבוע  בגליל ', widthOf)).toEqual({
      size: 96,
      lines: ['סוף שבוע בגליל'],
    });
    expect(nameLines('a'.repeat(22), widthOf)).toEqual({ size: 80, lines: ['a'.repeat(22)] });
  });

  it('breaks a longer one between words', () => {
    expect(nameLines('סוף שבוע ארוך עם כל המשפחה בגליל', widthOf).lines).toEqual([
      'סוף שבוע ארוך עם',
      'כל המשפחה בגליל',
    ]);
  });

  it('gets smaller before it cuts a name', () => {
    expect(nameLines('Mountain Wilderness Expeditions Weekend 2027', widthOf)).toEqual({
      size: 64,
      lines: ['Mountain Wilderness', 'Expeditions Weekend 2027'],
    });
  });

  it('cuts what two lines cannot hold, and breaks a word longer than a line', () => {
    const lines = nameLines('W'.repeat(80), widthOf).lines;
    expect(lines).toEqual(['W'.repeat(32), `${'W'.repeat(31)}…`]);
    const long = nameLines(`${'מילה '.repeat(16)}`, widthOf).lines;
    expect(long).toHaveLength(2);
    expect(long[1]!.endsWith('…')).toBe(true);
    for (const line of long) expect(widthOf(line, 56)).toBeLessThanOrEqual(920);
  });
});
