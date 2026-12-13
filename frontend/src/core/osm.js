/*
 * Bản đồ OpenStreetMap tự vẽ, dùng khi chưa có Google Maps API key:
 * kéo bằng một ngón, chụm để phóng, ghim đúng toạ độ.
 * Quy định dùng tile: https://operations.osmfoundation.org/policies/tiles/
 */
(function () {
  var TILE = 256, found = {};
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var toX = function (lng) { return (lng + 180) / 360; };
  var toY = function (lat) { var s = Math.sin(clamp(lat, -85, 85) * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  var toLng = function (x) { return x * 360 - 180; };
  var toLat = function (y) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI; };
  var HERE = '<svg width="38" height="46" viewBox="0 0 38 46" aria-hidden="true"><path d="M19 1C9 1 1 9 1 19c0 13 18 26 18 26s18-13 18-26C37 9 29 1 19 1z" fill="#1A73E8" stroke="#fff" stroke-width="2.5"/><circle cx="19" cy="18.500" r="6.500" fill="#fff"/></svg>';

  /* tìm tên địa điểm bằng Nominatim, chỉ gọi khi người dùng bấm tìm */
  function geocode(q) {
    if (!found[q]) {
      found[q] = fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=' + SB.lang + '&q=' + encodeURIComponent(q))
        .then(function (r) { if (!r.ok) throw new Error('search'); return r.json(); })
        .then(function (l) { return l[0] ? { lat: +(+l[0].lat).toFixed(5), lng: +(+l[0].lon).toFixed(5) } : null; })
        .catch(function (e) { delete found[q]; throw e; });
    }
    return found[q];
  }

  SB.osm = {
    create: function (box) {
      box.classList.add('sb-osm');
      var layer = document.createElement('div'), marks = document.createElement('div'), tools = document.createElement('div'), attr = document.createElement('a');
      layer.className = 'sb-tiles'; marks.className = 'sb-marks'; tools.className = 'sb-zoom'; attr.className = 'sb-attr';
      attr.href = 'https://www.openstreetmap.org/copyright'; attr.target = '_blank'; attr.rel = 'noopener'; attr.textContent = '© OpenStreetMap contributors';
      tools.innerHTML = '<button type="button" aria-label="Phóng to">+</button><button type="button" aria-label="Thu nhỏ">−</button>';
      SB.localize(tools);
      box.appendChild(layer); box.appendChild(marks); box.appendChild(tools); box.appendChild(attr);

      var x = toX(106), y = toY(16), zoom = 5, tiles = {}, pins = [], key = '', tap = null, asked = '';
      var world = function () { return TILE * Math.pow(2, zoom); };

      function paint() {
        var w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
        var z = clamp(Math.round(zoom), 2, 19), n = Math.pow(2, z), size = world() / n, left = x * world() - w / 2, top = y * world() - h / 2, need = {};
        for (var i = Math.floor(left / size); i * size < left + w; i++) {
          for (var j = Math.max(0, Math.floor(top / size)); j < n && j * size < top + h; j++) {
            var id = z + '/' + i + '/' + j, img = tiles[id];
            if (!img) {
              img = tiles[id] = new Image(); img.alt = ''; img.draggable = false;
              img.src = 'https://tile.openstreetmap.org/' + z + '/' + (((i % n) + n) % n) + '/' + j + '.png';
              layer.appendChild(img);
            }
            need[id] = true;
            img.style.width = img.style.height = Math.ceil(size) + 'px';
            img.style.transform = 'translate(' + Math.floor(i * size - left) + 'px,' + Math.floor(j * size - top) + 'px)';
          }
        }
        Object.keys(tiles).forEach(function (id) { if (!need[id]) { tiles[id].remove(); delete tiles[id]; } });
        /* ghim vị trí giữ đúng toạ độ; ô điểm trùng chỗ thì được đẩy lên phía trên */
        var taken = [];
        pins.slice().sort(function (a, b) { return a.rank - b.rank; }).forEach(function (p) {
          var px = toX(p.pos.lng) * world() - left, py = toY(p.pos.lat) * world() - top, lift = 0;
          var wide = p.rank ? (p.el.offsetWidth / 2 || 29) : 21, tall = p.rank ? 38 : 48;
          var hit = function () { return taken.some(function (t) { return Math.abs(px - t.x) < wide + t.wide && py - lift > t.top && py - lift - tall < t.bottom; }); };
          if (p.rank) for (var k = 0; k < 40 && hit(); k++) lift += 6;
          taken.push({ x: px, wide: wide, top: py - lift - tall, bottom: py - lift });
          p.el.style.left = px + 'px'; p.el.style.top = (py - lift) + 'px';
        });
        notify();
      }
      /* báo khung nhìn hiện tại cho màn hình sau khi bản đồ đứng yên */
      var viewCb = null, notifyT = 0, anim = 0;
      function notify() {
        if (!viewCb) return; clearTimeout(notifyT);
        notifyT = setTimeout(function () {
          var w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
          var left = x * world() - w / 2, top = y * world() - h / 2;
          viewCb({ w: toLng(left / world()), e: toLng((left + w) / world()), n: toLat(clamp(top / world(), 0, 1)), s: toLat(clamp((top + h) / world(), 0, 1)), center: { lat: toLat(y), lng: toLng(x) }, zoom: zoom });
        }, 180);
      }
      /* bay tới một điểm có hiệu ứng; chừa chỗ cho thanh tìm kiếm và thẻ phía dưới */
      function fly(c, z, ms, pad) {
        cancelAnimationFrame(anim); z = clamp(z, 3, 19);
        var h = box.clientHeight || 640, top = pad === false ? 0 : 160, bottom = pad === false ? 0 : 250, wz = TILE * Math.pow(2, z);
        var tx = toX(c.lng), ty = clamp(toY(c.lat) - (top + (h - top - bottom) / 2 - h / 2) / wz, 0, 1);
        key = c.lat + ',' + c.lng;
        var x0 = x, y0 = y, z0 = zoom, t0 = performance.now(), dur = ms || 650;
        var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
        function step(now) {
          var t = reduce ? 1 : Math.min(1, (now - t0) / dur), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          x = x0 + (tx - x0) * e; y = y0 + (ty - y0) * e; zoom = z0 + (z - z0) * e; paint();
          if (t < 1) anim = requestAnimationFrame(step);
        }
        anim = requestAnimationFrame(step);
      }
      function move(dx, dy) { x -= dx / world(); y = clamp(y - dy / world(), 0, 1); paint(); }
      /* phóng quanh điểm (cx, cy) tính từ góc trái trên của khung */
      function zoomTo(z, cx, cy) {
        z = clamp(z, 3, 19);
        var ox = cx - box.clientWidth / 2, oy = cy - box.clientHeight / 2, px = x + ox / world(), py = y + oy / world();
        zoom = z; x = px - ox / world(); y = clamp(py - oy / world(), 0, 1); paint();
      }
      tools.firstChild.onclick = function () { zoomTo(Math.round(zoom) + 1, box.clientWidth / 2, box.clientHeight / 2); };
      tools.lastChild.onclick = function () { zoomTo(Math.round(zoom) - 1, box.clientWidth / 2, box.clientHeight / 2); };

      var points = {}, last = null, travelled = 0, fingers = 0, lastTap = 0;
      function gesture() {
        var p = Object.keys(points).map(function (k) { return points[k]; });
        if (!p.length) return null;
        var a = p[0], b = p[1] || p[0];
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), n: p.length };
      }
      var at = function (e) { var r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      box.addEventListener('pointerdown', function (e) {
        if (e.target.closest('button, a')) return;
        cancelAnimationFrame(anim);
        if (!Object.keys(points).length) { travelled = 0; fingers = 0; }
        box.setPointerCapture(e.pointerId); points[e.pointerId] = at(e); fingers = Math.max(fingers, Object.keys(points).length); last = gesture();
      });
      box.addEventListener('pointermove', function (e) {
        if (!points[e.pointerId]) return;
        points[e.pointerId] = at(e);
        var g = gesture();
        travelled += Math.hypot(g.x - last.x, g.y - last.y);
        move(g.x - last.x, g.y - last.y);
        if (g.n > 1 && last.d && g.d) zoomTo(zoom + Math.log2(g.d / last.d), g.x, g.y);
        last = g;
      });
      var up = function (e) {
        if (!points[e.pointerId]) return;
        delete points[e.pointerId]; last = gesture();
        if (last || e.type !== 'pointerup' || travelled > 8 || fingers > 1) return;
        var p = at(e), now = Date.now();
        if (now - lastTap < 300) { lastTap = 0; return zoomTo(zoom + 1, p.x, p.y); }
        lastTap = now;
        if (tap) tap({ lat: +toLat(y + (p.y - box.clientHeight / 2) / world()).toFixed(5), lng: +toLng(x + (p.x - box.clientWidth / 2) / world()).toFixed(5) });
      };
      box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
      box.addEventListener('wheel', function (e) { e.preventDefault(); var p = at(e); zoomTo(zoom + (e.deltaY < 0 ? 0.4 : -0.4), p.x, p.y); }, { passive: false });
      if (window.ResizeObserver) new ResizeObserver(paint).observe(box);

      /* rank 0: vị trí của bạn; 1: bài đang chọn; 2: bài khác */
      function add(pos, el, rank) { marks.appendChild(el); pins.push({ pos: pos, el: el, rank: rank }); }
      return {
        full: true,
        fly: fly,
        state: function () { return { center: { lat: toLat(y), lng: toLng(x) }, zoom: zoom }; },
        show: function (view) {
          marks.textContent = ''; pins = []; tap = view.onTap || null; viewCb = view.onView || null;
          (view.groups || SB.util.groupPosts(view.posts)).forEach(function (g) {
            var sel = g.posts.some(function (p) { return p.id === view.selected; });
            add(g, SB.util.pinGroup(g, view.selected, view.pick), sel ? 1 : 2);
          });
          if (view.spot) { var m = document.createElement('div'); m.className = 'sb-spot'; m.textContent = '📍'; add(view.spot, m, 2); }
          if (view.here) { var d = document.createElement('div'); d.className = 'sb-here'; d.setAttribute('role', 'img'); d.setAttribute('aria-label', SB.t('Vị trí của bạn')); d.innerHTML = HERE; add(view.here, d, 0); }
          var k = view.center ? view.center.lat + ',' + view.center.lng : '';
          if (view.fit && view.fit.length) {
            /* vừa khít các điểm trong khung, chừa chỗ cho thanh tìm kiếm phía trên và thẻ phía dưới */
            var xs = view.fit.map(function (q) { return toX(q.lng); }), ys = view.fit.map(function (q) { return toY(q.lat); });
            var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
            var w = box.clientWidth || 360, h = box.clientHeight || 640, top = 160, bottom = 250, ax = Math.max(x1 - x0, 1e-7), ay = Math.max(y1 - y0, 1e-7);
            zoom = clamp(Math.log2(Math.min((w - 90) / (ax * TILE), Math.max(h - top - bottom, 120) / (ay * TILE))), 3, 16);
            x = (x0 + x1) / 2; y = clamp((y0 + y1) / 2 - (top + (h - top - bottom) / 2 - h / 2) / world(), 0, 1);
            key = '';
          } else if (k && (view.force || k !== key)) { key = k; x = toX(view.center.lng); y = toY(view.center.lat); if (zoom < 14) zoom = 16; }
          paint();
          if (view.query && view.query !== asked) {
            asked = view.query;
            geocode(view.query).then(function (c) {
              if (!box.isConnected || asked !== view.query) return;
              if (c) { if (view.onFound) view.onFound(c, view.query); } else SB.ui.toast(SB.t('Không tìm thấy "{q}" trên bản đồ', { q: view.query }));
            }).catch(function () { asked = ''; SB.ui.toast(SB.t('Không tìm được địa điểm lúc này.')); });
          }
          if (!view.query) asked = '';
        }
      };
    }
  };
})();
