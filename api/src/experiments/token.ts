// The respondent's token carries the assigned version only as an opaque code (QA F19), never as its id ("arm1"):
//   <experiment id>.<code>.<issued ms>.<seed>.<source>.<signature>
// code = "v" + 16 characters of a keyed hash of (experiment, seed, version): different for every respondent, and only
// the server, which knows the key and the study's few versions, can tell which version it stands for.
import { hmac } from '../crypto.js';

export const armCode = (secret: Buffer, expId: string, seed: string, version: string) =>
  `v${hmac(secret, `experiment-arm|${expId}|${seed}|${version}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 16)}`;

/**
 * The version a token's code stands for, among the study's versions; null when none matches. A token issued before
 * the code existed carries the plain id: it is accepted (tokens are never stored and expire after a few hours).
 * The signature is checked by the caller.
 */
export function armFromCode(secret: Buffer, expId: string, seed: string, code: string, versions: string[]): string | null {
  return versions.find((v) => armCode(secret, expId, seed, v) === code) ?? (versions.includes(code) ? code : null);
}

/** Tests and tools: the version of a whole token string. */
export function armOfToken(secret: Buffer, token: string, versions: string[]): string | null {
  const [expId, code, , seed] = token.split('.');
  return expId && code && seed ? armFromCode(secret, expId, seed, code, versions) : null;
}
