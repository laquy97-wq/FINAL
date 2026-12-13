/* Mã vùng điện thoại toàn thế giới. Tên nước lấy theo ngôn ngữ của trình duyệt (Intl). */
(function () {
  var DIAL = ('AF93 AL355 DZ213 AS1684 AD376 AO244 AI1264 AG1268 AR54 AM374 AW297 AU61 AT43 AZ994 BS1242 BH973 BD880 BB1246 BY375 BE32 BZ501 BJ229 BM1441 BT975 BO591 BA387 BW267 BR55 IO246 VG1284 BN673 BG359 BF226 BI257 ' +
    'KH855 CM237 CA1 CV238 BQ599 KY1345 CF236 TD235 CL56 CN86 CX61 CC61 CO57 KM269 CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 CY357 CZ420 DK45 DJ253 DM1767 DO1809 EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 ' +
    'FK500 FO298 FJ679 FI358 FR33 GF594 PF689 GA241 GM220 GE995 DE49 GH233 GI350 GR30 GL299 GD1473 GP590 GU1671 GT502 GG44 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 IN91 ID62 IR98 IQ964 IE353 IM44 IL972 IT39 ' +
    'JM1876 JP81 JE44 JO962 KZ7 KE254 KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 YT262 MX52 FM691 MD373 MC377 ' +
    'MN976 ME382 MS1664 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NC687 NZ64 NI505 NE227 NG234 NU683 NF672 KP850 MK389 MP1670 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1787 QA974 RE262 ' +
    'RO40 RU7 RW250 BL590 SH290 KN1869 LC1758 MF590 PM508 VC1784 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SX1721 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 ES34 LK94 SD249 SR597 SJ47 SE46 CH41 SY963 ' +
    'TW886 TJ992 TZ255 TH66 TL670 TG228 TK690 TO676 TT1868 TN216 TR90 TM993 TC1649 TV688 VI1340 UG256 UA380 AE971 GB44 US1 UY598 UZ998 VU678 VA39 VE58 VN84 WF681 EH212 YE967 ZM260 ZW263 AX358').split(' ');
  /* những nơi số di động giữ số 0 đầu khi gọi quốc tế */
  var KEEP_ZERO = ['IT', 'VA', 'SM', 'CI', 'CG'];
  var names = null;
  try { names = new Intl.DisplayNames([SB.locale], { type: 'region' }); } catch (e) { names = null; }
  var plain = function (s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase(); };
  var list = DIAL.map(function (x) {
    var iso = x.slice(0, 2), name = (names && names.of(iso)) || iso;
    return { iso: iso, dial: '+' + x.slice(2), name: name, key: plain(name + ' ' + iso + ' +' + x.slice(2)),
      flag: String.fromCodePoint(127397 + iso.charCodeAt(0), 127397 + iso.charCodeAt(1)) };
  }).sort(function (a, b) { return a.name.localeCompare(b.name, SB.locale); });
  var byIso = function (iso) { return list.filter(function (c) { return c.iso === iso; })[0]; };

  SB.phone = {
    list: list,
    current: function () {
      var saved = null; try { saved = localStorage.getItem('sb-country'); } catch (e) { saved = null; }
      return byIso(saved) || list.filter(function (c) { return c.dial === SB.config.countryCode; })[0] || byIso('VN');
    },
    /* số đầy đủ dạng quốc tế, ví dụ +84912345678 */
    full: function (c, number) {
      var d = String(number).replace(/\D/g, '');
      if (KEEP_ZERO.indexOf(c.iso) < 0) d = d.replace(/^0+/, '');
      return c.dial + d;
    },
    valid: function (c, number) {
      var d = SB.phone.full(c, number).slice(c.dial.length);
      return d.length >= (c.iso === 'VN' ? 9 : 5) && (c.dial + d).length <= 16;
    },
    /* bảng chọn mã vùng, có ô tìm kiếm */
    pick: function (done) {
      var wrap = document.createElement('div'); wrap.className = 'sb-cc'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', SB.t('Chọn mã vùng'));
      wrap.innerHTML = '<div class="sb-cc-box"><div class="sb-cc-head"><input type="search" placeholder="Tìm nước hoặc mã (+81)" aria-label="Tìm nước hoặc mã vùng"><button type="button">Đóng</button></div><div class="sb-cc-list"></div></div>';
      var input = wrap.querySelector('input'), box = wrap.querySelector('.sb-cc-list');
      var close = function () { wrap.remove(); if (SB.overlay === close) SB.overlay = null; };
      var draw = function () {
        var q = plain(input.value.trim()); box.textContent = '';
        var now = SB.phone.current(), rows = list.filter(function (c) { return !q || c.key.indexOf(q) >= 0; });
        /* mã đang dùng và Việt Nam đứng đầu khi chưa tìm */
        if (!q) rows = [now].concat(now.iso === 'VN' ? [] : [byIso('VN')], rows.filter(function (c) { return c !== now && c.iso !== 'VN'; }));
        rows.forEach(function (c) {
          var b = document.createElement('button'); b.type = 'button';
          [c.flag, c.name, c.dial].forEach(function (t) { var s = document.createElement('span'); s.textContent = t; b.appendChild(s); });
          b.onclick = function () { try { localStorage.setItem('sb-country', c.iso); } catch (e) { /* chỉ để nhớ lựa chọn */ } close(); done(c); };
          box.appendChild(b);
        });
        if (!box.firstChild) box.textContent = SB.t('Không tìm thấy.');
      };
      input.oninput = draw;
      wrap.querySelector('.sb-cc-head button').onclick = close;
      wrap.onclick = function (e) { if (e.target === wrap) close(); };
      draw(); SB.localize(wrap.querySelector('.sb-cc-head')); document.body.appendChild(wrap); SB.overlay = close;
    }
  };
})();
