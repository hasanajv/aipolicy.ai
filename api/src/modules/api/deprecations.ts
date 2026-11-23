// M8.4 — deprecated public API operations (docs/API.md §3, versioning policy). Empty today: nothing is deprecated.
//
// An entry marks the operation `deprecated: true` in /v1/openapi.json (with x-sunset and x-replacement) and makes every
// answer of that route carry `Deprecation: @<unix time of the announcement>` and `Sunset: <HTTP date>` (RFC 9745, RFC 8594)
// and a `Link` to its replacement. Policy: announced in the changelog of docs/API.md, at least six months between the
// announcement and the sunset (checked by test/openapi.test.ts), removed only after the sunset.
export interface Deprecation { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; route: string; announced: string; sunset: string; replacement?: string; note: string }

export const DEPRECATIONS: Deprecation[] = [];

export const deprecationOf = (method: string, route: string) => DEPRECATIONS.find((d) => d.method === method && d.route === route);
