import { describe, expect, it } from 'vitest';
import { openPayload, sealPayload } from '../crypto';

const SECRET = 'seal-secret-seal-secret-seal-secret-1';
const payload = { email: 'a@example.com', role: 'AFFILIATE', expiresAt: 123 };

describe('sealPayload and openPayload', () => {
  it('round trips a payload', () => {
    expect(openPayload(SECRET, 'signup', sealPayload(SECRET, 'signup', payload))).toEqual(payload);
  });

  it('does not contain the payload in readable form', () => {
    const sealed = sealPayload(SECRET, 'signup', payload);

    expect(sealed).not.toContain('example');
    expect(Buffer.from(sealed, 'base64url').toString('utf8')).not.toContain('example');
  });

  it('produces a different value each time', () => {
    expect(sealPayload(SECRET, 'signup', payload)).not.toBe(sealPayload(SECRET, 'signup', payload));
  });

  it('rejects another secret', () => {
    const sealed = sealPayload(SECRET, 'signup', payload);

    expect(openPayload('another-secret-another-secret-another', 'signup', sealed)).toBeUndefined();
  });

  it('rejects another purpose', () => {
    expect(openPayload(SECRET, 'other', sealPayload(SECRET, 'signup', payload))).toBeUndefined();
  });

  it('rejects any changed byte', () => {
    const bytes = Buffer.from(sealPayload(SECRET, 'signup', payload), 'base64url');

    for (let index = 0; index < bytes.length; index += 1) {
      const changed = Buffer.from(bytes);
      changed[index] = (changed[index] ?? 0) ^ 1;
      expect(openPayload(SECRET, 'signup', changed.toString('base64url'))).toBeUndefined();
    }
  });

  it('rejects a changed last character that decodes to the same bytes', () => {
    const sealed = sealPayload(SECRET, 'signup', payload);
    const last = sealed.slice(-1);
    const variants = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'].filter(
      (char) => char !== last,
    );

    for (const char of variants) {
      expect(openPayload(SECRET, 'signup', sealed.slice(0, -1) + char)).toBeUndefined();
    }
  });

  it('rejects truncated, empty and unrelated values', () => {
    const sealed = sealPayload(SECRET, 'signup', payload);

    expect(openPayload(SECRET, 'signup', sealed.slice(0, 20))).toBeUndefined();
    expect(openPayload(SECRET, 'signup', '')).toBeUndefined();
    expect(openPayload(SECRET, 'signup', 'not-a-token')).toBeUndefined();
  });
});
