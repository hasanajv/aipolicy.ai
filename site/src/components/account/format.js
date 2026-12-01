// Small helpers of the plan pages (Pricing.jsx, Subscription.jsx, ApiKeys.jsx).
/** "{name}" placeholders filled from `o`. */
export const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
/** A date as "1 January 2027" (UTC, as the API stores it). */
export const dateOf = (v) => { if (!v) return ''; const d = new Date(v); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
/** Only Stripe's own pages are followed after a checkout or portal request ("" for anything else). */
export const safeStripeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)stripe\.(com|test)$/.test(x.hostname) ? x.href : ''; } catch { return ''; } };
