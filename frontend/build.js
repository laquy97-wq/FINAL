// Gộp src/ thành một file dist/index.html. Không cần cài thư viện nào.
const fs = require('fs'), path = require('path');
const src = (p) => path.join(__dirname, 'src', p), read = (p) => fs.readFileSync(src(p), 'utf8');
const templates = {};
for (const f of fs.readdirSync(src('templates')).sort()) templates[f.replace('.html', '')] = read('templates/' + f);
const files = ['config.js', 'core/i18n.js', 'core/theme.js', 'core/util.js', 'core/engine.js', 'core/device.js', 'core/gmaps.js', 'core/osm.js', 'core/phone.js', 'core/facebook.js', 'core/google.js', 'core/crop.js', 'core/live.js', 'core/prefs.js', 'api/local.js', 'api/http.js', 'core/push.js', 'core/share.js', 'core/app.js',
  'screens/account.js', 'screens/feed.js', 'screens/create/shared.js', 'screens/create/capture.js', 'screens/create/post.js', 'screens/create/location.js', 'screens/discover.js', 'screens/social.js'];
/* bản dịch: mỗi dòng "vi|en|fr|es|zh|th|id"; khoảng trắng đầu/cuối của khóa được giữ cho bản dịch */
const CODES = ['en', 'fr', 'es', 'zh', 'th', 'id'], dict = {};
CODES.forEach((c) => { dict[c] = {}; });
for (const line of read('lang/strings.txt').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const cols = line.split('|');
  if (cols.length !== 7) throw new Error('lang/strings.txt: dòng thiếu cột: ' + cols[0]);
  CODES.forEach((c, i) => {
    const k = cols[0], v = cols[i + 1];
    dict[c][k] = v;
    /* vài câu được ghép trong code nên khóa có khoảng trắng ở đầu hoặc cuối */
    if (k.startsWith('· ')) dict[c][' ' + k] = ' ' + v;
    dict[c][k + ' '] = c === 'zh' ? v : v + ' ';
  });
}
const js = files.map((f) => read(f) + (f === 'core/i18n.js' ? '\nSB.dict = ' + JSON.stringify(dict).replace(/<\//g, '<\\/') + ';' : '')).join('\n') + '\nSB.templates = ' + JSON.stringify(templates).replace(/<\//g, '<\\/') + ';\nSB.start();';
const html = read('index.html').replace('/*CSS*/', () => read('styles.css')).replace('/*JS*/', () => js);
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB,', Object.keys(templates).length, 'màn hình');
