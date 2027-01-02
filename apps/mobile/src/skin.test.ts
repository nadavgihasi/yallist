import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The redesign's shared look, kept by reading the sources: what was replaced doesn't come back one
 * screen at a time (docs/design/redesign/foundation-plan.md, section 7).
 */
const SRC = fileURLToPath(new URL('.', import.meta.url));
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f))
  .map((f) => ({ name: f, text: readFileSync(join(SRC, f), 'utf8') }));

/** Files that match, apart from those allowed to. */
const using = (pattern: RegExp, allowed: RegExp = /^$/) =>
  files.filter((f) => pattern.test(f.text) && !allowed.test(f.name)).map((f) => f.name);

describe('the shared look', () => {
  it('has states and targets through Tap, which the web understands', () => {
    expect(using(/accessibilityState=|hitSlop=/)).toEqual([]);
  });

  it('opens screens through `open`, once for a double tap', () => {
    expect(using(/router\.push\(/, /^lib\/open\.ts$/)).toEqual([]);
  });

  it('takes colours from the theme, apart from the drawings', () => {
    const drawings = /^theme\/|coverScenes|stateSpots|scene\/|mapHtml|\+html/;
    expect(using(/['"]#[0-9A-Fa-f]{3,8}['"]/, drawings)).toEqual([]);
  });

  it('has no outlined cards and nothing floating over a page', () => {
    expect(using(/colors\.hairline|\.\.\.surface\b|FloatingAction|ListGroup['"]/)).toEqual([]);
  });
});
