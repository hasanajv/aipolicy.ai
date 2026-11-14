import crypto from 'node:crypto';
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2';

// ---------- field encryption (AES-256-GCM, app-held keys, versioned for rotation) ----------
// Layout: [version:1][iv:12][tag:16][ciphertext]. AAD binds a ciphertext to its report and field,
// so a value cannot be copied into another row or column without failing authentication.
export function encrypt(keys: Map<number, Buffer>, plaintext: string, aad: string): Buffer {
  const version = Math.max(...keys.keys());
  const key = keys.get(version)!;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return Buffer.concat([Buffer.from([version]), iv, cipher.getAuthTag(), ct]);
}

export function decrypt(keys: Map<number, Buffer>, blob: Buffer, aad: string): string {
  const key = keys.get(blob[0]!);
  if (!key) throw new Error(`No key for version ${blob[0]}`);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, blob.subarray(1, 13));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(blob.subarray(13, 29));
  return Buffer.concat([decipher.update(blob.subarray(29)), decipher.final()]).toString('utf8');
}

export const encryptOpt = (keys: Map<number, Buffer>, v: string | undefined | null, aad: string) =>
  v && v.trim() ? encrypt(keys, v.trim(), aad) : null;

// ---------- keyed hashing (e-mail addresses, rate-limit keys, tokens) ----------
export const hmac = (secret: Buffer, value: string) => crypto.createHmac('sha256', secret).update(value).digest('base64url');

// ---------- reference IDs + claim codes ----------
// The reporter receives ONE string, e.g. AIP-7KQ2MX-ABCD-EFGH-JKMN-PQRS-TVWX.
// The first two groups are the public reference; the rest is a 100-bit secret whose Argon2id hash is stored.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O, U
const randomBase32 = (n: number) => Array.from(crypto.randomBytes(n), (b) => ALPHABET[b & 31]).join('');

export function newReference(): { ref: string; secret: string; claimCode: string } {
  const ref = `AIP-${randomBase32(6)}`;
  const secret = randomBase32(20);
  return { ref, secret, claimCode: `${ref}-${secret.match(/.{4}/g)!.join('-')}` };
}

/** Accepts the code with any spacing/case and common look-alike characters. */
export function parseClaimCode(input: string): { ref: string; secret: string } | null {
  let clean = input.toUpperCase().replace(/[\s_]/g, '');
  if (!clean.startsWith('AIP')) return null;
  clean = clean.slice(3).replace(/-/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(clean)) return null;
  return { ref: `AIP-${clean.slice(0, 6)}`, secret: clean.slice(6) };
}

const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 }; // OWASP minimum for Argon2id
export const hashSecret = (secret: string) => argonHash(secret, ARGON);
export const verifySecret = (hash: string, secret: string) => argonVerify(hash, secret).catch(() => false);
// Used when a reference does not exist, so a miss takes as long as a wrong code.
let dummyHash: Promise<string> | null = null;
export const dummyVerify = async (secret: string) => {
  dummyHash ??= hashSecret('dummy-secret-for-timing');
  await verifySecret(await dummyHash, secret);
  return false;
};

export const randomToken = () => crypto.randomBytes(32).toString('base64url');
