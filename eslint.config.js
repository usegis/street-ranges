import neostandard from 'neostandard'

export default [
  ...neostandard({ ts: true, env: ['node'], globals: ['context'] }),
  { ignores: ['coverage', 'out', 'sources'] }
]
