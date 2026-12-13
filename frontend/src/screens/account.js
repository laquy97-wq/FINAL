(function () {
  var S = SB.Screen, ui = SB.ui;
  var go = function (p) { SB.router.go(p); };
  var emailOk = function (s) { return /^\S+@\S+\.\S+$/.test(s); };
  var btn = function (ok) { return { btnBg: ok ? '#FFC83D' : '#F3F0E4', btnFg: ok ? '#111' : '#A8A395', pe: ok ? 'auto' : 'none' }; };
  var rules = function (p, p2) {
    var a = p.length >= 8, b = /[A-Za-z]/.test(p) && /\d/.test(p), c = p2.length > 0 && p === p2, g = '#1F9D55', n = '#A3A3A3';
    return { ok: a && b && c, okLen: a ? g : n, okMix: b ? g : n, okMatch: c ? g : n };
  };

  /* phần chung: chọn số điện thoại / email */
  class Identity extends S {
    constructor(p) { super(p); this.state = { cc: SB.phone.current(), method: 'phone', email: '', phone: '', pass: '', pass2: '', name: '', code: '', show: false, agree: false }; }
    ident() { return this.state.method === 'phone' ? SB.phone.full(this.state.cc, this.state.phone) : this.state.email; }
    identOk() { return this.state.method === 'phone' ? SB.phone.valid(this.state.cc, this.state.phone) : emailOk(this.state.email); }
    base() {
      const s = this.state, ph = s.method === 'phone';
      const set = (k, f) => (e) => this.setState({ [k]: f ? f(e.target.value) : e.target.value });
      return {
        isPhone: ph, isEmail: !ph, phoneBg: ph ? '#FFC83D' : 'transparent', emailBg: ph ? 'transparent' : '#FFC83D', phoneDisplay: ph ? 'flex' : 'none', emailDisplay: ph ? 'none' : 'flex',
        setPhone: () => this.setState({ method: 'phone' }), setEmail: () => this.setState({ method: 'email' }),
        phone: s.phone, email: s.email, pass: s.pass, pass2: s.pass2, name: s.name, code: s.code, pwType: s.show ? 'text' : 'password', pwLabel: s.show ? SB.t('Ẩn') : SB.t('Hiện'), togglePw: () => this.setState({ show: !s.show }),
        onPhone: set('phone', (v) => v.replace(/[^\d ]/g, '').slice(0, 17)), flag: s.cc.flag, dial: s.cc.dial, pickCountry: () => SB.phone.pick((cc) => this.setState({ cc })), onEmail: set('email', (v) => v.trim()), onPass: set('pass'), onPass2: set('pass2'), onName: set('name'), onCode: set('code', (v) => v.replace(/\D/g, '').slice(0, 6))
      };
    }
  }

  SB.screens.Login = class extends Identity {
    renderVals() {
      return Object.assign(this.base(), {
        backDisplay: SB.router.canBack() ? 'flex' : 'none', back: () => SB.router.back(),
        submit: (e) => {
          e.preventDefault();
          if (!this.identOk() || !this.state.pass) return ui.toast(SB.t('Hãy nhập đủ thông tin đăng nhập.'));
          this.run(SB.api.login(this.state.method, this.ident(), this.state.pass).then(SB.refreshMe), () => SB.router.reset(['Main']));
        }
      });
    }
  };

  SB.screens.Register = class extends Identity {
    renderVals() {
      const s = this.state, r = rules(s.pass, s.pass2), ok = s.name.trim().length >= 2 && this.identOk() && r.ok && s.agree;
      return Object.assign(this.base(), r, btn(ok), {
        agree: s.agree, agreeBg: s.agree ? '#FFC83D' : '#FFFFFF', agreeOp: s.agree ? 1 : 0, toggleAgree: () => this.setState({ agree: !s.agree }),
        submit: (e) => {
          e.preventDefault(); if (!ok) return;
          this.run(SB.api.register({ name: s.name.trim(), method: s.method, ident: this.ident(), password: s.pass }), (res) => {
            if (res && res.needsOtp) { go('Otp'); ui.code(res); } else this.run(SB.refreshMe(), () => SB.router.reset(['Intro']));
          });
        }
      });
    }
  };

  SB.screens.Otp = class extends Identity {
    renderVals() {
      const c = this.state.code, ok = c.length === 6;
      return Object.assign(this.base(), btn(ok), {
        notReady: !ok, hint: ok ? SB.t('Đủ 6 số. Bấm Xác nhận để tiếp tục.') : SB.t('Còn {n} số nữa.', { n: 6 - c.length }),
        submit: (e) => { e.preventDefault(); this.run(SB.api.verifyOtp(c).then(SB.refreshMe), () => SB.router.reset(['Intro'])); },
        resend: (e) => { e.preventDefault(); this.run(SB.api.resendOtp(), (res) => { ui.toast(SB.t('Đã gửi lại mã.')); ui.code(res); }); }
      });
    }
  };

  var resetTarget = null;
  SB.screens.ForgotPassword = class extends Identity {
    renderVals() {
      const ok = this.identOk(), ph = this.state.method === 'phone';
      return Object.assign(this.base(), btn(ok), {
        hint: ok ? (ph ? SB.t('Mã sẽ được gửi qua tin nhắn SMS.') : SB.t('Mã sẽ được gửi tới email của bạn.')) : (ph ? SB.t('Nhập số điện thoại gồm 9 đến 10 số.') : SB.t('Nhập địa chỉ email hợp lệ.')),
        submit: (e) => { e.preventDefault(); resetTarget = [this.state.method, this.ident()]; this.run(SB.api.requestReset(resetTarget[0], resetTarget[1]), (res) => { go('ResetPassword'); ui.code(res); }); }
      });
    }
  };

  SB.screens.ResetPassword = class extends Identity {
    renderVals() {
      const s = this.state, r = rules(s.pass, s.pass2), ok = s.code.length === 6 && r.ok;
      return Object.assign(this.base(), r, btn(ok), {
        submit: (e) => { e.preventDefault(); this.run(SB.api.resetPassword(s.code, s.pass), () => { ui.toast(SB.t('Đã đặt lại mật khẩu.')); SB.router.reset(['Login']); }); },
        resend: (e) => { e.preventDefault(); if (!resetTarget) return go('ForgotPassword'); this.run(SB.api.requestReset(resetTarget[0], resetTarget[1]), (res) => { ui.toast(SB.t('Đã gửi lại mã.')); ui.code(res); }); }
      });
    }
  };

  SB.screens.LogoutConfirm = class extends S {
    renderVals() {
      return { method: SB.me && SB.me.method === 'email' ? 'email' : SB.t('số điện thoại'),
        confirm: (e) => { e.preventDefault(); this.run(SB.api.logout().then(SB.refreshMe), () => { SB.draft = null; SB.router.reset(['Login']); }); } };
    }
  };

  SB.screens.DeleteAccount = class extends S {
    constructor(p) { super(p); this.state = { text: '' }; }
    renderVals() {
      const ok = this.state.text.trim().toUpperCase() === SB.t('XÓA').toUpperCase();
      return { text: this.state.text, onText: (e) => this.setState({ text: e.target.value }), count: SB.me ? SB.me.postCount : 0,
        bg: ok ? '#FF5A5F' : '#F3F0E4', fg: ok ? '#111' : '#A8A395', pe: ok ? 'auto' : 'none',
        confirm: (e) => { e.preventDefault(); if (ok) this.run(SB.api.deleteAccount().then(SB.refreshMe), () => { SB.draft = null; ui.toast(SB.t('Đã xóa tài khoản')); SB.router.reset(['Login']); }); } };
    }
  };

  SB.screens.Help = class extends S {
    constructor(p) { super(p); this.state = { open: 0 }; }
    renderVals() {
      const items = [
        [SB.t('Vì sao tôi không tải được ảnh từ thư viện?'), SB.t('SnapBite chỉ nhận ảnh chụp trực tiếp từ camera để mọi món bạn thấy đều là món thật, đúng lúc.')],
        [SB.t('Có bắt buộc ghim vị trí không?'), SB.t('Không. Bạn đăng bình thường. Nếu ghim, SnapBite lấy vị trí thiết bị của bạn làm nơi ăn món đó, nên quán vỉa hè hay chỗ không có tên đều ghim được.')],
        [SB.t('Điểm từ 1.0 đến 10.0 tính cho cái gì?'), SB.t('Điểm thuộc về món bạn vừa ăn, không phải toàn bộ quán.')],
        [SB.t('Làm sao ẩn tên quán khỏi bài đăng?'), SB.t('Khi đăng, chọn Ghim vị trí rồi chọn Khu vực hoặc Ẩn. Bạn cũng đặt mặc định trong Quyền riêng tư.')]];
      const doc = (k) => (e) => { e.preventDefault(); ui.doc(k); };
      return { terms: doc('terms'), privacy: doc('privacy'), faqs: items.map((it, i) => { const o = this.state.open === i; return { q: it[0], a: it[1], open: o, mark: o ? '−' : '+', display: o ? 'block' : 'none', toggle: () => this.setState({ open: o ? -1 : i }) }; }) };
    }
  };

  SB.screens.Offline = class extends S {
    renderVals() { return { retry: (e) => { e.preventDefault(); if (navigator.onLine) go(SB.me ? 'Main' : 'MainGuest'); else ui.toast(SB.t('Vẫn chưa có kết nối.')); } }; }
  };

  /* xem lại giới thiệu từ Trợ giúp thì đóng là về Trợ giúp, không đi tiếp bước làm quen */
  SB.screens.Intro = class extends SB.Screen {
    renderVals() {
      const again = SB.router.canBack();
      return { startLabel: again ? SB.t('Đóng') : SB.t('Bắt đầu'), start: (e) => { e.preventDefault(); if (again) SB.router.back(); else SB.router.go('FollowPick'); } };
    }
  };
})();

/* Trang chào mừng, chỉ hiện ở lần mở đầu tiên */
SB.screens.Welcome = class extends SB.Screen {
  renderVals() {
    const done = (list) => { try { localStorage.setItem('sb-welcomed', '1'); } catch (e) { /* không lưu được thì lần sau hiện lại */ } SB.router.reset(list); };
    return { explore: () => done(['MainGuest']), login: () => done(['MainGuest', 'Login']) };
  }
};

/* Chọn ngôn ngữ và giao diện, chỉ hiện ở lần mở đầu tiên (trước trang chào mừng) */
SB.screens.LanguagePick = class extends SB.Screen {
  constructor(p) { super(p); this.state = { lang: SB.lang }; }
  renderVals() {
    const cur = this.state.lang, th = SB.theme.get();
    return {
      langs: Object.keys(SB.langs).map((k) => ({ name: SB.langs[k], on: k === cur, mark: k === cur ? '✓' : '', ring: k === cur ? '#FFC83D' : 'transparent', pick: () => this.setState({ lang: k }) })),
      themes: [['light', 'Sáng'], ['dark', 'Tối'], ['system', 'Theo hệ thống']].map((o) => ({ name: SB.t(o[1]), on: th === o[0], bg: th === o[0] ? '#FFC83D' : 'transparent', pick: () => { SB.theme.set(o[0]); this.setState({}); } })),
      next: () => {
        try { localStorage.setItem('sb-langset', '1'); if (cur !== SB.lang) localStorage.setItem('sb-lang', cur); } catch (e) { /* không lưu được thì lần sau hỏi lại */ }
        if (cur === SB.lang) return SB.router.reset(['Welcome']);
        history.replaceState({ i: 0 }, '', '#/Welcome'); location.reload();
      }
    };
  }
};
