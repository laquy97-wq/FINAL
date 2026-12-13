// Service worker: nhận gói đẩy, hỏi máy chủ nội dung rồi hiện thông báo.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const res = await fetch('/v1/push/pending', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint })
      });
      if (res.ok) data = await res.json();
    } catch (e) { /* mất mạng: hiện thông báo chung */ }
    // Trình duyệt bắt buộc mỗi gói đẩy phải hiện một thông báo.
    await self.registration.showNotification('SnapBite', {
      body: data ? data.body : '🔔', tag: data ? data.tag : 'snapbite', icon: '/icon-192.png', data: { url: data ? data.url : 'Notifications' }
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data.url;
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open) { open.postMessage({ sbOpen: url }); return open.focus(); }
    return self.clients.openWindow('/#/' + url);
  })());
});
