// Chuyển .odt/.rtf/.doc sang HTML để công cụ Văn bản mở được.
const fs = require('fs'), path = require('path');
const { convertOld, findSoffice } = require('./libreoffice');
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function odtToHtml(buf) {
  const AdmZip = require('adm-zip');
  const xml = new AdmZip(buf).readAsText('content.xml');
  const dec = s => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const inline = s => esc(dec(s.replace(/<text:line-break\/>/g, '\n').replace(/<text:tab\/>/g, '\t').replace(/<text:s(?: text:c="(\d+)")?\/>/g, (_, n) => ' '.repeat(+n || 1)))).replace(/\n/g, '<br>');
  const out = [];
  const re = /<text:h[^>]*?(?:text:outline-level="(\d)")?[^>]*>([\s\S]*?)<\/text:h>|<text:p[^>]*>([\s\S]*?)<\/text:p>|<text:p[^>]*\/>/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[2] !== undefined) out.push(`<h${Math.min(+m[1] || 1, 6)}>${inline(m[2])}</h${Math.min(+m[1] || 1, 6)}>`);
    else out.push(`<p>${m[3] ? inline(m[3]) : '<br>'}</p>`);
  }
  return out.join('\n');
}

function rtfToHtml(buf) {
  const s = buf.toString('latin1');
  let out = '', i = 0, depth = 0; const skipAt = []; let uc = 1, curSkip = 0;
  const skipDest = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'footnote', 'themedata', 'datastore', 'latentstyles', 'generator', 'listtable', 'listoverridetable', 'rsidtbl']);
  let ignoring = 0; const stack = [];
  const bytes = [];
  const flush = () => { if (bytes.length) { out += esc(Buffer.from(bytes).toString('latin1')); bytes.length = 0; } };
  while (i < s.length) {
    const c = s[i];
    if (c === '{') { stack.push(ignoring); i++; continue; }
    if (c === '}') { ignoring = stack.pop() || 0; i++; continue; }
    if (c === '\\') {
      const n = s[i + 1];
      if (n === '\\' || n === '{' || n === '}') { if (!ignoring) out += n; i += 2; continue; }
      if (n === "'") { const h = parseInt(s.substr(i + 2, 2), 16); if (!ignoring) out += esc(Buffer.from([h]).toString('latin1').replace(/[\x80-\xff]/g, x => { try { return new TextDecoder('windows-1258').decode(Buffer.from([x.charCodeAt(0)])); } catch { return x; } })); i += 4; continue; }
      if (n === '*') { ignoring = 1; i += 2; continue; }
      const mm = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(s.slice(i, i + 40));
      if (mm) {
        const w = mm[1], p = mm[2];
        if (skipDest.has(w)) ignoring = 1;
        else if (!ignoring) {
          if (w === 'par' || w === 'line') out += w === 'par' ? '</p><p>' : '<br>';
          else if (w === 'tab') out += '\t';
          else if (w === 'u') { let cp = +p; if (cp < 0) cp += 65536; out += String.fromCharCode(cp); const sk = /^\?|^\\'[0-9a-f]{2}/i.exec(s.slice(i + mm[0].length)); if (sk) i += sk[0].length; }
        }
        i += mm[0].length; continue;
      }
      i += 2; continue;
    }
    if (c === '\r' || c === '\n') { i++; continue; }
    if (!ignoring) out += esc(c);
    i++;
  }
  return '<p>' + out + '</p>';
}

async function docToHtml(buf) {
  const WordExtractor = require('word-extractor');
  const doc = await new WordExtractor().extract(buf);
  return doc.getBody().split(/\r?\n/).map(l => `<p>${l ? esc(l) : '<br>'}</p>`).join('\n');
}

// Trả về { name, data:Buffer, note? } đã sẵn sàng cho công cụ, hoặc { missing } khi tệp cần LibreOffice.
// note = 'basic': chỉ lấy được chữ vì máy chưa cài LibreOffice.
async function prepare(file) {
  const ext = path.extname(file).toLowerCase(), base = path.basename(file, path.extname(file));
  if (['.doc', '.odt', '.rtf', '.ppt', '.odp'].includes(ext)) {
    const done = await convertOld(file);
    if (done) return done;
    if (ext === '.ppt' || ext === '.odp') return { missing: !findSoffice() ? 'app' : 'file' };
  }
  const raw = fs.readFileSync(file);
  if (['.odt', '.rtf', '.doc'].includes(ext)) {
    let body;
    try { body = ext === '.odt' ? odtToHtml(raw) : ext === '.rtf' ? rtfToHtml(raw) : await docToHtml(raw); }
    catch (e) { body = `<p>Không đọc được tệp ${esc(path.basename(file))}: ${esc(String(e.message || e))}</p>`; }
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(base)}</title></head><body>${body}</body></html>`;
    return { name: base + '.html', data: Buffer.from(html, 'utf8'), note: findSoffice() ? undefined : 'basic' };
  }
  return { name: path.basename(file), data: raw };
}
module.exports = { prepare };
