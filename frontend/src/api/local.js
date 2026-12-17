/*
 * API cục bộ: cùng chữ ký với api/http.js nhưng dữ liệu nằm trong IndexedDB trên máy này.
 * Bắt đầu hoàn toàn trống. Chỉ dùng để phát triển/chạy thử, KHÔNG phải nơi bảo mật tài khoản thật.
 */
(function () {
  var blank = function () { return { users: [], posts: [], comments: [], messages: [], notifications: [], reports: [], session: null }; };
  var db = null, idb = null, pending = null, reset = null, phoneP = null;
  var code = function () { var a = new Uint32Array(1); crypto.getRandomValues(a); return String(100000 + a[0] % 900000); };

  function open() {
    return new Promise(function (res) {
      try {
        var r = indexedDB.open('snapbite', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
        r.onsuccess = function () { idb = r.result; var g = idb.transaction('kv').objectStore('kv').get('db'); g.onsuccess = function () { res(g.result || blank()); }; g.onerror = function () { res(blank()); }; };
        r.onerror = function () { res(blank()); };
      } catch (e) { res(blank()); }
    });
  }
  function save() { if (idb) try { idb.transaction('kv', 'readwrite').objectStore('kv').put(db, 'db'); } catch (e) {} }
  var id = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var fail = function (m) { throw new Error(m); };
  var has = function (a, x) { return a.indexOf(x) >= 0; };
  var flip = function (a, x) { var i = a.indexOf(x); if (i >= 0) a.splice(i, 1); else a.push(x); return i < 0; };
  var user = function (uid) { return db.users.filter(function (u) { return u.id === uid; })[0]; };
  var me = function () { return db.session ? user(db.session) : null; };
  var need = function () { return me() || fail(SB.t('Bạn cần đăng nhập.')); };
  var post = function (pid) { return db.posts.filter(function (p) { return p.id === pid; })[0]; };
  /* số điện thoại lưu dạng +<mã vùng><số>; tài khoản tạo trước đây không có mã vùng được hiểu là +84 */
  var norm = function (method, s) {
    s = String(s).trim();
    if (method !== 'phone') return s.toLowerCase();
    return s.charAt(0) === '+' ? '+' + s.replace(/\D/g, '') : '+84' + s.replace(/\D/g, '').replace(/^0/, '');
  };
  var find = function (method, ident) { return db.users.filter(function (u) { return u.method === method && norm(method, u.ident) === norm(method, ident); })[0]; };
  var hidden = function (uid) { var m = me(); return !!m && (has(m.blocked, uid) || has((user(uid) || { blocked: [] }).blocked, m.id)); };
  function hash(s) {
    if (!(window.crypto && crypto.subtle)) return Promise.reject(new Error(SB.t('Hãy mở ứng dụng qua https hoặc localhost.')));
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
  }
  function slug(name) {
    var base = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'user';
    var h = base, n = 1; while (db.users.some(function (u) { return u.handle === h; })) h = base + (++n);
    return h;
  }
  function pubUser(u) {
    var m = me();
    return { id: u.id, name: u.name, handle: u.handle, bio: u.bio, avatar: u.avatar, cover: u.cover, method: m && m.id === u.id ? u.method : undefined,
      phone: m && m.id === u.id ? (u.phone || (u.method === 'phone' ? u.ident : '')) : undefined, verified: m && m.id === u.id ? !!(u.verified || u.method === 'phone') : undefined,
      postCount: db.posts.filter(function (p) { return p.authorId === u.id; }).length, followingCount: u.following.length,
      followerCount: db.users.filter(function (x) { return has(x.following, u.id); }).length,
      isMe: !!m && m.id === u.id, isFollowing: !!m && has(m.following, u.id) };
  }
  /* quyền riêng tư vị trí được áp dụng ở đây (máy chủ thật cũng phải làm vậy) */
  function pubPost(p) {
    var m = me(), mine = !!m && m.id === p.authorId;
    var o = { id: p.id, author: pubUser(user(p.authorId)), photos: p.photos, score: p.score, caption: p.caption, place: p.place, address: p.address, area: p.area, lat: p.lat, lng: p.lng, locVis: p.locVis, sponsored: p.sponsored, createdAt: p.createdAt,
      likeCount: p.likes.length, commentCount: db.comments.filter(function (c) { return c.postId === p.id; }).length,
      liked: !!m && has(p.likes, m.id), saved: !!m && !!m.saved[p.id], want: !!m && !!m.saved[p.id] && !(m.saved[p.id].want === false && m.saved[p.id].wantSet), mine: mine };
    if (!mine && p.locVis === 1) { o.place = p.area || ''; o.address = ''; o.lat = o.lng = null; }
    if (!mine && p.locVis === 2) { o.place = o.address = o.area = ''; o.lat = o.lng = null; }
    return o;
  }
  function visible() { var m = me(); return db.posts.filter(function (p) { return !hidden(p.authorId) && !(m && has(m.hidden, p.id)); }).sort(function (a, b) { return b.createdAt - a.createdAt; }); }
  var PREF = { like: 0, save: 0, comment: 1, follow: 2 };
  function notify(to, type, data) {
    var m = me(); if (!m || to === m.id) return;
    if (user(to).settings.notif[PREF[type]] === false) return;
    db.notifications.push(Object.assign({ id: id(), to: to, from: m.id, type: type, at: Date.now(), read: false }, data));
  }
  function canMessage(to) {
    var m = me(), u = user(to) || fail(SB.t('Không tìm thấy người dùng.'));
    if (hidden(to)) return false;
    return u.settings.msg === 0 || (u.settings.msg === 1 && has(u.following, m.id));
  }

  function social(field, method, f) {
    var u = db.users.filter(function (x) { return x[field] === f.id; })[0], isNew = false;
    if (!u && f.email) { u = find('email', f.email); if (u) u[field] = f.id; }
    if (!u) {
      isNew = true;
      u = { id: id(), name: String(f.name || method).trim(), handle: slug(f.name || method), bio: '', avatar: '', cover: '', method: f.email ? 'email' : method, ident: f.email ? norm('email', f.email) : f.id, pass: '', following: [], blocked: [], hidden: [], saved: {},
        settings: { loc: 0, msg: 0, push: false, notif: [true, true, true, true, false] } };
      u[field] = f.id; db.users.push(u);
    }
    db.session = u.id; save(); return { isNew: isNew };
  }

  var impl = {
    me: function () { return me() ? pubUser(me()) : null; },
    register: function (d) {
      if (find(d.method, d.ident)) fail(SB.t('Tài khoản này đã đăng ký. Hãy đăng nhập.'));
      return hash(d.password).then(function (h) {
        var u = { id: id(), name: d.name.trim(), handle: slug(d.name), bio: '', avatar: '', cover: '', method: d.method, ident: norm(d.method, d.ident), pass: h, following: [], blocked: [], hidden: [], saved: {},
          settings: { loc: 0, msg: 0, push: false, notif: [true, true, true, true, false] } };
        pending = { user: u, code: code() }; return { needsOtp: true, code: pending.code };
      });
    },
    verifyOtp: function (c) {
      if (!pending) fail(SB.t('Phiên đăng ký đã hết. Hãy đăng ký lại.'));
      if (c !== pending.code) fail(SB.t('Mã chưa đúng.'));
      db.users.push(pending.user); db.session = pending.user.id; pending = null; save();
    },
    resendOtp: function () { if (!pending) fail(SB.t('Phiên đăng ký đã hết. Hãy đăng ký lại.')); pending.code = code(); return { code: pending.code }; },
    /* Facebook/Google: máy chủ thật sẽ kiểm tra accessToken; chế độ cục bộ tin thông tin trả về từ SDK */
    loginFacebook: function (f) { return social('fbId', 'facebook', f); },
    loginGoogle: function (f) { return social('googleId', 'google', f); },
    requestPhone: function (phone) {
      var m = need(), p = norm('phone', phone);
      if (db.users.some(function (u) { return u.id !== m.id && ((u.verified && u.phone === p) || (u.method === 'phone' && norm('phone', u.ident) === p)); })) fail(SB.t('Số điện thoại này đã dùng cho tài khoản khác.'));
      phoneP = { id: m.id, phone: p, code: code() }; return { code: phoneP.code };
    },
    verifyPhone: function (c) {
      var m = need(); if (!phoneP || phoneP.id !== m.id) fail(SB.t('Phiên xác minh đã hết. Hãy gửi mã lại.'));
      if (c !== phoneP.code) fail(SB.t('Mã chưa đúng.'));
      m.phone = phoneP.phone; m.verified = true; phoneP = null; save();
    },
    login: function (method, ident, password) {
      var u = find(method, ident);
      return hash(password).then(function (h) { if (!u || !u.pass || u.pass !== h) fail(SB.t('Thông tin đăng nhập chưa đúng.')); db.session = u.id; save(); });
    },
    requestReset: function (method, ident) {
      var u = find(method, ident); if (!u) fail(SB.t('Không tìm thấy tài khoản này.'));
      reset = { id: u.id, code: code() }; return { code: reset.code };
    },
    resetPassword: function (c, password) {
      if (!reset || c !== reset.code) fail(SB.t('Mã chưa đúng hoặc đã hết hạn.'));
      return hash(password).then(function (h) { user(reset.id).pass = h; reset = null; save(); });
    },
    logout: function () { db.session = null; save(); },
    deleteAccount: function () {
      var m = need(), mine = db.posts.filter(function (p) { return p.authorId === m.id; }).map(function (p) { return p.id; });
      db.posts = db.posts.filter(function (p) { return p.authorId !== m.id; });
      db.posts.forEach(function (p) { p.likes = p.likes.filter(function (x) { return x !== m.id; }); });
      db.comments = db.comments.filter(function (c) { return c.authorId !== m.id && !has(mine, c.postId); });
      db.messages = db.messages.filter(function (x) { return x.from !== m.id && x.to !== m.id; });
      db.notifications = db.notifications.filter(function (x) { return x.from !== m.id && x.to !== m.id; });
      db.users = db.users.filter(function (u) { return u.id !== m.id; });
      db.users.forEach(function (u) { u.following = u.following.filter(function (x) { return x !== m.id; }); u.blocked = u.blocked.filter(function (x) { return x !== m.id; }); });
      db.session = null; save();
    },
    updateMe: function (patch) {
      var m = need();
      if (patch.handle !== undefined && db.users.some(function (u) { return u.id !== m.id && u.handle === patch.handle; })) fail(SB.t('ID này đã có người dùng.'));
      ['name', 'handle', 'bio', 'avatar', 'cover'].forEach(function (k) { if (patch[k] !== undefined) m[k] = patch[k]; }); save();
    },
    getUser: function (uid) { var u = user(uid); if (!u || hidden(uid)) fail(SB.t('Không tìm thấy người dùng.')); return pubUser(u); },
    followers: function (uid) { return db.users.filter(function (u) { return has(u.following, uid) && !hidden(u.id); }).map(pubUser); },
    following: function (uid) { return (user(uid) || { following: [] }).following.map(user).filter(function (u) { return u && !hidden(u.id); }).map(pubUser); },
    searchUsers: function (q) { q = (q || '').toLowerCase(); var m = me(); return db.users.filter(function (u) { return (!m || u.id !== m.id) && !hidden(u.id) && (u.name + ' ' + u.handle).toLowerCase().indexOf(q) >= 0; }).slice(0, 30).map(pubUser); },
    toggleFollow: function (uid) { var m = need(); if (uid === m.id) return false; var on = flip(m.following, uid); if (on) notify(uid, 'follow'); save(); return on; },
    block: function (uid) { var m = need(), u = user(uid); if (!has(m.blocked, uid)) m.blocked.push(uid); m.following = m.following.filter(function (x) { return x !== uid; }); u.following = u.following.filter(function (x) { return x !== m.id; }); save(); },
    unblock: function (uid) { var m = need(); m.blocked = m.blocked.filter(function (x) { return x !== uid; }); save(); },
    blocked: function () { return need().blocked.map(user).filter(Boolean).map(pubUser); },

    feed: function (tab) { var m = me(); return visible().filter(function (p) { return tab !== 'following' || (m && has(m.following, p.authorId)); }).slice(0, 50).map(pubPost); },
    getPost: function (pid) { var p = post(pid); if (!p || hidden(p.authorId)) fail(SB.t('Bài đăng không còn tồn tại.')); return pubPost(p); },
    userPosts: function (uid) { return visible().filter(function (p) { return p.authorId === uid; }).map(pubPost); },
    searchPosts: function (f) {
      var q = (f.q || '').toLowerCase();
      return visible().map(pubPost).filter(function (p) {
        return (!q || (p.caption + ' ' + p.place + ' ' + p.address + ' ' + p.area).toLowerCase().indexOf(q) >= 0) && (!f.minScore || p.score >= f.minScore) && (!f.pinned || p.lat != null) && (!f.place || SB.util.placeLabel(p) === f.place);
      });
    },
    createPost: function (d) {
      var m = need(); if (!d.photos || !d.photos.length) fail(SB.t('Hãy chụp ít nhất 1 ảnh.'));
      var p = Object.assign({}, d, { id: id(), authorId: m.id, createdAt: Date.now(), likes: [] }); db.posts.push(p); save(); return pubPost(p);
    },
    updatePost: function (pid, d) { var p = post(pid); if (!p || p.authorId !== need().id) fail(SB.t('Không sửa được bài này.')); Object.assign(p, d); save(); return pubPost(p); },
    deletePost: function (pid) {
      var p = post(pid); if (!p || p.authorId !== need().id) fail(SB.t('Không xóa được bài này.'));
      db.posts = db.posts.filter(function (x) { return x.id !== pid; }); db.comments = db.comments.filter(function (c) { return c.postId !== pid; }); db.notifications = db.notifications.filter(function (n) { return n.postId !== pid; }); db.users.forEach(function (u) { delete u.saved[pid]; }); save();
    },
    toggleLike: function (pid) { var m = need(), p = post(pid), on = flip(p.likes, m.id); if (on) notify(p.authorId, 'like', { postId: pid }); save(); return on; },
    toggleSave: function (pid) { var m = need(); if (m.saved[pid]) delete m.saved[pid]; else { m.saved[pid] = { want: true, at: Date.now() }; notify(post(pid).authorId, 'save', { postId: pid }); } save(); return !!m.saved[pid]; },
    toggleWant: function (pid) { var s = need().saved[pid]; if (s) { s.want = (s.want === false && s.wantSet); s.wantSet = true; save(); } },
    saved: function () { var m = need(); return visible().filter(function (p) { return m.saved[p.id]; }).map(pubPost); },
    toggleSavePlace: function (name, loc) {
      var m = need(), list = impl.savedPlaces(), rest = list.filter(function (x) { return x.name !== name; }), on = rest.length === list.length;
      if (on) rest.unshift({ name: name, lat: loc ? loc.lat : null, lng: loc ? loc.lng : null });
      m.places = rest; save(); return on;
    },
    savedPlaces: function () { return (need().places || []).map(function (x) { return typeof x === 'string' ? { name: x, lat: null, lng: null } : x; }); },
    hidePost: function (pid) { var m = need(); if (!has(m.hidden, pid)) m.hidden.push(pid); save(); },
    report: function (type, targetId, reason) { db.reports.push({ by: need().id, type: type, targetId: targetId, reason: reason, at: Date.now() }); if (type === 'post') impl.hidePost(targetId); save(); },

    comments: function (pid) {
      var m = me(), p = post(pid); if (!p) return [];
      return db.comments.filter(function (c) { return c.postId === pid && !hidden(c.authorId); }).map(function (c) {
        return { id: c.id, parentId: c.parentId, replyTo: c.replyTo, text: c.text, createdAt: c.at, edited: c.edited, author: pubUser(user(c.authorId)), likeCount: c.likes.length, liked: !!m && has(c.likes, m.id), mine: !!m && c.authorId === m.id, byOwner: c.authorId === p.authorId };
      });
    },
    addComment: function (pid, text, parentId, replyTo) { var m = need(); db.comments.push({ id: id(), postId: pid, authorId: m.id, text: text, parentId: parentId || null, replyTo: replyTo || '', at: Date.now(), likes: [] }); notify(post(pid).authorId, 'comment', { postId: pid, text: text }); save(); },
    editComment: function (cid, text) { var m = need(); db.comments.forEach(function (c) { if (c.id === cid && c.authorId === m.id) { c.text = text; c.edited = true; } }); save(); },
    deleteComment: function (cid) { var m = need(); db.comments = db.comments.filter(function (c) { return !((c.id === cid && c.authorId === m.id) || c.parentId === cid); }); save(); },
    toggleCommentLike: function (cid) { var m = need(); db.comments.forEach(function (c) { if (c.id === cid) flip(c.likes, m.id); }); save(); },

    threads: function () {
      var m = need(), by = {};
      db.messages.forEach(function (x) { if (x.from === m.id || x.to === m.id) by[x.from === m.id ? x.to : x.from] = x; });
      return Object.keys(by).filter(function (u) { return user(u) && !hidden(u); }).map(function (u) { var x = by[u]; return { user: pubUser(user(u)), last: x.text || SB.t('Đã gửi một món'), at: x.at, unread: x.to === m.id && !x.read }; }).sort(function (a, b) { return b.at - a.at; });
    },
    messages: function (uid) {
      var m = need();
      var list = db.messages.filter(function (x) { return (x.from === m.id && x.to === uid) || (x.to === m.id && x.from === uid); });
      list.forEach(function (x) { if (x.to === m.id) x.read = true; }); save();
      return list.map(function (x) { var p = x.postId && post(x.postId); return { id: x.id, mine: x.from === m.id, text: x.text, createdAt: x.at, read: x.read, post: p && !hidden(p.authorId) ? pubPost(p) : null }; });
    },
    sendMessage: function (uid, d) { var m = need(); if (!canMessage(uid)) fail(SB.t('Người này không nhận tin nhắn từ bạn.')); db.messages.push({ id: id(), from: m.id, to: uid, text: d.text || '', postId: d.postId || null, at: Date.now(), read: false }); save(); },

    notifications: function () {
      var m = need();
      return db.notifications.filter(function (n) { return n.to === m.id && user(n.from) && !hidden(n.from); }).reverse().slice(0, 50).map(function (n) { return { type: n.type, from: pubUser(user(n.from)), postId: n.postId, text: n.text, createdAt: n.at, read: n.read }; });
    },
    readNotifications: function () { var m = need(); db.notifications.forEach(function (n) { if (n.to === m.id) n.read = true; }); save(); },
    unreadCount: function () { var m = me(); return m ? db.notifications.filter(function (n) { return n.to === m.id && !n.read; }).length : 0; },
    getSettings: function () { return JSON.parse(JSON.stringify(need().settings)); },
    saveSettings: function (patch) { Object.assign(need().settings, patch); save(); }
  };

  SB.localApi = function () {
    var ready = open().then(function (d) { db = d; });
    var api = {};
    Object.keys(impl).forEach(function (k) { api[k] = function () { var a = arguments; return ready.then(function () { return impl[k].apply(null, a); }); }; });
    return api;
  };
})();
