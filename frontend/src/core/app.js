/* Lớp Screen, router (hash), phân quyền, khởi động. */
(function () {
  SB.screens = {};
  SB.draft = null;
  SB.Screen = class extends DCLogic {
    renderVals() { return {}; }
    load() {}
    unmount() {}
    /* chạy một lời gọi API; lỗi thì hiện thông báo */
    run(promise, then) { return promise.then((v) => { if (!this.__dead && then) then(v); }).catch((e) => SB.ui.toast(e.message || SB.t('Có lỗi xảy ra.'))); }
  };

  var PUBLIC = ['LanguagePick', 'Welcome', 'Login', 'Register', 'ForgotPassword', 'ResetPassword', 'Otp', 'LoginRequired', 'Offline', 'Help'];
  var GUEST = ['MainGuest', 'Search', 'SearchTyping', 'Filters', 'Map', 'Place', 'PostDetail', 'Profile', 'NoResults', 'Followers'];
  var SHEETS = ['LoginRequired', 'Filters', 'Comments', 'PostMenu', 'PostMenuOwn', 'Share', 'DeleteConfirm', 'BlockConfirm', 'LogoutConfirm'];
  var cur = null, view, stack = [];

  function parse() {
    var m = /^#\/(\w+)(?:\?(.*))?$/.exec(location.hash), params = {};
    if (m && m[2]) m[2].split('&').forEach(function (kv) { var p = kv.split('='); try { params[p[0]] = decodeURIComponent(p[1] || ''); } catch (e) {} });
    return { name: m ? m[1] : '', params: params };
  }
  function guard(name) {
    var authed = !!SB.me;
    if (!SB.templates[name]) return authed ? 'Main' : 'MainGuest';
    if (authed) return ['LanguagePick', 'Welcome', 'Login', 'Register', 'MainGuest', 'LoginRequired'].indexOf(name) >= 0 ? 'Main' : name;
    if (name === 'Main') return 'MainGuest';
    return PUBLIC.indexOf(name) >= 0 || GUEST.indexOf(name) >= 0 ? name : 'LoginRequired';
  }
  /* hướng chuyển cảnh của lần hiển thị kế tiếp: 'next' đi tới, 'prev' quay lại, 'fade' đổi tab */
  var motion = 'fade';
  function show() {
    var r = parse(), target = guard(r.name);
    if (target !== r.name) { swap(target); return show(); }
    var old = cur, wrap = document.createElement('div');
    if (old) { old.inst.__dead = true; old.inst.unmount(); old.wrap.remove(); }
    wrap.className = 'page ' + (SHEETS.indexOf(r.name) >= 0 ? 'up' : r.name === 'Capture' ? 'still' : motion);
    motion = 'fade';
    view.appendChild(wrap);
    var inst = SB.mountPage(r.name, wrap, r.params);
    cur = { inst: inst, wrap: wrap, name: r.name, params: r.params };
    inst.load(wrap);
    var dot = wrap.querySelector('.sb-dot');
    if (dot) { dot.hidden = true; SB.api.unreadCount().then(function (n) { dot.hidden = !(n && (n.count === undefined ? n : n.count)); }).catch(function () {}); }
  }

  /*
   * Ngăn xếp màn hình, đồng bộ với lịch sử trình duyệt (nút back của máy cũng dùng được):
   *  - "Quay lại / Đóng / Hủy" = lùi một bước, không bao giờ tạo thêm bước mới
   *  - đi tới màn đã nằm trong ngăn xếp = lùi về đó
   *  - các tab đáy: Khám phá là gốc, tab khác nằm ngay trên gốc
   *  - xong một luồng (đăng nhập, đăng bài, xóa) thì dựng lại ngăn xếp
   */
  var idx = 0, pending = null;
  var path = function () { return location.hash.replace(/^#\//, ''); };
  var nameOf = function (p) { return p.split('?')[0]; };
  var home = function () { return SB.me ? 'Main' : 'MainGuest'; };
  var TABS = ['Inbox', 'InboxEmpty', 'Notifications', 'Me'];
  /* menu/hộp chọn: đi tiếp từ đây thì thay thế nó, để back không quay lại menu */
  var PASSING = ['PostMenu', 'PostMenuOwn', 'NewMessage', 'LoginRequired', 'Posted'];
  /* hai đường dẫn cùng một trang (cùng bài, cùng người, cùng địa điểm) dù tham số phụ khác nhau */
  var samePage = function (p) {
    var n = nameOf(p), m = /[?&](id|q)=([^&]*)/.exec(p);
    return n === 'Map' || !m ? n : n + ':' + m[2];
  };

  /* nhớ các trang đã đi qua, để tải lại trang xong thì back vẫn đúng */
  function keep() { try { sessionStorage.setItem('sb-stack', JSON.stringify(stack)); } catch (e) {} }
  function push(p) { idx++; stack.length = idx; stack[idx] = p; keep(); history.pushState({ i: idx }, '', '#/' + p); }
  function swap(p) { stack[idx] = p; keep(); history.replaceState({ i: idx }, '', '#/' + p); }
  function apply(list) { idx = 0; stack = [list[0]]; history.replaceState({ i: 0 }, '', '#/' + list[0]); keep(); list.slice(1).forEach(push); show(); }
  function onPop() {
    /* đang mở bảng chọn: nút back chỉ đóng bảng, không rời màn hình */
    if (SB.overlay) {
      var close = SB.overlay; SB.overlay = null; close();
      if (history.state && history.state.i === idx - 1) { history.pushState({ i: idx }, '', '#/' + stack[idx]); return; }
    }
    if (pending) { var l = pending; pending = null; return apply(l); }
    if (history.state && history.state.i !== undefined) {
      motion = history.state.i < idx ? 'prev' : 'next';
      /* đóng một bảng trượt thì màn bên dưới chỉ hiện dần */
      if (cur && SHEETS.indexOf(cur.name) >= 0) motion = 'fade';
      idx = history.state.i; stack[idx] = path();
    }
    else { idx++; stack.length = idx; stack[idx] = path(); history.replaceState({ i: idx }, ''); }
    keep();
    show();
  }

  SB.router = {
    go: function (p) {
      var n = nameOf(p);
      if (n === 'Main' || n === 'MainGuest') return SB.router.reset([n]);
      if (TABS.indexOf(n) >= 0) return SB.router.reset([home(), p]);
      if (p === path()) return show();
      /* trang này đã nằm phía dưới thì lùi về đó, không chồng thêm bản nữa */
      for (var at = idx - 1; at >= 0; at--) {
        if (!stack[at] || samePage(stack[at]) !== samePage(p)) continue;
        if (stack[at] === p) return history.go(at - idx);
        return SB.router.reset(stack.slice(0, at).concat([p]));
      }
      if (cur && PASSING.indexOf(cur.name) >= 0) swap(p); else push(p);
      motion = 'next';
      show();
    },
    replace: function (p) { swap(p); show(); },
    back: function (fallback) { if (idx > 0) history.back(); else SB.router.replace(fallback || home()); },
    reset: function (list) { if (idx > 0) { pending = list; history.go(-idx); } else apply(list); },
    canBack: function () { return idx > 0; },
    /* bỏ khỏi lịch sử những trang không còn nữa (bài đã xóa/ẩn, người đã chặn) rồi quay về */
    leave: function (gone, next) {
      var kept = stack.slice(0, idx).filter(function (p) { return !gone(p) && PASSING.indexOf(nameOf(p)) < 0; });
      if (!kept.length) kept = [home()];
      SB.router.reset(next ? kept.concat([next]) : kept);
    },
    params: function () { return cur ? cur.params : {}; }
  };
  /* Back của vỏ APK (cử chỉ vuốt cạnh màn hình, nút back của máy): trả true nếu app đã tự xử lý, false nếu đang ở trang gốc để vỏ thoát app */
  SB.nativeBack = function () {
    if (SB.overlay) { var close = SB.overlay; SB.overlay = null; close(); return true; }
    if (idx > 0) { history.back(); return true; }
    return false;
  };
  var exitApp = function () {
    var w = window, cap = w.Capacitor && w.Capacitor.Plugins && w.Capacitor.Plugins.App;
    if (cap && cap.exitApp) return cap.exitApp();
    if (w.navigator && w.navigator.app && w.navigator.app.exitApp) return w.navigator.app.exitApp();
  };
  /* Cordova gửi sự kiện backbutton; Capacitor gửi backButton qua plugin App. Đã nghe sự kiện thì vỏ không tự thoát nữa, nên tự thoát khi ở trang gốc */
  document.addEventListener('backbutton', function (e) { if (e && e.preventDefault) e.preventDefault(); if (!SB.nativeBack()) exitApp(); }, false);
  (function hookCapacitor(n) {
    var cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (cap && cap.addListener) return cap.addListener('backButton', function () { if (!SB.nativeBack()) exitApp(); });
    if (n < 20 && window.Capacitor) setTimeout(function () { hookCapacitor(n + 1); }, 250);
  })(0);
  var isBack = function (a) {
    return a.hasAttribute('data-back');
  };
  /* tải lại người dùng hiện tại sau đăng nhập/đăng xuất/sửa hồ sơ */
  SB.refreshMe = function () { return SB.api.me().then(function (u) { SB.me = u; SB.push.sync(u); return u; }); };

  /* các màn mở "đè" lên một bài/người thì giữ nguyên tham số */
  var INHERIT = ['Report', 'BlockConfirm', 'DeleteConfirm', 'PostMenu', 'PostMenuOwn'];
  function onClick(e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || !view.contains(a)) return;
    var m = /^(\w+)(\?.*)?$/.exec(a.getAttribute('href'));
    if (!m) return;
    var handled = e.defaultPrevented;
    e.preventDefault();
    if (handled) return;
    if (isBack(a)) return SB.router.back(m[1]);
    SB.router.go(m[1] + (m[2] || (INHERIT.indexOf(m[1]) >= 0 ? SB.util.q(cur.params) : '')));
  }

  /* nhắc trong app (và thông báo của trình duyệt nếu đã bật) theo lựa chọn ở Cài đặt thông báo */
  var seen = {};
  function alertUser(text, push) {
    SB.ui.toast(text);
    if (push && !SB.push.active && window.Notification && Notification.permission === 'granted') try { new Notification('SnapBite', { body: text }); } catch (e) {}
  }
  function check() {
    if (!SB.me || !cur) return;
    var uid = SB.me.id;
    SB.api.getSettings().then(function (s) {
      if (s.notif[3]) SB.api.threads().then(function (list) {
        var t = list.filter(function (x) { return x.unread; })[0];
        if (t && t.at > (seen[uid] || 0) && cur.name !== 'Chat') { seen[uid] = t.at; alertUser(SB.t('Tin nhắn mới từ {name}', { name: t.user.name }), s.push); }
      });
      var here = SB.geo.last(), day = new Date().toDateString(), key = 'snapbite.suggest.' + uid;
      if (s.notif[4] && here) SB.api.feed('explore').then(function (posts) {
        var p = posts.filter(function (x) { var d = SB.util.km(here, x); return !x.mine && d != null && d < 2; })[0];
        try { if (p && localStorage.getItem(key) !== day) { localStorage.setItem(key, day); alertUser(SB.t('Gợi ý gần bạn: {name}', { name: SB.util.placeLabel(p) || p.caption }), s.push); } } catch (e) {}
      });
    }).catch(function () {});
  }

  SB.start = function () {
    setInterval(check, 8000);
    SB.localize(document.getElementById('sb-modal'));
    SB.theme.start();
    view = document.getElementById('sb-view');
    SB.api = SB.config.apiBaseUrl ? SB.httpApi(SB.config.apiBaseUrl) : SB.localApi();
    document.addEventListener('click', onClick);
    ['sb-mback', 'sb-mclose'].forEach(function (i) { document.getElementById(i).addEventListener('click', function () { document.getElementById('sb-modal').classList.remove('open'); }); });
    window.addEventListener('offline', function () { SB.router.go('Offline'); });
    SB.refreshMe().catch(function (e) { SB.me = null; SB.ui.toast(e.message); }).then(function () {
      window.addEventListener('popstate', onPop);
      idx = (history.state && history.state.i) || 0;
      if (history.state) try { stack = JSON.parse(sessionStorage.getItem('sb-stack')) || []; } catch (e) {}
      /* mở app mới (không phải tải lại giữa chừng): vào thẳng Khám phá, lần đầu thì qua trang chào mừng */
      var first = path(), fresh = !history.state;
      if (!first || (fresh && (first === 'Login' || first === 'Welcome' || first === 'LanguagePick'))) first = SB.me ? 'Main' : 'MainGuest';
      var welcomed = false; try { welcomed = !!localStorage.getItem('sb-welcomed'); } catch (e) { welcomed = false; }
      if (!SB.me && !welcomed && first === 'MainGuest') first = (function () { try { return localStorage.getItem('sb-langset'); } catch (e) { return '1'; } })() ? 'Welcome' : 'LanguagePick';
      /* mở thẳng vào một trang sâu (mở lại từ biểu tượng, tải lại trong phiên mới): dựng sẵn các trang phía trước để back không thoát app */
      var fn = nameOf(first), lead = [];
      /* Trợ giúp vừa là trang công khai vừa nằm trong Cài đặt: đã đăng nhập thì dựng đủ đường quay lại */
      if (fresh && SB.me && fn !== 'Main' && fn !== 'MainGuest' && (PUBLIC.indexOf(fn) < 0 || fn === 'Help')) {
        lead = ['Main'];
        if (['Settings', 'EditProfile', 'Saved', 'EditHistory'].indexOf(fn) >= 0) lead.push('Me');
        else if (['Privacy', 'NotifSettings', 'Blocked', 'DeleteAccount', 'CameraOff', 'LocationOff', 'Help', 'LogoutConfirm'].indexOf(fn) >= 0
          || (fn === 'VerifyAccount' && first.indexOf('from=signup') < 0)) lead.push('Me', 'Settings');
      }
      if (lead.length) return apply(lead.concat([first]));
      swap(first);
      show();
    });
  };
})();
