// Runs before every test file (vitest.config.ts).
// The test machine has no network and no DNS. The fetchers are fakes, but the safety check in news/web.ts resolves
// every host name before a request and (rightly) refuses a name it cannot resolve. Tests therefore get a resolver that
// knows one rule: a name under ".private-test" resolves to a private address, one under ".nxdomain-test" does not exist, every
// other name resolves to a public address.
import { setHostResolver } from '../src/news/web.js';

/** The resolver every test starts with. */
export const testResolver = async (host: string) => {
  if (host.endsWith('.nxdomain-test')) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' });
  return [{ address: host.endsWith('.private-test') ? '10.1.2.3' : '93.184.216.34' }];
};
setHostResolver(testResolver);
