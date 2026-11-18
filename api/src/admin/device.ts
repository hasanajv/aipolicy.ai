// A coarse, privacy-friendly summary of a browser for the session list ("Firefox on Linux"). Only this summary is
// stored: never the full user-agent string and never an IP address (security-and-governance.md §2).
const BROWSERS: [RegExp, string][] = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'], [/\bOPR\/|\bOpera\b/, 'Opera'], [/\bSamsungBrowser\//, 'Samsung Internet'], [/\bFirefox\/|\bFxiOS\//, 'Firefox'],
  [/\bCriOS\/|\bChrome\/|\bChromium\//, 'Chrome'], [/\bVersion\/[\d.]+.*Safari\//, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
  [/\b(iPhone|iPad|iPod)\b/, 'iOS'], [/\bAndroid\b/, 'Android'], [/\bCrOS\b/, 'ChromeOS'], [/\bWindows\b/, 'Windows'], [/\bMac OS X\b|\bMacintosh\b/, 'macOS'], [/\bLinux\b/, 'Linux'],
];

export function deviceSummary(ua: string | undefined | null): string {
  const s = (ua ?? '').slice(0, 512);
  if (!s) return 'Unknown device';
  const browser = BROWSERS.find(([re]) => re.test(s))?.[1] ?? 'Other browser';
  const system = SYSTEMS.find(([re]) => re.test(s))?.[1];
  return system ? `${browser} on ${system}` : browser;
}
