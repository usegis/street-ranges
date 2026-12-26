import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { countyNames, loadCounty } from './counties.ts'
import { arriving, findList, finished, type Folder } from './downloads.ts'

const USAGE = `Usage: npm run fetch -- <county> [file you already have] [--downloads <folder>]\nCounties: ${countyNames().join(', ')}`
const LOOK_EVERY = 500

const { values, positionals: [name, given] } = parseArgs({ allowPositionals: true, options: { downloads: { type: 'string' } } })
if (!name || !countyNames().includes(name)) stop(USAGE)
const county = await loadCounty(name)
if (!county.list) stop(`${county.name} has no list to fetch. Everything it needs downloads when you build: npm run build -- ${name}`)
const { list } = county
const folder = join('sources', name)

if (given) {
  if (!existsSync(given)) stop(`There's no file at ${given}`)
  if (!putAway(given)) stop(`${basename(given)} isn't ${county.name}'s list: its first rows have no address and precinct the county's read() can find.`)
} else {
  await fetchWithBrowser(resolve(values.downloads ?? join(homedir(), 'Downloads')))
}
console.log(`\nDone. Build with it: npm run build -- ${name}`)

// Many counties' sites only let a person's browser download, so this hands the link to theirs, waits for the
// file to land in the downloads folder, and puts it away.
async function fetchWithBrowser (downloads: string): Promise<void> {
  if (!existsSync(downloads)) stop(`There's no folder at ${downloads}. Say where your browser saves files with --downloads.`)
  const before = look(downloads)
  const { source, download } = list!
  const mac = process.platform === 'darwin'
  if (mac) spawn('open', [download ?? source], { stdio: 'ignore' })
  if (download) {
    console.log(mac ? `Downloading ${county.name}'s list with your browser.` : `Open this link in your browser to download ${county.name}'s list:\n  ${download}`)
    console.log(`If it doesn't start, download it from the county's page:\n  ${source}\n`)
  } else {
    console.log(`${mac ? 'Opening' : 'Open'} the page with ${county.name}'s list in your browser. Download the list there:\n  ${source}\n`)
  }
  console.log('Press Control-C to stop.\n')

  const started = Date.now()
  const passedOver = new Map<string, number>()
  for (let last = before; ;) {
    await new Promise((resolve) => { setTimeout(resolve, LOOK_EVERY) })
    const now = look(downloads)
    for (const file of finished(before, last, now)) {
      if (passedOver.get(file) === now.get(file)!.size) continue
      if (putAway(join(downloads, file))) return
      passedOver.set(file, now.get(file)!.size)
      say(`${file} isn't the list, so it's still where it was.\n`)
    }
    const bytes = arriving(before, now)
    const seconds = Math.round((Date.now() - started) / 1000)
    say(bytes === undefined ? `Waiting for the list in ${downloads} (${seconds}s)` : `Downloading: ${megabytes(bytes)}`)
    last = now
  }
}

// Moves the download to the county's folder in sources/, with the list out of its zip, if that's what it is.
function putAway (path: string): boolean {
  const text = findList(county, readFileSync(path))
  if (!text) return false
  mkdirSync(folder, { recursive: true })
  const [moved, saved] = [join(folder, basename(path)), join(folder, list!.file)]
  say(`Found it: ${basename(path)}, ${megabytes(statSync(path).size)}\n`)
  if (resolve(path) !== resolve(moved)) move(path, moved)
  console.log(`  moved to ${moved}`)
  if (moved !== saved) {
    writeFileSync(saved, text)
    console.log(`  list saved as ${saved}, ${megabytes(text.length)}`)
  }
  console.log('  Git ignores sources/, so both stay on this computer.')
  return true
}

function move (from: string, to: string): void {
  try {
    renameSync(from, to)
  } catch {
    // Another disk can't be renamed onto.
    copyFileSync(from, to)
    rmSync(from)
  }
}

function look (path: string): Folder {
  const files: Folder = new Map()
  for (const file of readdirSync(path)) {
    // A browser can rename its working file between the listing and this.
    const stat = statSync(join(path, file), { throwIfNoEntry: false })
    if (stat?.isFile()) files.set(file, { size: stat.size, changed: stat.mtimeMs })
  }
  return files
}

// One line that rewrites itself in a terminal. In a log, only lines that end are written.
function say (line: string): void {
  if (process.stdout.isTTY) process.stdout.write(`\r\x1b[K${line}`)
  else if (line.endsWith('\n')) process.stdout.write(line)
}

function megabytes (bytes: number): string {
  return `${(bytes / 1e6).toFixed(1)} MB`
}

function stop (message: string): never {
  console.error(message)
  process.exit(1)
}
