const fs = require('node:fs')
const path = require('node:path')
const {buildSync} = require('esbuild')

const source = path.resolve(__dirname, '../Source')
const output = name => path.resolve(__dirname, '../Builds', name)
function compile(options) {
  return buildSync({
    absWorkingDir: source, target: 'es2020', charset: 'utf8',
    minify: true, legalComments: 'none', ...options,
  })
}
function copy(out, names) {
  for (const name of names) {
    const target = path.join(out, name)
    fs.mkdirSync(path.dirname(target), {recursive:true})
    fs.cpSync(path.join(source, name), target, {recursive:true})
  }
}
module.exports = {source, output, compile, copy}
