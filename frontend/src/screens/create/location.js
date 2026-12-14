/* Ghim vị trí khi đăng bài, và màn vị trí bị tắt. */
(function () {
  var S = SB.Screen, U = SB.util, ui = SB.ui;
  var C = SB.create, draft = C.draft, go = C.go;
  var NOTES = C.NOTES, VIS = C.VIS;

  SB.screens.PinLocation = class extends S {
    constructor(p) { super(p); const d = draft(); this.state = { vis: d.locVis || 0, locating: false }; }
    load(root) {
      SB.gmaps.create(root.querySelector('#sb-map')).then((m) => { if (this.__dead) return; this.map = m; this.drawMap(); });
      if (draft().lat == null) this.locate();
      /* ô nhập tên khu vực, chỉ hiện khi chọn "Khu vực" */
      const box = document.createElement('input');
      box.className = 'sb-area'; box.placeholder = SB.t('Tên khu vực (ví dụ: phường, quận)'); box.setAttribute('aria-label', SB.t('Tên khu vực')); box.value = draft().area;
      box.oninput = () => { draft().area = box.value; };
      box.hidden = this.state.vis !== 1;
      const done = root.querySelector('a[href="Post"]:not([aria-label])');
      done.parentNode.insertBefore(box, done.previousElementSibling);
      this.box = box;
    }
    locate() {
      this.setState({ locating: true });
      SB.geo.get().then((p) => { Object.assign(draft(), p); this.setState({ locating: false }); this.drawMap(); })
        .catch(() => { if (!this.__dead) SB.router.replace('LocationOff'); });
    }
    /* chỉ hiện vị trí của thiết bị, không cho kéo ghim đi nơi khác */
    drawMap() {
      const d = draft(); if (!this.map || this.__dead) return;
      const at = d.lat != null ? { lat: d.lat, lng: d.lng } : null;
      this.map.show({ posts: [], here: at, center: at, query: '' });
    }
    renderVals() {
      const d = draft(), s = this.state;
      return {
        nextLabel: d.locOnly ? SB.t('Lưu vị trí →') : d.editId ? SB.t('Xong') : SB.t('Tiếp tục →'),
        pinLabel: d.place || SB.t('Vị trí của bạn'), address: s.locating ? SB.t('Đang định vị…') : d.lat != null ? d.lat + ', ' + d.lng : SB.t('Chưa có vị trí'), refresh: () => this.locate(),
        vis: VIS.map((label, i) => ({ label, on: s.vis === i, bg: s.vis === i ? '#FFC83D' : '#FFFFFF', fg: '#111', pick: () => { d.locVis = i; if (this.box) this.box.hidden = i !== 1; this.setState({ vis: i }); } })),
        visNote: NOTES[s.vis],
        done: (e) => {
          e.preventDefault(); d.locVis = this.state.vis;
          /* đang sửa bài: ghim xong quay lại trang sửa, giữ nguyên ảnh và nội dung đã nhập */
          if (d.editId && !d.locOnly) return SB.router.back();
          if (d.editId) return this.run(SB.api.updatePost(d.editId, { lat: d.lat, lng: d.lng, area: d.area.trim(), locVis: d.locVis }), () => { SB.draft = null; ui.toast(SB.t('Đã cập nhật địa điểm')); SB.router.back(); });
          go('Post');
        }
      };
    }
  };

  SB.screens.LocationOff = class extends S {
    renderVals() {
      return {
        retry: (e) => { e.preventDefault(); SB.geo.get().then((p) => { Object.assign(draft(), p); SB.router.replace('PinLocation'); }).catch(() => ui.toast(SB.t('Hãy cho phép vị trí trong cài đặt trình duyệt.'))); },
        skip: (e) => { e.preventDefault(); Object.assign(draft(), { lat: null, lng: null }); if (draft().editId) return SB.router.back(); go('Post'); }
      };
    }
  };
})();
