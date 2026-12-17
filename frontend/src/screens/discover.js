/* Tìm kiếm, bộ lọc, địa điểm, bản đồ, đã lưu */
(function () {
  var S = SB.Screen, U = SB.util, ui = SB.ui;
  var go = function (p) { SB.router.go(p); };
  var filters = { score: 0, km: 3, near: true, pinned: false };
  var MIN = [0, 6, 7, 8, 9];
  var lastQuery = '';
  var recent = function (add) {
    var list = [];
    try { list = JSON.parse(localStorage.getItem('snapbite.recent') || '[]'); if (add) { list = [add].concat(list.filter((x) => x !== add)).slice(0, 3); localStorage.setItem('snapbite.recent', JSON.stringify(list)); } } catch (e) {}
    return list;
  };
  /* chưa có quyền vị trí thì tạm hiện mọi món */
  var inRange = function (p) { if (!SB.geo.last()) return true; var d = U.km(SB.geo.last(), p); return d != null && d <= filters.km; };
  var title = function (p) { return p.caption || U.placeLabel(p) || SB.t('Món của {name}', { name: p.author.name }); };

  SB.screens.Search = class extends S {
    constructor(p) { super(p); this.state = { posts: null }; }
    load() {
      if (!SB.geo.last()) SB.geo.get().then(() => this.setState({})).catch(() => ui.toast(SB.t('Hãy cho phép vị trí để lọc món quanh bạn.')));
      this.run(SB.api.searchPosts({ minScore: MIN[filters.score], pinned: filters.pinned || '' }), (posts) => this.setState({ posts }));
    }
    renderVals() {
      const rows = (this.state.posts || []).filter(inRange).map((p) => { const sc = U.score(p.score); return { href: 'PostDetail?id=' + p.id, title: title(p), meta: [U.distance(U.km(SB.geo.last(), p)), p.author.name].filter(Boolean).join(' · '), bg: U.photo(p.photos[0].url), score: sc.text, color: sc.color }; });
      const high = filters.score >= 3;
      return {
        rows, total: rows.length, emptyDisplay: this.state.posts && !rows.length ? 'block' : 'none', emptyText: (this.state.posts || []).length || filters.score || filters.pinned ? SB.t('Không có món phù hợp quanh bạn. Chạm để chỉnh bộ lọc.') : SB.t('Chưa có món nào được đăng.'),
        kmDisplay: filters.near ? 'flex' : 'none', km: filters.km, kmText: SB.num(filters.km), onKm: (e) => { filters.km = parseFloat(e.target.value); this.setState({}); },
        nearOn: filters.near, nearBg: filters.near ? '#FFC83D' : '#FFFFFF', nearFg: '#111', toggleNear: () => ui.toast(SB.t('Luôn tính theo vị trí thiết bị của bạn.')),
        highOn: high, highBg: high ? '#FFC83D' : '#FFFFFF', highFg: '#111', toggleHigh: () => { filters.score = high ? 0 : 3; this.load(); }
      };
    }
  };

  SB.screens.Filters = class extends S {
    renderVals() {
      const up = () => this.setState({});
      return {
        scores: [SB.t('Tất cả'), '6+', '7+', '8+', '9+'].map((label, i) => ({ label, on: filters.score === i, bg: filters.score === i ? '#FFC83D' : '#FFFFFF', fg: '#111', pick: () => { filters.score = i; up(); } })),
        km: filters.km, kmText: SB.num(filters.km), onKm: (e) => { filters.km = parseFloat(e.target.value); filters.near = true; up(); },
        pinned: filters.pinned, onPinned: (e) => { filters.pinned = e.target.checked; up(); },
        reset: () => { Object.assign(filters, { score: 0, km: 3, near: true, pinned: false }); up(); }
      };
    }
  };

  SB.screens.SearchTyping = class extends S {
    constructor(p) { super(p); this.state = { q: '', tab: 0, posts: [], users: [] }; }
    load(root) { this.search(''); root.querySelector('input').focus(); }
    search(q) {
      this.state.q = q; lastQuery = q; this.setState({});
      const n = this._n = (this._n || 0) + 1;
      this.run(Promise.all([SB.api.searchPosts({ q }), SB.api.searchUsers(q)]), ([posts, users]) => { if (n === this._n) this.setState({ posts, users }); });
    }
    renderVals() {
      const s = this.state, t = s.tab;
      const remember = () => { if (s.q.trim()) recent(s.q.trim()); };
      let rows;
      if (t === 0) rows = s.posts.map((p) => { const sc = U.score(p.score); return { title: title(p), sub: [U.placeLabel(p), p.author.name].filter(Boolean).join(' · '), mark: sc.text, bg: sc.color, radius: '14px', href: 'PostDetail?id=' + p.id }; });
      else if (t === 1) {
        const places = {}; s.posts.forEach((p) => { const k = U.placeLabel(p); if (k) places[k] = (places[k] || 0) + 1; });
        rows = Object.keys(places).map((k) => ({ title: k, sub: SB.t('{n} bài', { n: places[k] }), mark: k.charAt(0).toUpperCase(), bg: '#FFC83D', radius: '14px', href: 'Place' + U.q({ q: k }) }));
      } else rows = s.users.map((u) => { const a = U.avatar(u); return { title: u.name, sub: '@' + u.handle + ' · ' + SB.t('{n} bài', { n: u.postCount }), mark: a.ini, bg: a.avBg, radius: '22px', href: 'Profile?id=' + u.id }; });
      if (!rows.length) rows = [{ title: s.q ? SB.t('Không có kết quả cho "{q}"', { q: s.q }) : SB.t('Chưa có dữ liệu'), sub: s.q ? SB.t('Thử từ khóa ngắn hơn.') : SB.t('Nhập từ khóa để tìm.'), mark: '?', bg: '#F3F0E4', radius: '14px', href: s.q ? 'NoResults' : 'SearchTyping' }];
      const v = { q: s.q, clearVis: s.q ? 'visible' : 'hidden', rows, onQ: (e) => this.search(e.target.value), clear: () => { this.search(''); const i = document.querySelector('.page input[type=search]'); if (i) i.focus(); }, recent: recent().map((label) => ({ label, pick: () => this.search(label) })) };
      [0, 1, 2].forEach((i) => { v['t' + i + 'on'] = t === i; v['t' + i + 'bg'] = t === i ? '#FFC83D' : '#FFFFFF'; v['t' + i + 'fg'] = '#111'; v['setT' + i] = () => { remember(); this.setState({ tab: i }); }; });
      return v;
    }
    unmount() { if (this.state.q.trim()) recent(this.state.q.trim()); }
  };

  SB.screens.NoResults = class extends S {
    renderVals() { return { q: lastQuery, onQ: (e) => { lastQuery = e.target.value; } }; }
    load(root) { root.querySelector('input').addEventListener('keydown', (e) => { if (e.key === 'Enter') go('SearchTyping'); }); }
  };

  /* Trang địa điểm: theo tên quán, hoặc theo toạ độ đã ghim (gồm cả bài trong 300 m) */
  SB.screens.Place = class extends S {
    constructor(p) {
      super(p); this.state = { posts: [], sort: 0, saved: false, loaded: false };
      this.spot = p.lat != null ? { lat: +p.lat, lng: +p.lng } : null;
    }
    load() {
      const q = this.props.q;
      this.run(Promise.all([SB.api.searchPosts({ place: q }), this.spot ? SB.api.searchPosts({ pinned: true }) : []]), ([named, pinned]) => {
        const near = (pinned || []).filter((p) => p.lat != null && U.km(this.spot, p) <= 0.3 && !named.some((n) => n.id === p.id));
        this.setState({ posts: named.concat(near).sort((a, b) => b.createdAt - a.createdAt), loaded: true });
      });
      if (SB.me) this.run(SB.api.savedPlaces(), (l) => this.setState({ saved: l.some((x) => x.name === q) }));
    }
    renderVals() {
      const s = this.state, list = s.sort ? s.posts.slice().sort((a, b) => b.score - a.score) : s.posts, first = s.posts[0] || {};
      const on = (i) => s.sort === i;
      const loc = this.spot || s.posts.find((p) => p.lat != null) || null;
      /* địa điểm ghim từ ô tìm kiếm chưa có toạ độ: chỉ đường theo tên */
      const byName = !loc && !!this.props.pin;
      const can = !!loc || byName;
      return {
        name: this.props.q || SB.t('Địa điểm'), addr: first.address || first.area || (this.spot ? this.spot.lat.toFixed(5) + ', ' + this.spot.lng.toFixed(5) : loc ? SB.t('Vị trí đã ghim') : byName ? SB.t('Địa điểm đã ghim') : SB.t('Chưa ghim vị trí')),
        count: list.length, avg: list.length ? (list.reduce((a, p) => a + p.score, 0) / list.length).toFixed(1) : '—',
        directions: () => { if (can) window.open(U.mapsUrl(loc ? { lat: loc.lat, lng: loc.lng } : { place: this.props.q }), '_blank', 'noopener'); },
        noMap: String(!can), mapBg: can ? '#FFC83D' : '#ECEAE3', mapFg: can ? '#111111' : '#B4B1A8',
        emptyDisplay: s.loaded && !list.length ? 'block' : 'none',
        tiles: list.map((p) => { const sc = U.score(p.score); return { href: 'PostDetail?id=' + p.id, bg: U.photo(p.photos[0].url), score: sc.text, color: sc.color, who: p.author.name + ' · ' + U.ago(p.createdAt) }; }),
        s0: on(0), s1: on(1), b0: on(0) ? '#111111' : '#FFFFFF', f0: on(0) ? '#FFFFFF' : '#111111', b1: on(1) ? '#111111' : '#FFFFFF', f1: on(1) ? '#FFFFFF' : '#111111',
        sort0: () => this.setState({ sort: 0 }), sort1: () => this.setState({ sort: 1 }),
        saved: s.saved, saveFg: s.saved ? '#FFC83D' : '#111111', saveFill: s.saved ? '#FFC83D' : 'none', saveStroke: s.saved ? 'none' : 'currentColor', saveLabel: s.saved ? SB.t('Đã lưu') : SB.t('Lưu địa điểm'),
        toggleSave: () => { if (!SB.me) return go('LoginRequired'); this.run(SB.api.toggleSavePlace(this.props.q, loc), (on) => { const v = typeof on === 'boolean' ? on : !s.saved; this.setState({ saved: v }); ui.toast(v ? SB.t('Đã lưu địa điểm, xem trong mục Đã lưu.') : SB.t('Đã bỏ lưu địa điểm.')); }); }
      };
    }
  };

  var placeHref = function (name, loc) { return 'Place' + U.q({ q: name, lat: loc && loc.lat, lng: loc && loc.lng, pin: 1 }); };

  /* Khám phá trên bản đồ: luôn tính theo vị trí thiết bị, không chọn hay ghim vị trí khác */
  SB.screens.Map = class extends S {
    constructor(p) { super(p); this.state = { posts: null, sel: p.id || '', q: '', sent: '', center: null, page: 0 }; this.map = null; }
    load(root) {
      this.root = root;
      SB.gmaps.create(root.querySelector('#sb-map')).then((m) => { if (this.__dead) return; this.map = m; this.draw(); });
      this.fetch('', true);
      /* ghim vị trí thật đi theo người dùng khi đang mở bản đồ */
      this.stopWatch = SB.geo.watch(() => { this.setState({}); this.draw(); });
      SB.geo.get().then((here) => { if (!this.state.sel && !this.state.sent) this.state.center = here; this.setState({}); this.draw(); })
        .catch(() => { ui.toast(SB.t('Hãy cho phép vị trí để xem món quanh bạn.')); this.draw(); });
    }
    unmount() { if (this.stopWatch) this.stopWatch(); }
    fetch(q, first) {
      this.run(SB.api.searchPosts({ q, pinned: true }), (all) => {
        const posts = all.filter((p) => p.lat != null);
        const target = posts.find((p) => p.id === this.state.sel) || (first ? null : this.sorted(posts)[0]);
        this.state.posts = posts; this.state.page = 0;
        if (target) this.state.page = this.pageOf(target.id);
        if (target) { this.state.sel = target.id; this.state.center = { lat: target.lat, lng: target.lng }; }
        else if (!this.state.center) this.state.center = SB.geo.last() || (posts[0] ? { lat: posts[0].lat, lng: posts[0].lng } : null);
        this.setState({}); this.draw();
        if (target) setTimeout(() => this.reveal(target.id), 0);
      });
    }
    /* trong khung nhìn hiện tại có thể có hơn 20 quán: chỉ hiện 20 quán gần tâm khung nhất, rồi xem tiếp 20 quán khác trong cùng khung */
    pages() {
      const bd = this.state.bounds, all = this.state.posts || [];
      const list = bd ? all.filter((p) => p.lat <= bd.n && p.lat >= bd.s && p.lng >= bd.w && p.lng <= bd.e) : all;
      const c = (bd && bd.center) || this.state.center || SB.geo.last(), groups = U.groupPosts(list);
      groups.forEach((g) => { g.posts.sort((a, b) => b.score - a.score); });
      if (c) groups.sort((a, b) => U.km(c, a) - U.km(c, b));
      const sel = this.state.sel, i = groups.findIndex((g) => g.posts.some((p) => p.id === sel));
      if (i > 0) groups.unshift(groups.splice(i, 1)[0]);
      const out = []; for (let k = 0; k < groups.length; k += 20) out.push(groups.slice(k, k + 20));
      return { out, total: groups.length };
    }
    pageOf(id) { const { out } = this.pages(); const i = out.findIndex((gs) => gs.some((g) => g.posts.some((p) => p.id === id))); return i < 0 ? 0 : i; }
    view() {
      const { out, total } = this.pages(), page = Math.min(this.state.page, Math.max(out.length - 1, 0)), groups = out[page] || [];
      return { groups, posts: [].concat(...groups.map((g) => g.posts)), page, count: out.length, total, from: page * 20 + 1, to: page * 20 + groups.length };
    }
    flip(d) {
      const v = this.view(), n = v.page + d; if (n < 0 || n >= v.count) return;
      this.state.page = n; this.state.sel = ''; this.setState({}); this.draw();
      const box = this.root && this.root.querySelector('.sb-mapcards'); if (box) box.scrollTo({ left: 0 });
    }
    /* bản đồ đứng yên ở khung nhìn mới: tính lại 20 quán của khung đó */
    onView(b) {
      const k = [b.n, b.s, b.e, b.w].map((v) => v.toFixed(5)).join();
      if (k === this.vk) return; this.vk = k;
      this.state.bounds = b; this.state.page = 0; this.setState({}); this.draw();
    }
    /* chạm nền bản đồ: thu lại khung nhìn trước khi phóng vào quán */
    back() {
      const s = this.state; if (!s.sel && !s.prev) return;
      const to = s.prev || { center: s.center, zoom: 15 };
      s.sel = ''; s.prev = null; s.center = to.center;
      if (this.map && this.map.fly) this.map.fly(to.center, to.zoom, 650, false);
      this.setState({}); this.draw();
    }
    /* gần thiết bị nhất đứng trước */
    sorted(list) {
      const here = SB.geo.last();
      return here ? list.slice().sort((a, b) => U.km(here, a) - U.km(here, b)) : list;
    }
    pick(id) {
      const p = this.state.posts.find((x) => x.id === id), s = this.state; if (!p) return;
      s.center = { lat: p.lat, lng: p.lng };
      if (this.map && this.map.fly) {
        const here = this.map.state();
        if (!s.sel && !s.prev) s.prev = here;
        this.map.fly(s.center, Math.max(here.zoom, 17));
      }
      s.sel = id; this.setState({}); this.draw(); setTimeout(() => this.reveal(id), 0);
    }
    /* cuộn dải thẻ tới bài đang chọn */
    reveal(id) {
      const i = this.view().posts.findIndex((p) => p.id === id), box = this.root && this.root.querySelector('.sb-mapcards');
      const card = box && box.querySelectorAll('.sb-mapcard')[i];
      if (card) box.scrollTo({ left: card.offsetLeft - (box.clientWidth - card.offsetWidth) / 2, behavior: 'smooth' });
    }
    draw(force) {
      if (!this.map || this.__dead) return;
      const s = this.state, v = this.view();
      this.map.show({ force, onView: (b) => this.onView(b), onTap: () => this.back(), groups: v.groups, posts: v.posts, selected: s.sel, here: SB.geo.last(), center: s.center, query: '', pick: (id) => this.pick(id) });
    }
    renderVals() {
      const s = this.state, here = SB.geo.last(), pg = this.view(), list = pg.posts;
      return {
        pagerDisplay: pg.count > 1 ? 'flex' : 'none', pagerText: pg.from + '–' + pg.to + ' / ' + pg.total, prevOff: pg.page === 0, nextOff: pg.page >= pg.count - 1, prevOp: pg.page === 0 ? '.35' : '1', nextOp: pg.page >= pg.count - 1 ? '.35' : '1',
        prev: () => this.flip(-1), next: () => this.flip(1),
        q: s.q, onQ: (e) => { s.q = e.target.value; if (!s.q && s.sent) { s.sent = ''; s.sel = ''; s.center = SB.geo.last(); this.fetch('', true); } },
        submit: (e) => { s.sent = e.target.value.trim(); s.sel = ''; this.fetch(s.sent, !s.sent); },
        locate: () => (SB.geo.last() ? Promise.resolve(SB.geo.last()) : SB.geo.get()).then((p) => { s.sel = ''; s.prev = null; s.center = p; if (this.map && this.map.fly) this.map.fly(p, 16, 650, false); this.setState({}); this.draw(); }).catch(() => ui.toast(SB.t('Hãy cho phép vị trí để về chỗ của bạn.'))),
        noteDisplay: s.posts && !list.length ? 'block' : 'none', note: s.sent ? SB.t('Chưa có bài SnapBite nào cho "{q}"', { q: s.sent }) : SB.t('Chưa có bài nào ghim vị trí'),
        cards: list.map((p) => { const sc = U.score(p.score); return { border: p.id === s.sel ? '#FFC83D' : 'transparent', thumb: U.photo(p.photos[0].url), title: title(p), meta: [U.placeLabel(p), U.distance(U.km(here, p))].filter(Boolean).join(' · '), score: sc.text, color: sc.color, href: 'PostDetail?id=' + p.id,
          pick: () => this.pick(p.id), directions: () => window.open(U.mapsUrl(p), '_blank', 'noopener') }; })
      };
    }
  };

  SB.screens.Saved = class extends S {
    constructor(p) { super(p); this.state = { posts: null, tab: 0, pl: [] }; }
    load() { this.run(SB.api.saved(), (posts) => this.setState({ posts })); this.run(SB.api.savedPlaces(), (pl) => this.setState({ pl })); }
    renderVals() {
      const s = this.state, all = s.posts || [], vis = all.filter((p) => s.tab === 0 || (s.tab === 1 && p.want)), reload = () => this.load();
      return {
        total: all.length, wantCount: all.filter((p) => p.want).length, emptyDisplay: s.posts && !(s.tab === 2 ? s.pl.length : vis.length) ? 'flex' : 'none',
        places: s.tab === 2, bgPlaces: s.tab === 2 ? '#FFC83D' : '#FFFFFF', placeCount: s.pl.length, showPlaces: () => this.setState({ tab: 2 }),
        placeRows: s.tab === 2 ? s.pl.map((x) => ({ name: x.name, href: placeHref(x.name, x.lat != null ? x : null) })) : [],
        tiles: vis.map((p) => { const sc = U.score(p.score); return { href: 'PostDetail?id=' + p.id + '&from=' + (s.tab === 1 ? 'want' : 'saved'), bg: U.photo(p.photos[0].url), name: title(p), place: U.placeLabel(p) || SB.t('Không ghim'), by: p.author.name, score: sc.text, color: sc.color, aria: title(p) + ', ' + SB.t('{n} điểm', { n: sc.text }),
          wantLabel: p.want ? SB.t('Muốn thử ✓') : SB.t('+ Muốn thử'), toggleWant: (e) => { e.preventDefault(); e.stopPropagation(); this.run(SB.api.toggleWant(p.id), reload); }, remove: () => this.run(SB.api.toggleSave(p.id), reload) }; }),
        all: s.tab === 0, want: s.tab === 1, bgAll: s.tab === 0 ? '#FFC83D' : '#FFFFFF', fgAll: '#111111', bgWant: s.tab === 1 ? '#FFC83D' : '#FFFFFF', fgWant: '#111111',
        showAll: () => this.setState({ tab: 0 }), showWant: () => this.setState({ tab: 1 })
      };
    }
  };
})();
