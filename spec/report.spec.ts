import { beforeEach, describe, expect, it } from 'vitest'
import type { Report } from '../src/build.ts'
import { summarize } from '../src/report.ts'

describe('summarize', () => {
  let report: Report
  const lines = () => summarize('Washoe County', report)

  beforeEach(() => {
    report = { addresses: 2000, placed: 2000, unreadable: 0, outside: 0, overlapping: 0, split: 0, compared: 0, differ: 0, differStreets: [], noOutline: [], unused: [], repeated: [], unusual: [], fewHomes: [] }
  })

  context('when everything was placed', () => {
    it('says so in one line', () => {
      expect(lines()).toEqual(['Washoe County: 2,000 of 2,000 addresses placed in a precinct (100.0%)'])
    })
  })

  context('when the county gives each address its precinct', () => {
    beforeEach(() => {
      report = { ...report, compared: 1990 }
    })

    it('says how many the map agrees with', () => {
      expect(lines().slice(1)).toEqual(['  The county\'s list and its map agree on 1,990 of 1,990 addresses (100.0%).'])
    })

    it('names the streets where they differ', () => {
      report = { ...report, differ: 3, differStreets: [['MAIN ST 89402', 2], ['ELM ST 89402', 1]] }
      expect(lines().slice(1)).toEqual([
        '  The county\'s list and its map agree on 1,987 of 1,990 addresses (99.8%). The list is the answer for the other 3.',
        '  Streets where they differ: MAIN ST 89402 (2), ELM ST 89402 (1)'
      ])
    })
  })

  context('with an attributed list from a file', () => {
    beforeEach(() => {
      report = { ...report, list: { rows: 1800, unreadable: 2, filled: 250 } }
    })

    it('says what the list gave, what the address points added, and what it couldn\'t read', () => {
      expect(lines().slice(1)).toEqual([
        '  1,800 rows read from the attributed list. Address points filled in 250 addresses it leaves out.',
        '  ! 2 rows of the list couldn\'t be read (no house number, street, zipcode or precinct). Check the list\'s read() in the county\'s config.'
      ])
    })
  })

  context('with something to look into', () => {
    beforeEach(() => {
      report = { ...report, placed: 1990, unreadable: 4, outside: 6, overlapping: 1, split: 1, noOutline: ['9'], repeated: ['8'], unusual: ['8-1'], fewHomes: [['89703', 10]] }
      report.unused = Array.from({ length: 14 }, (_, i) => String(1000 + i))
    })

    it('adds a warning for each, saying where to look', () => {
      expect(lines()).toEqual([
        'Washoe County: 1,990 of 2,000 addresses placed in a precinct (99.5%)',
        '  ! 4 addresses couldn\'t be read (no house number, street or zipcode). Check the county\'s read() in its config.',
        '  ! 6 addresses are outside every precinct outline. They may be just past the county line, or the outlines may have gaps.',
        '  ! 1 address is inside two outlines, so the outlines overlap. The lookup says "may be in either" there.',
        '  ! 1 range names two precincts.',
        '  ! 1 precinct has addresses but no outline, so it answers without a map: 9',
        '  ! 14 outlines have no addresses (open land, or a number written differently): 1000, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1011 and 2 more',
        '  ! 1 precinct is drawn in more than one piece, joined into one outline: 8',
        '  ! 1 precinct number has letters, dots or dashes; check it matches the ballot: 8-1',
        '  ! 1 zipcode has fewer than 20 addresses; it may be mostly in the next county or state: 89703 (10)'
      ])
    })
  })

  context('with one of each', () => {
    beforeEach(() => {
      report = { ...report, placed: 1998, unreadable: 1, outside: 1, unused: ['1000'] }
    })

    it('says each in the singular', () => {
      expect(lines().slice(1)).toEqual([
        '  ! 1 address couldn\'t be read (no house number, street or zipcode). Check the county\'s read() in its config.',
        '  ! 1 address is outside every precinct outline. It may be just past the county line, or the outlines may have a gap.',
        '  ! 1 outline has no addresses (open land, or a number written differently): 1000'
      ])
    })
  })

  context('with no addresses at all', () => {
    beforeEach(() => {
      report = { ...report, addresses: 0, placed: 0 }
    })

    it('says 0% rather than dividing by zero', () => {
      expect(lines()[0]).toContain('(0.0%)')
    })
  })
})
