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
npm run build -- ca-027-inyo
```

That one step builds Inyo County, California, from two public layers. Its address layer gives each address a location
and a precinct, so the build does all three parts:

1. **Reads the precinct map,** the outline of each precinct.
2. **Reads the addresses,** each with the precinct the county gives it. An address without one is placed on the map.
3. **Compares the two,** and writes the files.

```text
Inyo County: 11,097 of 11,238 addresses placed in a precinct (98.7%)
  The county's list and its map agree on 11,061 of 11,097 addresses (99.7%). The list is the answer for the other 36.
```

The report names the streets where the two differ, which are worth a look. Next to a precinct line, a point can land on
the wrong side, and the list is the better answer. Far from one, two towns may share a street
address, so check the zipcode.

The first run downloads the county's two layers into `sources/` (a few seconds for Inyo), and later runs reuse them;
add `--fresh` to download again. The files go to `out/ca/counties/`, in the layout precinct-lookup reads:

| File | What it holds |
| --- | --- |
| `index.json` | Each county's name and zipcodes |
| `027/streets/<zip>.json` | Each street's ranges, `[low, high, precinct]`, on one side of the street |
| `027/shapes/<zip>.json` | The outline of each precinct in that zipcode |
| `027/shapes/index.json` | A zipcode for each precinct, for links |
| `027/DISCLAIMER.txt` | Where the files came from, and that they're a demo |

Each build also writes the county's page, `out/ca/docs/inyo.md`: how its files were built, the build's
report, and each precinct linked to the lookup's map, ready to publish beside the files. Each precinct gets a short
description from the Census Bureau's [TIGER/Line](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html)
maps, which cover every state: its towns, then the highways, roads and lakes mostly inside it, as in "Reno, near
Plumas St and Mt Rose St". The build downloads the county's TIGER roads and water, and its state's towns, into
`sources/tiger/` the first time.

Point the package at that folder, wherever you serve it:

```ts
import { lookup, remoteSource } from 'precinct-lookup'

const answer = await lookup('168 N Edwards St, Independence, CA 93526', remoteSource('https://example.org/ca/counties/'))
// answer.text is "5012: Inyo County"
```

## Add an attributed list

Most counties publish a precinct map and address points, with no precinct on each address. That's enough for a first
build. An attributed list, which gives each address with its precinct, is the next step, and it often comes as a file:
a download, or one the elections office sends on request. Monterey County shows both steps.

**First, build from the map and the address points.** Each point gets the precinct it falls in:

```bash
npm run build -- ca-053-monterey
```

```text
Monterey County: 143,492 of 144,827 addresses placed in a precinct (99.1%)
```

**Then fetch the list.** Many counties' sites only let a person's browser download, so this starts the download in
yours:

```bash
npm run fetch -- ca-053-monterey
```

The script shows its progress, checks that the file is the list, and moves it from your Downloads folder to `sources/`:

```text
Found it: SGMJ001 Street Data.zip, 1.3 MB
  moved to sources/ca-053-monterey/SGMJ001 Street Data.zip
  list saved as sources/ca-053-monterey/SGMJ001_Street_File.txt, 14.8 MB
  Git ignores sources/, so both stay on this computer.
```

It only looks at `.zip`, `.txt`, `.csv` and `.tsv` files that arrive after it starts. On a Mac it starts the
download for you; elsewhere it shows the link. If the link has changed, download "Precincts and Streets" from the
[county's page](https://www.countyofmonterey.gov/government/departments-a-h/elections/candidates/voter-data-and-gis-shape-files/)
while the script waits. If your browser saves somewhere else, add `--downloads <folder>`. If you already have the
file, from an email, say, name it instead: `npm run fetch -- ca-053-monterey ~/Desktop/list.zip`.

**Build again,** with the same command as before:

```text
Monterey County: 143,493 of 144,827 addresses placed in a precinct (99.1%)
  116,749 rows read from the attributed list. Address points filled in 15,598 addresses it leaves out.
  The county's list and its map agree on 127,759 of 127,894 addresses (99.9%). The list is the answer for the other 135.
```

The list answers first, and the address points fill in what it leaves out. If the list and the map differ on a whole
street, or a whole precinct, a number may be read wrong, or one of the two may be older.

**For your own county's list,** add a `list` to its file, saying how to read a row:

```ts
list: {
  file: 'addresses.csv',
  source: 'https://example.gov/elections/downloads',
  download: 'https://example.gov/elections/addresses.zip',
  read: (row) => ({
    number: Number(row.HOUSE_NO),
    street: [row.PRE_DIR, row.STREET, row.TYPE].map(text).filter(Boolean).join(' '),
    zip: text(row.ZIP),
    precinct: text(row.PRECINCT)
  })
}
```

- **The file** can be separated by commas or tabs, with a row of headings. The fetch script saves it
  under that name in `sources/`, which Git ignores. Only what `read()` returns is used.
- **The links:** `source` is the web page the list is on, and `download` is the file's own link. Leave `download` out if
  there isn't one, and the fetch script opens the page instead.
- **A row can cover a run of house numbers:** add `high`, and `side` as `'odd'` or `'even'`.
- **For an SGMJ001 street extract,** as Monterey's is, use the ready-made `streetExtract`.
- **If the list is a layer,** as Inyo's is, add `precinct()` to `addresses` instead.

## Use road centerlines

Some counties publish no address points, but their road centerlines list the house numbers on each side of every
block. Delaware County, Pennsylvania, shows how to use them:

```bash
npm run build -- pa-045-delaware
```

The build spaces each block's house numbers evenly along the road, sets each one back on its own side, and places it
in the precinct outline around it. The numbers are the ones a block could have, not only the houses that exist, so
address points are the better source when a county has them.

**Two towns can share an address.** There's a 220 Highland Ave, Media, PA 19063 in Middletown Township, and another in
Upper Providence Township, about three miles away. The roads show both, so the lookup names both precincts:

```ts
const answer = await lookup('220 Highland Ave, Media, PA 19063', remoteSource('https://example.org/pa/counties/'))
// answer.text is "This address may be in 27003002-1 or 35000001-1: Delaware County"
```

A [proposed format](https://github.com/usegis/precinct-lookup/issues/26) would let the lookup say which town each
precinct is in.

## The demo counties

None of these counties' files are checked for accuracy; they're here to show how the build works.

| County | Its layers | How each address gets a precinct |
| --- | --- | --- |
| [Inyo County, California](counties/ca-027-inyo.ts) | A precinct map, and 11,238 address points with precincts | The county lists each address with its precinct, and the build checks it against the map |
| [Monterey County, California](counties/ca-053-monterey.ts) | A precinct map, 144,827 address points, and a list to download | Each point is placed in the precinct outline around it, then the list answers first |
| [Washoe County, Nevada](counties/nv-031-washoe.ts) | A precinct map and 268,552 address points | Each point is placed in the precinct outline around it |
| [Delaware County, Pennsylvania](counties/pa-045-delaware.ts) | A precinct map and 27,760 road centerlines with house numbers | Each house number is placed beside its road, in the precinct outline around it |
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

Find the county's precinct and address layers, often on its open data or GIS page. A layer's address ends in
`/FeatureServer/<n>` or `/MapServer/<n>`. Then see what each one holds:

```bash
npm run inspect -- https://maps.co.monterey.ca.us/server/rest/services/Hosted/Precinct_2025_08_13/FeatureServer/0
```

```text
Precinct_2025_08_13: 472 outlines
  The build can read it, up to 2,000 at a time.
  Its county file needs order: 'fid'

  fid            1 | 2 | 3
  precinct       1S10011 | 1S10012 | 1S10013
  voting_pre     1001 | 1002 | 1003
  precinct_n     1001 1 Salinas 0 | 1001 2 Salinas 0 | 1001 3 Salinas 0
  ...
```

It shows whether the build can read the layer, and each field with a few of its values, so you can tell which one holds
the precinct number. Given a service with no layer number, it lists the layers. It reads an attributed list too, even
in its zip: `npm run inspect -- ~/Downloads/list.zip`.

Copy one of the files in `counties/`, name it `<state>-<county code>-<name>.ts`, and fill in:

- **Its state, and the state's and county's Census codes.** The county's three-digit code starts every precinct number
  and names the county's folder.
- **The precinct layer,** and how to read a precinct's number from its fields.
- **The address layer,** and how to read a house number, street and zipcode from each address's fields.
  If the county lists each address with its precinct, also say how to read the precinct, and the build skips
  placing points on the map.
- **Or its road centerlines,** if it has no address points: `sides()` in place of `read()`, for the house numbers on
  each side of a block.
- **The fields to ask for** from each layer: every one you read, and no others.
- **A short notice** for the disclaimer.

The build finds the file by its name, so there's nothing else to edit. After changing a layer's fields, build with
`--fresh` to download them.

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
- **The same address in two towns** that share a zipcode. The lookup names both precincts, not which town each is in.
- **Addresses with no zipcode,** or a zipcode that crosses a county or state line.
- **Layers that can't page** (an older map server), or a county that publishes no layer at all, only a download.
- **A site that turns scripts away.** Yuma's server now asks for a browser, so its first build may stop with a 403.

## Contributing a county

To have a county published in [usegis/data](https://github.com/usegis/data), send a pull request here with:

- **Its config** in `counties/`, named `<state>-<county code>-<name>.ts`, such as `ny-061-new-york.ts`.
- **A spec for its `read()` or `sides()`,** with an address or two as the county writes them, in `spec/counties.spec.ts`.
- **The county's own terms** in its notice, if it publishes any.
- **The build's report,** pasted into the pull request.

GitHub runs `make check` on each pull request, so run it first.

We build each county ourselves from its live layers, read the report, and copy the files into usegis/data, where the
next release includes them. That's why usegis/data takes no pull requests of built files: every file there comes from
a build we ran, so we can say where it came from and refresh it later.

## Converting a street extract to ranges

To turn an SGMJ001 street extract into street ranges, use [usegis.org/convert](https://usegis.org/convert). It runs in
the browser and keeps the file on your computer.

## Development

```bash
make check
```

That runs the linter, the type checker and every spec, at 100% coverage. The specs use made-up counties, so they run
without the network. `make test` lists every spec by name.

## License

The code is [MIT](LICENSE). The files it builds come from each county's public layers, under the county's own terms.
