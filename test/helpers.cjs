// test/helpers.cjs
const fs = require('node:fs');
const path = require('node:path');

const root = (file) => path.join(__dirname, '..', file);

const dist = (file) => root(path.join('dist', file));

const readText = (file) => fs.readFileSync(dist(file), 'utf8');

const readJson = (file) => JSON.parse(readText(file));

// Parses single-column CSV produced by the extract script and returns
// { header, values }, throwing on malformed quoting.
const parseCsv = (text) => {
  const lines = text.trimEnd().split('\n');
  const [header, ...rows] = lines;
  const values = rows.map((row, i) => {
    if (!/^"(?:[^"]|"")*"$/.test(row)) {
      throw new Error(`Malformed CSV row ${i + 2}: ${row}`);
    }
    return row.slice(1, -1).replace(/""/g, '"');
  });
  return { header, values };
};

// Parses flat <root><element>...</element></root> XML produced by the extract
// script and returns decoded element values, throwing on structural or
// escaping errors.
const parseXml = (text, rootTag, elementTag) => {
  const lines = text.trimEnd().split('\n');
  if (lines[0] !== '<?xml version="1.0" encoding="UTF-8"?>') {
    throw new Error(`Unexpected XML declaration: ${lines[0]}`);
  }
  if (lines[1] !== `<${rootTag}>`) {
    throw new Error(`Expected opening <${rootTag}>, got: ${lines[1]}`);
  }
  if (lines[lines.length - 1] !== `</${rootTag}>`) {
    throw new Error(`Expected closing </${rootTag}>, got: ${lines[lines.length - 1]}`);
  }

  const pattern = new RegExp(`^\\s*<${elementTag}>([^<>]*)</${elementTag}>\\s*$`);
  const unescapedAmp = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/;

  return lines.slice(2, -1).map((line, i) => {
    const match = line.match(pattern);
    if (!match) {
      throw new Error(`Malformed XML element on line ${i + 3}: ${line}`);
    }
    const raw = match[1];
    if (unescapedAmp.test(raw)) {
      throw new Error(`Unescaped ampersand on line ${i + 3}: ${line}`);
    }
    return raw
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  });
};

// The extract script sorts with LC_ALL=C, so ordering is compared as UTF-8
// bytes. String comparison in JavaScript uses UTF-16 code units, which differs
// above the BMP.
const compareBytes = (a, b) =>
  Buffer.from(a, 'utf8').compare(Buffer.from(b, 'utf8'));

// Read once and share across the suite.
const datasets = [
  { name: 'genres', singular: 'genre', values: readJson('genres.json') },
  { name: 'styles', singular: 'style', values: readJson('styles.json') },
];

module.exports = {
  root,
  dist,
  readText,
  readJson,
  parseCsv,
  parseXml,
  compareBytes,
  datasets,
};
