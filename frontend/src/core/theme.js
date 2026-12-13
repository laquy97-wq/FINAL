/*
 * Giao diện Sáng / Tối / Theo hệ thống.
 * Các màn viết màu trực tiếp trong style, nên ở đây đổi từng màu trung tính thành biến CSS:
 * chữ (--t…) và nền/viền (--b…). Bản sáng giữ đúng màu thiết kế, bản tối chỉ khai báo giá trị khác.
 * Ô có nền màu nhấn (vàng, xanh, đỏ…) được đánh dấu data-lit để chữ trên đó vẫn tối như thiết kế.
 */
(function () {
  /* màu thiết kế: màu dùng khi tối */
  var TEXT = { '111111': '#F2F1EC', '6B6B6B': '#A9A8A2', '4A4A4A': '#C9C8C2', '333333': '#D8D7D1', '2A2A2A': '#E4E3DD', 'A87400': '#FFC83D', 'A8A395': '#75736C', '1F9D55': '#4CD487', 'D93636': '#FF8080', '5E9A12': '#A3E635' };
  var BACK = { 'FFFFFF': '#1D1D21', 'FFFCF3': '#121214', 'FFF8E4': '#1B1912', 'F3F0E4': '#2B2B30', 'F6F2E6': '#27272C', 'EEE8D4': '#333339', 'E7E1CC': '#36363C', 'E9E4D2': '#36363C', 'EFE8D2': '#2F2F35', 'EFEAD8': '#0A0A0B', 'ECEAE3': '#2C2C31', 'E8E4D8': '#26262B', 'DAD5C2': '#4A4A51', 'D9D3BE': '#4A4A51', 'FFF1C9': '#3B3117', 'FFF1C2': '#3B3117', 'FFE7A3': '#4A3C14', 'F1E3B0': '#55471B', 'FFECEC': '#3D2023', 'FFE3E4': '#452427', 'CBF3DA': '#17392A', 'D6E6F7': '#1C2F45' };
  var LIT = ['FFC83D', 'FFD23F', '3DDC84', 'A3E635', 'FF9F43', '8FB3D9', 'C98F5A', 'D9A0A0', 'FF5A5F', '4F9DFF'];

  var hex = function (h) { h = h.toUpperCase(); return h.length === 3 ? h.replace(/./g, '$&$&') : h; };
  var HEX = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/g;
  var DECL = /(^|;)(\s*)(color|fill|stroke|background(?:-color)?|border(?:-(?:top|right|bottom|left))?(?:-color)?|outline|box-shadow)(\s*:)((?:url\([^)]*\)|[^;])*)/gi;

  function tintStyle(css) {
    var lit = false;
    var out = css.replace(DECL, function (all, a, ws, prop, colon, value) {
      var p = prop.toLowerCase(), isText = p === 'color' || p === 'fill' || p === 'stroke';
      if (value.indexOf('url(') >= 0) return all;
      if (p === 'background' || p === 'background-color') {
        if (value.indexOf('gradient') < 0 && (value.match(HEX) || []).some(function (h) { return LIT.indexOf(hex(h.slice(1))) >= 0; })) lit = true;
      }
      value = value.replace(HEX, function (m, h) {
        var k = hex(h);
        return (isText ? TEXT : BACK)[k] ? 'var(--' + (isText ? 't' : 'b') + k + ')' : m;
      });
      if (!isText && p !== 'box-shadow') value = value
        .replace(/rgba\(\s*17\s*,\s*17\s*,\s*17\s*,/g, 'rgba(var(--ink),')
        .replace(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,(?=\s*0?\.[789])/g, 'rgba(var(--paper),');
      return a + ws + prop + colon + value;
    });
    return { css: out, lit: lit };
  }

  function tint(el) {
    var s = el.getAttribute('style');
    if (s) {
      var r = tintStyle(s);
      if (r.css !== s) el.setAttribute('style', r.css);
      /* nền đã là biến thì giữ nguyên dấu cũ */
      if (r.lit) { if (!el.hasAttribute('data-lit')) el.setAttribute('data-lit', ''); }
      else if (el.hasAttribute('data-lit')) el.removeAttribute('data-lit');
    }
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') ['stroke', 'fill'].forEach(function (a) {
      var v = el.getAttribute(a), m = v && /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec(v);
      if (m && TEXT[hex(m[1])]) el.setAttribute(a, 'var(--t' + hex(m[1]) + ')');
    });
  }
  function tree(node) {
    if (node.nodeType !== 1) return;
    tint(node);
    var all = node.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) tint(all[i]);
  }

  /* biến màu */
  var light = '--ink:17,17,17;--paper:255,255,255;', dark = '--ink:255,255,255;--paper:29,29,33;', lit = '';
  Object.keys(TEXT).forEach(function (k) { light += '--t' + k + ':#' + k + ';'; dark += '--t' + k + ':' + TEXT[k] + ';'; lit += '--t' + k + ':#' + k + ';'; });
  Object.keys(BACK).forEach(function (k) { light += '--b' + k + ':#' + k + ';'; dark += '--b' + k + ':' + BACK[k] + ';'; });
  var sheet = document.createElement('style');
  sheet.textContent = ':root{color-scheme:light;' + light + '}:root[data-theme=dark]{color-scheme:dark;' + dark + '}' +
    '[data-lit],#sb-mclose,.sb-pin,.sb-mc-score,.sb-mc-actions>.dir{' + lit + '}:where([data-lit]){color:var(--t111111)}';
  document.head.appendChild(sheet);

  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta);
  var choice = 'system';
  try { choice = localStorage.getItem('sb-theme') || 'system'; } catch (e) { choice = 'system'; }
  if (choice !== 'light' && choice !== 'dark') choice = 'system';

  function apply() {
    var mode = choice === 'system' ? (media && media.matches ? 'dark' : 'light') : choice;
    document.documentElement.setAttribute('data-theme', mode);
    meta.content = mode === 'dark' ? '#121214' : '#FFFCF3';
  }
  if (media) { if (media.addEventListener) media.addEventListener('change', apply); else if (media.addListener) media.addListener(apply); }
  apply();

  SB.theme = {
    get: function () { return choice; },
    set: function (c) { choice = c; try { localStorage.setItem('sb-theme', c); } catch (e) { /* chỉ để nhớ lựa chọn */ } apply(); },
    start: function () {
      tree(document.body);
      new MutationObserver(function (list) {
        list.forEach(function (m) {
          if (m.type === 'attributes') tint(m.target);
          else Array.prototype.forEach.call(m.addedNodes, tree);
        });
      }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'stroke', 'fill'] });
    },
    tintStyle: tintStyle
  };
})();
