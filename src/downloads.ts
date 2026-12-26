import type { County } from './county.ts'
import { isComplete, readRows } from './list.ts'
import { unzip } from './tiger.ts'

// Each file in a folder by name, with its size and when it changed.
export type Folder = Map<string, { size: number, changed: number }>

// How browsers name a download that isn't finished: Chrome and Edge, Firefox, and Safari.
const UNFINISHED = /\.(crdownload|part|download)$/

// What a list can arrive as. Nothing else in the folder is ever opened.
const COULD_BE_LIST = /\.(zip|txt|csv|tsv)$/i

// Files that weren't in the folder before, or have changed since. A file's date can't say that alone, since one that
// came out of a zip keeps the date it had inside.
export function newFiles (before: Folder, now: Folder): string[] {
  return [...now.keys()].filter((name) => {
    const [was, is] = [before.get(name), now.get(name)!]
    return !was || was.size !== is.size || was.changed !== is.changed
  })
}

// A download on its way, for showing progress: how many bytes so far.
export function arriving (before: Folder, now: Folder): number | undefined {
  const name = newFiles(before, now).find((name) => UNFINISHED.test(name))
  return name === undefined ? undefined : now.get(name)!.size
}

// New files that could be the list and have finished: not empty, and the same size as at the last look.
export function finished (before: Folder, last: Folder, now: Folder): string[] {
  return newFiles(before, now).filter((name) => COULD_BE_LIST.test(name) && now.get(name)!.size > 0 && last.get(name)?.size === now.get(name)!.size)
}

// The county's list out of a downloaded file, a zip or the list itself, or undefined when it's something else. It's the
// list if the county's own read() can make sense of any of its first rows.
export function findList (county: County, bytes: Buffer): Buffer | undefined {
  const list = bytes.toString('latin1', 0, 2) === 'PK' ? unzipText(bytes) : bytes
  if (!list) return undefined
  let looked = 0
  for (const row of readRows(list)) {
    if (isComplete(county.list!.read(row))) return list
    if (++looked === ENOUGH) break
  }
  return undefined
}

const ENOUGH = 100

// The table in a zip, whether it's named .txt or .csv.
export function unzipText (zip: Buffer): Buffer | undefined {
  for (const suffix of ['.txt', '.csv', '.TXT', '.CSV']) {
    try {
      return unzip(zip, suffix)
    } catch {}
  }
  return undefined
}
