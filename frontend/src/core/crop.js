/* Cắt ảnh đại diện / ảnh bìa: kéo để di chuyển, chụm hai ngón, lăn chuột hoặc thanh trượt để phóng. */
(function () {
  SB.crop = function (img, opt, done) {
    var wrap = document.createElement('div'); wrap.className = 'sb-crop'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', opt.title);
    wrap.innerHTML = '<div class="sb-crop-head"><button type="button" data-a="cancel">Hủy</button><span></span><button type="button" data-a="ok">Xong</button></div>' +
      '<div class="sb-crop-stage"><div class="sb-crop-frame"></div></div>' +
      '<div class="sb-crop-foot"><input type="range" min="1" max="4" step="0.01" value="1" aria-label="Phóng to ảnh"><p>Kéo để di chuyển, chụm hai ngón để phóng to.</p></div>';
    wrap.querySelector('.sb-crop-head span').textContent = opt.title;
    var frame = wrap.querySelector('.sb-crop-frame'), range = wrap.querySelector('input');
    var fw = Math.min(window.innerWidth, 430) - 32, fh = fw / opt.ratio;
    frame.style.width = fw + 'px'; frame.style.height = fh + 'px';
    if (opt.round) frame.classList.add('round');
    var iw = img.naturalWidth, ih = img.naturalHeight, min = Math.max(fw / iw, fh / ih), zoom = 1, x = (fw - iw * min) / 2, y = (fh - ih * min) / 2;
    img.draggable = false; img.alt = ''; frame.appendChild(img);
    /* ảnh luôn phủ kín khung */
    function paint() {
      var s = min * zoom;
      x = Math.min(0, Math.max(fw - iw * s, x)); y = Math.min(0, Math.max(fh - ih * s, y));
      img.style.width = iw * s + 'px'; img.style.height = ih * s + 'px'; img.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      range.value = zoom;
    }
    function zoomTo(z, cx, cy) {
      z = Math.min(4, Math.max(1, z));
      var k = z / zoom; x = cx - (cx - x) * k; y = cy - (cy - y) * k; zoom = z; paint();
    }
    var points = {}, last = null;
    function gesture() {
      var p = Object.keys(points).map(function (k) { return points[k]; });
      if (!p.length) return null;
      var a = p[0], b = p[1] || p[0];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), n: p.length };
    }
    var stage = wrap.querySelector('.sb-crop-stage');
    stage.onpointerdown = function (e) { stage.setPointerCapture(e.pointerId); points[e.pointerId] = { x: e.clientX, y: e.clientY }; last = gesture(); };
    stage.onpointermove = function (e) {
      if (!points[e.pointerId]) return;
      points[e.pointerId] = { x: e.clientX, y: e.clientY };
      var g = gesture(), box = frame.getBoundingClientRect();
      x += g.x - last.x; y += g.y - last.y;
      if (g.n > 1 && last.d) zoomTo(zoom * g.d / last.d, g.x - box.left, g.y - box.top); else paint();
      last = g;
    };
    stage.onpointerup = stage.onpointercancel = function (e) { delete points[e.pointerId]; last = gesture(); };
    stage.onwheel = function (e) { e.preventDefault(); var box = frame.getBoundingClientRect(); zoomTo(zoom * (e.deltaY < 0 ? 1.08 : 0.92), e.clientX - box.left, e.clientY - box.top); };
    range.oninput = function () { zoomTo(+range.value, fw / 2, fh / 2); };

    var close = function () { wrap.remove(); if (SB.overlay === close) SB.overlay = null; };
    wrap.querySelector('[data-a=cancel]').onclick = close;
    wrap.querySelector('[data-a=ok]').onclick = function () {
      var s = min * zoom, sw = fw / s, sh = fh / s, c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(Math.min(opt.width, sw))); c.height = Math.max(1, Math.round(c.width / opt.ratio));
      c.getContext('2d').drawImage(img, -x / s, -y / s, sw, sh, 0, 0, c.width, c.height);
      close(); done(c.toDataURL('image/jpeg', 0.85));
    };
    SB.localize(wrap); document.body.appendChild(wrap); SB.overlay = close; paint();
  };
})();
