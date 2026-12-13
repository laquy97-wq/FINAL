/*
 * Ngôn ngữ. Tiếng Việt là bản gốc: câu tiếng Việt chính là "khóa", bản dịch nằm trong src/lang/.
 * Tự chọn theo quốc gia của thiết bị (suy từ múi giờ, không cần xin quyền), người dùng đổi được.
 */
(function () {
  var LANGS = { vi: 'Tiếng Việt', en: 'English', fr: 'Français', es: 'Español', zh: '中文', th: 'ไทย', id: 'Bahasa Indonesia' };
  var LOCALES = { vi: 'vi-VN', en: 'en-US', fr: 'fr-FR', es: 'es-ES', zh: 'zh-CN', th: 'th-TH', id: 'id-ID' };

  /* [ngôn ngữ của quốc gia, các múi giờ]. Nước nhiều ngôn ngữ thì ngôn ngữ đầu là mặc định. */
  var ZONES = [
    ['vi', 'Asia/Ho_Chi_Minh Asia/Saigon Asia/Hanoi'],
    ['th', 'Asia/Phnom_Penh Asia/Vientiane', 'skip'],
    ['id', 'Asia/Jakarta Asia/Makassar Asia/Jayapura Asia/Pontianak Asia/Ujung_Pandang'],
    ['zh', 'Asia/Shanghai Asia/Chongqing Asia/Chungking Asia/Harbin Asia/Urumqi Asia/Hong_Kong Asia/Macau Asia/Macao Asia/Taipei PRC Hongkong'],
    ['fr', 'Europe/Paris Europe/Monaco Africa/Dakar Africa/Abidjan Africa/Kinshasa Africa/Lubumbashi Africa/Douala Africa/Bamako Africa/Ouagadougou Africa/Niamey Africa/Libreville Africa/Brazzaville Africa/Porto-Novo Africa/Lome Africa/Conakry Indian/Reunion America/Martinique America/Guadeloupe America/Cayenne Pacific/Noumea Pacific/Tahiti'],
    ['fr,en', 'Europe/Brussels Europe/Zurich Europe/Luxembourg'],
    ['en,fr', 'America/Toronto America/Montreal America/Vancouver America/Edmonton America/Winnipeg America/Halifax America/Regina America/St_Johns'],
    ['es', 'Europe/Madrid Atlantic/Canary Africa/Ceuta America/Mexico_City America/Monterrey America/Cancun America/Tijuana America/Merida America/Chihuahua America/Mazatlan America/Hermosillo America/Bogota America/Lima America/Santiago America/Caracas America/Guayaquil America/Guatemala America/Havana America/La_Paz America/Santo_Domingo America/Tegucigalpa America/Asuncion America/El_Salvador America/Managua America/Costa_Rica America/Panama America/Montevideo America/Puerto_Rico America/Buenos_Aires'],
    ['en,es', 'America/New_York America/Chicago America/Denver America/Los_Angeles America/Phoenix America/Anchorage America/Detroit America/Indiana/Indianapolis Pacific/Honolulu'],
    ['en', 'Europe/London Europe/Dublin Australia/Sydney Australia/Melbourne Australia/Brisbane Australia/Perth Australia/Adelaide Australia/Hobart Australia/Darwin Pacific/Auckland Asia/Manila Asia/Kolkata Asia/Calcutta Africa/Lagos Africa/Accra Africa/Nairobi Africa/Johannesburg'],
    ['en,zh', 'Asia/Singapore']
  ];

  function deviceLangs() {
    return (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''])
      .map(function (l) { l = String(l).slice(0, 2).toLowerCase(); return l === 'in' ? 'id' : l; })
      .filter(function (l) { return LANGS[l]; });
  }

  function detect() {
    var zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { zone = ''; }
    var dev = deviceLangs();
    /* múi giờ Bangkok dùng chung cho Thái Lan lẫn nhiều máy ở Việt Nam, nên xét thêm ngôn ngữ máy */
    if (zone === 'Asia/Bangkok') return dev.filter(function (l) { return l === 'vi' || l === 'th'; })[0] || dev[0] || SB.config.fallbackLang;
    if (/^America\/Argentina\//.test(zone)) return 'es';
    for (var i = 0; i < ZONES.length; i++) {
      if (ZONES[i][2] || ZONES[i][1].split(' ').indexOf(zone) < 0) continue;
      var list = ZONES[i][0].split(',');
      return dev.filter(function (l) { return list.indexOf(l) >= 0; })[0] || list[0];
    }
    return dev[0] || SB.config.fallbackLang;
  }

  var saved = '';
  try { saved = localStorage.getItem('sb-lang') || ''; } catch (e) { saved = ''; }
  var lang = LANGS[saved] ? saved : detect();
  if (!LANGS[lang]) lang = 'vi';

  SB.lang = lang;
  SB.langs = LANGS;
  SB.locale = LOCALES[lang];
  SB.langChoice = LANGS[saved] ? saved : 'auto';
  SB.detectLang = detect;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;

  var dict = function () { return (SB.dict && SB.dict[lang]) || {}; };
  var has = function (d, k) { return Object.prototype.hasOwnProperty.call(d, k); };

  /* SB.t('Đã chặn {name}', { name: 'An' }) */
  SB.t = function (s, vars) {
    var d = dict(), out = has(d, s) ? d[s] : s;
    if (vars) out = out.replace(/\{(\w+)\}/g, function (m, k) { return has(vars, k) ? vars[k] : m; });
    return out;
  };
  /* số thập phân theo thói quen từng ngôn ngữ: 1,5 hoặc 1.5 */
  SB.num = function (n) { return ['vi', 'fr', 'es', 'id'].indexOf(lang) >= 0 ? String(n).replace('.', ',') : String(n); };

  var BACK = /^(Quay lại|Đóng|Hủy)/, BACKTEXT = /^(Hủy|Giữ lại|Giữ tài khoản|Ở lại|Để sau.*)$/, POP = /^(Thả tim|Lưu món này|Thích bình luận)/;
  var ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];

  /* Dịch phần chữ cố định của một khung HTML, trước khi dữ liệu người dùng được điền vào. */
  SB.localize = function (root) {
    var d = dict();
    var tr = function (s) {
      var k = s.trim().replace(/\s+/g, ' ');
      return k && has(d, k) ? s.match(/^\s*/)[0] + d[k] + s.match(/\s*$/)[0] : s;
    };
    (function walk(n) {
      if (n.nodeType === 3) { var v = tr(n.data); if (v !== n.data) n.data = v; return; }
      if (n.nodeType !== 1 || n.tagName === 'STYLE' || n.tagName === 'SCRIPT') return;
      /* ghi dấu theo bản gốc để phần điều hướng không phụ thuộc ngôn ngữ đang hiện */
      var label = n.getAttribute('aria-label') || '';
      if ((n.tagName === 'A' || n.tagName === 'BUTTON') && (BACK.test(label) || BACKTEXT.test(n.textContent.trim()))) n.setAttribute('data-back', '');
      if (POP.test(label)) n.setAttribute('data-pop', '');
      ATTRS.forEach(function (a) { var v = n.getAttribute(a); if (v) n.setAttribute(a, tr(v)); });
      Array.prototype.slice.call(n.childNodes).forEach(walk);
    })(root);
    return root;
  };
})();
