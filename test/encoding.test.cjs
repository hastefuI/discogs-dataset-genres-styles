// test/encoding.test.cjs
const { describe, it } = require('node:test');
const fs = require('node:fs');
const { dist } = require('./helpers.cjs');

const { genres, styles } = require('..');

const DIST_FILES = [
  'genres.json',
  'genres.csv',
  'genres.xml',
  'styles.json',
  'styles.csv',
  'styles.xml',
];

const CONTROL_CHAR_RE = /[\x00-\x1F\x7F]/;

describe('encoding', () => {
  it('all dist files are strict UTF-8 without replacement characters', (t) => {
    const decoder = new TextDecoder('utf-8', { fatal: true });

    for (const file of DIST_FILES) {
      const bytes = fs.readFileSync(dist(file));
      const decoded = decoder.decode(bytes);

      t.assert.ok(decoded.length > 0, `${file} should not be empty`);
      t.assert.ok(
        !decoded.includes('\uFFFD'),
        `${file} must not contain U+FFFD replacement characters`
      );
    }
  });

  it('contains no control characters or entries shorter than two characters', (t) => {
    for (const item of [...genres, ...styles]) {
      t.assert.strictEqual(typeof item, 'string');
      t.assert.ok(item.length >= 2, `Item too short: ${item}`);
      t.assert.ok(
        !CONTROL_CHAR_RE.test(item),
        `Item contains control character: ${JSON.stringify(item)}`
      );
    }
  });

  it('preserves punctuation and non-ASCII diacritics intact', (t) => {
    const expected = [
      ['genres', genres, 'Brass & Military'],
      ['genres', genres, "Children's"],
      ['genres', genres, 'Folk, World, & Country'],
      ['genres', genres, 'Funk / Soul'],
      ['styles', styles, 'Axé'],
      ['styles', styles, "Min'yō"],
      ['styles', styles, 'Rhythm & Blues'],
      ['styles', styles, 'Samba-Canção'],
    ];

    for (const [name, list, entry] of expected) {
      t.assert.ok(list.includes(entry), `${name} should preserve ${entry}`);
    }
  });
});
