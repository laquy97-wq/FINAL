/* Bảng chọn giao diện và ngôn ngữ. Mở bằng bất kỳ nút nào có thuộc tính data-prefs. */
(function () {
  var open = function () {
    var wrap = document.createElement('div'); wrap.className = 'sb-cc sb-prefs'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', SB.t('Ngôn ngữ và giao diện'));
    wrap.innerHTML = '<div class="sb-cc-box"><div class="sb-cc-head"><h2></h2><button type="button" data-close></button></div><div class="sb-cc-list"><h3 data-h="theme"></h3><div class="sb-seg"></div><h3 data-h="lang"></h3><div data-langs></div></div></div>';
    var q = function (s) { return wrap.querySelector(s); };
    q('h2').textContent = SB.t('Ngôn ngữ và giao diện');
    q('[data-close]').textContent = SB.t('Đóng');
    q('[data-h=theme]').textContent = SB.t('Giao diện');
    q('[data-h=lang]').textContent = SB.t('Ngôn ngữ');
    var close = function () { wrap.remove(); if (SB.overlay === close) SB.overlay = null; };
    var seg = q('.sb-seg');
    var drawTheme = function () {
      seg.textContent = '';
      [['light', 'Sáng'], ['dark', 'Tối'], ['system', 'Theo hệ thống']].forEach(function (o) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = SB.t(o[1]); b.setAttribute('data-theme-choice', o[0]);
        b.setAttribute('aria-pressed', SB.theme.get() === o[0]);
        b.onclick = function () { SB.theme.set(o[0]); drawTheme(); };
        seg.appendChild(b);
      });
    };
    drawTheme();
    var box = q('[data-langs]');
    Object.keys(SB.langs).map(function (k) { return [k, SB.langs[k], '']; }).forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-lang', o[0]); b.setAttribute('aria-pressed', SB.lang === o[0]);
      [o[1], o[2], SB.lang === o[0] ? '✓' : ''].forEach(function (t) { var s = document.createElement('span'); s.textContent = t; b.appendChild(s); });
      b.onclick = function () {
        if (SB.lang === o[0]) return close();
        try { localStorage.setItem('sb-lang', o[0]); } catch (e) { return SB.ui.toast(SB.t('Có lỗi xảy ra.')); }
        location.reload();
      };
      box.appendChild(b);
    });
    q('[data-close]').onclick = close;
    wrap.onclick = function (e) { if (e.target === wrap) close(); };
    document.body.appendChild(wrap); SB.overlay = close;
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-prefs]');
    if (b) { e.preventDefault(); open(); }
  });
  SB.prefs = { open: open };
})();
