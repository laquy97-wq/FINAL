/* Màn chụp ảnh (kèm quay Live) và màn camera bị tắt. */
(function () {
  var S = SB.Screen, U = SB.util, ui = SB.ui;
  var C = SB.create, draft = C.draft, go = C.go;

  SB.screens.Capture = class extends S {
    constructor(p) {
      super(p);
      if (SB.draft && SB.draft.editId) SB.draft = null;
      this.state = { multi: draft().photos.length > 1, front: false, live: false, recording: false, shots: draft().photos.slice() };
    }
    load(root) {
      this.video = root.querySelector('#cam');
      /* iPhone tắt camera khi chuyển app; quay lại thì mở lại */
      this.onShow = () => { if (!document.hidden && !this.native) this.start(); };
      document.addEventListener('visibilitychange', this.onShow);
      this.start();
    }
    hint() {
      if (this.__dead || this.video.parentNode.querySelector('.sb-camhint')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sb-camhint'; b.textContent = SB.t('Chạm để bật xem trước');
      b.onclick = () => { this.video.play().then(() => b.remove(), () => this.start()); };
      this.video.parentNode.appendChild(b);
      this.video.addEventListener('playing', () => b.remove(), { once: true });
    }
    useNative(why) {
      this.native = true;
      const note = document.createElement('div');
      note.className = 'sb-camnote';
      note.textContent = SB.t('Bấm nút tròn để mở camera của máy. ') + why;
      this.video.parentNode.appendChild(note);
    }
    start() {
      SB.camera.start(this.video, this.state.front).then((how) => {
        if (how === 'tap') this.hint();
        else if (how) setTimeout(() => { if (!this.__dead && (this.video.paused || !this.video.videoWidth)) this.hint(); }, 2500);
      }).catch((e) => {
        if (this.__dead || e.name === 'AbortError') return;
        SB.cameraReason = SB.camera.reason(e);
        if (SB.camera.canNative()) { if (!this.native) this.useNative(SB.cameraReason); }
        else SB.router.replace('CameraOff');
      });
    }
    unmount() { document.removeEventListener('visibilitychange', this.onShow); SB.camera.stop(); }
    renderVals() {
      const s = this.state, max = s.multi ? SB.config.maxPhotos : 1;
      const keep = (shots) => { draft().photos = shots; this.setState({ shots }); };
      const slots = [0, 1, 2, 3, 4].map((i) => {
        const sh = s.shots[i];
        return { bg: sh ? U.photo(sh.url) : 'transparent', border: sh ? '0' : '2px dashed ' + (i < max ? '#D9D3BE' : '#E9E4D2'), liveDisplay: sh && sh.live ? 'flex' : 'none', selfDisplay: sh && sh.selfie ? 'flex' : 'none', delDisplay: sh ? 'flex' : 'none',
          delLabel: SB.t('Xóa ảnh {n}', { n: i + 1 }), aria: sh ? SB.t('Ảnh {n}', { n: i + 1 }) : SB.t('Ô trống'), remove: () => keep(s.shots.filter((_, k) => k !== i)) };
      });
      const has = s.shots.length > 0, multi = max > 1;
      return {
        slots, count: s.shots.length, max, multi, single: !multi, modeVis: 'visible', closeHref: 'Main',
        singleBg: multi ? 'transparent' : '#FFC83D', singleFg: multi ? '#6B6B6B' : '#111', multiBg: multi ? '#FFC83D' : 'transparent', multiFg: multi ? '#111' : '#6B6B6B',
        setSingle: () => { this.setState({ multi: false }); keep(this.state.shots.slice(-1)); }, setMulti: () => this.setState({ multi: true }),
        front: s.front, mirror: s.front ? 'scaleX(-1)' : 'none', flipBg: s.front ? '#FFC83D' : '#111111', flipFg: '#C9C9C9',
        flip: () => { if (this.state.recording) return; this.state.front = !this.state.front; this.setState({}); if (this.native) SB.ui.toast(this.state.front ? SB.t('Sẽ mở camera trước') : SB.t('Sẽ mở camera sau')); else this.start(); },
        liveBtnDisplay: SB.live.canRecord() ? 'flex' : 'none', live: s.live, liveFg: s.live ? '#FFC83D' : '#FFFFFF',
        liveText: s.recording ? SB.t('Đang quay…') : 'Live',
        toggleLive: () => { if (this.state.recording) return; if (this.native) return ui.toast(SB.t('Live Photo cần camera xem trực tiếp trong app.')); this.setState({ live: !this.state.live }); },
        shoot: () => {
          if (this.state.recording) return;
          const add = (url, live) => {
            const shot = { url, selfie: this.state.front }, a = this.state.shots;
            if (live) shot.live = live;
            if (max === 1) keep([shot]); else if (a.length < max) keep(a.concat([shot])); else ui.toast(SB.t('Đã đủ {n} ảnh.', { n: max }));
          };
          if (this.native) { if (max > 1 && this.state.shots.length >= max) return ui.toast(SB.t('Đã đủ {n} ảnh.', { n: max })); return SB.camera.native(this.state.front, add); }
          const url = SB.camera.snap(this.video, this.state.front);
          if (!url) return ui.toast(SB.t('Camera chưa sẵn sàng.'));
          if (!this.state.live || (max > 1 && this.state.shots.length >= max)) return add(url);
          this.setState({ recording: true });
          SB.live.record(2500).then((clip) => {
            /* rời màn chụp giữa chừng thì bỏ */
            if (this.__dead) return;
            this.state.recording = false;
            if (!clip) ui.toast(SB.t('Không quay được Live, đã giữ ảnh tĩnh.'));
            add(url, clip);
            this.setState({});
          });
        },
        none: !has || s.recording, nextBg: has ? '#FFC83D' : '#FFFFFF', nextFg: has ? '#4A4A4A' : '#A8A395', nextPe: has && !s.recording ? 'auto' : 'none'
      };
    }
  };

  SB.screens.CameraOff = class extends S {
    renderVals() {
      return { reason: SB.cameraReason || SB.t('SnapBite chỉ nhận ảnh chụp trực tiếp, nên cần camera để bạn đăng món.'),
        retry: (e) => {
          e.preventDefault();
          const md = navigator.mediaDevices;
          if (!md) return ui.toast(SB.camera.reason());
          md.getUserMedia({ video: true }).then((m) => { m.getTracks().forEach((t) => t.stop()); SB.perm.mark('cam', 'granted'); SB.cameraReason = ''; SB.router.replace('Capture'); })
            .catch((err) => { SB.perm.mark('cam', 'denied'); SB.cameraReason = SB.camera.reason(err); this.setState({}); ui.toast(SB.t('Vẫn chưa mở được camera.')); });
        } };
    }
  };
})();
