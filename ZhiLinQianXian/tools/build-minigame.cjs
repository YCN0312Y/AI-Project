const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const sourceDir = path.join(projectRoot, 'Source');
const outDir = path.join(projectRoot, 'Builds', 'WeChatVersion');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of ['game.js', 'game.json', 'project.config.json']) {
  const from = path.join(sourceDir, file);
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(outDir, file));
}

copyDir(path.join(sourceDir, 'js'), path.join(outDir, 'js'));
if (fs.existsSync(path.join(sourceDir, 'audio'))) {
  copyDir(path.join(sourceDir, 'audio'), path.join(outDir, 'audio'));
}

console.log('Built WeChat Mini Game package:', outDir);
