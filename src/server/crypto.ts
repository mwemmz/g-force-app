import 'server-only';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from './env';

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// ---- AES-256-GCM for secrets at rest (TOTP seeds). Format: v1.iv.tag.ciphertext ----
export function encrypt(plain: string, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', env.encryptionKey, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

export function decrypt(blob: string, aad: string): string {
  const [v, iv, tag, ct] = blob.split('.');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('bad ciphertext');
  const d = createDecipheriv('aes-256-gcm', env.encryptionKey, Buffer.from(iv, 'base64url'));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
}

/** AES-256-GCM for files: 12-byte nonce, 16-byte tag, then the data. `aad` ties it to one record. */
export function encryptBytes(plain: Buffer, aad: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', env.encryptionKey, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}

export function decryptBytes(blob: Buffer, aad: string): Buffer {
  const d = createDecipheriv('aes-256-gcm', env.encryptionKey, blob.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

/** Keyed fingerprint of a private value, so duplicates can be found without storing it in the clear. */
export const fingerprint = (value: string, aad: string) => createHmac('sha256', env.encryptionKey).update(`${aad}:${value}`).digest('hex');

// ---- TOTP (RFC 6238, SHA-1, 6 digits, 30 s) ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, '').toUpperCase()) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error('bad base32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const newTotpSecret = () => base32Encode(randomBytes(20));

export function totpAt(secretB32: string, step: number): string {
  const key = base32Decode(secretB32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', key).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 1_000_000).padStart(6, '0');
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / 30);

/** Returns the matched time step (so the caller can reject replays), or null. Window is +/- 1 step. */
export function verifyTotp(secretB32: string, code: string, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const cur = currentStep(now);
  let matched: number | null = null;
  for (const s of [cur - 1, cur, cur + 1]) {
    if (safeEqual(totpAt(secretB32, s), code) && matched === null) matched = s;
  }
  return matched;
}

export function otpauthUri(secretB32: string, account: string): string {
  const label = encodeURIComponent('G-Force:' + account);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=G-Force&algorithm=SHA1&digits=6&period=30`;
}

// ---- Recovery codes: 16 chars (80 bits), shown as xxxx-xxxx-xxxx-xxxx ----
export function newRecoveryCode(): string {
  let s = '';
  for (let i = 0; i < 16; i++) s += B32[randomInt(32)];
  return s.match(/.{4}/g)!.join('-');
}
export const normalizeRecoveryCode = (c: string) => c.replace(/[^A-Za-z2-7]/g, '').toUpperCase();
export const hashRecoveryCode = (c: string) => sha256('rc:' + normalizeRecoveryCode(c));

export function randomPassword(): string {
  // 20 chars from an unambiguous alphabet, about 100 bits
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 20; i++) s += alphabet[randomInt(alphabet.length)];
  return s;
}
