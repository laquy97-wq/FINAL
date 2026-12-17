/* Camera, vị trí và các tiện ích giao diện. */
(function () {
  var stream = null, toastT, pos = null;
  /* Trạng thái quyền: nhớ kết quả lần gần nhất để máy không hỗ trợ permissions.query (iPhone) vẫn hiện đúng */
  SB.perm = {
    /* trạng thái quyền Android qua plugin Camera / Geolocation; null nếu không có plugin */
    askNative: function (key) {
      var P = (window.Capacitor && window.Capacitor.Plugins) || {}, ok = function (v) { return v === 'granted' ? 'granted' : v === 'denied' ? 'denied' : 'prompt'; };
      if (key === 'cam' && P.Camera && P.Camera.checkPermissions) return P.Camera.checkPermissions().then(function (r) { return ok(r.camera); });
      if (key === 'loc' && P.Geolocation && P.Geolocation.checkPermissions) return P.Geolocation.checkPermissions().then(function (r) { return r.location === 'granted' || r.coarseLocation === 'granted' ? 'granted' : ok(r.location); });
      return null;
    },
    native: function () { return !!(window.Capacitor && (!window.Capacitor.isNativePlatform || window.Capacitor.isNativePlatform())) || /; wv\)/.test(navigator.userAgent); },
    mark: function (key, st) { try { localStorage.setItem('sb-perm-' + key, st); } catch (e) {} },
    mem: function (key) { try { return localStorage.getItem('sb-perm-' + key) || 'prompt'; } catch (e) { return 'prompt'; } },
    /* cb(state) được gọi ngay khi đọc xong và mỗi khi quyền đổi; trả về hàm hủy */
    watch: function (name, key, cb) {
      var off = false, st = null, run = function () {
        /* APK: hỏi thẳng Android qua plugin Capacitor (WebView không báo đúng quyền). Thiếu plugin thì dùng cách dưới. */
        var nat = SB.perm.askNative(key);
        if (nat) return nat.then(function (v) { SB.perm.mark(key, v); if (!off) cb(v); }, function () { if (!off) fallback(); });
        fallback();
      }, fallback = function () {
        if (!navigator.permissions || !navigator.permissions.query) return cb(SB.perm.mem(key));
        navigator.permissions.query({ name: name }).then(function (r) {
          if (off) return; st = r;
          var apply = function () {
            /* WebView của app (APK) luôn trả 'prompt' dù Android đã cấp quyền: giữ trạng thái "đã cho phép" đã ghi nhớ, chỉ đổi khi máy báo bị chặn */
            var st = r.state === 'prompt' && SB.perm.native() && SB.perm.mem(key) === 'granted' ? 'granted' : r.state;
            SB.perm.mark(key, st); if (!off) cb(st);
          };
          r.onchange = apply; apply();
        }, function () { if (!off) cb(SB.perm.mem(key)); });
      };
      var vis = function () { if (!document.hidden) run(); };
      document.addEventListener('visibilitychange', vis); window.addEventListener('focus', vis); run();
      return function () { off = true; if (st) st.onchange = null; document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', vis); };
    }
  };
  SB.camera = {
    start: function (video, front) {
      SB.camera.stop();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('unsupported'));
      var ticket = SB.camera._ticket = (SB.camera._ticket || 0) + 1;
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1440 } }, audio: false }).then(function (s) {
        SB.perm.mark('cam', 'granted');
        if (ticket !== SB.camera._ticket) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        stream = s;
        /* iPhone chỉ phát ngay trong trang khi các thuộc tính này được đặt trước khi gán nguồn */
        video.muted = video.defaultMuted = true; video.playsInline = true; video.autoplay = true;
        video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
        video.srcObject = s;
        /* đã có quyền camera nhưng máy không tự phát (ví dụ chế độ nguồn điện thấp): cần một lần chạm */
        return video.play().then(function () { return 'playing'; }, function () { return 'tap'; });
      });
    },
    stop: function () { SB.camera._ticket = (SB.camera._ticket || 0) + 1; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; },
    /* luồng camera đang mở (cho core/live.js) */
    stream: function () { return stream; },
    /* chụp khung hình hiện tại, cắt vuông -> dataURL JPEG */
    snap: function (video, mirror) {
      var side = Math.min(video.videoWidth, video.videoHeight); if (!side) return null;
      var out = Math.min(1080, side), c = document.createElement('canvas'); c.width = c.height = out;
      var g = c.getContext('2d'); if (mirror) { g.translate(out, 0); g.scale(-1, 1); }
      g.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, out, out);
      return c.toDataURL('image/jpeg', 0.82);
    }
  };
  /* Vì sao camera không mở được, nói bằng lời người dùng hiểu */
  SB.camera.reason = function (e) {
    if (window.self !== window.top) return SB.t('Bạn đang mở trong khung xem trước, khung này chặn camera. Hãy tải file về rồi mở bằng Chrome hoặc Safari, hoặc đưa lên hosting https.');
    if (!window.isSecureContext) return SB.t('Muốn xem trực tiếp trong app cần địa chỉ https; địa chỉ này đang bị trình duyệt chặn camera.');
    var n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return SB.t('Bạn hoặc trình duyệt đang chặn quyền camera. Bấm biểu tượng ổ khóa cạnh địa chỉ trang, cho phép Camera, rồi thử lại.');
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return SB.t('Không tìm thấy camera trên thiết bị này.');
    if (n === 'NotReadableError') return SB.t('Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.');
    return SB.t('Muốn xem trực tiếp trong app, hãy mở bằng Safari hoặc Chrome từ một địa chỉ https.');
  };
  /* Dự phòng cho điện thoại: mở app camera của máy. Chỉ nhận ảnh vừa chụp. */
  SB.camera.canNative = function () { return window.matchMedia('(pointer: coarse)').matches; };
  SB.camera.native = function (front, done) {
    var i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', front ? 'user' : 'environment'); i.hidden = true; i.id = 'sb-native';
    i.onchange = function () {
      var f = i.files[0]; i.remove(); if (!f) return;
      if (Date.now() - f.lastModified > 120000) return SB.ui.toast(SB.t('Chỉ nhận ảnh vừa chụp, không dùng ảnh cũ.'));
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var side = Math.min(im.width, im.height), out = Math.min(1080, side), c = document.createElement('canvas'); c.width = c.height = out;
        c.getContext('2d').drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, out, out);
        URL.revokeObjectURL(url); done(c.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = function () { SB.ui.toast(SB.t('Không đọc được ảnh vừa chụp.')); };
      im.src = url;
    };
    var old = document.getElementById('sb-native'); if (old) old.remove();
    document.body.appendChild(i); i.click();
  };
  SB.geo = {
    last: function () { return pos; },
    /* theo dõi vị trí, trả về hàm dừng */
    watch: function (cb) {
      if (!navigator.geolocation || !navigator.geolocation.watchPosition) return function () {};
      var id = navigator.geolocation.watchPosition(function (p) {
        var next = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) };
        if (!pos || pos.lat !== next.lat || pos.lng !== next.lng) { pos = next; cb(pos); }
      }, function () {}, { enableHighAccuracy: true });
      return function () { navigator.geolocation.clearWatch(id); };
    },
    get: function () {
      return new Promise(function (res, rej) {
        if (!navigator.geolocation) return rej(new Error('unsupported'));
        navigator.geolocation.getCurrentPosition(function (p) { SB.perm.mark('loc', 'granted'); pos = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) }; res(pos); }, function (e) { if (e && e.code === 1) SB.perm.mark('loc', 'denied'); rej(e); }, { enableHighAccuracy: true, timeout: 10000 });
      });
    }
  };
  var DOCS = {
    terms: [SB.t('Điều khoản sử dụng'), [SB.t('Chỉ đăng ảnh chụp bằng camera trong SnapBite.'), SB.t('Điểm 1.0 đến 10.0 là của món bạn vừa ăn. Món được mời hoặc tài trợ phải khai báo.'), SB.t('Không quấy rối, spam hay đăng nội dung phản cảm.'), SB.t('Bạn có thể sửa, xóa bài hoặc xóa tài khoản bất cứ lúc nào.')]],
    privacy: [SB.t('Chính sách quyền riêng tư'), [SB.t('Vị trí chỉ được dùng khi bạn cho phép; bạn chọn hiện tên, khu vực hoặc ẩn.'), SB.t('Camera chỉ dùng để chụp ảnh trong ứng dụng.'), SB.t('Bạn có thể chặn người dùng, báo cáo nội dung và xóa tài khoản trong Cài đặt.')]]
  };
  var el = function (id) { return document.getElementById(id); };
  SB.ui = {
    /* mã chỉ có ở chế độ cục bộ; máy chủ thật không bao giờ trả mã về trình duyệt */
    code: function (res) {
      if (!res || !res.code) return;
      document.getElementById('sb-mtitle').textContent = SB.t('Mã xác thực của bạn');
      document.getElementById('sb-mbody').textContent = res.code + ' — ' + SB.t(SB.config.apiBaseUrl ? 'hiện ở đây vì máy chủ đang ở chế độ thử.' : 'hiện ở đây vì app chưa có máy chủ gửi SMS hoặc email.');
      document.getElementById('sb-modal').classList.add('open');
    },
    /* chọn ảnh từ thư viện rồi tự căn khung cắt theo tỉ lệ ratio (rộng/cao) */
    pickImage: function (ratio, width, done) {
      var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true; i.id = 'sb-pick';
      i.onchange = function () {
        var f = i.files[0]; i.remove(); if (!f) return;
        var url = URL.createObjectURL(f), im = new Image();
        im.onload = function () {
          var avatar = ratio === 1;
          SB.crop(im, { ratio: ratio, width: width, round: avatar, title: avatar ? SB.t('Cắt ảnh đại diện') : SB.t('Cắt ảnh bìa') }, done);
        };
        im.onerror = function () { URL.revokeObjectURL(url); SB.ui.toast(SB.t('Không đọc được ảnh này, hãy chọn ảnh JPG hoặc PNG.')); };
        im.src = url;
      };
      var old = document.getElementById('sb-pick'); if (old) old.remove();
      document.body.appendChild(i); i.click();
    },
    toast: function (msg) {
      clearTimeout(toastT); var t = el('sb-toast'); t.textContent = '';
      var s = document.createElement('span'); s.textContent = msg; t.appendChild(s);
      toastT = setTimeout(function () { t.textContent = ''; }, 2600);
    },
    doc: function (k) {
      el('sb-mtitle').textContent = DOCS[k][0]; var b = el('sb-mbody'); b.textContent = '';
      DOCS[k][1].forEach(function (x) { var p = document.createElement('p'); p.textContent = x; b.appendChild(p); });
      el('sb-modal').classList.add('open');
    },
    copy: function (text) {
      var ok = function () { SB.ui.toast(SB.t('Đã sao chép liên kết')); };
      var fallback = function () { var a = document.createElement('textarea'); a.value = text; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); ok(); };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
    },
    postUrl: function (id) { return location.href.split('#')[0] + '#/PostDetail?id=' + encodeURIComponent(id); }
  };
})();

/* iOS chỉ áp dụng hiệu ứng :active khi trang có lắng nghe chạm */
document.addEventListener('touchstart', function () {}, { passive: true });
/* tim, lưu: biểu tượng nảy nhẹ khi bấm */
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-pop]');
  var icon = b && b.querySelector('svg');
  if (!icon || !icon.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  icon.animate([{ scale: 1 }, { scale: 1.35 }, { scale: 0.92 }, { scale: 1 }], { duration: 360, easing: 'ease-out' });
}, true);

/* nút chỉ đường của bài không ghim vị trí: chặn trước khi router xử lý */
document.addEventListener('click', function (e) {
  if (!e.target.closest || !e.target.closest('[data-nomap="true"]')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  SB.ui.toast(SB.t('Bài này không ghim vị trí'));
}, true);

/* chạm vùng tối ngoài bảng popup = nút quay lại */
document.addEventListener('click', function (e) {
  var t = e.target;
  if (t && t.nodeType === 1 && t.matches('.page > div > div[style*="inset:0"][style*="rgba(0,0,0"]') && !t.firstElementChild) { e.preventDefault(); SB.router.back(); }
});
