# street-ranges: working notes

The sample build behind the precinct lookup's demos: a county's public precinct map and address layer in, the files
precinct-lookup reads out, with a report of what the simple approach couldn't settle. This repo is public, so these
notes cover only what it does and how it's kept.

## What it is

- **The simple, readable version.** It's free to drift from the private California build in ca-lookup, which keeps
  its county-by-county fixes. The README says the California build hasn't moved to this approach yet.
- **Demo counties, not checked for accuracy.** Inyo is the whole process in one step, and Monterey adds an attributed
  list as a second step. Washoe has address points alone, and Yuma a list alone. Delaware County, Pennsylvania, has road
  centerlines, and two towns with the same address in one zipcode. Their disclaimers say so.
- **California's counties are numbered 1 to 58** in usegis/data and the lookup's links, not by Census code, so Inyo and
  Monterey have a `lookupKey` (`ca-14`, `ca-27`). Never import their built files into usegis/data's `ca/`.
- **Code for showing, so longer comments are welcome** where they teach: what a step does, and what a county's data
  can trip up. That's the exception to the account's one-line comment rule; keep comments about the code as it is,
  not its history.

## How it's kept

- `make check` lints, type-checks and runs the specs at 100% coverage, on made-up counties with no network. Run it
  before every commit. GitHub runs it too, on each push to `main` and each pull request (`ci.yml`).
- The specs find counties by their files, so a new county needs only its file and a spec for its `read()`.
- Each county is one file in `counties/`, named `<state>-<county code>-<name>.ts`, with a spec for its `read()`.
- A county's three-digit Census code is its key: it names the folder and starts each precinct number, as in
  `nv-031-8110`. The build finds each file in `counties/` by name, and stops if the codes inside don't match it.
- Since December 2026, Yuma's server answers scripts with a bot check (403), so it can't be downloaded fresh.
- When a county's site turns scripts away, a person's browser downloads: `npm run fetch` opens the file's link, watches the downloads
  folder and puts the list away. The sample never works around a block, and keeps one honest user agent.
- Built files never go in this repo (`out/` and `sources/` are ignored). usegis/data's `bin/import.sh out/<state>` copies
  a state's `counties/` and `docs/` in; that repo takes no pull requests of built files.
- Precinct descriptions come from TIGER (#5): towns by the length of road in each, landmarks scored by how much of
  each is inside the precinct. Interstates (`I- 80`) and `State Hwy` names count as highways.
- Read only public layers, and only the fields the build uses. Nothing from a voter file
  goes in.
- Woodie pushes, or says yes first.

- Delaware County's layers come from Pennsylvania's PASDA server, which publishes no terms with them. Two pairs of its
  outlines share a precinct ID, so each pair builds as one precinct.

## Waiting on

- #1: a data file for a county's address fixes, only when a county needs it.
- #2: Washoe built from parcels too, compared with its address points, to show the pitfalls.
