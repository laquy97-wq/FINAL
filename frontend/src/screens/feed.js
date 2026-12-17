(function () {
  var S = SB.Screen, U = SB.util, ui = SB.ui;
  var go = function (p) { SB.router.go(p); };

  function view(p) {
    var sc = U.score(p.score), place = U.placeLabel(p), here = SB.geo.last();
    var addr = p.address && p.address !== place ? p.address : '', dist = p.lat != null ? (U.distance(U.km(here, p)) || '') : '';
    var av = U.avatar(p.author);
    return Object.assign(av, {
      av: av.avBg, id: p.id, scoreText: sc.text, color: sc.color, label: sc.label, mouth: sc.mouth, name: p.author.name, when: U.ago(p.createdAt) + (p.editedAt ? SB.t(' · đã chỉnh sửa') : '') + (p.sponsored ? SB.t(' · Được tài trợ') : ''),
      place: place || SB.t('Không ghim địa điểm'), addr: addr, addrDisplay: addr ? 'flex' : 'none', dist: dist, distDisplay: dist ? 'block' : 'none', plusDisplay: !p.mine && !p.author.isFollowing ? 'flex' : 'none', caption: (p.modHidden ? SB.t('Bài này đang bị ẩn chờ xét duyệt.') + ' ' : '') + (p.caption || ''), likes: p.likeCount, comments: p.commentCount,
      liked: p.liked, likeFg: p.liked ? '#FF5A5F' : '#111111', likeFill: p.liked ? '#FF5A5F' : 'none', saveFill: p.saved ? '#FFC83D' : 'none', saveStroke: p.saved ? 'none' : 'currentColor', saved: p.saved, saveFg: p.saved ? '#FFC83D' : '#111111',
      placeHref: place ? 'Place' + U.q({ q: place }) : 'PostDetail?id=' + p.id, mapHref: 'Map?id=' + p.id,
      /* bài không ghim vị trí: nút chỉ đường xám và không bấm được */
      noMap: String(p.lat == null), mapBg: p.lat == null ? '#ECEAE3' : '#FFC83D', mapFg: p.lat == null ? '#B4B1A8' : '#111111',
      profileHref: p.mine ? 'Me' : 'Profile?id=' + p.author.id, menuHref: (p.mine ? 'PostMenuOwn' : 'PostMenu') + '?id=' + p.id + '&uid=' + p.author.id,
      fLabel: p.author.isFollowing ? SB.t('Đang theo dõi') : SB.t('Theo dõi'), fBg: p.author.isFollowing ? '#FFFFFF' : '#FFC83D', fFg: '#111', followVis: p.mine ? 'hidden' : 'visible'
    });
  }

  /* một bài trong danh sách cuộn: dữ liệu hiển thị + thao tác + vuốt ảnh */
  function item(screen, p) {
    var n = p.photos.length, k = Math.min(screen.state.photo[p.id] || 0, n - 1);
    var act = function (call) { return function () { if (!SB.me) return go('LoginRequired'); screen.run(call(), function () { screen.load(); }); }; };
    var jump = function (d) {
      return function (e) {
        var strip = e.currentTarget.parentNode.querySelector('.sb-slides');
        strip.scrollTo({ left: Math.max(0, Math.min(n - 1, k + d)) * strip.clientWidth, behavior: 'smooth' });
      };
    };
    return Object.assign(view(p), {
      commentsHref: SB.me ? 'Comments?id=' + p.id : 'LoginRequired', shareHref: SB.me ? 'Share?id=' + p.id : 'LoginRequired', menuHref: SB.me ? view(p).menuHref : 'LoginRequired',
      toggleLike: act(function () { return SB.api.toggleLike(p.id); }), toggleSave: act(function () { return SB.api.toggleSave(p.id); }), toggleFollow: act(function () { return SB.api.toggleFollow(p.author.id); }),
      slides: p.photos.map(function (ph, i) { return { bg: U.photo(ph.url), aria: SB.t('Ảnh {n} trên {total}', { n: i + 1, total: n }), liveDisplay: ph.live ? 'flex' : 'none', live: ph.live || '', /* máy chủ đã lật sẵn đoạn selfie; chế độ cục bộ giữ nguyên đoạn quay thô nên lật khi phát */ mirror: ph.live && ph.selfie && !SB.config.apiBaseUrl ? 'scaleX(-1)' : 'none', play: function (e) { e.preventDefault(); e.stopPropagation(); SB.live.replay(e.currentTarget.parentNode); } }; }),
      multi: n > 1 ? 'flex' : 'none', pos: (k + 1) + '/' + n, prevDisplay: k > 0 ? '' : 'none', nextDisplay: k < n - 1 ? '' : 'none', prev: jump(-1), next: jump(1),
      dots: p.photos.map(function (_, i) { return { w: i === k ? '18px' : '7px', bg: i === k ? '#FFC83D' : 'rgba(255,255,255,.7)' }; }),
      onSlide: function (e) { var el = e.target, now = Math.round(el.scrollLeft / (el.clientWidth || 1)); if (now !== (screen.state.photo[p.id] || 0)) { screen.state.photo[p.id] = now; screen.setState({}); } }
    });
  }

  /* nhớ vị trí cuộn để khi quay lại vẫn đứng đúng bài đang xem */
  var memo = { tab: 'explore', top: {} };
  class Scroller extends S {
    constructor(p) { super(p); this.state = { posts: null, photo: {} }; this.restored = false; }
    key() { return 'detail:' + this.props.id; }
    show(posts) {
      this.setState({ posts });
      if (!this.restored) setTimeout(() => { const el = document.getElementById('sb-feed'); if (el && !this.__dead) el.scrollTop = memo.top[this.key()] || 0; this.restored = true; }, 0);
    }
    base() {
      return { posts: (this.state.posts || []).map((p) => item(this, p)), onFeed: (e) => { if (this.restored) memo.top[this.key()] = e.target.scrollTop; },
        emptyDisplay: this.state.posts && !this.state.posts.length ? 'flex' : 'none' };
    }
  }

  class Feed extends Scroller {
    constructor(p) { super(p); this.tabName = SB.me ? memo.tab : 'explore'; }
    key() { return 'feed:' + this.tabName; }
    load() {
      const t = this.tabName; this.run(SB.api.feed(t), (posts) => { if (t === this.tabName) this.show(posts); });
      /* khoảng cách cần vị trí: chỉ lấy khi quyền đã được cho từ trước, không bật hộp xin quyền ở bảng tin */
      if (!SB.geo.last() && navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then((r) => { if (r.state === 'granted') SB.geo.get().then(() => this.setState({})).catch(() => {}); }).catch(() => {});
    }
    tab(t) {
      const el = document.getElementById('sb-feed');
      if (t === this.tabName) { memo.top[this.key()] = 0; if (el) el.scrollTo({ top: 0, behavior: 'smooth' }); return this.load(); }
      this.tabName = memo.tab = t; this.restored = false; this.setState({ posts: null }); this.load();
    }
    renderVals() {
      const ex = this.tabName === 'explore';
      return Object.assign(this.base(), {
        exploreSel: ex, followSel: !ex, exploreW: ex ? '700' : '500', exploreFg: ex ? '#111111' : '#A3A3A3', followW: ex ? '500' : '700', followFg2: ex ? '#A3A3A3' : '#111111',
        showExplore: () => this.tab('explore'),
        showFollowing: () => this.run(SB.refreshMe(), (u) => { if (u.followingCount) this.tab('following'); else go('FollowEmpty'); }),
        emptyTitle: ex ? SB.t('Chưa có bài đăng nào') : SB.t('Chưa có bài từ người bạn theo dõi'), emptyText: SB.me ? SB.t('Bấm nút máy ảnh để đăng món đầu tiên.') : SB.t('Đăng nhập để đăng món đầu tiên.')
      });
    }
  }
  SB.screens.Main = Feed;
  SB.screens.MainGuest = Feed;

  /* mở một bài rồi cuộn tiếp: các bài trong cùng danh sách mà người dùng vừa bấm vào
     (bài đã lưu, bài muốn thử, các bài của một người) hoặc, nếu không rõ, các bài còn lại ở Khám phá */
  SB.screens.PostDetail = class extends Scroller {
    load() {
      const from = this.props.from, u = this.props.u;
      const src = from === 'saved' ? SB.api.saved() : from === 'want' ? SB.api.saved().then((l) => l.filter((p) => p.want)) : u ? SB.api.userPosts(u) : SB.api.feed('explore');
      const ordered = !!(from === 'saved' || from === 'want' || u);
      this.run(Promise.all([SB.api.getPost(this.props.id), src]), ([first, list]) => {
        const at = list.findIndex((p) => p.id === first.id);
        const rest = ordered && at >= 0 ? list.slice(at + 1).concat(list.slice(0, at)) : list.filter((p) => p.id !== first.id);
        this.show([first].concat(rest));
      });
    }
    renderVals() { return Object.assign(this.base(), { emptyTitle: SB.t('Bài đăng không còn'), emptyText: '' }); }
  };

  SB.screens.PostMenu = class extends S {
    constructor(p) { super(p); this.state = { name: SB.t('người này') }; }
    load(root) { if (!this.props.id) root.querySelectorAll('a').forEach((a) => { if (a.textContent.trim() === SB.t('Ẩn bài này')) a.hidden = true; });
      if (this.props.uid) this.run(SB.api.getUser(this.props.uid), (u) => this.setState({ name: u.name })); }
    renderVals() {
      const id = this.props.id;
      return { name: this.state.name,
        hide: (e) => { e.preventDefault(); if (!id) return SB.router.back(); this.run(SB.api.hidePost(id), () => { ui.toast(SB.t('Đã ẩn bài này')); SB.router.leave((p) => p.indexOf('id=' + id) >= 0); }); },
        copy: (e) => { e.preventDefault(); ui.copy(id ? ui.postUrl(id) : location.href.split('#')[0] + '#/Profile?id=' + this.props.uid); },
        close: (e) => { e.preventDefault(); SB.router.back(); } };
    }
  };

  SB.screens.PostMenuOwn = class extends S {
    renderVals() {
      const id = this.props.id;
      const edit = (to) => (e) => {
        e.preventDefault();
        this.run(SB.api.getPost(id), (p) => {
          SB.draft = { editId: p.id, photos: p.photos, cover: 0, score: p.score, caption: p.caption, place: p.place || '', address: p.address || '', area: p.area || '', lat: p.lat, lng: p.lng, locVis: p.locVis, sponsored: p.sponsored };
          go(to);
        });
      };
      return { edit: edit('Post'), history: (e) => { e.preventDefault(); go('EditHistory' + U.q({ type: 'post', id: id })); }, copy: (e) => { e.preventDefault(); ui.copy(ui.postUrl(id)); }, close: (e) => { e.preventDefault(); SB.router.back(); } };
    }
  };

  /* Lịch sử chỉnh sửa của bài hoặc bình luận (chỉ chủ nội dung xem được) */
  SB.screens.EditHistory = class extends S {
    constructor(p) { super(p); this.state = { list: null }; }
    load() {
      const t = this.props.type === 'comment' ? 'commentEdits' : 'postEdits';
      if (!SB.api[t]) return this.setState({ list: [] });
      this.run(SB.api[t](this.props.id), (list) => this.setState({ list }));
    }
    renderVals() {
      const L = this.state.list, q = (x) => '“' + x + '”';
      const rows = (L || []).map((e) => {
        const c = e.changes || {}, lines = [];
        if (c.place) lines.push({ label: SB.t('Tên quán'), from: c.place.from ? q(c.place.from) : SB.t('(trống)'), to: c.place.to ? q(c.place.to) : SB.t('(trống)') });
        if (c.caption) lines.push({ label: SB.t('Mô tả'), from: c.caption.from ? q(c.caption.from) : SB.t('(trống)'), to: c.caption.to ? q(c.caption.to) : SB.t('(trống)') });
        if (c.text) lines.push({ label: SB.t('Nội dung'), from: q(c.text.from), to: q(c.text.to) });
        if (c.photos) lines.push({ label: SB.t('Ảnh'), from: SB.t('{n} ảnh', { n: c.photos.before }), to: SB.t('{n} ảnh', { n: c.photos.after }) + ' · ' + SB.t('đã xóa {n} ảnh', { n: c.photos.removed }) });
        return { when: new Date(e.at).toLocaleString(SB.lang || undefined), lines: lines };
      });
      return { rows: rows, emptyDisplay: L && !rows.length ? 'block' : 'none', back: (e) => { e.preventDefault(); SB.router.back(); } };
    }
  };

  SB.screens.DeleteConfirm = class extends S {
    renderVals() {
      return { confirm: (e) => { e.preventDefault(); this.run(SB.api.deletePost(this.props.id).then(SB.refreshMe), () => { ui.toast(SB.t('Đã xóa bài đăng')); SB.router.leave((p) => p.indexOf('id=' + this.props.id) >= 0); }); },
        cancel: (e) => { e.preventDefault(); SB.router.back(); } };
    }
  };

  SB.screens.BlockConfirm = class extends S {
    constructor(p) { super(p); this.state = { user: null }; }
    load() { this.run(SB.api.getUser(this.props.uid), (user) => this.setState({ user })); }
    renderVals() {
      const u = this.state.user || { name: '' };
      return Object.assign(U.avatar(u), { name: u.name,
        confirm: (e) => { e.preventDefault(); this.run(SB.api.block(this.props.uid), () => { ui.toast(SB.t('Đã chặn {name}', { name: u.name })); SB.router.leave((p) => p.indexOf(this.props.uid) >= 0, 'Blocked'); }); },
        cancel: (e) => { e.preventDefault(); SB.router.back(); } });
    }
  };

  var REASONS = ['Ảnh không phải chụp trực tiếp', 'Sai vị trí hoặc không ở quán', 'Quảng cáo, quán mời không khai báo', 'Nội dung phản cảm hoặc quấy rối', 'Lý do khác'];
  var radios = function (list, sel, pick) { return list.map((label, i) => ({ label, on: sel === i, ring: sel === i ? '#FFC83D' : '#5A5A5C', dot: sel === i ? '#FFC83D' : 'transparent', pick: () => pick(i) })); };
  SB.radios = radios;

  SB.screens.Report = class extends S {
    constructor(p) { super(p); this.state = { sel: 0, done: false }; }
    renderVals() {
      const s = this.state;
      return { opts: radios(REASONS.map((r) => SB.t(r)), s.sel, (i) => this.setState({ sel: i })), formDisplay: s.done ? 'none' : 'flex', doneDisplay: s.done ? 'flex' : 'none', chosen: SB.t(REASONS[s.sel]).toLowerCase(),
        submit: () => this.run(SB.api.report(this.props.id ? 'post' : 'user', this.props.id || this.props.uid, REASONS[s.sel]), () => this.setState({ done: true })) };
    }
  };

  SB.screens.Comments = class extends S {
    constructor(p) { super(p); this.state = { list: null, draft: '', reply: null, editId: '', sel: '', confirm: false, rep: 0, reason: 0, hidden: {} }; }
    load() { this.run(SB.api.comments(this.props.id), (list) => this.setState({ list })); }
    renderVals() {
      const s = this.state, all = (s.list || []).filter((c) => !s.hidden[c.id]), L = ['Spam hoặc quảng cáo', 'Xúc phạm, quấy rối', 'Nội dung phản cảm', 'Thông tin sai sự thật', 'Lý do khác'];
      const reload = () => this.load();
      const open = (id) => { clearTimeout(this._t); this.setState({ sel: id, confirm: false, rep: 0, reason: 0 }); };
      /* trả lời nằm ngay dưới bình luận gốc */
      const ordered = [];
      all.filter((c) => !c.parentId).forEach((c) => { ordered.push(c); all.filter((r) => r.parentId === c.id).forEach((r) => ordered.push(r)); });
      const replyTo = (c) => this.setState({ reply: { id: c.parentId || c.id, name: c.author.name }, editId: '', sel: '' });
      const items = ordered.map((c) => {
        const a = U.avatar(c.author);
        return { name: c.author.name, time: U.ago(c.createdAt) + (c.edited ? SB.t(' · đã chỉnh sửa') : ''), text: c.text, mention: c.replyTo ? '@' + c.replyTo + ' ' : '', initial: a.ini, color: a.avBg,
          indent: c.parentId ? '52px' : '0', size: c.parentId ? '32px' : '40px', ownerDisplay: c.byOwner ? 'inline' : 'none', replyDisplay: c.mine ? 'none' : 'flex', reply: () => replyTo(c),
          liked: c.liked, likes: c.likeCount, heartFill: c.liked ? '#FF5A5F' : 'none', likeFg: c.liked ? '#FF5A5F' : '#6B6B6B', like: () => { clearTimeout(this._t); this.run(SB.api.toggleCommentLike(c.id), reload); },
          down: () => { clearTimeout(this._t); this._t = setTimeout(() => open(c.id), 450); }, up: () => clearTimeout(this._t), ctx: (e) => { e.preventDefault(); open(c.id); } };
      });
      const cur = all.find((c) => c.id === s.sel), a = cur ? U.avatar(cur.author) : {};
      const close = () => this.setState({ sel: '', confirm: false, rep: 0 });
      return {
        items, total: all.length, emptyDisplay: s.list && !all.length ? 'flex' : 'none', draft: s.draft, onDraft: (e) => this.setState({ draft: e.target.value }), sendBg: s.draft.trim() ? '#FFC83D' : '#F1E3B0',
        replyDisplay: s.reply || s.editId ? 'flex' : 'none', bannerLabel: s.editId ? SB.t('Đang chỉnh sửa') : SB.t('Đang trả lời'), replyTo: s.editId ? SB.t('bình luận của bạn') : (s.reply ? s.reply.name : ''), cancel: () => this.setState({ reply: null, editId: '', draft: '' }),
        send: () => {
          const t = this.state.draft.trim(); if (!t) return ui.toast(SB.t('Hãy nhập bình luận.'));
          const r = this.state.reply, edit = this.state.editId;
          this.setState({ draft: '', reply: null, editId: '' });
          this.run(edit ? SB.api.editComment(edit, t) : SB.api.addComment(this.props.id, t, r && r.id, r && r.name), reload);
        },
        close: (e) => { e.preventDefault(); SB.router.back(); },
        sheetDisplay: cur ? 'flex' : 'none', closeSheet: () => { if (s.rep === 2) s.hidden[s.sel] = true; close(); }, selName: cur ? cur.author.name : '', selInitial: a.ini || '', selColor: a.avBg || '#DDD', selText: cur ? cur.text : '',
        menuDisplay: s.confirm || s.rep ? 'none' : 'flex', confirmDisplay: s.confirm ? 'flex' : 'none', reportDisplay: s.rep === 1 ? 'flex' : 'none', doneDisplay: s.rep === 2 ? 'flex' : 'none',
        ownDisplay: cur && cur.mine ? 'flex' : 'none', historyDisplay: cur && cur.mine && cur.edited ? 'flex' : 'none', sheetHistory: () => { const id = cur.id; close(); go('EditHistory' + U.q({ type: 'comment', id: id })); }, otherDisplay: cur && !cur.mine ? 'flex' : 'none',
        reasons: radios(L.map((r) => SB.t(r)), s.reason, (i) => this.setState({ reason: i })), chosen: SB.t(L[s.reason]).toLowerCase(), openReport: () => this.setState({ rep: 1, reason: 0 }),
        submitReport: () => this.run(SB.api.report('comment', cur.id, L[s.reason]), () => this.setState({ rep: 2 })),
        sheetReply: () => replyTo(cur), sheetEdit: () => this.setState({ editId: cur.id, reply: null, draft: cur.text, sel: '' }), askDelete: () => this.setState({ confirm: true }),
        doDelete: () => { close(); this.run(SB.api.deleteComment(cur.id), reload); }
      };
    }
  };
})();
