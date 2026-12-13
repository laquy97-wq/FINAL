/* Thông báo đẩy (chỉ khi chạy với máy chủ, qua https hoặc localhost). */
(function () {
  var synced = '';
  var supported = function () { return !!(SB.config.apiBaseUrl && navigator.serviceWorker && window.PushManager && window.Notification); };
  var key = function (s) { var raw = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); }); };
  var registration = function () { return navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; }); };

  SB.push = {
    active: false,
    supported: supported,
    /* iPhone chỉ cho thông báo đẩy khi app đã được thêm vào Màn hình chính */
    needsInstall: function () { return /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone; },
    enable: function () {
      return Promise.all([registration(), SB.api.pushKey()]).then(function (r) {
        var manager = r[0].pushManager;
        return manager.getSubscription().then(function (sub) {
          return sub || manager.subscribe({ userVisibleOnly: true, applicationServerKey: key(r[1].key) });
        });
      }).then(function (sub) { return SB.api.pushSubscribe(sub.endpoint, SB.lang); }).then(function () { SB.push.active = true; });
    },
    disable: function () {
      SB.push.active = false;
      return registration().then(function (r) { return r.pushManager.getSubscription(); }).then(function (sub) {
        if (sub) return SB.api.pushUnsubscribe(sub.endpoint).then(function () { return sub.unsubscribe(); });
      });
    },
    /* đăng nhập lại hoặc mở app: nối lại thiết bị nếu người dùng đã bật */
    sync: function (user) {
      if (!user) { synced = ''; SB.push.active = false; return; }
      if (!supported() || synced === user.id || Notification.permission !== 'granted') return;
      synced = user.id;
      SB.api.getSettings().then(function (s) { if (s.push) return SB.push.enable(); }).catch(function () { synced = ''; });
    }
  };
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data && e.data.sbOpen) SB.router.go(e.data.sbOpen);
  });
})();
