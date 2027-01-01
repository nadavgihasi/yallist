import { describe, expect, it } from 'vitest';

import { noteParts, stayChanges, stayRow } from './stay';

const empty = { place: null, checkIn: null, checkOut: null, note: null };
const all = { place: 'צימר', checkIn: '15:00', checkOut: '11:00', note: 'קוד 1' };

describe('stayRow', () => {
  const dates = { startsOn: '2027-01-08', endsOn: '2027-01-10' };
  const on = (day: string, stay = all) => stayRow({ ...dates, stay }, day);

  it('says when to come in until the first day is over, and when to be out on the last', () => {
    expect(on('2027-01-07')).toEqual({ place: 'צימר', hour: { kind: 'in', time: '15:00' } });
    expect(on('2027-01-08')).toEqual({ place: 'צימר', hour: { kind: 'in', time: '15:00' } });
    expect(on('2027-01-09')).toEqual({ place: 'צימר' });
    expect(on('2027-01-10')).toEqual({ place: 'צימר', hour: { kind: 'out', time: '11:00' } });
  });

  it('needs a place', () => {
    expect(on('2027-01-08', { ...all, place: null } as never)).toBeUndefined();
    expect(stayRow(dates, '2027-01-08')).toBeUndefined();
  });
});

describe('stayChanges', () => {
  it('sends only what changed, and null for what was emptied', () => {
    expect(stayChanges(all, { ...all })).toEqual({});
    expect(stayChanges(all, { ...all, place: ' ', note: 'קוד 2 ' })).toEqual({
      place: null,
      note: 'קוד 2',
    });
    expect(stayChanges(empty, { ...empty, place: '', note: '', checkIn: '14:00' })).toEqual({
      checkIn: '14:00',
    });
  });
});

describe('noteParts', () => {
  it('links to booking sites only, and leaves the text as it was', () => {
    const note = 'הזמנה: https://www.booking.com/x?a=1.\nקוד 25, https://evil.example/booking.com';
    const parts = noteParts(note);
    expect(parts.filter((p) => p.url).map((p) => p.url)).toEqual(['https://www.booking.com/x?a=1']);
    expect(parts.map((p) => p.text).join('')).toBe(note);
  });

  it('leaves out what was typed around a link: bold from WhatsApp, brackets, Hebrew', () => {
    const url = 'https://www.booking.com/star';
    for (const note of [`*${url}*`, `<${url}>`, `(${url}).`, `${url}קוד 25`]) {
      const parts = noteParts(note);
      expect(parts.find((p) => p.url)).toEqual({ text: url, url });
      expect(parts.map((p) => p.text).join('')).toBe(note);
    }
  });
});
