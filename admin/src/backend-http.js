// Talks to the aipolicy API. The session lives in an HttpOnly cookie; every write carries X-Admin-Request.
export const DEMO = false;

export async function request(method, path, body, { file = false } = {}) {
  const res = await fetch('/admin/api' + path, {
    method,
    credentials: 'same-origin',
    headers: { 'X-Admin-Request': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (file && res.ok) {
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'download.csv';
    return { ok: true, status: res.status, blob: await res.blob(), name };
  }
  let data = null;
  try { data = res.status === 204 ? null : await res.json(); } catch { data = null; }
  return { ok: res.ok, status: res.status, data };
}
