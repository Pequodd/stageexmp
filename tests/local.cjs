const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path')
const dir = path.resolve('docs')
module.exports = http
  .createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname.replace(/^\/stageexmp/, '')
    const file = path.resolve(dir, '.' + (pathname === '/' ? '/index.html' : pathname))
    if (!file.startsWith(dir + path.sep)) {
      res.writeHead(403).end()
      return
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end()
        return
      }
      res.setHeader(
        'Content-Type',
        {
          '.html': 'text/html; charset=utf-8',
          '.js': 'text/javascript; charset=utf-8',
          '.css': 'text/css',
          '.svg': 'image/svg+xml',
          '.woff2': 'font/woff2',
          '.png': 'image/png',
          '.webp': 'image/webp',
        }[path.extname(file)] || 'text/plain',
      )
      res.end(data)
    })
  })
  .listen(24123, '127.0.0.1')

if (require.main === module) console.log('http://127.0.0.1:24123/stageexmp/')
