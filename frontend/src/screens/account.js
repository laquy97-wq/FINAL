(function () {
  var S = SB.Screen, ui = SB.ui;
  var go = function (p) { SB.router.go(p); };
  var emailOk = function (s) { return /^\S+@\S+\.\S+$/.test(s); };
  var btn = function (ok) { return { btnBg: ok ? '#FFC83D' : '#F3F0E4', btnFg: ok ? '#111' : '#A8A395', pe: ok ? 'auto' : 'none' }; };
  var rules = function (p, p2) {
    var a = p.length >= 8, b = /[A-Za-z]/.test(p) && /\d/.test(p), c = p2.length > 0 && p === p2, g = '#1F9D55', n = '#A3A3A3';
    return { ok: a && b && c, okLen: a ? g : n, okMix: b ? g : n, okMatch: c ? g : n };
  };

  /* phần chung: email + mật khẩu (số điện thoại chỉ được thêm ở bước xác minh tài khoản) */
  class Identity extends S {
    constructor(p) { super(p); this.state = { email: '', pass: '', pass2: '', name: '', code: '', show: false, agree: false }; }
    ident() { return this.state.email; }
    identOk() { return emailOk(this.state.email); }
    base() {
      const s = this.state;
      if (!this.food) { const all = ['burger', 'pizza', 'coffee', 'icecream', 'noodle', 'apple', 'donut', 'fries', 'cherry']; for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } this.food = all.slice(); const h = all.slice(); for (let i = h.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [h[i], h[j]] = [h[j], h[i]]; } this.hero = h; }
      const set = (k, f) => (e) => this.setState({ [k]: f ? f(e.target.value) : e.target.value });
      return {
        email: s.email, pass: s.pass, pass2: s.pass2, name: s.name, code: s.code, pwType: s.show ? 'text' : 'password', pwLabel: s.show ? SB.t('Ẩn') : SB.t('Hiện'), eye: s.show ? '#ic-eyeoff' : '#ic-eye', f1: '#ic-' + this.food[0], f2: '#ic-' + this.food[1], f3: '#ic-' + this.food[2], f4: '#ic-' + this.food[3], h1: '#ic-' + this.hero[0], h2: '#ic-' + this.hero[1], h3: '#ic-' + this.hero[2], h4: '#ic-' + this.hero[3], h5: '#ic-' + this.hero[4], togglePw: () => this.setState({ show: !s.show }),
        onEmail: set('email', (v) => v.trim()), onPass: set('pass'), onPass2: set('pass2'), onName: set('name'), onCode: set('code', (v) => v.replace(/\D/g, '').slice(0, 6))
      };
    }
    /* Facebook / Google: tài khoản mới thì sang bước xác minh, tài khoản cũ vào thẳng app */
    social(sdk, api) {
      return (e) => {
        e.preventDefault();
        this.run(sdk.login().then((f) => api(f)).then((r) => SB.refreshMe().then(() => r)), (r) => SB.router.reset([r && r.isNew ? 'VerifyAccount?from=signup' : 'Main']));
      };
    }
    facebook() { return this.social(SB.facebook, (f) => SB.api.loginFacebook(f)); }
    google() { return this.social(SB.google, (f) => SB.api.loginGoogle(f)); }
  }

  SB.screens.Login = class extends Identity {
    load() { super.load(); SB.facebook.preload(); SB.google.preload(); }
    renderVals() {
      const s = this.state, ok = emailOk(s.email) && s.pass.length > 0;
      return Object.assign(this.base(), {
        backDisplay: SB.router.canBack() ? 'flex' : 'none', back: () => SB.router.back(), facebook: this.facebook(), google: this.google(),
        btnBg: ok ? '#111111' : '#D9D5C6', btnFg: ok ? '#FFFFFF' : '#8A8576',
        submit: (e) => {
          e.preventDefault();
          if (!ok) return ui.toast(SB.t('Hãy nhập đủ thông tin đăng nhập.'));
          this.run(SB.api.login('email', this.ident(), s.pass).then(SB.refreshMe), () => SB.router.reset(['Main']));
        }
      });
    }
  };

  SB.screens.Register = class extends Identity {
    load() { super.load(); SB.facebook.preload(); SB.google.preload(); }
    renderVals() {
      const s = this.state, r = rules(s.pass, s.pass2), ok = s.name.trim().length >= 2 && this.identOk() && r.ok && s.agree;
      return Object.assign(this.base(), r, btn(ok), {
        agree: s.agree, agreeBg: s.agree ? '#FFC83D' : '#FFFFFF', agreeOp: s.agree ? 1 : 0, toggleAgree: () => this.setState({ agree: !s.agree }), facebook: this.facebook(), google: this.google(),
        submit: (e) => {
          e.preventDefault(); if (!ok) return;
          this.run(SB.api.register({ name: s.name.trim(), method: 'email', ident: this.ident(), password: s.pass }), (res) => {
            if (res && res.needsOtp) { go('Otp'); ui.code(res); } else this.run(SB.refreshMe(), () => SB.router.reset(['VerifyAccount?from=signup']));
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
        submit: (e) => { e.preventDefault(); this.run(SB.api.verifyOtp(c).then(SB.refreshMe), () => SB.router.reset(['VerifyAccount?from=signup'])); },
        resend: (e) => { e.preventDefault(); this.run(SB.api.resendOtp(), (res) => { ui.toast(SB.t('Đã gửi lại mã.')); ui.code(res); }); }
      });
    }
  };

  /* Xác minh tài khoản: thêm số điện thoại và nhập mã gửi tới số đó */
  SB.screens.VerifyAccount = class extends S {
    constructor(p) { super(p); const m = SB.me || {}; this.state = { cc: SB.phone.current(), phone: '', code: '', step: m.verified ? 'done' : 'phone', full: '' }; }
    finish() { if (this.props.from === 'signup') SB.router.reset(['Intro']); else SB.router.back('Settings'); }
    renderVals() {
      const s = this.state, m = SB.me || {}, full = SB.phone.full(s.cc, s.phone), okPhone = SB.phone.valid(s.cc, s.phone), okCode = s.code.length === 6;
      const on = (st) => (s.step === st ? 'flex' : 'none');
      const ok = s.step === 'phone' ? okPhone : s.step === 'code' ? okCode : true;
      const signup = this.props.from === 'signup';
      return Object.assign(btn(ok), {
        phoneDisplay: on('phone'), codeDisplay: on('code'), doneDisplay: on('done'), phone: s.phone, code: s.code, flag: s.cc.flag, dial: s.cc.dial, sentTo: s.full ? SB.t('Mã đã gửi tới {n}', { n: s.full }) : '', current: m.phone || '',
        backDisplay: signup ? 'none' : 'flex', skipDisplay: signup && s.step !== 'done' ? 'flex' : 'none',
        title: s.step === 'done' ? SB.t('Tài khoản đã được xác minh') : SB.t('Xác minh tài khoản'),
        sub: s.step === 'phone' ? SB.t('Thêm số điện thoại để bảo vệ tài khoản và lấy lại khi cần. Bạn có thể làm sau.') : s.step === 'code' ? SB.t('Nhập mã gồm 6 số vừa gửi tới số điện thoại của bạn.') : SB.t('Số điện thoại của bạn đã được xác minh.'),
        mainLabel: s.step === 'phone' ? SB.t('Gửi mã') : s.step === 'code' ? SB.t('Xác minh') : (signup ? SB.t('Tiếp tục') : SB.t('Xong')),
        pickCountry: () => SB.phone.pick((cc) => this.setState({ cc })), onPhone: (e) => this.setState({ phone: e.target.value.replace(/[^\d ]/g, '').slice(0, 17) }), onCode: (e) => this.setState({ code: e.target.value.replace(/\D/g, '').slice(0, 6) }),
        skip: (e) => { e.preventDefault(); this.finish(); },
        change: (e) => { e.preventDefault(); this.setState({ step: 'phone', code: '', phone: '' }); },
        resend: (e) => { e.preventDefault(); this.run(SB.api.requestPhone(s.full), (res) => { ui.toast(SB.t('Đã gửi lại mã.')); ui.code(res); }); },
        submit: (e) => {
          e.preventDefault(); if (!ok) return;
          if (s.step === 'phone') return this.run(SB.api.requestPhone(full), (res) => { this.setState({ step: 'code', full, code: '' }); ui.code(res); });
          if (s.step === 'code') return this.run(SB.api.verifyPhone(s.code).then(SB.refreshMe), () => { ui.toast(SB.t('Đã xác minh tài khoản.')); this.setState({ step: 'done' }); });
          this.finish();
        }
      });
    }
  };

  var resetTarget = null;
  SB.screens.ForgotPassword = class extends Identity {
    renderVals() {
      const ok = this.identOk();
      return Object.assign(this.base(), btn(ok), {
        hint: ok ? SB.t('Mã sẽ được gửi tới email của bạn.') : SB.t('Nhập địa chỉ email hợp lệ.'),
        submit: (e) => { e.preventDefault(); resetTarget = ['email', this.ident()]; this.run(SB.api.requestReset(resetTarget[0], resetTarget[1]), (res) => { go('ResetPassword'); ui.code(res); }); }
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
      return { method: SB.me && SB.me.method === 'facebook' ? 'Facebook' : 'email',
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
