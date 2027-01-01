// Mở tệp đời cũ bằng LibreOffice người dùng đã cài (không đóng kèm): đổi sang .docx/.pptx trong thư mục tạm,
// chạy ẩn, hồ sơ tạm tắt macro, mọi truy cập mạng đi vào một proxy chết. Tệp không rời máy.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const TARGET = { '.doc': 'docx', '.odt': 'docx', '.rtf': 'docx', '.ppt': 'pptx', '.odp': 'pptx' };
const LIMIT = 100 * 1024 * 1024, TIMEOUT = 120000;
const CONFIG = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>1</value></prop></item>
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetProxyType" oor:op="fuse"><value>2</value></prop></item>
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetHTTPProxyName" oor:op="fuse"><value>127.0.0.1</value></prop></item>
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetHTTPProxyPort" oor:op="fuse"><value>9</value></prop></item>
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetHTTPSProxyName" oor:op="fuse"><value>127.0.0.1</value></prop></item>
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetHTTPSProxyPort" oor:op="fuse"><value>9</value></prop></item>
<item oor:path="/org.openoffice.Inet/Settings"><prop oor:name="ooInetNoProxy" oor:op="fuse"><value></value></prop></item>
</oor:items>
`;

const isFile = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };

// Đường dẫn soffice, rỗng nếu máy chưa cài. VPG_SOFFICE dùng cho kiểm thử.
function findSoffice() {
  if (process.env.VPG_SOFFICE !== undefined) return isFile(process.env.VPG_SOFFICE) ? process.env.VPG_SOFFICE : '';
  const list = [];
  if (process.platform === 'win32') {
    for (const k of ['ProgramW6432', 'ProgramFiles', 'ProgramFiles(x86)']) {
      if (process.env[k]) for (const f of ['soffice.com', 'soffice.exe']) list.push(path.join(process.env[k], 'LibreOffice', 'program', f));
    }
  } else if (process.platform === 'darwin') list.push('/Applications/LibreOffice.app/Contents/MacOS/soffice');
  for (const d of (process.env.PATH || '').split(path.delimiter)) {
    if (path.isAbsolute(d)) for (const n of process.platform === 'win32' ? ['soffice.com', 'soffice.exe'] : ['soffice', 'libreoffice']) list.push(path.join(d, n));
  }
  return list.find(isFile) || '';
}

function run(exe, args) {
  return new Promise(resolve => {
    const child = spawn(exe, args, { windowsHide: true, stdio: 'ignore', detached: process.platform !== 'win32' });
    const timer = setTimeout(() => { // tắt cả cây tiến trình: soffice.bin chạy dưới trình khởi động
      if (process.platform === 'win32') spawnSync('taskkill.exe', ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true });
      else { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }
    }, TIMEOUT);
    child.on('error', () => { clearTimeout(timer); resolve(); });
    child.on('exit', () => { clearTimeout(timer); resolve(); });
  });
}

// Đầu tệp đúng là Office cũ (OLE), gói zip hoặc RTF; HTML hay chữ thuần đặt đuôi .doc thì không đưa cho LibreOffice.
function looksRight(file) {
  const head = Buffer.alloc(8), fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, head, 0, 8, 0); } finally { fs.closeSync(fd); }
  const s = head.toString('latin1');
  return s.startsWith('\xd0\xcf\x11\xe0') || s.startsWith('PK\x03\x04') || s.startsWith('{\\rtf');
}

// Trả về { name, data } của bản đã đổi, hoặc null nếu không đổi được (chưa cài, tệp hỏng, có mật khẩu…).
async function convertOld(file) {
  const ext = path.extname(file).toLowerCase(), target = TARGET[ext], exe = findSoffice();
  if (!target || !exe || fs.statSync(file).size > LIMIT || !looksRight(file)) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vpg-doi-'));
  try {
    const input = path.join(tmp, 'vao' + ext), profile = path.join(tmp, 'hoso'), out = path.join(tmp, 'ra');
    fs.copyFileSync(file, input); // chép sang tên trơn, không đụng tệp gốc
    fs.mkdirSync(path.join(profile, 'user'), { recursive: true });
    fs.writeFileSync(path.join(profile, 'user', 'registrymodifications.xcu'), CONFIG);
    await run(exe, [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--norestore', '--nolockcheck', '--convert-to', target, '--outdir', out, input]);
    const result = path.join(out, 'vao.' + target);
    if (!isFile(result) || !fs.statSync(result).size) return null;
    return { name: path.basename(file, path.extname(file)) + '.' + target, data: fs.readFileSync(result) };
  } catch (e) { console.error('libreoffice', e.message); return null; }
  finally { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
}

module.exports = { findSoffice, convertOld };
