import { TEMPLATES } from '@studio/daedalus';
import { describe, expect, it } from 'vitest';
import { TemplateGenerator, authorNameOf, diffSummary } from '../tool.utility';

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

describe('TemplateGenerator', () => {
  const generator = new TemplateGenerator();

  it('returns a verified spec for a matching prompt', async () => {
    const result = await generator.generate('loan emi calculator');
    expect(result?.spec.title).toBe(TEMPLATES[0]?.spec.title);
    expect(result?.generator).toBe('template');
  });

  it('returns null when nothing matches', async () => {
    expect(await generator.generate('write me a haiku')).toBeNull();
  });
});

describe('diffSummary', () => {
  const [loan, bmi] = [TEMPLATES[0]!.spec, TEMPLATES[3]!.spec];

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
