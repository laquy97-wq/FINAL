/* Màn soạn bài (điểm, mô tả, ảnh bìa) và màn đã đăng. */
(function () {
  var S = SB.Screen, U = SB.util, ui = SB.ui;
  var C = SB.create, draft = C.draft, go = C.go;

  SB.screens.Post = class extends S {
    constructor(p) { super(p); const d = draft(); this.state = { view: 0, score: d.score, sponsored: d.sponsored, busy: false }; }
    load() {
      if (draft().locVis === null) this.run(SB.api.getSettings(), (s) => { if (draft().locVis === null) draft().locVis = s.loc; });
    }
    scrollTo(i) { const el = document.getElementById('pv-scroller'); if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); this.setState({ view: i }); }
    glide(to) {
      /* chuyển mượt: nội suy điểm hiển thị về giá trị mới bằng rAF, cập nhật DOM trực tiếp (không dựng lại màn hình để thanh trượt không bị giật) */
      if (this.shown == null) this.shown = to;
      this.target = to;
      if (this.raf) return;
      const step = () => {
        const diff = this.target - this.shown;
        this.shown = Math.abs(diff) < 0.01 ? this.target : this.shown + diff * 0.28;
        const m = U.scoreMix(this.shown), sc = U.score(this.target), $ = (id) => document.getElementById(id);
        const face = $('pv-face'), mo = $('pv-mouth'), num = $('pv-num'), lab = $('pv-label'), rg = $('pv-range');
        if (face) face.style.background = m.color;
        const ey = $('pv-eyes'), ar = $('pv-arcs'), tg = $('pv-tongue');
        if (ey) ey.style.opacity = 1 - m.joy;
        if (ar) ar.style.opacity = m.joy;
        if (tg) { tg.style.opacity = m.joy; tg.style.transform = 'rotate(-45deg) scaleY(' + m.joy + ')'; }
        if (mo) { mo.setAttribute('d', m.mouth); mo.setAttribute('fill-opacity', m.fill); }
        if (num) { num.style.color = m.color; num.textContent = this.shown.toFixed(1); }
        if (lab) lab.textContent = sc.label;
        if (rg) rg.style.accentColor = m.color;
        this.raf = this.shown === this.target ? 0 : requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    }
    renderVals() {
      const d = draft(), s = this.state, sc = U.score(s.score), P = d.photos, n = P.length, V = Math.min(s.view, Math.max(n - 1, 0)), cur = P[V] || {}, editing = !!d.editId;
      return {
        score: s.score, scoreText: sc.text, color: U.scoreMix(s.score).color, label: sc.label, mouth: sc.mouth, mouthD: U.scoreMix(s.score).mouth, mouthFill: U.scoreMix(s.score).fill, joyK: U.scoreMix(s.score).joy, eyeDot: 1 - U.scoreMix(s.score).joy,
        onScore: (e) => { if (this.shown == null) this.shown = this.state.score; d.score = parseFloat(e.target.value); this.state.score = d.score; this.glide(d.score); },
        place: d.place, onPlace: (e) => { d.place = e.target.value; }, caption: d.caption, onCaption: (e) => { d.caption = e.target.value; },
        count: n, addDisplay: !editing && n < SB.config.maxPhotos ? 'flex' : 'none', hasDisplay: n ? 'flex' : 'none', emptyDisplay: n ? 'none' : 'flex',
        slides: P.map((p, i) => ({ bg: U.photo(p.url), aria: SB.t('Ảnh {n}', { n: i + 1 }) })),
        dots: P.map((p, i) => ({ aria: SB.t('Đến ảnh {n}', { n: i + 1 }), w: i === V ? '20px' : '7px', bg: i === V ? '#FFC83D' : 'rgba(245,245,245,.6)', open: () => this.scrollTo(i) })),
        onSlide: (e) => { const k = Math.round(e.target.scrollLeft / (e.target.clientWidth || 358)); if (k !== this.state.view && k >= 0 && k < n) this.setState({ view: k }); },
        pos: V + 1, cur: { liveDisplay: cur.live ? 'flex' : 'none', play: (e) => SB.live.play(e.currentTarget.parentNode.parentNode, cur.live, cur.selfie), selfDisplay: cur.selfie ? 'flex' : 'none' },
        /* Bài đã đăng: chỉ được xóa bớt ảnh và luôn phải còn ít nhất 1 ảnh. */
        remove: () => {
          if (editing && n <= 1) return ui.toast(SB.t('Bài đăng cần giữ lại ít nhất 1 ảnh.'));
          d.photos = P.filter((_, k) => k !== V); if (!editing) d.cover = 0; this.setState({ view: Math.max(0, V - 1) });
        },
        scoreDisplay: editing ? 'none' : 'flex', sponsorDisplay: editing ? 'none' : 'flex', pinDisplay: editing ? 'none' : 'flex',
        editNoteDisplay: editing ? 'block' : 'none', editNote: SB.t('Sau khi đăng chỉ sửa được tên quán, mô tả và xóa bớt ảnh. Không thêm ảnh hay đổi địa điểm.'),
        setCover: () => { d.cover = V; this.setState({}); }, coverBtnDisplay: !editing && n > 1 ? 'flex' : 'none',
        coverLabel: V === d.cover ? SB.t('Ảnh bìa') : SB.t('Đặt làm bìa'), coverBg: V === d.cover ? '#FFC83D' : 'rgba(14,14,14,.82)', coverFg: V === d.cover ? '#111' : '#FFFFFF',
        sponsored: s.sponsored, swBg: s.sponsored ? '#FFC83D' : '#D9D3BE', swJustify: s.sponsored ? 'flex-end' : 'flex-start', toggleSponsor: () => { d.sponsored = !d.sponsored; this.setState({ sponsored: d.sponsored }); },
        submitLabel: editing ? SB.t('Lưu') : SB.t('Đăng'),
        backPost: (e) => { if (!editing) return; e.preventDefault(); SB.draft = null; SB.router.back(); },
        publish: (e) => {
          e.preventDefault();
          if (s.busy) return;
          if (!d.photos.length) return ui.toast(SB.t('Hãy chụp ít nhất 1 ảnh.'));
          const body = editing ? { caption: d.caption.trim(), place: d.place.trim(), photos: d.photos }
            : { score: d.score, caption: d.caption.trim(), place: d.place.trim(), address: d.address, area: d.area.trim(), lat: d.lat, lng: d.lng, locVis: d.locVis || 0, sponsored: d.sponsored };
          if (!editing) body.photos = [d.photos[d.cover]].concat(d.photos.filter((_, i) => i !== d.cover)).filter(Boolean);
          this.state.busy = true;
          (editing ? SB.api.updatePost(d.editId, body) : SB.api.createPost(body))
            .then((p) => { C.lastPost = p; SB.draft = null; return SB.refreshMe(); })
            .then(() => { if (!editing) { SB.draft = null; SB.router.reset(['Main']); return ui.toast(SB.t('Đã đăng bài thành công')); } SB.draft = null; ui.toast(SB.t('Đã lưu thay đổi')); SB.router.back(); })
            .catch((err) => { this.state.busy = false; ui.toast(err.message); });
        }
      };
    }
  };

  SB.screens.Posted = class extends S {
    renderVals() {
      const p = C.lastPost;
      if (!p) return { photos: '—', place: '—', score: '—', label: '', color: '#E7E1CC', href: 'Me' };
      const sc = U.score(p.score);
      return { photos: SB.t('{n} ảnh', { n: p.photos.length }), place: p.locVis === 2 ? SB.t('Đã ẩn') : (p.locVis === 1 ? p.area : U.placeLabel(p)) || SB.t('Không ghim'), score: sc.text, label: sc.label, color: sc.color, href: 'PostDetail?id=' + p.id };
    }
  };
})();
