(function () {
  var COLORS = ['#8FB3D9', '#C98F5A', '#A3E635', '#D9A0A0', '#FFD23F', '#FFC83D'];
  var SCORE_COLORS = ['#FF5A5F', '#FF9F43', '#FFD23F', '#A3E635', '#3DDC84'];
  var LABELS = [SB.t('Tệ'), SB.t('Tạm'), SB.t('Ổn'), SB.t('Ngon'), SB.t('Tuyệt')];
  var MOUTHS = ['M8 16s1.5-2 4-2 4 2 4 2', 'M9 16c1-.7 5-.7 6 0', 'M8 15h8', 'M8 14s1.5 2 4 2 4-2 4-2', 'M7 13h10a5 5 0 01-10 0z'];
  var U = SB.util = {
    /* gom các bài cùng một quán (cùng toạ độ ~10 m) thành một nhóm, giữ thứ tự xuất hiện đầu tiên */
    groupPosts: function (posts) {
      var out = [], norm = function (t) { return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
      posts.forEach(function (p) {
        var n = norm(p.place), g = out.find(function (x) {
          var d = U.km(x, p);
          /* cùng tên thì gom (GPS có thể lệch), khác tên thì luôn là hai quán; chỉ bài không có tên mới gom theo khoảng cách */
          if (n && x.name) return n === x.name && d < 0.3;
          return d < 0.03;
        });
        if (!g) { g = { lat: p.lat, lng: p.lng, name: n, posts: [] }; out.push(g); }
        g.posts.push(p);
      });
      return out;
    },
    /* một quán: tối đa 3 ô; từ 3 bài trở lên thì ô thứ 3 là "3+" */
    pinGroup: function (g, selected, pick) {
      var wrap = document.createElement('div'), ps = g.posts.slice().sort(function (a, b) { return b.score - a.score; }), more = ps.length >= 3;
      wrap.className = 'sb-pins';
      (more ? ps.slice(0, 2) : ps).forEach(function (p) {
        var b = document.createElement('button'), sc = U.score(p.score);
        b.type = 'button'; b.className = 'sb-pin' + (p.id === selected ? ' on' : ''); b.textContent = sc.text; b.style.background = sc.color; b.onclick = function () { pick(p.id); };
        wrap.appendChild(b);
      });
      if (more) {
        var rest = ps.slice(2), at = rest.findIndex(function (p) { return p.id === selected; }), b = document.createElement('button');
        b.type = 'button'; b.className = 'sb-pin more' + (at >= 0 ? ' on' : ''); b.textContent = '3+';
        b.setAttribute('aria-label', ps.length + ' ' + SB.t('bài ở quán này'));
        b.onclick = function () { pick(rest[(at + 1) % rest.length].id); };
        wrap.appendChild(b);
      }
      return wrap;
    },
    /* biểu cảm liên tục theo điểm (1–10): màu nội suy giữa 5 mốc, miệng cong dần từ buồn sang cười */
    scoreMix: function (s) {
      s = Math.max(1, Math.min(10, s));
      var x = Math.max(0, Math.min(3.999, (s - 1) / 2)), i = Math.floor(x), f = x - i, hex = function (c, k) { return parseInt(c.substr(1 + k * 2, 2), 16); };
      var a = SCORE_COLORS[i], b = SCORE_COLORS[i + 1], col = '#';
      for (var k = 0; k < 3; k++) { var v = Math.round(hex(a, k) + (hex(b, k) - hex(a, k)) * f); col += (v < 16 ? '0' : '') + v.toString(16); }
      var t = (s - 1) / 9, ye = 16 - 2 * t, yc = 12 + 6 * t;
      return { color: col, mouth: 'M8 ' + ye.toFixed(2) + 'Q12 ' + yc.toFixed(2) + ' 16 ' + ye.toFixed(2) + 'Z', fill: Math.max(0, Math.min(1, (s - 7.8) / 1.7)), joy: Math.max(0, Math.min(1, (s - 8.8) / 0.4)) };
    },
    score: function (s) { var b = s < 2 ? 0 : s < 4 ? 1 : s < 6 ? 2 : s < 8 ? 3 : 4; return { text: Number(s).toFixed(1), color: SCORE_COLORS[b], label: LABELS[b], mouth: MOUTHS[b] }; },
    ago: function (t) {
      var m = Math.floor((Date.now() - t) / 60000);
      if (m < 1) return SB.t('Vừa xong'); if (m < 60) return SB.t('{n} phút', { n: m });
      if (m < 1440) return SB.t('{n} giờ', { n: Math.floor(m / 60) });
      if (m < 10080) return SB.t('{n} ngày', { n: Math.floor(m / 1440) });
      return new Date(t).toLocaleDateString(SB.locale);
    },
    clock: function (t) { return new Date(t).toLocaleTimeString(SB.locale, { hour: '2-digit', minute: '2-digit' }); },
    /* giá trị CSS `background` cho một ảnh (hoặc màu nền trung tính khi chưa có) */
    photo: function (url, fallback) { return url ? "url('" + String(url).replace(/['"\\\n()]/g, function (c) { return encodeURIComponent(c).replace(/\(/g, '%28').replace(/\)/g, '%29'); }) + "') center/cover no-repeat" : (fallback || '#E7E1CC'); },
    avatar: function (u) {
      u = u || {}; var n = u.name || '?', h = 0;
      for (var i = 0; i < String(u.id || n).length; i++) h = (h * 31 + String(u.id || n).charCodeAt(i)) >>> 0;
      return { avBg: u.avatar ? U.photo(u.avatar) : COLORS[h % COLORS.length], ini: u.avatar ? '' : n.trim().charAt(0).toUpperCase() };
    },
    placeLabel: function (p) { return p.place || p.address || (p.lat != null ? SB.t('Vị trí đã ghim') : ''); },
    km: function (a, b) {
      if (!a || !b || a.lat == null || b.lat == null) return null;
      var r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r;
      return Math.sqrt(x * x + y * y) * 6371;
    },
    distance: function (km) { return km == null ? '' : km < 1 ? Math.max(10, Math.round(km * 100) * 10) + ' m' : SB.num(km.toFixed(1)) + ' km'; },
    mapsUrl: function (p) { return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.lat != null ? p.lat + ',' + p.lng : (p.address || p.place || '')); },
    q: function (o) { var s = Object.keys(o).filter(function (k) { return o[k] != null && o[k] !== ''; }).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); return s ? '?' + s : ''; }
  };
})();
