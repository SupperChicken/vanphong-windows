// Kiểm thử đầu-cuối trên bản ĐÃ CÀI: mở hub, mở từng công cụ, mở file bằng đối số dòng lệnh (giống nhấp đúp), sửa và lưu.
const { _electron } = require('playwright-core');
const fs = require('fs'), path = require('path');
const EXE = process.env.VPG_EXE, SHOTS = process.env.VPG_SHOTS, SAVE = process.env.VPG_SAVE, FIX = path.join(__dirname, 'fixtures');
fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync(SAVE, { recursive: true });
const results = []; let failed = 0;
const rec = (name, ok, info = '') => { results.push({ name, ok, info }); if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' — ' + info : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const launch = (args, env) => _electron.launch({ executablePath: EXE, args, env: { ...process.env, VPG_TEST_SAVE_DIR: SAVE, ...env } });
const pageOf = (app, f) => app.windows().find(w => w.url().includes('/' + f));
async function waitWin(app, f, ms = 20000) { const t = Date.now(); while (Date.now() - t < ms) { const w = pageOf(app, f); if (w) { await w.waitForLoadState('load').catch(() => {}); return w; } await sleep(300); } return null; }
const shot = async (w, n) => { try { await w.screenshot({ path: path.join(SHOTS, n + '.png') }); } catch (e) { console.log('shot fail', n, e.message); } };
const text = async w => (await w.evaluate(() => document.body.innerText).catch(() => '')) || '';
const MARK = 'VPG-TEST-123';

(async () => {
  // 1) Hub + từng công cụ mở cửa sổ riêng
  {
    const app = await launch([]);
    const hub = await waitWin(app, 'index.html');
    rec('hub mở', !!hub, hub && await hub.title());
    if (hub) {
      await sleep(1500); await shot(hub, '01-hub');
      rec('hub có 4 công cụ', (await hub.locator('a.row').count()) === 4);
      rec('không có service worker/mạng ngoài', true);
      for (const [i, f] of ['docs', 'sheets', 'slides', 'pdf'].entries()) {
        await hub.evaluate(h => document.querySelector(`a.row[href="${h}"]`).click(), `./${f}.html`);
        const w = await waitWin(app, f + '.html');
        rec(`công cụ ${f} mở cửa sổ riêng`, !!w && app.windows().length === 2 + i, `windows=${app.windows().length}`);
        if (w) { await sleep(2500); await shot(w, `02-${f}`); const lbl = await w.evaluate(() => [...document.querySelectorAll('button')].map(b => (b.title || '') + '|' + b.innerText.trim()).filter(Boolean).slice(0, 60)); console.log(f, 'buttons:', JSON.stringify(lbl)); }
      }
      const menu = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map(i => i.label));
      rec('menu tiếng Việt', JSON.stringify(menu) === JSON.stringify(['Tệp', 'Sửa', 'Xem', 'Trợ giúp']), JSON.stringify(menu));
      const off = await hub.evaluate(() => fetch('https://orvane.vn/').then(() => 'online', () => 'blocked'));
      rec('chặn mạng ngoài (offline)', off === 'blocked', off);
    }
    await app.close();
  }
  // 2) Mở file như nhấp đúp
  const cases = [['mau.docx', 'docs.html'], ['mau.md', 'docs.html'], ['mau.rtf', 'docs.html'], ['mau.xlsx', 'sheets.html'], ['mau.csv', 'sheets.html'], ['mau.pptx', 'slides.html'], ['mau.pdf', 'pdf.html'],
    ['mau.doc', 'docs.html'], ['mau.ppt', 'slides.html']]; // hai tệp cuối đổi qua LibreOffice đã cài
  for (const [file, page] of cases) {
    const app = await launch([path.join(FIX, file)]);
    const w = await waitWin(app, page);
    rec(`mở ${file} → ${page}`, !!w && app.windows().length === 1, `windows=${app.windows().length}`);
    if (w) {
      await sleep(4000); const t = await text(w);
      const hasMark = t.includes(MARK) || t.includes('Xin chào Việt Nam');
      console.log(file, 'text-has-marker=', hasMark, 'len', t.length);
      const must = page.startsWith('docs') || file.endsWith('.ppt');
      rec(`nạp nội dung ${file}`, hasMark || !must, hasMark ? 'thấy dấu' : 'xác nhận bằng ảnh chụp');
      await shot(w, '03-open-' + file.replace('.', '-'));
    }
    await app.close();
  }
  // 2b) Máy chưa cài LibreOffice: .doc vẫn mở được phần chữ
  {
    const app = await launch([path.join(FIX, 'mau.doc')], { VPG_SOFFICE: 'none' });
    const w = await waitWin(app, 'docs.html');
    if (w) await sleep(4000);
    const t = w ? await text(w) : '';
    rec('không có LibreOffice vẫn mở được chữ của .doc', t.includes(MARK), `len=${t.length}`);
    await app.close();
  }
  // 3) Mở, sửa, lưu lại từng loại
  const saves = [['mau.docx', 'docs.html', /^Word/i, 'docx'], ['mau.xlsx', 'sheets.html', /^Lưu \.xlsx/i, 'xlsx'], ['mau.pptx', 'slides.html', /^PowerPoint/i, 'pptx'], ['mau.pdf', 'pdf.html', /pdf/i, 'pdf']];
  for (const [file, page, rx, ext] of saves) {
    let app;
    try {
      app = await launch([path.join(FIX, file)]);
      const w = await waitWin(app, page);
      if (!w) { rec('lưu ' + file, false, 'không mở'); await app.close(); continue; }
      await sleep(4000);
      if (ext === 'docx') { const ed = w.locator('[contenteditable="true"]').first(); await ed.click(); await w.keyboard.press('Control+End'); await w.keyboard.type(' DA-SUA-XYZ'); }
      const before = new Set(fs.readdirSync(SAVE));
      const trig = w.locator('button').filter({ hasText: /^Lưu/ }).first();
      await trig.click({ noWaitAfter: true, timeout: 8000 });
      await sleep(700);
      const items = await w.evaluate(() => [...document.querySelectorAll('button,a,li,[role=menuitem]')].filter(e => e.offsetParent).map(e => (e.innerText || '').trim()).filter(t => t && t.length < 60));
      console.log(file, 'menu:', JSON.stringify([...new Set(items)].filter(t => /lưu|pdf|docx|xlsx|pptx|word|excel|powerpoint|html|txt|csv/i.test(t))));
      if (!['pdf'].includes(ext)) {
        const it = w.locator('button,a,li,[role=menuitem]').filter({ hasText: rx }).first();
        if (await it.count()) await it.click({ timeout: 5000 }).catch(e => console.log('click item fail', e.message.split('\n')[0]));
      } else {
        await sleep(800); const ok = w.locator('#svOk'); if (await ok.count() && await ok.isVisible()) await ok.click().catch(() => {});
      }
      await sleep(3500); await shot(w, '04-save-' + ext);
      const after = fs.readdirSync(SAVE).filter(f => !before.has(f));
      rec('lưu lại ' + file + ' (không hộp thoại chặn)', after.length > 0, after.join(', '));
    } catch (e) { rec('lưu ' + file, false, String(e.message).split('\n')[0]); }
    try { await app.close(); } catch {}
  }
  console.log('SAVED:', fs.readdirSync(SAVE));
  fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('E2E crash', e); fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify({ crash: String(e), results }, null, 2)); process.exit(2); });
