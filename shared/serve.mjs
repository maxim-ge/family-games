// Serves the built page of a game, in the current folder, to this computer only, for trying it out. Phones need
// the published page: browsers allow what the game uses only over HTTPS.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

const port = Number(process.env.PORT ?? 8080)
const server = createServer(async (req, res) => {
  if (new URL(req.url, 'http://x').pathname !== '/') return res.writeHead(404).end()
  res.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store'})
  res.end(await readFile('index.html'))
})
server.listen(port, '127.0.0.1', () => console.log(`http://localhost:${server.address().port}/`))
