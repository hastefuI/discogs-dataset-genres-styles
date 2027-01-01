# Contributing

Thanks for taking an interest in this project.

## Getting Started

The package has no dependencies, so there is nothing to install. Clone the repository and run the tests:

```bash
$ npm test
```

Node 26 is the supported version and is pinned in [`.nvmrc`](./.nvmrc). It is the current Node LTS release.

## Project Layout

Hand written:

- `index.cjs`, `index.mjs`, `genres.mjs`, `styles.mjs`: the package entry points
- `index.d.ts`, `types/`: the type declarations
- `scripts/`: the download and extraction scripts
- `test/`: the test suite, and `test/types.ts` for the type declarations
- `examples/`: runnable usage examples

Generated, so please do not edit these by hand:

- `dist/`: the genres and styles in CSV, JSON, and XML
- the `LAST_UPDATED` line in `README.md`
- the `version` field in `package.json` and `package-lock.json`

## Tests

```bash
$ npm test
```

The suite uses the Node test runner and takes a few seconds.

Every push and pull request runs four checks:

1. `npm test`, the test suite.
2. Each file in `examples/`, so an example cannot go stale.
3. An esbuild browser bundle of `examples/browser.mjs`, which fails if the package gains a Node builtin.
4. A `tsc` check of `test/types.ts`, which fails if the exported arrays stop being readonly.

## Updating the Dataset

The dataset comes from the official [Discogs Data Dump](https://data.discogs.com). Rebuilding it downloads about 10 GB:

```bash
$ make dataset
```

That command downloads the latest dump, rebuilds `dist/`, and records the source dump in the README. Run `make help` to list the individual targets, or `make clean` to remove a downloaded dump.

Genres and styles change rarely. A rebuild often produces no change at all, which is a normal result.

## Commits

Please use [Conventional Commits](https://www.conventionalcommits.org):

```
fix: resolve the ESM subpath imports
docs: correct the badge links in the README
```

Sign every commit.

## Releases

Maintainers bump the version locally with `npm version minor --no-git-tag-version`
(or use `patch` or `major`). Update the pinned CDN example in the README, run
`npm test` and inspect `npm pack --dry-run`. Review and stage the changes.

Sign the commit and the annotated tag with the repository's signing key. Use
the package version and dump date for the tag. GitHub uses the tag message
as the release notes. These commands show the January 2027 release.

```bash
$ git commit -S -m "chore(release): publish the January 2027 dataset as v3.1.0"
$ git verify-commit HEAD
$ git tag -s v3.1.0+20270101 -m "Dataset from discogs_20270101_releases.xml.gz"
$ git verify-tag v3.1.0+20270101
$ git push --atomic origin main refs/tags/v3.1.0+20270101
```

Stop if signing or verification fails. Pushing the tag triggers the Release
workflow. It runs tests, checks both signatures with GitHub and attaches the
six exports to the GitHub release.

Publish to [npm](https://www.npmjs.com/package/discogs-dataset-genres-styles)
locally from the same clean, tagged commit. Use browser login and your security
key, then run `npm publish --access public` and complete the browser challenge.
Check `npm view discogs-dataset-genres-styles@latest version gitHead` against
the tag before announcing the release.

## Security

Please report vulnerabilities through the process described in [SECURITY.md](./SECURITY.md) rather than in a public issue.
