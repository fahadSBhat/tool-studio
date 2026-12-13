import { EXAMPLE_SPECS } from '@studio/daedalus';
import { describe, expect, it } from 'vitest';
import { authorNameOf, diffSummary } from '../tool.utility';

describe('authorNameOf', () => {
  const id = 'aaaaaaaa-bbbb-cccc-dddd-123456781a2b';

  it('prefers the display name', () => {
    expect(authorNameOf({ id, displayName: '  Ada  ', email: 'ada@x.io' })).toBe('Ada');
  });

  it('falls back to the email name', () => {
    expect(authorNameOf({ id, displayName: null, email: 'grace.h@x.io' })).toBe('grace.h');
    expect(authorNameOf({ id, displayName: '   ', email: 'grace@x.io' })).toBe('grace');
  });

  it('names guests by the end of their id', () => {
    expect(authorNameOf({ id, displayName: null, email: null })).toBe('Guest-1a2b');
  });

  it('caps the length at 120', () => {
    expect(authorNameOf({ id, displayName: 'x'.repeat(300), email: null })).toHaveLength(120);
  });
});

describe('diffSummary', () => {
  const [loan, bmi] = [EXAMPLE_SPECS[0]!.spec, EXAMPLE_SPECS[3]!.spec];

  it('labels the first version', () => {
    expect(diffSummary(null, loan)).toBe('First version');
  });

  it('describes field and title changes', () => {
    const text = diffSummary(loan, bmi);
    expect(text).toContain('added weight');
    expect(text).toContain('removed amount');
    expect(text.length).toBeLessThanOrEqual(300);
  });

  it('says so when nothing visible changed', () => {
    expect(diffSummary(loan, structuredClone(loan))).toBe('Updated settings');
  });
});
