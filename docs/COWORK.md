# street-ranges: working notes

The sample build behind the precinct lookup's demos: a county's public precinct map and address layer in, the files
precinct-lookup reads out, with a report of what the simple approach couldn't settle. This repo is public, so these
notes cover only what it does and how it's kept.

## What it is

- **The simple, readable version.** It's free to drift from the private California build in ca-lookup, which keeps
  its county-by-county fixes. The README says the California build hasn't moved to this approach yet.
- **Demo counties, not checked for accuracy:** Washoe County, Nevada (address points placed in precinct outlines)
  and Yuma County, Arizona (each address listed with its precinct). Their disclaimers say so.
- **Code for showing, so longer comments are welcome** where they teach: what a step does, and what a county's data
  can trip up. That's the exception to the account's one-line comment rule; keep comments about the code as it is,
  not its history.

## How it's kept

- `make check` lints, type-checks and runs the specs at 100% coverage, on made-up counties with no network. Run it
  before every commit.
- Each county is one file in `counties/`, named `<state>-<county code>-<name>.ts`, with a spec for its `read()`.
- Built files never go in this repo (`out/` and `sources/` are ignored). usegis/data's `bin/import.sh out/<state>` copies
  a state's `counties/` and `docs/` in; that repo takes no pull requests of built files.
- Precinct descriptions follow ca-lookup's labeler, from TIGER (#5). Places weigh by road length here, not by TIGER
  faces, and interstates and `State Hwy` count as highways, which ca-lookup's pattern misses.
- Read only public layers, and only the fields the build uses (#2 adds a `fields` list). Nothing from a voter file
  goes in.
- Woodie pushes, or says yes first.

## Waiting on

- ca-lookup #54: state keys in the lookup and library. Until then a county's key is two characters (Washoe `31`,
  Yuma `27`), so a three-digit county like Carson City (510) can't be built, and other states' files aren't in
  usegis/data yet.
- #1: `load()` and `fix()` hooks, only when a county needs them.
- #2: Washoe built from parcels too, compared with its address points, to show the pitfalls.
