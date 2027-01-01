// test/extract.test.cjs
const { describe, it } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { root, parseCsv, parseXml, compareBytes } = require('./helpers.cjs');

const SCRIPT = root('scripts/discogs-extract-genres-styles.sh');

const hasCommand = (cmd) => spawnSync('which', [cmd], { stdio: 'ignore' }).status === 0;

const buildEnv = (workDir) => {
  const env = { ...process.env };
  delete env.FILENAME;

  // Fall back to gzip when pigz is not installed (e.g. vanilla CI runners)
  // while preferring real pigz whenever it is on PATH.
  if (!hasCommand('pigz')) {
    const binDir = path.join(workDir, 'bin');
    fs.mkdirSync(binDir, { recursive: true });
    const shim = path.join(binDir, 'pigz');
    fs.writeFileSync(shim, '#!/bin/sh\nexec gzip "$@"\n', { mode: 0o755 });
    env.PATH = `${env.PATH || ''}${path.delimiter}${binDir}`;
  }

  return env;
};

const FIXTURE_XML = [
  '<releases>',
  '<release id="1"><title>First</title><genres><genre>Rock</genre><genre>Folk, World, &amp; Country</genre></genres><styles><style>Rhythm &amp; Blues</style><style>Axé</style></styles></release>',
  '<release id="2"><title>Duplicates &amp; Short</title><genres><genre>Rock</genre><genre>X</genre><genre>Brass &amp; Military</genre></genres><styles><style>A</style><style>Min\'yō</style><style>Rhythm &amp; Blues</style></styles></release>',
  '<release id="3"><title>Quotes &amp; Diacritics</title><genres><genre>Children\'s</genre></genres><styles><style>"Weird" Style</style><style>Samba-Canção</style></styles></release>',
  '</releases>',
  '',
].join('\n');

const EXPECTED_GENRES = [
  'Brass & Military',
  "Children's",
  'Folk, World, & Country',
  'Rock',
];

const EXPECTED_STYLES = [
  '"Weird" Style',
  'Axé',
  "Min'yō",
  'Rhythm & Blues',
  'Samba-Canção',
];

describe('extract script', { skip: !hasCommand('jq') && 'jq is not installed' }, () => {
  it('extracts deduplicated, sorted JSON, CSV, and XML from a gzipped dump', (t) => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'discogs-extract-'));
    t.after(() => fs.rmSync(workDir, { recursive: true, force: true }));

    const fixture = path.join(workDir, 'discogs_20261201_releases.xml.gz');
    fs.writeFileSync(fixture, zlib.gzipSync(Buffer.from(FIXTURE_XML, 'utf8')));

    const result = spawnSync(SCRIPT, [fixture], {
      cwd: workDir,
      env: buildEnv(workDir),
      encoding: 'utf8',
    });

    t.assert.strictEqual(
      result.status,
      0,
      `script exited with ${result.status}: ${result.stderr}`
    );

    const out = (file) => fs.readFileSync(path.join(workDir, 'dist', file), 'utf8');

    const genresJson = JSON.parse(out('genres.json'));
    const stylesJson = JSON.parse(out('styles.json'));

    t.assert.deepStrictEqual(genresJson, EXPECTED_GENRES);
    t.assert.deepStrictEqual(stylesJson, EXPECTED_STYLES);
    t.assert.deepStrictEqual(genresJson, [...genresJson].sort(compareBytes));
    t.assert.deepStrictEqual(stylesJson, [...stylesJson].sort(compareBytes));

    const genresCsv = parseCsv(out('genres.csv'));
    const stylesCsv = parseCsv(out('styles.csv'));
    t.assert.strictEqual(genresCsv.header, 'genre');
    t.assert.strictEqual(stylesCsv.header, 'style');
    t.assert.deepStrictEqual(genresCsv.values, EXPECTED_GENRES);
    t.assert.deepStrictEqual(stylesCsv.values, EXPECTED_STYLES);

    t.assert.deepStrictEqual(
      parseXml(out('genres.xml'), 'genres', 'genre'),
      EXPECTED_GENRES
    );
    t.assert.deepStrictEqual(
      parseXml(out('styles.xml'), 'styles', 'style'),
      EXPECTED_STYLES
    );
  });

  it('reuses verified exports and rebuilds a changed output', (t) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'discogs-dataset-'));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));

    const dump = 'discogs_20261201_releases.xml.gz';
    const bytes = zlib.gzipSync(FIXTURE_XML);
    const digest = createHash('sha256').update(bytes).digest('hex');
    fs.writeFileSync(path.join(cwd, dump), bytes);
    fs.writeFileSync(path.join(cwd, 'discogs_20261201_CHECKSUM.txt'), `${digest}  ${dump}\n`);
    fs.writeFileSync(path.join(cwd, 'README.md'), '<!-- LAST_UPDATED -->\n');
    fs.cpSync(root('scripts'), path.join(cwd, 'scripts'), { recursive: true });
    fs.copyFileSync(root('Makefile'), path.join(cwd, 'Makefile'));
    fs.writeFileSync(path.join(cwd, 'scripts/discogs-fetch-data-dump.sh'), `#!/bin/sh\necho ${dump}\n`);

    const env = buildEnv(cwd);
    const build = () => {
      const result = spawnSync('make', ['dataset'], { cwd, env, encoding: 'utf8' });
      t.assert.strictEqual(result.status, 0, result.stderr);
      return result.stdout;
    };

    build();
    t.assert.match(build(), /Dataset up to date/);
    const styles = path.join(cwd, 'dist/styles.json');
    fs.writeFileSync(styles, '[]');
    build();
    t.assert.deepStrictEqual(JSON.parse(fs.readFileSync(styles, 'utf8')), EXPECTED_STYLES);
  });

  it('exits non-zero when no dump filename is provided', (t) => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'discogs-extract-'));
    t.after(() => fs.rmSync(workDir, { recursive: true, force: true }));

    const result = spawnSync(SCRIPT, [], {
      cwd: workDir,
      env: buildEnv(workDir),
      encoding: 'utf8',
    });

    t.assert.notStrictEqual(result.status, 0);
    t.assert.match(result.stderr, /FILENAME must be provided/);
  });
});
