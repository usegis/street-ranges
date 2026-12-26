import { readdirSync } from 'node:fs'
import type { County } from './county.ts'

const FOLDER = new URL('../counties/', import.meta.url)

// Every county that can be built: the name of each file in counties/, such as nv-031-washoe.
export const countyNames = () => readdirSync(FOLDER).filter((file) => file.endsWith('.ts')).map((file) => file.slice(0, -3)).sort()

// One county's file. Its name has to match the codes inside, so a copied file with a code left unchanged stops here
// instead of writing over the county it was copied from.
export async function loadCounty (name: string, folder = FOLDER): Promise<County> {
  const { default: county } = await import(new URL(`${name}.ts`, folder).href) as { default: County }
  const start = `${county.state}-${county.fips}-`
  if (!name.startsWith(start)) throw new Error(`counties/${name}.ts says it's ${county.name}, ${start.slice(0, -1)}. Check its state and fips, or rename the file.`)
  return county
}
