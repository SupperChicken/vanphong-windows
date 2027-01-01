const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, shell, nativeImage } = require('electron');
const path = require('path'), fs = require('fs');
const { pathToFileURL } = require('url');
const { prepare } = require('./convert');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const WWW = path.join(__dirname, '..', 'www');
const ORIGIN = 'app://local';
const TOOLS = {
  hub:    { page: 'index.html',  title: 'Văn Phòng Gọn' },
  docs:   { page: 'docs.html',   title: 'Văn bản' },
  sheets: { page: 'sheets.html', title: 'Bảng tính' },
  slides: { page: 'slides.html', title: 'Trình chiếu' },
  pdf:    { page: 'pdf.html',    title: 'Công cụ PDF' },
};
const EXT = {
  docs: ['.docx', '.doc', '.odt', '.rtf', '.md', '.txt', '.html', '.htm'],
  sheets: ['.xlsx', '.xls', '.xlsm', '.csv', '.tsv', '.ods'],
  slides: ['.pptx', '.ppt', '.odp'],
  pdf: ['.pdf'],
};
const toolOf = f => { const e = path.extname(f).toLowerCase(); return Object.keys(EXT).find(k => EXT[k].includes(e)) || null; };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };

const wins = {};          // tool -> BrowserWindow
const pending = new Map(); // webContents.id -> [{name,type,data}]
const iconPath = () => path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'build'), 'icon.ico');

function toolFromUrl(u) {
  try { const x = new URL(u); if (x.protocol !== 'app:' || x.host !== 'local') return null; const f = x.pathname.split('/').pop() || 'index.html'; return Object.keys(TOOLS).find(k => TOOLS[k].page === f) || null; } catch { return null; }
}

function createWindow(tool, url, primary) {
  const t = TOOLS[tool] || TOOLS.hub;
  const w = new BrowserWindow({
    width: tool === 'hub' ? 1180 : 1320, height: tool === 'hub' ? 780 : 860, minWidth: 720, minHeight: 520,
    title: t.title, icon: iconPath(), backgroundColor: '#f4efe6', show: false, autoHideMenuBar: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (primary) { wins[tool] = w; w.on('closed', () => { if (wins[tool] === w) delete wins[tool]; }); }
  w.once('ready-to-show', () => w.show());
  const route = (e, urlArg) => {
    const u = e.url || urlArg || '';
    const t2 = toolFromUrl(u);
    if (t2 && t2 !== tool) { e.preventDefault(); openTool(t2, new URL(u).search); }
    else if (!u.startsWith(ORIGIN) && /^https?:/.test(u)) { e.preventDefault(); shell.openExternal(u); }
  };
  w.webContents.on('will-navigate', route);
  w.webContents.setWindowOpenHandler(({ url: u }) => {
    const t2 = toolFromUrl(u);
    if (t2) openTool(t2, new URL(u).search);
    else if (/^https?:/.test(u)) shell.openExternal(u);
    return { action: 'deny' };
  });
  w.webContents.on('page-title-updated', (e, title) => { e.preventDefault(); w.setTitle(title.replace(/ – .*$/, '') + ' – Văn Phòng Gọn'); });
  w.loadURL(url);
  return w;
}

function openTool(tool, query = '') {
  const t = TOOLS[tool] || TOOLS.hub;
  const w = wins[tool];
  if (w && !w.isDestroyed()) {
    if (w.isMinimized()) w.restore();
    w.show(); w.focus();
    if (query) w.loadURL(`${ORIGIN}/vanphong/${t.page}${query}`);
    return w;
  }
  return createWindow(tool, `${ORIGIN}/vanphong/${t.page}${query}`, true);
}

async function openFiles(files) {
  const groups = {};
  for (const f of files) { if (!fs.existsSync(f)) continue; const k = toolOf(f); if (k) (groups[k] ||= []).push(f); else dialog.showErrorBox('Văn Phòng Gọn', `Chưa hỗ trợ loại tệp này:\n${f}`); }
  for (const [tool, list] of Object.entries(groups)) {
    const items = [], opened = [];
    for (const f of list) {
      const p = await prepare(f);
      if (p.missing) { await askLibreOffice(f, p.missing); continue; }
      if (p.note === 'basic') tipLibreOffice();
      items.push({ name: p.name, type: '', data: p.data }); opened.push(f);
    }
    if (!items.length) { if (!BrowserWindow.getAllWindows().length) openTool('hub'); continue; }
    // mỗi lần mở tệp = một cửa sổ mới, không ghi đè bài đang soạn dở
    const w = createWindow(tool, `${ORIGIN}/vanphong/_handoff.html?to=${TOOLS[tool].page}`, false);
    pending.set(w.webContents.id, items);
    app.addRecentDocument(opened[0]);
  }
}
const LO_URL = 'https://www.libreoffice.org/download/';
// .ppt/.odp chỉ mở được qua LibreOffice cài sẵn trên máy
async function askLibreOffice(file, why) {
  const name = path.basename(file);
  if (process.env.VPG_TEST_SAVE_DIR) { console.log('LibreOffice', why, name); return; } // kiểm thử tự động không bấm hộp thoại được
  if (why !== 'app') { dialog.showErrorBox('Văn Phòng Gọn', `Không đọc được ${name}: tệp có thể hỏng hoặc đặt mật khẩu.`); return; }
  const r = await dialog.showMessageBox({ type: 'info', title: 'Cần LibreOffice', message: `Để mở ${name}, máy cần cài LibreOffice (miễn phí).`,
    detail: 'Văn Phòng Gọn dùng LibreOffice trên máy để đọc tệp đời cũ. Tệp không gửi đi đâu.', buttons: ['Mở trang tải LibreOffice', 'Đóng'], defaultId: 0, cancelId: 1 });
  if (r.response === 0) shell.openExternal(LO_URL);
}
let tipped = false; // nhắc một lần mỗi lần chạy
function tipLibreOffice() {
  if (tipped || process.env.VPG_TEST_SAVE_DIR) return;
  tipped = true;
  dialog.showMessageBox({ type: 'info', title: 'Mở bản chỉ có chữ', message: 'Tệp đời cũ đang mở chỉ có chữ, không giữ bảng và định dạng.',
    detail: 'Cài LibreOffice (miễn phí) rồi mở lại để giữ nguyên định dạng.', buttons: ['Mở trang tải LibreOffice', 'Để sau'], defaultId: 1, cancelId: 1 })
    .then(r => { if (r.response === 0) shell.openExternal(LO_URL); });
}
ipcMain.handle('vpg:take', e => { const l = pending.get(e.sender.id) || []; pending.delete(e.sender.id); return l; });

function argvFiles(argv) {
  return argv.slice(app.isPackaged ? 1 : 2).filter(a => !a.startsWith('--') && fs.existsSync(a) && fs.statSync(a).isFile());
}

function buildMenu() {
  const all = Object.values(EXT).flat();
  const tpl = [
    { label: 'Tệp', submenu: [
      { label: 'Trang chủ Văn Phòng Gọn', accelerator: 'CmdOrCtrl+Shift+H', click: () => openTool('hub') },
      { type: 'separator' },
      { label: 'Văn bản', click: () => openTool('docs') },
      { label: 'Bảng tính', click: () => openTool('sheets') },
      { label: 'Trình chiếu', click: () => openTool('slides') },
      { label: 'Công cụ PDF', click: () => openTool('pdf') },
      { type: 'separator' },
      { label: 'Mở tệp…', accelerator: 'CmdOrCtrl+Shift+O', click: async () => {
        const r = await dialog.showOpenDialog({ title: 'Mở tệp', properties: ['openFile', 'multiSelections'], filters: [
          { name: 'Tất cả tệp hỗ trợ', extensions: all.map(e => e.slice(1)) },
          { name: 'Văn bản', extensions: EXT.docs.map(e => e.slice(1)) }, { name: 'Bảng tính', extensions: EXT.sheets.map(e => e.slice(1)) },
          { name: 'Trình chiếu', extensions: EXT.slides.map(e => e.slice(1)) }, { name: 'PDF', extensions: ['pdf'] }] });
        if (!r.canceled) openFiles(r.filePaths);
      } },
      { type: 'separator' },
      { label: 'Đóng cửa sổ', role: 'close' },
      { label: 'Thoát', role: 'quit', accelerator: 'Alt+F4' },
    ] },
    { label: 'Sửa', submenu: [
      { label: 'Hoàn tác', role: 'undo' }, { label: 'Làm lại', role: 'redo' }, { type: 'separator' },
      { label: 'Cắt', role: 'cut' }, { label: 'Sao chép', role: 'copy' }, { label: 'Dán', role: 'paste' },
      { label: 'Dán không định dạng', role: 'pasteAndMatchStyle' }, { label: 'Chọn tất cả', role: 'selectAll' },
    ] },
    { label: 'Xem', submenu: [
      { label: 'Tải lại', role: 'reload' }, { type: 'separator' },
      { label: 'Phóng to', role: 'zoomIn', accelerator: 'CmdOrCtrl+=' }, { label: 'Thu nhỏ', role: 'zoomOut' }, { label: 'Cỡ mặc định', role: 'resetZoom' },
      { type: 'separator' }, { label: 'Toàn màn hình', role: 'togglefullscreen' },
    ] },
    { label: 'Trợ giúp', submenu: [
      { label: 'Trang web Văn Phòng Gọn', click: () => shell.openExternal('https://orvane.vn/vanphong/') },
      { label: 'ORVANE', click: () => shell.openExternal('https://orvane.vn/') },
      { type: 'separator' },
      { label: 'Giới thiệu', click: () => dialog.showMessageBox({ type: 'info', title: 'Giới thiệu', message: 'Văn Phòng Gọn', detail: `Phiên bản ${app.getVersion()}\nBộ công cụ văn phòng chạy ngay trên máy, không cần mạng.\nMột sản phẩm của ORVANE · orvane.vn`, icon: nativeImage.createFromPath(iconPath()) }) },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on('second-instance', (e, argv) => { const f = argvFiles(argv); if (f.length) openFiles(f); else openTool('hub'); });
  app.whenReady().then(() => {
    app.setAppUserModelId('vn.orvane.vanphong');
    protocol.handle('app', req => {
      const u = new URL(req.url);
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.normalize(path.join(WWW, rel));
      if (!file.startsWith(WWW + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response('Not found', { status: 404 });
      return new Response(fs.readFileSync(file), { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' } });
    });
    // Offline: chặn mọi truy cập mạng từ trang
    session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: /^(https?|wss?|ftp):/i.test(d.url) && !d.url.startsWith('http://127.0.0.1:') && !d.url.startsWith('devtools:') }));
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
    // Tải file về: luôn hỏi nơi lưu bằng hộp thoại gốc của Windows
    session.defaultSession.on('will-download', (e, item) => {
      const name = item.getFilename(), ext = path.extname(name).slice(1);
      if (process.env.VPG_TEST_SAVE_DIR) { item.setSavePath(path.join(process.env.VPG_TEST_SAVE_DIR, name)); return; } // chỉ dùng cho kiểm thử tự động
      item.setSaveDialogOptions({
        title: 'Lưu tệp', defaultPath: path.join(app.getPath('documents'), name),
        filters: [ext ? { name: `Tệp .${ext}`, extensions: [ext] } : null, { name: 'Tất cả tệp', extensions: ['*'] }].filter(Boolean),
      });
    });
    buildMenu();
    const f = argvFiles(process.argv);
    if (f.length) openFiles(f); else openTool('hub');
  });
  app.on('window-all-closed', () => app.quit());
}
