// Builds index.html: the page with its styles, scripts, libraries, and dictionaries inside.
import {readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {build} from 'esbuild'

const at = p => new URL(p, import.meta.url)
const text = p => readFile(at(p), 'utf8')
const {outputFiles} = await build({
  entryPoints: [fileURLToPath(at('src/main.js'))],
  bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'inline',
})
const pack = async p => gzipSync(await readFile(at(p)), {level: 9}).toString('base64')
const parts = {
  CSS: await text('src/style.css'),
  JS: outputFiles[0].text.replaceAll('</script', '<\\/script'),
  ESDB: (await text('words/ESDB-copyright.txt')).replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
  WOW: (await readFile(at('sounds/wow.mp3'))).toString('base64'),
  RU: await pack('words/ru.txt'), EN: await pack('words/en.txt'), ES: await pack('words/es.txt'), NL: await pack('words/nl.txt'),
}
const html = (await text('src/page.html')).replace(/\/\*([A-Z]+)\*\//g, (_, name) => parts[name])
await writeFile(at('index.html'), html)
console.log(`index.html: ${Math.round(html.length / 1024)} KB`)
