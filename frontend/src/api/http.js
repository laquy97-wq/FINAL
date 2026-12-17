/*
 * API qua máy chủ thật. Dùng khi SB.config.apiBaseUrl khác rỗng.
 * Mỗi dòng: tên hàm -> [HTTP method, đường dẫn, hàm tạo body/query]. Đây cũng là "hợp đồng" cho backend.
 * Phản hồi JSON phải cùng hình dạng với api/local.js (xem pubUser, pubPost).
 */
(function () {
  var e = encodeURIComponent;
  var ROUTES = {
    me: ['GET', '/me'],
    register: ['POST', '/auth/register', function (d) { return d; }],
    verifyOtp: ['POST', '/auth/verify-otp', function (code) { return { code: code }; }],
    resendOtp: ['POST', '/auth/resend-otp'],
    loginFacebook: ['POST', '/auth/facebook', function (f) { return { accessToken: f.token }; }],
    loginGoogle: ['POST', '/auth/google', function (f) { return { accessToken: f.token }; }],
    requestPhone: ['POST', '/account/phone/request', function (phone) { return { phone: phone }; }],
    verifyPhone: ['POST', '/account/phone/verify', function (code) { return { code: code }; }],
    login: ['POST', '/auth/login', function (method, ident, password) { return { method: method, ident: ident, password: password }; }],
    requestReset: ['POST', '/auth/request-reset', function (method, ident) { return { method: method, ident: ident }; }],
    resetPassword: ['POST', '/auth/reset-password', function (code, password) { return { code: code, password: password }; }],
    logout: ['POST', '/auth/logout'],
    deleteAccount: ['DELETE', '/me'],
    updateMe: ['PATCH', '/me', function (p) { return p; }],
    getUser: ['GET', '/users/:0'],
    followers: ['GET', '/users/:0/followers'],
    following: ['GET', '/users/:0/following'],
    searchUsers: ['GET', '/users', function (q) { return { q: q }; }],
    toggleFollow: ['POST', '/users/:0/follow'],
    block: ['POST', '/users/:0/block'],
    unblock: ['DELETE', '/users/:0/block'],
    blocked: ['GET', '/me/blocked'],
    feed: ['GET', '/feed', function (tab) { return { tab: tab }; }],
    getPost: ['GET', '/posts/:0'],
    postEdits: ['GET', '/posts/:0/edits'],
    commentEdits: ['GET', '/comments/:0/edits'],
    userPosts: ['GET', '/users/:0/posts'],
    searchPosts: ['GET', '/posts', function (f) { return f; }],
    createPost: ['POST', '/posts', function (d) { return d; }],
    updatePost: ['PATCH', '/posts/:0', function (_, d) { return d; }],
    deletePost: ['DELETE', '/posts/:0'],
    toggleLike: ['POST', '/posts/:0/like'],
    toggleSave: ['POST', '/posts/:0/save'],
    toggleWant: ['POST', '/posts/:0/want'],
    saved: ['GET', '/me/saved'],
    toggleSavePlace: ['POST', '/me/places', function (name, loc) { return { name: name, lat: loc ? loc.lat : null, lng: loc ? loc.lng : null }; }],
    savedPlaces: ['GET', '/me/places'],
    hidePost: ['POST', '/posts/:0/hide'],
    report: ['POST', '/reports', function (type, targetId, reason) { return { type: type, targetId: targetId, reason: reason }; }],
    comments: ['GET', '/posts/:0/comments'],
    addComment: ['POST', '/posts/:0/comments', function (_, text, parentId, replyTo) { return { text: text, parentId: parentId, replyTo: replyTo }; }],
    editComment: ['PATCH', '/comments/:0', function (_, text) { return { text: text }; }],
    deleteComment: ['DELETE', '/comments/:0'],
    toggleCommentLike: ['POST', '/comments/:0/like'],
    threads: ['GET', '/threads'],
    messages: ['GET', '/threads/:0/messages'],
    sendMessage: ['POST', '/threads/:0/messages', function (_, d) { return d; }],
    notifications: ['GET', '/notifications'],
    readNotifications: ['POST', '/notifications/read'],
    unreadCount: ['GET', '/notifications/unread-count'],
    pushKey: ['GET', '/push/key'],
    pushSubscribe: ['POST', '/push/subscribe', function (endpoint, lang) { return { endpoint: endpoint, lang: lang }; }],
    pushUnsubscribe: ['POST', '/push/unsubscribe', function (endpoint) { return { endpoint: endpoint }; }],
    getSettings: ['GET', '/me/settings'],
    saveSettings: ['PATCH', '/me/settings', function (p) { return p; }]
  };
  SB.httpApi = function (base) {
    var api = {};
    Object.keys(ROUTES).forEach(function (name) {
      var r = ROUTES[name];
      api[name] = function () {
        var a = arguments, url = base.replace(/\/$/, '') + r[1].replace(':0', e(a[0])), data = r[2] && r[2].apply(null, a);
        if (r[0] === 'GET' && data) url += SB.util.q(data);
        /* phiên đăng nhập: cookie HttpOnly do máy chủ đặt */
        return fetch(url, { method: r[0], credentials: 'include', headers: data && r[0] !== 'GET' ? { 'Content-Type': 'application/json' } : {}, body: data && r[0] !== 'GET' ? JSON.stringify(data) : undefined })
          .then(function (res) {
            return res.text().then(function (t) {
              var j = null; try { j = t ? JSON.parse(t) : null; } catch (err) {}
              if (name === 'me' && res.status === 401) return null;
              if (!res.ok) throw new Error(j && j.message ? SB.t(j.key || j.message, j.vars) : SB.t('Máy chủ báo lỗi ({code}).', { code: res.status }));
              return j;
            });
          }, function () { throw new Error(SB.t('Không kết nối được máy chủ.')); });
      };
    });
    return api;
  };
})();
