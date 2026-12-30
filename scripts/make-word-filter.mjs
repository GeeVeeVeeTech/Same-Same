/**
 * Builds src/data/wordFilter.json: the words the game accepts as real, packed into a Bloom filter.
 * The app and the server both read that file, so run this, then make a new app build and redeploy the server.
 *
 *   node scripts/make-word-filter.mjs <folder>
 *
 * <folder> holds the downloaded word lists, which are not kept in this repository:
 *
 *   scowl/final/         from scowl-2020.12.07.tar.gz (http://wordlist.aspell.net). English words,
 *                        and names, sizes 10 to 80; names up to 95.
 *   cities15000.txt      from https://download.geonames.org/export/dump/cities15000.zip (CC BY 4.0)
 *   countryInfo.txt      from https://download.geonames.org/export/dump/countryInfo.txt (CC BY 4.0)
 *
 * Also added: scripts/word-extras.txt and every word of src/data/hintAnswers.json.
 *
 * A word is stored the way src/game/words.ts looks it up: lowercase, no accents, no apostrophes,
 * cut at anything that is not a letter or a digit. The hashing here must match that file.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'src', 'data', 'wordFilter.json');
/** The filter has 2^BITS bits. With about 415,000 words and 8 hashes, 1 made-up word in about 120 gets through. */
const BITS = 22;
const HASHES = 8;

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: node scripts/make-word-filter.mjs <folder with scowl/final, cities15000.txt and countryInfo.txt>');
  process.exit(1);
}

const words = new Set();
/**
 * Adds every word of a line of text. Single letters and bare numbers need no entry: the game takes them as they are.
 * Words of two or three letters are added only when `short` is set. The lists of names, places and rare words hold
 * so many of those ("al", "de", "qi") that without this most two-letter strings would count as words.
 */
function add(text, short = false) {
  const plain = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019]/g, '');
  for (const word of plain.split(/[^a-z0-9]+/)) {
    if (word.length > (short ? 1 : 3) && !/^\d+$/.test(word)) words.add(word);
  }
}

// SCOWL: files are named <region>-<kind>.<size>. Larger sizes hold rarer words; 95 is mostly noise, except for names.
const scowl = [join(folder, 'scowl', 'final'), ...readdirSync(join(folder, 'scowl')).map((d) => join(folder, 'scowl', d, 'final'))].find((d) => existsSync(d));
if (!scowl) throw new Error(`No scowl/final folder in ${folder}`);
const LIMITS = { words: 80, upper: 80, contractions: 80, 'proper-names': 95 };
const SHORT_WORDS_UP_TO = 60;
for (const file of readdirSync(scowl)) {
  const match = /^(.+?)-([a-z-]+)\.(\d+)$/.exec(file);
  if (!match || match[1].startsWith('special')) continue;
  const limit = LIMITS[match[2]];
  if (limit === undefined || Number(match[3]) > limit) continue;
  // Short words come from the plain word lists of everyday sizes and the lists of common names only.
  const short = (match[2] === 'words' && Number(match[3]) <= SHORT_WORDS_UP_TO) || (match[2] === 'proper-names' && Number(match[3]) <= 80);
  for (const line of readFileSync(join(scowl, file), 'latin1').split('\n')) add(line, short);
}
const fromScowl = words.size;

// GeoNames: city names (plain and as written locally) and country names with their capitals.
for (const line of readFileSync(join(folder, 'cities15000.txt'), 'utf8').split('\n')) {
  const columns = line.split('\t');
  if (columns.length > 2) add(`${columns[1]} ${columns[2]}`);
}
for (const line of readFileSync(join(folder, 'countryInfo.txt'), 'utf8').split('\n')) {
  const columns = line.split('\t');
  if (!line.startsWith('#') && columns.length > 5) add(`${columns[4]} ${columns[5]}`);
}
const fromPlaces = words.size - fromScowl;

for (const line of readFileSync(join(ROOT, 'scripts', 'word-extras.txt'), 'utf8').split('\n')) {
  if (!line.startsWith('#')) add(line, true);
}
const hints = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'hintAnswers.json'), 'utf8')).answers;
for (const byLetter of Object.values(hints)) for (const answer of Object.values(byLetter)) if (answer) add(answer, true);

// The same two hashes as src/game/words.ts.
function hash(word, seed) {
  let h = seed;
  for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const size = 2 ** BITS;
const bytes = new Uint8Array(size / 8);
for (const word of words) {
  const a = hash(word, 0x811c9dc5);
  const b = hash(word, 0x9747b28c) | 1;
  for (let i = 0; i < HASHES; i++) {
    const bit = (a + Math.imul(i, b)) & (size - 1);
    bytes[bit >>> 3] |= 1 << (bit & 7);
  }
}

writeFileSync(OUT, `${JSON.stringify({ bits: BITS, hashes: HASHES, words: words.size, data: Buffer.from(bytes).toString('base64') })}\n`);
const set = bytes.reduce((n, byte) => n + byte.toString(2).replaceAll('0', '').length, 0) / size;
console.log(`${words.size} words (${fromScowl} from SCOWL, ${fromPlaces} more from GeoNames).`);
console.log(`A made-up word gets through about 1 time in ${Math.round(1 / set ** HASHES)}.`);
console.log(`Wrote ${OUT} (${Math.round(Buffer.from(bytes).toString('base64').length / 1024)} KB).`);
