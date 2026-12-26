// My Finance — Web Push Notification Handler (imported into Workbox SW)
// Handles push display and safe same-origin click navigation only.

self.addEventListener('push', (event) => {
  let payload = { title: 'My Finance', body: 'You have a payment reminder.', url: '/reminders' };
  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: typeof parsed.title === 'string' ? parsed.title.slice(0, 120) : payload.title,
        body: typeof parsed.body === 'string' ? parsed.body.slice(0, 240) : payload.body,
        url: typeof parsed.url === 'string' && parsed.url.startsWith('/') && !parsed.url.startsWith('//')
          ? parsed.url
          : '/reminders',
      };
    } catch {
      payload.body = event.data.text().slice(0, 240);
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.title,
      renotify: false,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/reminders';
  // Enforce same-origin relative path to prevent open-redirect phishing
  const safePath = typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')
    ? rawUrl
    : '/reminders';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          if ('navigate' in client) client.navigate(safePath);
          return client.focus();
        }
      }
      return self.clients.openWindow(safePath);
    }),
  );
});
