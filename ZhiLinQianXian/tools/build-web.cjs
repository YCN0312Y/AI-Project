const {compile, copy, output} = require('./release.cjs')
const outdir = output('Website')
// 存档工具和游戏入口共享同一份状态模块，保留原来的相对访问路径。
compile({
  entryPoints: ['preview/bootstrap.js', 'js/state.js'], outdir,
  bundle: true, format: 'esm', splitting: true, chunkNames: 'js/shared-[name]',
  external: ['/preview/local-restart.js'],
})
compile({entryPoints: ['preview/wx-shim.js'], outdir, outbase:'.', format:'iife'})
copy(outdir, ['index.html', 'preview/manifest.json', 'preview/save.html', 'audio'])
console.log('Built website:', outdir)
