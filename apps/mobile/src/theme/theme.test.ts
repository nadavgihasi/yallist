import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

const { colors } = await import('./index');

/** WCAG relative luminance of a `#RRGGBB` colour. */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** Text and its background. `inkFaint` is for placeholders and isn't checked. */
const PAIRS: [string, string, string][] = [
  ...(['ink', 'inkMuted', 'primary', 'primaryStrong', 'brandStrong', 'owed'] as const).flatMap(
    (text): [string, string, string][] =>
      (['ground', 'card'] as const).map((on) => [`${text} on ${on}`, colors[text], colors[on]]),
  ),
  ['onPrimary on primary', colors.onPrimary, colors.primary],
  ['white on scene.night', '#FFFFFF', colors.scene.night],
  ['scene.tent on scene.night', colors.scene.tent, colors.scene.night],
];

describe('theme colours', () => {
  it.each(PAIRS)('%s is at least 4.5:1', (_, text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });
});
