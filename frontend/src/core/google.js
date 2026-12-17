/* Đăng nhập Google bằng Google Identity Services (OAuth token). Cần SB.config.googleClientId; tên miền của app phải nằm trong "Authorized JavaScript origins". */
(function () {
  var loading = null;
  function load() {
    if (loading) return loading;
    loading = new Promise(function (res, rej) {
      if (!SB.config.googleClientId) return rej(new Error(SB.t('Đăng nhập Google chưa được cấu hình. Thêm googleClientId vào config.js.')));
      if (window.google && window.google.accounts && window.google.accounts.oauth2) return res(window.google);
      var s = document.createElement('script'); s.async = true; s.src = 'https://accounts.google.com/gsi/client';
      s.onload = function () { res(window.google); };
      s.onerror = function () { loading = null; rej(new Error(SB.t('Không tải được Google. Hãy kiểm tra kết nối mạng.'))); };
      document.head.appendChild(s);
    });
    loading.catch(function () { loading = null; });
    return loading;
  }
  SB.google = {
    preload: function () { if (SB.config.googleClientId) load().catch(function () {}); },
    login: function () {
      return load().then(function (g) {
        return new Promise(function (res, rej) {
          var client = g.accounts.oauth2.initTokenClient({
            client_id: SB.config.googleClientId, scope: 'openid email profile',
            callback: function (r) {
              if (!r || r.error || !r.access_token) return rej(new Error(SB.t('Bạn đã hủy đăng nhập Google.')));
              fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + r.access_token } })
                .then(function (x) { return x.json(); })
                .then(function (me) { if (!me || !me.sub) throw new Error('x'); res({ id: me.sub, name: me.name || 'Google', email: me.email || '', token: r.access_token }); })
                .catch(function () { rej(new Error(SB.t('Không lấy được thông tin từ Google.'))); });
            },
            error_callback: function () { rej(new Error(SB.t('Bạn đã hủy đăng nhập Google.'))); }
          });
          client.requestAccessToken();
        });
      });
    }
  };
})();
