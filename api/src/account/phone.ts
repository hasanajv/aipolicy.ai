// Mobile numbers for WhatsApp sign-in: international format in, E.164 out ("+41791234567").
// No guessing of a country: a number without its country code is refused, and the reader is told why.

// ITU-T E.164 country calling codes in use.
const CALLING_CODES = new Set(('1 7 20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98 '
  + '211 212 213 216 218 220 221 222 223 224 225 226 227 228 229 230 231 232 233 234 235 236 237 238 239 240 241 242 243 244 245 246 247 248 249 250 251 252 253 254 255 256 257 258 260 261 262 263 264 265 266 267 268 269 290 291 297 298 299 '
  + '350 351 352 353 354 355 356 357 358 359 370 371 372 373 374 375 376 377 378 380 381 382 383 385 386 387 389 420 421 423 '
  + '500 501 502 503 504 505 506 507 508 509 590 591 592 593 594 595 596 597 598 599 670 672 673 674 675 676 677 678 679 680 681 682 683 685 686 687 688 689 690 691 692 '
  + '850 852 853 855 856 880 886 960 961 962 963 964 965 966 967 968 970 971 972 973 974 975 976 977 992 993 994 995 996 998').split(' '));

/**
 * "+41 79 123 45 67", "0041 (0)79 123-45-67" → "+41791234567". Returns null when the input is not an international
 * number: it must start with "+" or "00", then a known country code, 8 to 15 digits in all.
 */
export function normalisePhone(input: string): string | null {
  let s = String(input ?? '').trim();
  if (s.length > 40) return null;
  s = s.replace(/\(0\)/g, '').replace(/[\s().\-/ ]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return null;
  const digits = s.slice(1);
  if (![1, 2, 3].some((n) => CALLING_CODES.has(digits.slice(0, n)))) return null;
  return s;
}
