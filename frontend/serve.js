// Chạy thử: node serve.js  ->  http://localhost:5173  (camera và vị trí cần localhost hoặc https)
const http = require('http'), fs = require('fs'), path = require('path');
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(path.join(__dirname, 'dist', 'index.html')));
}).listen(5173, '127.0.0.1', () => console.log('http://localhost:5173'));
