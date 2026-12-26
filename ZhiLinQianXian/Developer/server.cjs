const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

// Only the editor and its game dependencies. Never serve the project root or a save directory.
const files = new Map()
for (const name of ['index.html', 'editor.css', 'editor.js', 'fields.js']) {
  files.set('/'+name, path.join(__dirname, name))
}
files.set('/', files.get('/index.html'))
const source = path.resolve(__dirname, '../Source')
for (const name of fs.readdirSync(path.join(source, 'js'))) {
  if (name.endsWith('.js')) files.set('/Source/js/'+name, path.join(source,'js',name))
}
files.set('/Source/preview/wx-shim.js',path.join(source,'preview/wx-shim.js'))
if (fs.existsSync(path.join(source, 'audio'))) {
  for (const name of fs.readdirSync(path.join(source, 'audio'))) {
    if (name.endsWith('.mp3')) files.set('/audio/'+name, path.join(source,'audio',name))
  }
}
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.mp3':'audio/mpeg'}
http.createServer((req,res)=>{
  if (req.headers.host !== '127.0.0.1:8137' || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(403); return res.end()
  }
  const reqPath = req.url.split('?')[0]
  let file = files.get(reqPath)
  if (!file && /^\/Source\/js\/[\w.-]+\.js$/.test(reqPath)) {
    const candidate = path.join(source, 'js', path.basename(reqPath))
    if (fs.existsSync(candidate)) file = candidate
  }
  if (!file) {res.writeHead(404); return res.end()}
  fs.readFile(file,(error,data)=>{
    if (error) {res.writeHead(404); return res.end()}
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store',
      'X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin'})
    res.end(data)
  })
}).listen(8137,'127.0.0.1',()=>console.log('指临前线 · 开发者模式 http://127.0.0.1:8137/'))
