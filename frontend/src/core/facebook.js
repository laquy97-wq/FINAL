/* Đăng nhập Facebook bằng Facebook SDK cho web. Cần SB.config.facebookAppId; tên miền của app phải được thêm trong cài đặt ứng dụng Facebook. */
(function () {
  var loading = null;
  function load() {
    if (loading) return loading;
    loading = new Promise(function (res, rej) {
      var id = SB.config.facebookAppId;
      if (!id) return rej(new Error(SB.t('Đăng nhập Facebook chưa được cấu hình. Thêm facebookAppId vào config.js.')));
      if (window.FB) return res(window.FB);
      window.fbAsyncInit = function () { window.FB.init({ appId: id, cookie: true, xfbml: false, version: 'v21.0' }); res(window.FB); };
      var s = document.createElement('script'); s.async = true; s.src = 'https://connect.facebook.net/en_US/sdk.js';
      s.onerror = function () { loading = null; rej(new Error(SB.t('Không tải được Facebook. Hãy kiểm tra kết nối mạng.'))); };
      document.head.appendChild(s);
    });
    loading.catch(function () { loading = null; });
    return loading;
  }
  SB.facebook = {
    /* tải trước để cửa sổ đăng nhập mở ngay khi bấm */
    preload: function () { if (SB.config.facebookAppId) load().catch(function () {}); },
    login: function () {
      return load().then(function (FB) {
        return new Promise(function (res, rej) {
          FB.login(function (r) {
            if (!r || !r.authResponse) return rej(new Error(SB.t('Bạn đã hủy đăng nhập Facebook.')));
            FB.api('/me', { fields: 'id,name,email' }, function (me) {
              if (!me || me.error || !me.id) return rej(new Error(SB.t('Không lấy được thông tin từ Facebook.')));
              res({ id: me.id, name: me.name || 'Facebook', email: me.email || '', token: r.authResponse.accessToken });
            });
          }, { scope: 'public_profile,email' });
        });
      });
    }
  };
})();
