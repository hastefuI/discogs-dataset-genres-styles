// test/data.test.cjs
const { describe, it } = require('node:test');
const {
  readText,
  parseCsv,
  parseXml,
  compareBytes,
  datasets,
} = require('./helpers.cjs');

const XML_ENTITY_RE = /&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/i;
const XML_TAG_RE = /<[^>]*>/;

describe('JSON', () => {
  for (const { name, values } of datasets) {
    it(`${name}.json holds unique, sorted, unpadded strings`, (t) => {
      t.assert.ok(Array.isArray(values), `${name} should be an array`);
      t.assert.ok(values.length > 0, `${name} should not be empty`);

      values.forEach((value, i) => {
        t.assert.strictEqual(typeof value, 'string', `${name}[${i}] must be a string`);
        t.assert.notStrictEqual(value.trim(), '', `${name}[${i}] must not be empty`);
        t.assert.strictEqual(value, value.trim(), `${name}[${i}] must not be padded`);
        t.assert.ok(
          !XML_ENTITY_RE.test(value),
          `${name}[${i}] must not contain an unescaped XML entity: ${value}`
        );
        t.assert.ok(
          !XML_TAG_RE.test(value),
          `${name}[${i}] must not contain raw XML markup: ${value}`
        );
      });

      t.assert.strictEqual(
        new Set(values).size,
        values.length,
        `${name} should contain unique values`
      );

      t.assert.deepStrictEqual(
        values,
        [...values].sort(compareBytes),
        `${name} should be sorted in C-locale order`
      );
    });
  }
});

describe('CSV', () => {
  for (const { name, singular, values } of datasets) {
    it(`${name}.csv has a ${singular} header and decoded rows matching JSON`, (t) => {
      const { header, values: rows } = parseCsv(readText(`${name}.csv`));

      t.assert.strictEqual(header, singular, `header should be ${singular}`);
      t.assert.deepStrictEqual(
        rows,
        values,
        `${name}.csv values should match ${name}.json`
      );
    });
  }
});

describe('XML', () => {
  for (const { name, singular, values } of datasets) {
    it(`${name}.xml is well-formed and decoded elements match JSON`, (t) => {
      const parsed = parseXml(readText(`${name}.xml`), name, singular);

      t.assert.deepStrictEqual(
        parsed,
        values,
        `${name}.xml values should match ${name}.json`
      );
    });
  }
});
