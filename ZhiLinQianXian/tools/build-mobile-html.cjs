const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {source:root, output, compile} = require('./release.cjs')
function script(entry) {
  return compile({
    entryPoints:[entry], bundle:true, format:'iife', write:false,
    external:['/preview/local-restart.js'],
  }).outputFiles[0].text
}
const shim = script('preview/wx-shim.js')
// 离线 HTML 没有相邻的 audio 目录，仅嵌入播放器实际使用的音轨。
const bundled = script('preview/bootstrap.js').replace(/(['"])(audio\/[\w-]+\.mp3)\1/g, (_, quote, file) => {
  const data = fs.readFileSync(path.join(root, file)).toString('base64');
  return quote + 'data:audio/mpeg;base64,' + data + quote;
});
// 语法检查打包后的脚本
new vm.Script(shim + '\n' + bundled);

const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const safe = s => s.replace(/<\/script>/gi, '<\\/script>');
const html = indexHtml
  .replace('<link rel="manifest" href="preview/manifest.json">', '')
  .replace('<script src="preview/wx-shim.js"></script>', () => `<script>\n${safe(shim)}\n</script>`)
  .replace('<script type="module" src="preview/bootstrap.js"></script>', () => `<script>\n${safe(bundled)}\n</script>`);

const outDir = output('WebSave');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, '指临前线-手机版.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log('Built:', outPath, Math.round(Buffer.byteLength(html) / 1024) + 'KB');
