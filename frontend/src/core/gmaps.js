/*
 * Google Maps. Hai cách:
 *  - Có SB.config.googleMapsApiKey: Maps JavaScript API, mỗi bài đăng là một điểm ghim kèm điểm số.
 *  - Không có key: nhúng bản đồ Google dạng iframe (chỉ hiện một vị trí hoặc kết quả tìm của Google).
 */
(function () {
  var loading = null;
  function load() {
    if (window.google && window.google.maps) return Promise.resolve();
    return loading || (loading = new Promise(function (res, rej) {
      window.__sbMaps = function () { res(); };
      window.gm_authFailure = function () { SB.ui.toast(SB.t('Google từ chối API key. Kiểm tra lại key và thanh toán.')); };
      var s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?loading=async&language=' + SB.lang + '&callback=__sbMaps&key=' + encodeURIComponent(SB.config.googleMapsApiKey);
      s.onerror = function () { loading = null; s.remove(); rej(new Error(SB.t('Không tải được Google Maps.'))); };
      document.head.appendChild(s);
    }));
  }

  function embed(box) {
    var frame = null;
    return {
      full: false,
      /* view: { center: {lat,lng}|null, query: '' } */
      show: function (view) {
        var c = view.center, params = { output: 'embed', hl: SB.lang, z: c || view.query ? 16 : 5 };
        params.q = view.query || (c ? c.lat + ',' + c.lng : 'Việt Nam');
        if (view.query && c) params.ll = c.lat + ',' + c.lng;
        var src = 'https://maps.google.com/maps' + SB.util.q(params);
        if (!view.force && frame && frame.getAttribute('src') === src) return;
        /* tạo iframe mới thay vì đổi src: đổi src sẽ thêm một bước vào lịch sử và làm nút back bị kẹt */
        var next = document.createElement('iframe'); next.title = 'Google Maps'; next.allowFullscreen = true; next.referrerPolicy = 'no-referrer-when-downgrade'; next.src = src;
        if (frame) frame.remove();
        frame = next; box.appendChild(frame);
      }
    };
  }

  function full(box) {
    var g = window.google.maps, map = new g.Map(box, { center: { lat: 16, lng: 106 }, zoom: 5, disableDefaultUI: true, zoomControl: true, gestureHandling: 'greedy' });
    var pins = [], key = '', tap = null;
    if (map.addListener) map.addListener('click', function (e) { if (tap) tap({ lat: +e.latLng.lat().toFixed(5), lng: +e.latLng.lng().toFixed(5) }); });
    function overlay(pos, el) {
      var o = new g.OverlayView();
      o.onAdd = function () { this.getPanes().overlayMouseTarget.appendChild(el); g.OverlayView.preventMapHitsFrom(el); };
      o.draw = function () { var p = this.getProjection().fromLatLngToDivPixel(new g.LatLng(pos.lat, pos.lng)); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; };
      o.onRemove = function () { el.remove(); };
      o.setMap(map); return o;
    }
    var viewCb = null;
    map.addListener('idle', function () {
      var b = map.getBounds(), c = map.getCenter(); if (!viewCb || !b) return;
      var ne = b.getNorthEast(), sw = b.getSouthWest();
      viewCb({ w: sw.lng(), e: ne.lng(), n: ne.lat(), s: sw.lat(), center: { lat: c.lat(), lng: c.lng() }, zoom: map.getZoom() });
    });
    return {
      full: true,
      state: function () { var c = map.getCenter(); return { center: { lat: c.lat(), lng: c.lng() }, zoom: map.getZoom() }; },
      /* trượt tới điểm rồi phóng/thu từng nấc cho mượt */
      fly: function (c, z) {
        key = c.lat + ',' + c.lng; map.panBy(0, 0); map.panTo(c);
        var tick = function () { var cur = map.getZoom(); if (cur === z) return; map.setZoom(cur + (z > cur ? 1 : -1)); setTimeout(tick, 160); }; setTimeout(tick, 120);
      },
      show: function (view) {
        viewCb = view.onView || null;
        pins.forEach(function (o) { o.setMap(null); }); pins = [];
        var near = 0;
        (view.groups || SB.util.groupPosts(view.posts)).forEach(function (grp) {
          var b = SB.util.pinGroup(grp, view.selected, view.pick);
          /* trùng chỗ với ghim vị trí thì đẩy ô điểm lên trên */
          if (view.here && SB.util.km(view.here, grp) < 0.04) b.style.marginTop = -(50 + 38 * near++) + 'px';
          pins.push(overlay(grp, b));
        });
        tap = view.onTap || null;
        if (view.spot) { var m = document.createElement('div'); m.className = 'sb-spot'; m.textContent = '📍'; pins.push(overlay(view.spot, m)); }
        if (view.here) { var d = document.createElement('div'); d.className = 'sb-here'; d.textContent = '📍'; d.style.fontSize = '34px'; d.style.lineHeight = '1'; pins.push(overlay(view.here, d)); }
        /* chỉ di chuyển bản đồ khi trọng tâm đổi, để không giật lại khi người dùng đang kéo */
        if (view.fit && view.fit.length) {
          var bd = new g.LatLngBounds(); view.fit.forEach(function (q) { bd.extend({ lat: q.lat, lng: q.lng }); });
          map.fitBounds(bd, { top: 160, bottom: 250, left: 40, right: 40 }); if (view.fit.length === 1) map.setZoom(16); key = '';
          return;
        }
        var k = view.center ? view.center.lat + ',' + view.center.lng : '';
        if (k && (view.force || k !== key)) { key = k; map.setCenter(view.center); if (map.getZoom() < 14) map.setZoom(15); }
      }
    };
  }

  SB.gmaps = {
    create: function (box) {
      var keyless = function () {
        /* mở từ file:// thì trình duyệt không gửi Referer, máy chủ OpenStreetMap sẽ từ chối */
        return SB.config.keylessMap === 'osm' && /^https?:$/.test(location.protocol) ? SB.osm.create(box) : embed(box);
      };
      if (!SB.config.googleMapsApiKey) return Promise.resolve(keyless());
      return load().then(function () { return full(box); }, function (e) { SB.ui.toast(e.message); return keyless(); });
    }
  };
})();
