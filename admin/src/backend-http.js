// Talks to the aipolicy API. The session lives in an HttpOnly cookie; every write carries X-Admin-Request.
export const DEMO = false;

export async function request(method, path, body, { file = false, text = false, upload = null } = {}) {
  // `upload`: a File sent as the raw body with its own type (ethics documents of a study; the API caps them at 10 MB).
  const res = await fetch('/admin/api' + path, {
    method,
    credentials: 'same-origin',
    headers: { 'X-Admin-Request': '1', ...(upload ? { 'Content-Type': upload.type || 'application/octet-stream' } : body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: upload ? upload : body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (file && res.ok) {
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'download.csv';
    return { ok: true, status: res.status, blob: await res.blob(), name, pages: res.headers.get('x-pages') };
  }
  // Rendered previews (HTML or plain text) come back as text.
  if (text && res.ok) return { ok: true, status: res.status, text: await res.text() };
  let data = null;
  try { data = res.status === 204 ? null : await res.json(); } catch { data = null; }
  return { ok: res.ok, status: res.status, data };
}
