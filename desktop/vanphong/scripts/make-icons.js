const sharp = require('sharp'), pngToIco = require('png-to-ico').default || require('png-to-ico'), fs = require('fs'), path = require('path');
const pub = path.resolve(__dirname, '../../../public'), out = path.resolve(__dirname, '../build');
(async () => {
  const svg = fs.readFileSync(path.join(pub, 'favicon.svg'));
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const bufs = [];
  for (const s of sizes) bufs.push(await sharp(svg, { density: 384 }).resize(s, s).png().toBuffer());
  fs.writeFileSync(path.join(out, 'icon.ico'), await pngToIco(bufs));
  await sharp(svg, { density: 384 }).resize(512, 512).png().toFile(path.join(out, 'icon.png'));
  fs.copyFileSync(path.join(pub, 'apple-touch-icon.png'), path.join(out, 'apple-touch-icon.png'));
  console.log('icons ok');
})();
