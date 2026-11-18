// The cookie notice's stored choice, in one place (QA F14).
//
// Facts (18 Nov 2026): the site sets no cookies of its own for visitors and loads no optional script (no analytics,
// no advertising, no third-party embed); the only things the browser keeps are in localStorage (this choice, the
// reader's sign-in on this device, remembered filters). "Don't count my visits" (stored as 'rejected') switches off the
// anonymous visit counter (components/Beacon.astro). Any optional script added later MUST ask optionalAllowed() first and load nothing when it says
// false: "Reject optional" (or no choice yet) means no optional script at all.
export const CONSENT_KEY = 'aipolicy_cookie_consent';

/** The stored choice: 'accepted', 'rejected' or null (not chosen yet, or storage unavailable). */
export function consentChoice() {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'accepted' || v === 'rejected' ? v : null;
  } catch { return null; }
}

/** May an optional (non-essential) script run? Only after "Accept all". */
export const optionalAllowed = () => consentChoice() === 'accepted';

export function storeConsent(value) {
  try { localStorage.setItem(CONSENT_KEY, value); } catch { /* private mode: the notice shows again next time */ }
}
