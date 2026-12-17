/* Hồ sơ, theo dõi, tin nhắn, thông báo, cài đặt */
(function () {
  var S = SB.Screen, U = SB.util, ui = SB.ui;
  var go = function (p) { SB.router.go(p); };
  var follow = function (on) { return { label: on ? SB.t('Đang theo dõi') : SB.t('Theo dõi'), bg: on ? '#FFFFFF' : '#FFC83D', fg: '#111', on: on }; };

  var changePhoto = function (screen, key) {
    return function (e) {
      e.preventDefault();
      ui.pickImage(key === 'cover' ? 3 : 1, key === 'cover' ? 1200 : 480, function (url) {
        var patch = {}; patch[key] = url;
        SB.api.updateMe(patch).then(SB.refreshMe).then(function () {
          ui.toast(key === 'cover' ? SB.t('Đã đổi ảnh bìa') : SB.t('Đã đổi ảnh đại diện'));
          if (screen.load) screen.load(); screen.setState({});
        }).catch(function (err) { ui.toast(err.message); });
      });
    };
  };

  class ProfileBase extends S {
    constructor(p) { super(p); this.state = { user: null, posts: null }; }
    uid() { return this.props.id || (SB.me && SB.me.id); }
    load() { this.run(Promise.all([SB.api.getUser(this.uid()), SB.api.userPosts(this.uid())]), ([user, posts]) => this.setState({ user, posts })); }
    profile() {
      const u = this.state.user || { name: '', handle: '', bio: '', postCount: 0, followerCount: 0, followingCount: 0 }, id = this.uid();
      return Object.assign(U.avatar(u), { name: u.name, handle: u.handle ? '@' + u.handle : '', bio: u.bio, cover: U.photo(u.cover), postCount: u.postCount, followerCount: u.followerCount, followingCount: u.followingCount,
        followersHref: 'Followers?id=' + id + '&tab=0', followingHref: 'Followers?id=' + id + '&tab=1',
        emptyDisplay: this.state.posts && !this.state.posts.length ? 'flex' : 'none',
        tiles: (this.state.posts || []).map((p) => { const sc = U.score(p.score); return { href: 'PostDetail?id=' + p.id + '&u=' + p.author.id, aria: SB.t('Bài đăng, {n} điểm', { n: sc.text }), bg: U.photo(p.photos[0].url), score: sc.text, color: sc.color }; }) });
    }
  }
  SB.screens.Me = class extends ProfileBase {
    renderVals() { return Object.assign(this.profile(), { emptyText: SB.t('Bấm nút máy ảnh để đăng món đầu tiên.') }); }
  };
  SB.screens.Profile = class extends ProfileBase {
    renderVals() {
      const u = this.state.user, f = follow(!!u && u.isFollowing), id = this.uid();
      return Object.assign(this.profile(), f, { emptyText: SB.t('Người này chưa đăng món nào.'), chatHref: 'Chat?id=' + id, menuHref: 'PostMenu?uid=' + id,
        toggle: () => { if (!SB.me) return go('LoginRequired'); this.run(SB.api.toggleFollow(id), () => this.load()); } });
    }
  };

  SB.screens.EditProfile = class extends S {
    constructor(p) { super(p); const u = SB.me || {}; this.state = { name: u.name || '', handle: u.handle || '', bio: u.bio || '' }; }
    renderVals() {
      const s = this.state, u = SB.me || {};
      return Object.assign(U.avatar(u), { pickCover: changePhoto(this, 'cover'), pickAvatar: changePhoto(this, 'avatar'), cover: U.photo(u.cover), name: s.name, handle: s.handle, bio: s.bio,
        onName: (e) => this.setState({ name: e.target.value }), onHandle: (e) => this.setState({ handle: e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '') }), onBio: (e) => this.setState({ bio: e.target.value }),
        save: (e) => {
          e.preventDefault();
          if (s.name.trim().length < 2 || s.handle.length < 2) return ui.toast(SB.t('Tên và ID cần ít nhất 2 ký tự.'));
          this.run(SB.api.updateMe({ name: s.name.trim(), handle: s.handle, bio: s.bio.trim() }).then(SB.refreshMe), () => { ui.toast(SB.t('Đã lưu hồ sơ')); SB.router.back('Me'); });
        } });
    }
  };

  var personRow = function (screen, u, reload) {
    var a = U.avatar(u), f = follow(u.isFollowing);
    return Object.assign(f, { name: u.name, handle: '@' + u.handle, color: a.avBg, initial: a.ini, posts: u.postCount, href: 'Profile?id=' + u.id, toggle: () => { if (!SB.me) return go('LoginRequired'); screen.run(SB.api.toggleFollow(u.id), reload); } });
  };

  SB.screens.Followers = class extends S {
    constructor(p) { super(p); this.state = { tab: +p.tab || 0, a: null, b: null, name: '' }; }
    load() { const id = this.props.id || SB.me.id; this.run(Promise.all([SB.api.followers(id), SB.api.following(id), SB.api.getUser(id)]), ([a, b, u]) => this.setState({ a, b, name: u.name })); }
    renderVals() {
      const s = this.state, t = s.tab, list = (t ? s.b : s.a) || [];
      return { title: s.name, n0: s.a ? s.a.length : '', n1: s.b ? s.b.length : '', emptyDisplay: s.a && !list.length ? 'flex' : 'none',
        rows: list.map((u) => { const r = personRow(this, u, () => this.load()); if (u.isMe) { r.label = SB.t('Bạn'); r.href = 'Me'; r.toggle = () => go('Me'); } return r; }),
        t0: !t, t1: !!t, bg0: t ? 'transparent' : '#FFC83D', fg0: t ? '#6B6B6B' : '#111', bg1: t ? '#FFC83D' : 'transparent', fg1: t ? '#111' : '#6B6B6B', tab0: () => this.setState({ tab: 0 }), tab1: () => this.setState({ tab: 1 }) };
    }
  };

  SB.screens.FollowPick = class extends S {
    constructor(p) { super(p); this.state = { users: null }; }
    load() { this.run(SB.api.searchUsers(''), (users) => this.setState({ users })); }
    renderVals() {
      const list = this.state.users || [], n = list.filter((u) => u.isFollowing).length;
      return { rows: list.slice(0, 20).map((u) => personRow(this, u, () => this.load())), emptyDisplay: this.state.users && !list.length ? 'flex' : 'none', cta: n ? SB.t('Tiếp tục ({n})', { n: n }) : SB.t('Bỏ qua') };
    }
  };

  SB.screens.Blocked = class extends S {
    constructor(p) { super(p); this.state = { list: null, undone: 0 }; }
    load() { this.run(SB.api.blocked(), (list) => this.setState({ list })); }
    renderVals() {
      const s = this.state, L = s.list || [];
      return { rows: L.map((u) => ({ initial: U.avatar(u).ini || u.name.charAt(0), name: u.name, handle: '@' + u.handle, unblock: () => this.run(SB.api.unblock(u.id), () => { this.setState({ undone: s.undone + 1 }); this.load(); }) })),
        emptyDisplay: s.list && !L.length ? 'flex' : 'none', note: s.undone ? SB.t('Đã bỏ chặn {n} người.', { n: s.undone }) : SB.t('Người bị chặn không thể xem bài đăng hay nhắn tin cho bạn.') };
    }
  };

  SB.screens.Inbox = class extends S {
    constructor(p) { super(p); this.state = { list: [] }; }
    load() { this.run(SB.api.threads(), (list) => { if (!list.length) return SB.router.replace('InboxEmpty'); this.setState({ list }); }); }
    renderVals() { return { rows: this.state.list.map((t) => Object.assign(U.avatar(t.user), { href: 'Chat?id=' + t.user.id, name: t.user.name, last: t.last || SB.t('Đã gửi một món'), when: U.ago(t.at), w: t.unread ? '700' : '500' })) }; }
  };

  SB.screens.NewMessage = class extends S {
    constructor(p) { super(p); this.state = { q: '', list: null }; }
    load() { this.run(SB.api.following(SB.me.id), (list) => this.setState({ list })); }
    renderVals() {
      const q = this.state.q.trim().toLowerCase();
      const people = (this.state.list || []).filter((u) => !q || (u.name + ' ' + u.handle).toLowerCase().includes(q)).map((u) => { const a = U.avatar(u); return { name: u.name, handle: '@' + u.handle, ini: a.ini, bg: a.avBg, href: 'Chat?id=' + u.id }; });
      return { q: this.state.q, onQ: (e) => this.setState({ q: e.target.value }), people, emptyDisplay: this.state.list && !people.length ? 'block' : 'none' };
    }
  };

  SB.screens.Chat = class extends S {
    constructor(p) { super(p); this.state = { user: null, msgs: null, draft: '' }; }
    load() {
      if (!this.props.id) return SB.router.replace('Inbox');
      this.run(SB.api.getUser(this.props.id), (user) => this.setState({ user }));
      this.fetch();
      this.timer = setInterval(() => this.fetch(), 5000);
    }
    unmount() { clearInterval(this.timer); }
    fetch() {
      this.run(SB.api.messages(this.props.id), (msgs) => {
        const grew = !this.state.msgs || msgs.length > this.state.msgs.length;
        this.setState({ msgs });
        if (grew) setTimeout(() => { const el = document.getElementById('chat-scroll'); if (el) el.scrollTop = el.scrollHeight; }, 30);
      });
    }
    renderVals() {
      const s = this.state, u = s.user || { name: '' };
      return Object.assign(U.avatar(u), {
        name: u.name, profileHref: 'Profile?id=' + this.props.id, emptyDisplay: s.msgs && !s.msgs.length ? 'flex' : 'none',
        msgs: (s.msgs || []).map((m) => { const p = m.post; return { side: m.mine ? 'flex-end' : 'flex-start', bubble: m.mine ? '#FFC83D' : '#FFFFFF', text: m.text, textDisplay: m.text ? 'block' : 'none', time: U.clock(m.createdAt) + (m.mine ? (m.read ? SB.t(' · Đã xem') : SB.t(' · Đã gửi')) : ''),
          cardDisplay: p ? 'flex' : 'none', href: p ? 'PostDetail?id=' + p.id : 'Chat?id=' + this.props.id, thumb: p ? U.photo(p.photos[0].url) : 'transparent', title: p ? p.caption || SB.t('Món ăn') : '', place: p ? U.placeLabel(p) : '', score: p ? U.score(p.score).text : '' }; }),
        draft: s.draft, onDraft: (e) => this.setState({ draft: e.target.value }), sendBg: s.draft.trim() ? '#FFC83D' : '#F1E3B0',
        send: () => { const t = this.state.draft.trim(); if (!t) return ui.toast(SB.t('Hãy nhập tin nhắn.')); this.run(SB.api.sendMessage(this.props.id, { text: t }), () => { this.setState({ draft: '' }); this.fetch(); }); }
      });
    }
  };

  SB.screens.Share = class extends S {
    constructor(p) { super(p); this.state = { list: null, sel: [], copied: false }; this.post = null; this.blob = null; }
    load() {
      this.run(Promise.all([SB.api.following(SB.me.id), SB.api.getPost(this.props.id)]), (r) => {
        this.post = r[1]; this.setState({ list: r[0] });
        /* dựng sẵn ảnh thẻ để nút chia sẻ mở menu của máy ngay khi chạm */
        SB.share.card(this.post).then((b) => { this.blob = b; }, () => {});
      });
    }
    renderVals() {
      const s = this.state, n = s.sel.length, url = SB.share.url(this.props.id);
      return {
        people: (s.list || []).map((u) => { const a = U.avatar(u), on = s.sel.indexOf(u.id) >= 0; return { initial: a.ini, name: u.name, color: a.avBg, on, ring: on ? '0 0 0 3px #FFC83D' : 'none', check: on ? 'flex' : 'none', toggle: () => this.setState({ sel: on ? s.sel.filter((x) => x !== u.id) : s.sel.concat([u.id]) }) }; }),
        emptyDisplay: s.list && !s.list.length ? 'block' : 'none', copy: () => { ui.copy(url); this.setState({ copied: true }); }, copyLabel: s.copied ? SB.t('Đã sao chép liên kết') : SB.t('Sao chép liên kết'),
        sendLabel: n ? SB.t('Gửi cho {n} người', { n: n }) : SB.t('Chọn người để gửi'), sendBg: n ? '#FFC83D' : '#F3F0E4', sendFg: n ? '#111' : '#A8A395', sendPe: n ? 'auto' : 'none',
        send: (e) => { e.preventDefault(); this.run(Promise.all(s.sel.map((id) => SB.api.sendMessage(id, { postId: this.props.id }))), () => { ui.toast(SB.t('Đã gửi')); SB.router.back(); }); },
        external: (e) => { e.preventDefault(); if (this.post) SB.share.send(this.post, this.blob); else ui.copy(url); },
        saveImg: (e) => { e.preventDefault(); if (this.post) SB.share.save(this.post, this.blob); },
        close: (e) => { e.preventDefault(); SB.router.back(); }
      };
    }
  };

  SB.screens.Notifications = class extends S {
    constructor(p) { super(p); this.state = { list: null }; }
    load() { this.run(SB.api.notifications(), (list) => { this.setState({ list }); this.run(SB.api.readNotifications()); }); }
    renderVals() {
      const TEXT = { like: SB.t('đã thích bài của bạn'), follow: SB.t('bắt đầu theo dõi bạn'), save: SB.t('đã lưu món của bạn'), comment: SB.t('bình luận: ') };
      const L = this.state.list || [];
      return { emptyDisplay: this.state.list && !L.length ? 'flex' : 'none',
        rows: L.map((n) => { const isF = n.type === 'follow', on = n.from.isFollowing; return Object.assign(U.avatar(n.from), { name: n.from.name, text: TEXT[n.type] + (n.type === 'comment' ? n.text : ''), when: U.ago(n.createdAt),
          href: isF ? 'Profile?id=' + n.from.id : n.type === 'comment' ? 'Comments?id=' + n.postId : 'PostDetail?id=' + n.postId,
          btn: isF ? 'block' : 'none', label: on ? SB.t('Đang theo dõi') : SB.t('Theo dõi lại'), bg: on ? '#F3F0E4' : '#FFC83D', toggle: () => this.run(SB.api.toggleFollow(n.from.id), () => this.load()) }); }) };
    }
  };

  class WithSettings extends S {
    constructor(p) { super(p); this.state = { s: { loc: 0, msg: 0, push: false, notif: [false, false, false, false, false] } }; }
    load() { this.run(SB.api.getSettings(), (s) => this.setState({ s })); }
    put(patch) { this.setState({ s: Object.assign({}, this.state.s, patch) }); this.run(SB.api.saveSettings(patch)); }
  }
  SB.screens.Settings = class extends WithSettings {
    constructor(p) { super(p); this.state.loc = SB.perm.mem('loc'); this.state.cam = SB.perm.mem('cam'); }
    load() {
      super.load();
      this.offs = [SB.perm.watch('geolocation', 'loc', (v) => this.setState({ loc: v })), SB.perm.watch('camera', 'cam', (v) => this.setState({ cam: v }))];
    }
    unmount() { (this.offs || []).forEach((f) => f()); super.unmount && super.unmount(); }
    renderVals() {
      const SH = { granted: [SB.t('Cho phép'), '#1F9D55'], denied: [SB.t('Đã chặn'), '#D6342C'], prompt: [SB.t('Chưa hỏi'), '#6B6B6B'] };
      const l = SH[this.state.loc] || SH.prompt, c = SH[this.state.cam] || SH.prompt;
      const vf = SB.me && SB.me.verified;
      return { verifyText: vf ? SB.t('Đã xác minh') : SB.t('Chưa xác minh'), verifyColor: vf ? '#1F9D55' : '#C58F00', locState: l[0], locColor: l[1], camState: c[0], camColor: c[1],
        askLocation: (e) => { e.preventDefault(); SB.geo.get().then(() => { this.setState({ loc: 'granted' }); ui.toast(SB.t('Vị trí đang được cho phép.')); }).catch((err) => { if (err && err.code === 1) { SB.perm.mark('loc', 'denied'); this.setState({ loc: 'denied' }); } ui.toast(SB.t('Hãy bật vị trí trong cài đặt trình duyệt.')); }); },
        askCamera: (e) => { e.preventDefault(); if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return ui.toast(SB.t('Hãy bật camera trong cài đặt trình duyệt.')); navigator.mediaDevices.getUserMedia({ video: true }).then((m) => { m.getTracks().forEach((t) => t.stop()); SB.perm.mark('cam', 'granted'); this.setState({ cam: 'granted' }); ui.toast(SB.t('Camera đang được cho phép.')); }).catch(() => { SB.perm.mark('cam', 'denied'); this.setState({ cam: 'denied' }); ui.toast(SB.t('Hãy bật camera trong cài đặt trình duyệt.')); }); } };
    }
  };
  SB.screens.Privacy = class extends WithSettings {
    renderVals() {
      const s = this.state.s, o = SB.locationOptions;
      return { locs: o.labels.map((label, i) => ({ label, on: s.loc === i, bg: s.loc === i ? '#FFC83D' : '#FFFFFF', fg: '#111', pick: () => this.put({ loc: i }) })), locNote: o.notes[s.loc],
        msgs: SB.radios([SB.t('Mọi người'), SB.t('Người bạn theo dõi'), SB.t('Không ai')], s.msg, (i) => this.put({ msg: i })) };
    }
  };
  SB.screens.NotifSettings = class extends WithSettings {
    renderVals() {
      const items = [[SB.t('Lượt thích'), SB.t('Khi ai đó thích hoặc lưu bài của bạn')], [SB.t('Bình luận'), SB.t('Khi có bình luận hoặc trả lời mới')], [SB.t('Người theo dõi mới'), SB.t('Khi ai đó bắt đầu theo dõi bạn')], [SB.t('Tin nhắn'), SB.t('Khi bạn nhận tin nhắn mới')], [SB.t('Gợi ý món gần bạn'), SB.t('Tối đa 1 lần mỗi ngày')]];
      const n = this.state.s.notif, p = this.state.s.push;
      return { push: p, pushBg: p ? '#FFC83D' : '#D9D3BE', pushJust: p ? 'flex-end' : 'flex-start', listOpacity: p ? '1' : '.45', listEvents: p ? 'auto' : 'none',
        togglePush: () => {
          if (p) { this.put({ push: false }); if (SB.push.supported()) SB.push.disable().catch(() => {}); return ui.toast(SB.t('Đã tắt thông báo đẩy.')); }
          if (SB.config.apiBaseUrl && SB.push.needsInstall()) return ui.toast(SB.t('Hãy thêm SnapBite vào Màn hình chính rồi mở từ đó để bật thông báo.'));
          if (!window.Notification) return ui.toast(SB.t('Trình duyệt này không hỗ trợ thông báo đẩy.'));
          Notification.requestPermission().then((r) => { if (r !== 'granted') return ui.toast(SB.t('Trình duyệt đang chặn thông báo.')); this.put({ push: true });
            if (!SB.push.supported()) return ui.toast(SB.t('Đã bật thông báo khi app đang mở.'));
            SB.push.enable().then(() => ui.toast(SB.t('Đã bật thông báo đẩy.'))).catch(() => ui.toast(SB.t('Đã bật thông báo khi app đang mở.'))); });
        },
        rows: items.map((it, i) => ({ label: it[0], note: it[1], on: n[i], line: i ? '1px solid #EEE8D4' : '0', bg: n[i] ? '#FFC83D' : '#D9D3BE', just: n[i] ? 'flex-end' : 'flex-start', toggle: () => { const a = this.state.s.notif.slice(); a[i] = !a[i]; this.put({ notif: a }); } })) };
    }
  };
})();
