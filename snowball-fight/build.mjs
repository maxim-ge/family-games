// Builds index.html: the page with its styles, scripts, libraries, and sounds inside.
import {readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const at = p => new URL(p, import.meta.url), text = p => readFile(at(p), 'utf8')
const {outputFiles} = await build({
  entryPoints: [fileURLToPath(at('src/main.js'))], loader: {'.m4a': 'binary'},
  bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'inline',
})
const parts = {CSS: await text('../shared/style.css') + await text('src/style.css'), JS: outputFiles[0].text.replaceAll('</script', '<\\/script')}
const html = (await text('src/page.html')).replace(/\/\*([A-Z]+)\*\//g, (_, name) => parts[name])
await writeFile(at('index.html'), html)
console.log(`index.html: ${Math.round(html.length / 1024)} KB`)
