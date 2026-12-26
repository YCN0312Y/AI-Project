const fs = require('node:fs')
const path = require('node:path')
const {source, output, compile, copy} = require('./release.cjs')
const outdir = output('WeChatVersion')
// 保留微信工具所用的 ESM 文件结构，仅压缩发布目录。
const modules = fs.readdirSync(path.join(source,'js')).filter(f => f.endsWith('.js'))
compile({entryPoints:['game.js', ...modules.map(f => 'js/'+f)], format:'esm', outdir})
copy(outdir, ['game.json','project.config.json','audio'])
console.log('Built WeChat Mini Game package:', outdir)
