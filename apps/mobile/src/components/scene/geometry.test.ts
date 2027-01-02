import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('react-native-svg', () => ({ Circle: '', G: '', Path: '', Rect: '' }));

const { COVERS } = await import('../coverScenes');
const { coverSunY, eveningSpots, homeScene, landPlace, panelScene, sunY, titleStep, tripScene } =
  await import('./geometry');
const { sunOf } = await import('./sun');

const covers = Object.entries(COVERS);
const widths = [320, 360, 390, 448];

describe('the sun over a trip', () => {
  const { hz, disc } = tripScene(390);

  it('stands where the drawings put it on the camp cover', () => {
    const at = (days: number) => Math.round(coverSunY(COVERS.camp, days, 390, hz, disc));
    expect([30, 21, 8, 2, 1, 0].map(at)).toEqual([124, 124, 141, 152, 175, 196]);
  });

  it('only sinks as the trip gets nearer', () => {
    for (const [, cover] of covers) {
      for (let days = 30; days > 0; days--) {
        const now = coverSunY(cover, days, 390, hz, disc);
        expect(coverSunY(cover, days - 1, 390, hz, disc)).toBeGreaterThanOrEqual(now);
      }
    }
  });

  it('is never under the top bar, and its number is clear of the land until the day before', () => {
    for (const width of widths) {
      const scene = tripScene(width);
      for (const [id, cover] of covers) {
        for (const days of [2, 3, 8, 21, 60]) {
          const y = coverSunY(cover, days, width, scene.hz, scene.disc);
          expect(y - scene.disc.r, `${id} at ${width}`).toBeGreaterThanOrEqual(52);
          // The last line of text ends 0.62 of a radius under the centre.
          const land = landPlace(cover, width, scene.hz);
          const obstacle = land.y + cover.top * land.scale;
          expect(y + scene.disc.r * 0.62, `${id} ${days} at ${width}`).toBeLessThanOrEqual(
            obstacle,
          );
        }
      }
    }
  });

  it('is half set on the day', () => {
    expect(sunY(0, 200, disc)).toBeCloseTo(200 - disc.r * 0.06);
  });
});

describe('the land', () => {
  it('fills the width, with its horizon where the scene wants it', () => {
    for (const width of widths) {
      const { hz } = tripScene(width);
      for (const [, cover] of covers) {
        const { scale, x, y } = landPlace(cover, width, hz);
        expect(x).toBeLessThanOrEqual(0.001);
        expect(x + 390 * scale).toBeGreaterThanOrEqual(width - 0.001);
        expect(y + cover.horizon * scale).toBeCloseTo(hz + (cover.drop ?? 0));
      }
    }
  });
});

describe('sunOf', () => {
  const on = (now: string) => sunOf('2027-01-08', '2027-01-10', now);

  it('counts down in three lines, then says tomorrow', () => {
    expect(on('2026-12-31').words).toEqual(['עוד', '8', 'ימים']);
    expect(on('2027-01-07').words).toEqual(['', 'מחר', '']);
    expect(sunOf('2027-01-08', '2027-01-08', '2027-01-08').words).toEqual(['', 'היום!', '']);
  });

  it('starts high on the first day and is lowest on the last', () => {
    expect(on('2027-01-08')).toMatchObject({ days: 21, words: ['יום', '1', 'מתוך 3'] });
    expect(on('2027-01-09').days).toBe(11.5);
    expect(on('2027-01-10').days).toBe(2);
  });

  it('says nothing once the trip is over', () => {
    expect(on('2027-01-11').words).toBeUndefined();
  });
});

describe('titleStep', () => {
  it('is smaller for a long name', () => {
    expect(titleStep('קמפינג בחוף דור', 202)).toBe('lg');
    expect(titleStep('סוף שבוע ארוך בגליל העליון', 202)).toBe('md');
    expect(titleStep('הטיול השנתי של כל המשפחה המורחבת לאילת', 202)).toBe('sm');
  });

  it('does not break a long word', () => {
    expect(titleStep('International', 202)).toBe('sm');
    expect(titleStep('International', 230)).toBe('md');
  });
});

describe('the panel of a wide window', () => {
  const names = ['כנרת', 'קמפינג בחוף דור', 'הטיול השנתי של כל המשפחה המורחבת לאילת'];

  it('keeps a sun worth looking at between the name and the night ground', () => {
    for (const width of [290, 340]) {
      for (const height of [600, 680, 768, 900, 1180]) {
        for (const name of names) {
          for (const kind of ['trip', 'home', 'bare'] as const) {
            const { disc, hz, ground } = panelScene(name, width, height, kind);
            const at = `${kind} ${name} at ${width}x${height}`;
            expect(disc.r, at).toBeGreaterThan(44);
            expect(hz + ground, at).toBeLessThan(height);
            for (const [id, cover] of covers) {
              const y = coverSunY(cover, 8, width, hz, disc);
              expect(y - disc.r, `${id}, ${at}`).toBeGreaterThanOrEqual(disc.top - 0.001);
              expect(y, `${id}, ${at}`).toBeLessThan(hz);
            }
          }
        }
      }
    }
  });
});

describe('the sun at home', () => {
  it('stays on the sky and over the hills on every cover', () => {
    for (const width of widths) {
      {
        const { hz, disc, height } = homeScene(width);
        for (const [id, cover] of covers) {
          for (const days of [2, 8, 30]) {
            const y = coverSunY(cover, days, width, hz, disc);
            expect(y - disc.r, id).toBeGreaterThanOrEqual(0);
            expect(y + disc.r * 0.62, id).toBeLessThan(height - 60);
          }
        }
      }
    }
  });
});

describe('eveningSpots', () => {
  it('has the friends around the tent, all on the narrowest screen', () => {
    const spots = eveningSpots(9, 320);
    expect(spots).toHaveLength(5);
    for (const x of spots) {
      expect(x).toBeGreaterThanOrEqual(17);
      expect(x).toBeLessThanOrEqual(303);
      // The tent stands from 78 before the middle to 38 after it.
      expect(x < 160 - 78 + 1 || x > 160 + 38).toBe(true);
    }
    expect(eveningSpots(1, 390)).toHaveLength(1);
  });
});
