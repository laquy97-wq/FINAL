/* Chia sẻ ra ngoài app: lời nhắn + ảnh thẻ (ảnh món, điểm, tên quán) + liên kết có xem trước.
   - Trình duyệt / điện thoại hỗ trợ: gửi cả ảnh và chữ qua menu chia sẻ của máy.
   - Vỏ Capacitor (APK): dùng plugin Share + Filesystem nếu có.
   - Không hỗ trợ: sao chép lời nhắn kèm liên kết; ảnh có thể lưu về máy. */
SB.share = (function () {
  var U = SB.util, W = 1080, H = 1350;

  /* Liên kết công khai có thẻ xem trước (/p/<id>) khi chạy với máy chủ; chế độ cục bộ thì dùng liên kết trong app. */
  function base() {
    if (SB.config.publicUrl) return String(SB.config.publicUrl).replace(/\/$/, '');
    if (SB.config.apiBaseUrl) { try { return new URL(SB.config.apiBaseUrl, location.href).origin; } catch (e) {} }
    return '';
  }
  function url(id) {
    var b = base();
    return b ? b + '/p/' + encodeURIComponent(id) : location.href.split('#')[0] + '#/PostDetail?id=' + encodeURIComponent(id);
  }
  function text(p, withLink) {
    var sc = Number(p.score).toFixed(1), cap = String(p.caption || '').replace(/\s+/g, ' ').trim();
    if (cap.length > 140) cap = cap.slice(0, 139) + '…';
    var head = p.place ? SB.t('Mình vừa ăn ở {place} trên SnapBite: {score}/10', { place: p.place, score: sc }) : SB.t('Mình vừa ăn một món ngon trên SnapBite: {score}/10', { score: sc });
    return head + (cap ? '\n' + cap : '') + (withLink ? '\n' + url(p.id) : '');
  }

  function loadImage(src) {
    return new Promise(function (res, rej) {
      var im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('image')); };
      im.src = src;
    });
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /* Ngắt dòng theo từ; từ quá dài (tiếng Trung, Thái không có dấu cách) thì ngắt theo ký tự. */
  function wrap(c, str, maxW, maxLines) {
    var lines = [], line = '', toks = String(str).split(/(\s+)/), i, t, ch;
    function push() { lines.push(line.trim()); line = ''; }
    for (i = 0; i < toks.length; i++) {
      t = toks[i];
      if (c.measureText(line + t).width <= maxW) { line += t; continue; }
      if (line.trim()) push();
      if (c.measureText(t.trim()).width <= maxW) { line = t.replace(/^\s+/, ''); continue; }
      for (ch of Array.from(t)) { if (c.measureText(line + ch).width > maxW) push(); line += ch; }
    }
    if (line.trim()) push();
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); var last = lines[maxLines - 1]; while (last && c.measureText(last + '…').width > maxW) last = last.slice(0, -1); lines[maxLines - 1] = last + '…'; }
    return lines;
  }

  /* Vẽ ảnh thẻ 1080x1350 và trả về Blob JPEG. */
  function card(p) {
    var first = p.photos && p.photos[0], sc = U.score(p.score);
    return (first ? loadImage(first.url).catch(function () { return null; }) : Promise.resolve(null)).then(function (img) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var c = cv.getContext('2d'), F = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
      c.fillStyle = '#FFF8E4'; c.fillRect(0, 0, W, H);
      c.save(); roundRect(c, 40, 40, 1000, 1000, 48); c.clip();
      c.fillStyle = '#E7E1CC'; c.fillRect(40, 40, 1000, 1000);
      if (img) { var k = Math.max(1000 / img.width, 1000 / img.height), w = img.width * k, h = img.height * k; c.drawImage(img, 40 + (1000 - w) / 2, 40 + (1000 - h) / 2, w, h); }
      c.restore();
      c.font = '700 56px ' + F; var label = sc.text + '  ' + sc.label, pw = c.measureText(label).width + 72;
      c.fillStyle = sc.color; roundRect(c, 72, 72, pw, 88, 44); c.fill();
      c.fillStyle = '#111'; c.textBaseline = 'middle'; c.fillText(label, 108, 118);
      c.textBaseline = 'alphabetic'; c.fillStyle = '#111'; c.font = '700 60px ' + F;
      var place = wrap(c, p.place || SB.t('Một món ngon'), 960, 1)[0];
      c.fillText(place, 60, 1120);
      c.font = '400 38px ' + F; c.fillStyle = '#444';
      wrap(c, p.caption || '', 960, 2).forEach(function (l, i) { c.fillText(l, 60, 1178 + i * 50); });
      c.font = '700 54px ' + F; c.fillStyle = '#FFC83D'; c.textBaseline = 'middle'; c.fillText('SnapBite', 60, 1296);
      if (p.author && p.author.name) { c.font = '500 34px ' + F; c.fillStyle = '#6B6B6B'; c.textAlign = 'right'; c.fillText(wrap(c, p.author.name, 560, 1)[0], 1020, 1296); c.textAlign = 'left'; }
      return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error('blob')); }, 'image/jpeg', 0.9); });
    });
  }

  function toBase64(blob) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1]); }; r.onerror = rej; r.readAsDataURL(blob); });
  }
  var title = function () { return SB.t('Chia sẻ ra ngoài app'); };
  var plugins = function () { return (window.Capacitor && window.Capacitor.Plugins) || {}; };

  /* blob: ảnh thẻ đã dựng sẵn (nếu có). Dựng sẵn khi mở màn hình để việc bấm nút chia sẻ không bị trễ
     (iPhone chỉ cho mở menu chia sẻ ngay sau khi chạm). */
  function send(p, blob) {
    var cap = plugins(), link = url(p.id);
    var ready = blob ? Promise.resolve(blob) : card(p).catch(function () { return null; });
    return ready.then(function (b) {
      if (cap.Share) {
        if (b && cap.Filesystem) {
          return toBase64(b).then(function (data) { return cap.Filesystem.writeFile({ path: 'snapbite-' + p.id + '.jpg', data: data, directory: 'CACHE' }); })
            .then(function (r) { return cap.Share.share({ title: 'SnapBite', text: text(p, true), files: [r.uri], dialogTitle: title() }); });
        }
        return cap.Share.share({ title: 'SnapBite', text: text(p, false), url: link, dialogTitle: title() });
      }
      var file = null; try { file = b && new File([b], 'snapbite.jpg', { type: 'image/jpeg' }); } catch (e) {}
      if (navigator.share) {
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: 'SnapBite', text: text(p, true) });
        return navigator.share({ title: 'SnapBite', text: text(p, false), url: link });
      }
      SB.ui.copy(text(p, true)); SB.ui.toast(SB.t('Đã sao chép nội dung chia sẻ'));
    }).catch(function (e) {
      if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return;
      SB.ui.copy(text(p, true)); SB.ui.toast(SB.t('Đã sao chép nội dung chia sẻ'));
    });
  }

  /* Lưu ảnh thẻ về máy (trình duyệt). Trong vỏ APK không tải trực tiếp được, nên mở menu chia sẻ để chọn "Lưu". */
  function save(p, blob) {
    if (plugins().Share) return send(p, blob);
    return (blob ? Promise.resolve(blob) : card(p)).then(function (b) {
      var a = document.createElement('a'), u = URL.createObjectURL(b);
      a.href = u; a.download = 'snapbite-' + p.id + '.jpg'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      SB.ui.toast(SB.t('Đã lưu ảnh chia sẻ'));
    }).catch(function () { SB.ui.toast(SB.t('Không tạo được ảnh chia sẻ.')); });
  }

  return { url: url, text: text, card: card, send: send, save: save };
})();
