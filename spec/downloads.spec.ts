import { beforeEach, describe, expect, it } from 'vitest'
import { text, type County } from '../src/county.ts'
import { arriving, findList, finished, newFiles, type Folder } from '../src/downloads.ts'
import { zip } from './zip.ts'

const folder = (files: Record<string, [size: number, changed?: number]>): Folder =>
  new Map(Object.entries(files).map(([name, [size, changed = 1]]) => [name, { size, changed }]))

describe('watching the downloads folder', () => {
  let before: Folder

  beforeEach(() => {
    before = folder({ 'old.zip': [10], 'notes.txt': [5] })
  })

  context('when nothing has arrived', () => {
    it('finds nothing', () => {
      expect([newFiles(before, before), arriving(before, before), finished(before, before, before)]).toEqual([[], undefined, []])
    })
  })

  context('when a new file is there, even with an old date', () => {
    it('finds it', () => {
      expect(newFiles(before, folder({ 'old.zip': [10], 'notes.txt': [5], 'list.txt': [9, 0] }))).toEqual(['list.txt'])
    })
  })

  context('when a file was saved over, at the same size or another', () => {
    it('finds it', () => {
      expect(newFiles(before, folder({ 'old.zip': [10, 2], 'notes.txt': [6] }))).toEqual(['old.zip', 'notes.txt'])
    })
  })

  context('while the browser is still downloading', () => {
    it('says how many bytes there are so far, whichever browser it is', () => {
      const names = ['Unconfirmed 12.crdownload', 'list.zip.part', 'list.zip.download']
      expect(names.map((name) => arriving(before, folder({ [name]: [700] })))).toEqual([700, 700, 700])
    })

    it('doesn\'t call it finished', () => {
      const now = folder({ 'Unconfirmed 12.crdownload': [700] })
      expect(finished(before, now, now)).toEqual([])
    })
  })

  context('when a download has finished', () => {
    it('waits until the size has held since the last look', () => {
      const [half, whole] = [folder({ 'list.zip': [500] }), folder({ 'list.zip': [900] })]
      expect([finished(before, before, half), finished(before, half, whole), finished(before, whole, whole)]).toEqual([[], [], ['list.zip']])
    })

    it('waits for an empty file to fill', () => {
      const empty = folder({ 'list.zip': [0] })
      expect(finished(before, empty, empty)).toEqual([])
    })

    it('leaves alone a file that couldn\'t be a list', () => {
      const now = folder({ 'photo.jpg': [900], 'list.CSV': [900] })
      expect(finished(before, now, now)).toEqual(['list.CSV'])
    })
  })
})

describe('findList', () => {
  const LIST = 'NUMBER,STREET,PRECINCT\n,,\n5,MAIN ST,1001\n'
  const county = {
    list: {
      file: 'list.csv',
      source: 'https://example.test/downloads',
      read: (row) => ({ number: Number(row.NUMBER), street: text(row.STREET), zip: '89402', precinct: text(row.PRECINCT) })
    }
  } as Partial<County> as County
  const find = (bytes: Buffer) => findList(county, bytes)?.toString()

  it('knows the list by its first rows', () => {
    expect(find(Buffer.from(LIST))).toBe(LIST)
  })

  it('takes the list out of a zip', () => {
    expect(['list.txt', 'LIST.CSV'].map((name) => find(zip({ 'readme.pdf': 'x', [name]: LIST })))).toEqual([LIST, LIST])
  })

  it('passes over a table of something else', () => {
    expect(find(Buffer.from('NAME,PHONE\nA,1\n'))).toBeUndefined()
  })

  it('looks only at the first rows', () => {
    expect(find(Buffer.from('NUMBER,STREET,PRECINCT\n' + ',,\n'.repeat(200) + '5,MAIN ST,1001\n'))).toBeUndefined()
  })

  it('passes over a zip with no table in it, or one that is damaged', () => {
    expect([find(zip({ 'map.shp': 'x' })), find(Buffer.from('PK, but not a zip'))]).toEqual([undefined, undefined])
  })
})
