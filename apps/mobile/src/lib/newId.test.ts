import { afterEach, describe, expect, it, vi } from 'vitest';

import { keptId } from './keptId';
import { newId } from './newId';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => vi.unstubAllGlobals());

describe('newId', () => {
  it('makes a new v4 UUID each time', () => {
    expect(newId()).toMatch(V4);
    expect(newId()).not.toBe(newId());
  });

  it('does without randomUUID, as on a plain-http page', () => {
    const real = crypto;
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
    expect(newId()).toMatch(V4);
    expect(newId()).not.toBe(newId());
  });
});

describe('keptId', () => {
  it('keeps the id while the fields are unchanged, and changes it with any of them', () => {
    const idFor = keptId();
    const first = idFor({ name: 'צפון', startsOn: '2026-11-05' });
    expect(idFor({ name: 'צפון', startsOn: '2026-11-05' })).toBe(first);
    const renamed = idFor({ name: 'דרום', startsOn: '2026-11-05' });
    expect(renamed).not.toBe(first);
    expect(idFor({ name: 'דרום', startsOn: '2026-11-06' })).not.toBe(renamed);
  });
});
