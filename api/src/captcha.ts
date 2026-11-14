import type { Config } from './config.js';

export type CaptchaVerifier = (token: string | undefined) => Promise<boolean>;

export function captchaVerifier(cfg: Config['captcha'], fetchImpl: typeof fetch = fetch): CaptchaVerifier {
  if (cfg.provider === 'none') return async () => true;
  return async (token) => {
    if (!token) return false;
    // The visitor's IP is deliberately NOT forwarded to the captcha provider.
    const body = new URLSearchParams({ secret: cfg.secret!, response: token });
    try {
      const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
      const data = (await res.json()) as { success?: boolean };
      return data.success === true;
    } catch {
      return false;
    }
  };
}
