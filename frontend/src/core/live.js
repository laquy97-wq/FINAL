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

  /* phát đoạn Live đè lên ảnh trong khung `box`, hết thì trở lại ảnh */
  var play = function (box, url) {
    if (!url || box.querySelector('video.sb-livev')) return;
    var v = document.createElement('video');
    v.className = 'sb-livev'; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', '');
    v.onended = v.onerror = v.onclick = function () { v.remove(); };
    v.src = url; box.appendChild(v);
    v.play().catch(function () { v.remove(); });
  };

  SB.live = {
    canRecord: function () { return !!window.MediaRecorder; },
    record: record,
    play: play
  };
})();
