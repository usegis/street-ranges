# Street Ranges

A sample build that turns a county's public precinct map and address list into street ranges: the files the
[precinct-lookup](https://www.npmjs.com/package/precinct-lookup) package reads to find an address's voting precinct.

It's a clean abstraction of what we've learned building ranges for every California county, and we're still learning.
We haven't moved our California build to this approach yet. If you need California's files, they're ready to use in
[usegis/data](https://github.com/usegis/data).

## Try it

With Node 24 or later:

```bash
npm install
```

```bash
npm run build -- nv-031-washoe
```

The first run downloads the county's two layers into `sources/` (a minute or two for Washoe), and later runs reuse them;
add `--fresh` to download again. The files go to `out/nv/counties/`, in the layout precinct-lookup reads:

| File | What it holds |
| --- | --- |
| `index.json` | Each county's name and zipcodes |
| `31/streets/<zip>.json` | Each street's ranges, `[low, high, precinct]`, on one side of the street |
| `31/shapes/<zip>.json` | The outline of each precinct in that zipcode |
| `31/shapes/index.json` | A zipcode for each precinct, for links |
| `31/DISCLAIMER.txt` | Where the files came from, and that they're a demo |

Each build also writes the county's page, `out/nv/docs/washoe.md`: how its files were built, the build's
report, and each precinct linked to the lookup's map, ready to publish beside the files. Each precinct gets a short
description from the Census Bureau's [TIGER/Line](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html)
maps, which cover every state: its towns, then the highways, roads and lakes mostly inside it, as in "Reno, near
Plumas St and Mt Rose St". The build downloads the county's TIGER roads and water, and its state's towns, into
`sources/tiger/` the first time.

Point the package at that folder, wherever you serve it:

```ts
import { lookup, remoteSource } from 'precinct-lookup'

const answer = await lookup('5 State Route 28, Crystal Bay, NV 89402', remoteSource('https://example.org/nv/counties/'))
// answer.text is "8110: Washoe County"
```

## The two demo counties

Neither county's files are checked for accuracy; they're here to show how the build works.

| County | Its layers | How each address gets a precinct |
| --- | --- | --- |
| [Washoe County, Nevada](counties/nv-031-washoe.ts) | A precinct map and 268,552 address points | Each point is placed in the precinct outline around it |
| [Yuma County, Arizona](counties/az-027-yuma.ts) | A precinct map and an election address list | The county lists each address with its precinct |

Washoe includes the north shore of Lake Tahoe, where precinct 8110 runs along the state line at Crystal Bay.

## What a build reports

Each build ends with what the simple approach couldn't settle, printed and on the county's page. Nothing here stops the build; it says where the
answers are weakest. From Washoe:

```text
Washoe County: 265,707 of 268,552 addresses placed in a precinct (98.9%)
  ! 1,816 addresses couldn't be read (no house number, street or zipcode). Check the county's read() in its config.
  ! 1,029 addresses are outside every precinct outline. They may be just past the county line, or the outlines may have gaps.
  ! 9 ranges name two precincts.
  ! 1 zipcodes have fewer than 20 addresses; they may be mostly in the next county or state: 89703 (10)
```

Most of Washoe's unread addresses are across the state line: its regional address layer includes 1,800 points in
Lassen County, California, with no zipcode. That's typical of what a county's own layers hold, and why the report
matters more than the percentage.

The build also warns about outlines with no addresses, precincts with addresses but no outline, a precinct drawn in
more than one piece, and precinct numbers with letters, dots or dashes, which may not match the ballot.

## Adding a county

Copy one of the files in `counties/`, add it to `src/cli.ts`, and fill in:

- **Its state, the state's and county's Census codes, and a two-character key.** The key starts every precinct number and names the county's
  folder.
- **The precinct layer,** and how to read a precinct's number from its fields.
- **The address layer,** and how to read a house number, street and zipcode from each address's fields.
  If the county lists each address with its precinct, also say how to read the precinct, and the build skips
  placing points on the map.
- **A short notice** for the disclaimer.

Then build it and read the report before trusting the files.

## What the simple approach leaves out

These are the places a county's own data tends to trip up a build like this one. Our California build handles
them county by county; this one reports them and moves on.

- **Precinct numbers in another form** than the ballot's: with dots, dashes or zeros in front, or numbered
  differently by the precinct map and the address list.
- **Outlines with gaps or overlaps** along a shared line. An address in two outlines gets a range naming both, and the
  lookup says it may be in either.
- **A street spelled two ways,** or with a suffix people don't type. Street names go through the package's
  `normalizeStreet()`, which handles the common cases, not every county's habits.
- **Addresses with no zipcode,** or a zipcode that crosses a county or state line.
- **Layers that can't page** (an older map server), or a county that publishes no layer at all, only a download.
- **County codes with three digits:** precinct-lookup reads the first two characters of a precinct number as the
  county, so a county like Carson City, Nevada (510) can't be built yet.

## Contributing a county

To have a county published in [usegis/data](https://github.com/usegis/data), send a pull request here with:

- **Its config** in `counties/`, named `<state>-<county code>-<name>.ts`, such as `ny-061-new-york.ts`, and its line
  in `src/cli.ts`.
- **A spec for its `read()`,** with an address or two as the county writes them, in `spec/counties.spec.ts`.
- **The county's own terms** in its notice, if it publishes any.
- **The build's report,** pasted into the pull request.

We build each county ourselves from its live layers, read the report, and copy the files into usegis/data, where the
next release includes them. That's why usegis/data takes no pull requests of built files: every file there comes from
a build we ran, so we can say where it came from and refresh it later.

## Converting a street extract to ranges

A county on DFM's election system can export every address with its precinct (the SGMJ001 street extract). A lookup
needs far less than that, so `convert` turns the extract into street ranges, with the same eight columns as DIMS's
Street Detail Full report (300.11):

```
npm run convert -- SGMJ001_StreetExtract.TXT ranges.csv
```

```
Street,Type,Direction,Zip,From,To,Side,Precinct
LAUREL,ST,--,94025,701,799,O,44013
```

Each row is a run of house numbers on one side of a street (`O` for odd, `E` for even) in one precinct. Direction is
the one before the name, then `--`, then the one after it. Every other column of the extract is left out. It reads
both the tab-separated export and the comma-separated one with plain column names.

Some counties divide a precinct into portions, each with its own number on the ballot: 1010-1 and 1010-2. Add
`--portions` to name each precinct that way:

```
npm run convert -- SGMJ001_StreetExtract.TXT ranges.csv --portions
```

Other counties fill in the portion without using it, so compare a few precincts with the county's map first.

## Development

```bash
make check
```

That runs the linter, the type checker and every spec, at 100% coverage. The specs use made-up counties, so they run
without the network. `make test` lists every spec by name.

## License

The code is [MIT](LICENSE). The files it builds come from each county's public layers, under the county's own terms.
