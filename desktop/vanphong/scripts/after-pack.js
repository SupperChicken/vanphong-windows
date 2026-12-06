// Gắn icon + thông tin phiên bản vào VanPhongGon.exe mà không cần Wine (resedit thuần JS).
const fs = require('fs'), path = require('path');
exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const exe = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.exe');
  const file = fs.existsSync(exe) ? exe : path.join(ctx.appOutDir, 'VanPhongGon.exe');
  const pe = ResEdit.NtExecutable.from(fs.readFileSync(file));
  const res = ResEdit.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '../build/icon.ico')));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map(i => i.data));
  const v = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const ver = ctx.packager.appInfo.version.split('.').map(Number);
  v.setFileVersion(ver[0], ver[1] || 0, ver[2] || 0, 0, 1033);
  v.setProductVersion(ver[0], ver[1] || 0, ver[2] || 0, 0, 1033);
  v.setStringValues({ lang: 1033, codepage: 1200 }, {
    ProductName: 'Văn Phòng Gọn', FileDescription: 'Văn Phòng Gọn – ORVANE', CompanyName: 'ORVANE',
    LegalCopyright: '© 2026 ORVANE', OriginalFilename: 'VanPhongGon.exe', InternalName: 'VanPhongGon',
  });
  v.outputToResourceEntries(res.entries);
  res.outputResource(pe);
  fs.writeFileSync(file, Buffer.from(pe.generate()));
  console.log('  • đã gắn icon/phiên bản:', path.basename(file));
};
