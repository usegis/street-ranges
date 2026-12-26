import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describeLayer, describeRows } from './describe-source.ts'
import { unzipText } from './downloads.ts'
import { readRows } from './list.ts'
import { fetcher, pause } from './server.ts'

const USAGE = 'Usage: npm run inspect -- <a layer\'s address, or a list\'s file>'

const HINT = `
That address didn't answer like a layer. A layer's address ends in /FeatureServer/<n> or /MapServer/<n>.
If it does, open it in a browser: the server may be down, or only answer people.`

const [source] = process.argv.slice(2)
if (!source) stop(USAGE)
if (/^https?:/.test(source)) {
  const lines = await describeLayer(source, fetcher, pause).catch((error: Error) => stop(`${error.message}\n${HINT}`))
  console.log(lines.join('\n'))
} else {
  console.log(describeFile(source).join('\n'))
}

function describeFile (path: string): string[] {
  if (!existsSync(path)) stop(`There's no file at ${path}`)
  const bytes = readFileSync(path)
  const list = bytes.toString('latin1', 0, 2) === 'PK' ? unzipText(bytes) : bytes
  if (!list) stop(`${basename(path)} has no .txt or .csv file in it.`)
  return describeRows(basename(path), readRows(list))
}

function stop (message: string): never {
  console.error(message)
  process.exit(1)
}
