// Pack the file:// entry point and all of its assets into a single offline page (小集市.html).
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const ART_SPECS = {
  fair: 1120, cartons: 900, cloth: 840,
  clothLinen: 840, clothGreen: 840, clothPlum: 840,
  street: 1024,
  streetPhone: 640,
  counter: 1024,
  mural: 1024,
  vendor: 360,
  turtleBoss: 360,
  lotteryBoss: 360,
  clawBoss: 360,
  blindBoss: 360,
  pinballBoss: 360,
  sign: 460,
  turtleSign: 460,
  scratchSign: 460,
  ticketArt: 900,
  clawSign: 460,
  blindSign: 460,
  pinballSign: 460,
  crookedGoose: 260,
  dazedFrog: 260,
  officePig: 260,
  sleepyCat: 260,
  luckyTiger: 260,
  magnoliaLamb: 320,
  miniChick: 220,
  miniMushroom: 220,
  miniOnigiri: 220,
  miniRadish: 220,
  miniBee: 220,
  medBunny: 240,
  medShiba: 240,
  medBear: 240,
  medDuck: 240,
  medFox: 240,
  win: 460
};
const ART_NAMES = Object.keys(ART_SPECS);

async function encodeWithSharp() {
  const sharp = require('sharp');
  const art = {};
  for (const name of ART_NAMES) {
    const maxW = ART_SPECS[name];
    const bytes = await sharp(path.join(root, 'Source/art/' + name + '.png'))
      .resize({ width: maxW, withoutEnlargement: true })
      .webp({ quality: 72, alphaQuality: 85, effort: 6 }).toBuffer();
    art[name] = 'data:image/webp;base64,' + bytes.toString('base64');
  }
  return art;
}

// Fallback encoder when `sharp` is not installed: resizes to crisp 2x-retina bounds & converts PNG -> WebP via headless Chrome Canvas.
async function encodeWithChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean);
  const browser = candidates.find(p => fs.existsSync(p));
  if (!browser) return null;

  const art = {};
  let doneResolve;
  const donePromise = new Promise(resolve => { doneResolve = resolve; });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/pack.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><script>
        (async () => {
          const specs = ${JSON.stringify(ART_SPECS)};
          const out = {};
          for (const [name, maxW] of Object.entries(specs)) {
            const img = new Image();
            img.src = '/art/' + name + '.png';
            await img.decode();
            const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.naturalWidth * scale));
            c.height = Math.max(1, Math.round(img.naturalHeight * scale));
            const ctx = c.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, c.width, c.height);
            out[name] = c.toDataURL('image/webp', 0.72);
          }
          await fetch('/done', { method: 'POST', body: JSON.stringify(out) });
        })();
      </script>`);
      return;
    }
    if (url.pathname.startsWith('/art/')) {
      const file = path.basename(url.pathname);
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(fs.readFileSync(path.join(root, 'Source/art', file)));
      return;
    }
    if (url.pathname === '/done' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        Object.assign(art, JSON.parse(body));
        res.writeHead(200);
        res.end('ok');
        doneResolve();
      });
      return;
    }
    res.writeHead(404); res.end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const child = spawn(browser, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `http://127.0.0.1:${port}/pack.html`
  ], { stdio: 'ignore', windowsHide: true });
  let timer;
  try {
    await Promise.race([
      donePromise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Chrome WebP encode timed out')), 25000); })
    ]);
  } finally {
    clearTimeout(timer);
    try { child.kill(); } catch {}
    server.close();
  }
  return ART_NAMES.every(n => art[n]?.startsWith('data:image/webp')) ? art : null;
}

async function encodeArt() {
  try {
    return await encodeWithSharp();
  } catch (err) {
    if (err.code !== 'MODULE_NOT_FOUND') throw err;
  }
  const viaChrome = await encodeWithChrome();
  if (viaChrome) return viaChrome;
  const art = {};
  for (const name of ART_NAMES) {
    const bytes = fs.readFileSync(path.join(root, 'Source/art/' + name + '.png'));
    art[name] = 'data:image/png;base64,' + bytes.toString('base64');
  }
  return art;
}

async function build() {
  const art = await encodeArt();
  let html = read('index.html');
  const css = read('Source/game.css').replace(/art\/(\w+)\.png/g, (_, name) => {
    if (!art[name]) throw Error('Missing artwork ' + name);
    return art[name];
  });
  html = html
    .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>\n' + css + '\n</style>')
    .replace(/<link rel="icon"[^>]+>/, '')
    .replace(/Source\/art\/(\w+)\.png/g, (_, name) => {
      if (!art[name]) throw Error('Missing artwork ' + name);
      return art[name];
    })
    .replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
      const license = src.includes('/vendor/') ? '/*\n' + read('Source/vendor/three.LICENSE.txt') + '\n*/\n' : '';
      return '<script>\n' + license + read(src).replace(/<\/script/gi, '<\\/script') + '\n</script>';
    });
  if (/\b(src|href)="Source\/|url\("art\//.test(html)) throw new Error('Missing embedded asset');
  fs.writeFileSync(path.join(root, '小集市.html'), html);
  console.log('小集市.html  ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB');
}
build().catch(error => { console.error(error); process.exitCode = 1; });
