// Gom public/vanphong + các file gốc site mà trang tham chiếu (favicon, icon…) vào www/
const fs = require('fs'), path = require('path');
const pub = path.resolve(__dirname, '../../../public');
const www = path.resolve(__dirname, '../www');
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });
fs.cpSync(path.join(pub, 'vanphong'), path.join(www, 'vanphong'), { recursive: true });
fs.rmSync(path.join(www, 'vanphong/sw.js'), { force: true });
fs.rmSync(path.join(www, 'vanphong/download.html'), { force: true });
const hub = path.join(www, 'vanphong/index.html');
fs.writeFileSync(hub, fs.readFileSync(hub, 'utf8').replace(/\s*<a class="vpg-dl"[^>]*>[^<]*<\/a>/, '')); // trong app không cần nút tải // đã có bản offline trong app
for (const f of ['favicon.svg', 'favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'])
  fs.copyFileSync(path.join(pub, f), path.join(www, f));
// bản offline: không gửi log ra mạng
fs.writeFileSync(path.join(www, 'ttt-log.js'), '/* offline: tắt ghi log từ xa */\n');
fs.copyFileSync(path.join(__dirname, '../src/handoff.html'), path.join(www, 'vanphong/_handoff.html'));
console.log('www ok');
