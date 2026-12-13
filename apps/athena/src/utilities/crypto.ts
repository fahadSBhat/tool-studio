import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/** SHA-256 hex digest. Used to store one-time tokens without keeping the raw value. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** URL-safe random token with 256 bits of entropy. */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Constant-time string comparison that tolerates different lengths. */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(
    createHash('sha256').update(a).digest(),
    createHash('sha256').update(b).digest(),
  );
}

const SEALED_VERSION = 1;
const SEALED_IV_BYTES = 12;
const SEALED_TAG_BYTES = 16;

function sealKey(secret: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, '', `studio:${purpose}`, 32));
}

/** Encrypts and authenticates a JSON payload into a URL-safe string. The purpose is bound in. */
export function sealPayload(secret: string, purpose: string, payload: object): string {
  const iv = randomBytes(SEALED_IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', sealKey(secret, purpose), iv);
  cipher.setAAD(Buffer.from(purpose));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([
    Buffer.from([SEALED_VERSION]),
    iv,
    cipher.getAuthTag(),
    encrypted,
  ]).toString('base64url');
}

/** Returns the payload, or undefined when the value is not a valid sealed payload for this purpose. */
export function openPayload(secret: string, purpose: string, sealed: string): unknown {
  try {
    const bytes = Buffer.from(sealed, 'base64url');
    if (bytes.toString('base64url') !== sealed) {
      return undefined;
    }
    const headerLength = 1 + SEALED_IV_BYTES + SEALED_TAG_BYTES;
    if (bytes.length <= headerLength || bytes[0] !== SEALED_VERSION) {
      return undefined;
    }
    const iv = bytes.subarray(1, 1 + SEALED_IV_BYTES);
    const tag = bytes.subarray(1 + SEALED_IV_BYTES, headerLength);
    const decipher = createDecipheriv('aes-256-gcm', sealKey(secret, purpose), iv);
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(bytes.subarray(headerLength)), decipher.final()]);
    return JSON.parse(plain.toString('utf8')) as unknown;
  } catch {
    return undefined;
  }
}
