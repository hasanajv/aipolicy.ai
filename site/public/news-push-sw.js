// AIPolicy News web push: shows the notification the API sends ({ title, body, url }) and opens the article on tap.
// Registered only after a reader turns notifications on (scope /news/). It caches nothing.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'AI Policy News', { body: d.body || '', data: { url: d.url || '/news/' }, icon: '/apple-touch-icon.png', badge: '/favicon.svg', tag: d.storyId || undefined }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/news/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if (c.url === url && 'focus' in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
