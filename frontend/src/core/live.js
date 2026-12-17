/* Live Photo: quay đoạn ngắn từ camera đang mở, và phát lại đè lên ảnh. */
(function () {
  /* quay đoạn ngắn không tiếng từ camera đang mở -> dataURL video (rỗng nếu không quay được) */
  var record = function (ms) {
    return new Promise(function (res) {
      var stream = SB.camera.stream();
      if (!stream || !window.MediaRecorder) return res('');
      var type = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0];
      var rec, chunks = [], timer;
      try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2500000 }); } catch (e) { return res(''); }
      rec.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
      rec.onerror = function () { clearTimeout(timer); res(''); };
      rec.onstop = function () {
        clearTimeout(timer);
        if (!chunks.length) return res('');
        var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { res(''); };
        fr.readAsDataURL(new Blob(chunks, { type: (type || 'video/webm').split(';')[0] }));
      };
      rec.start();
      timer = setTimeout(function () { if (rec.state !== 'inactive') rec.stop(); }, ms);
    });
  };

  /* ảnh trong suốt 1x1: đặt làm poster để WebView (Android) không vẽ biểu tượng media mặc định trước khung hình đầu */
  var BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

  /* phát đoạn Live đè lên ảnh trong khung `box`, hết thì trở lại ảnh (dùng cho bản xem trước khi đăng).
     mirror: đoạn quay thô từ camera trước chưa lật, phải lật để khớp với ảnh selfie */
  var play = function (box, url, mirror) {
    if (!url || box.querySelector('video.sb-livev')) return;
    var v = document.createElement('video');
    v.className = 'sb-livev'; v.muted = true; v.playsInline = true; v.poster = BLANK; v.style.opacity = '0';
    v.setAttribute('playsinline', ''); v.disablePictureInPicture = true;
    if (mirror) v.style.transform = 'scaleX(-1)';
    v.onended = v.onerror = v.onclick = function () { v.remove(); };
    v.onplaying = function () { v.style.opacity = '1'; };
    src(url).then(function (u) { v.src = u; box.appendChild(v); v.play().catch(function () { v.remove(); }); });
  };

  /* ---- Tự phát trong danh sách: <video class="sb-livea" data-src data-mirror> đặt sẵn trong mẫu ---- */
  var blobs = {};
  /* dataURL (chế độ cục bộ) đổi sang blob URL một lần: nạp và giải mã nhanh hơn nhiều */
  var src = function (url) {
    if (url.indexOf('data:') !== 0) return Promise.resolve(url);
    var k = url.length + url.slice(-48);
    return blobs[k] || (blobs[k] = fetch(url).then(function (r) { return r.blob(); }).then(function (b) { return URL.createObjectURL(b); }).catch(function () { return url; }));
  };
  var near, vis, seen = [];
  var tryPlay = function (v) {
    if (!v.__vis || !v.getAttribute('src') || document.hidden) return;
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  };
  var shown = function (v) {
    /* chỉ hiện video sau khi đã có khung hình đầu, tránh nháy khung đen hay biểu tượng media */
    var on = function () { if (v.__vis) v.classList.add('on'); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(on); else setTimeout(on, 60);
  };
  var bind = function (v) {
    var u = v.getAttribute('data-src') || '';
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.loop = true; v.disablePictureInPicture = true;
    v.setAttribute('poster', BLANK);
    v.style.transform = v.getAttribute('data-mirror') === 'scaleX(-1)' ? 'scaleX(-1)' : '';
    if (v.__u === u) return;
    if (v.__u === undefined) {
      v.addEventListener('playing', function () { shown(v); });
      v.addEventListener('canplay', function () { tryPlay(v); });
      near.observe(v); vis.observe(v); seen.push(v);
    }
    v.__u = u; v.classList.remove('on'); v.pause();
    if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); }
    if (v.__near && u) load(v);
  };
  var load = function (v) {
    var u = v.__u; if (!u || v.getAttribute('src')) return;
    src(u).then(function (s) { if (v.__u === u && !v.getAttribute('src')) { v.src = s; v.load(); } });
  };
  var scan = function () {
    seen = seen.filter(function (v) { if (v.isConnected) return true; near.unobserve(v); vis.unobserve(v); return false; });
    Array.prototype.forEach.call(document.querySelectorAll('video.sb-livea'), bind);
  };
  var boot = function () {
    if (!window.IntersectionObserver) return;
    near = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.__near = e.isIntersecting; if (e.isIntersecting) load(e.target); }); }, { rootMargin: '60% 100% 60% 100%' });
    vis = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target, on = e.intersectionRatio >= 0.6; v.__vis = on;
        if (on) { v.currentTime = 0; load(v); tryPlay(v); if (!v.paused) shown(v); }
        else { v.pause(); v.classList.remove('on'); }
      });
    }, { threshold: [0, 0.6] });
    var t = 0, sched = function () { if (!t) t = requestAnimationFrame(function () { t = 0; scan(); }); };
    new MutationObserver(sched).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-src', 'data-mirror'] });
    document.addEventListener('visibilitychange', function () { seen.forEach(function (v) { if (document.hidden) v.pause(); else tryPlay(v); }); });
    sched();
  };
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);

  /* bấm nhãn LIVE: phát lại từ đầu */
  var replay = function (box) {
    var v = box.querySelector('video.sb-livea'); if (!v || !v.getAttribute('src')) return;
    v.currentTime = 0; v.__vis = true; tryPlay(v);
  };

  SB.live = {
    canRecord: function () { return !!window.MediaRecorder; },
    record: record,
    play: play,
    replay: replay
  };
})();
