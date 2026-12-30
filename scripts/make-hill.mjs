/**
 * Paints the hill behind every screen (assets/hill) with the opening's own code, src/opening/hill.js.
 * Run it after changing the hill. Needs Chrome or Edge; set CHROME to its path if it is not found.
 *
 *   node scripts/make-hill.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'assets', 'hill');
// The hill is always 900 units tall; `width` is how much of it is in the picture.
const PICTURES = [
  { name: 'hill', width: 700, scale: 1.5 },
  { name: 'hill-wide', width: 1600, scale: 1.2 },
];
const browser = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
if (!browser) throw new Error('Chrome or Edge was not found. Set CHROME to its path.');

const hill = readFileSync(join(ROOT, 'src/opening/hill.js'), 'utf8').replace('export const Hill', 'const Hill');
const temp = mkdtempSync(join(tmpdir(), 'hill-'));
try {
  mkdirSync(OUT, { recursive: true });
  for (const { name, width, scale } of PICTURES) {
    const page = join(temp, `${name}.html`);
    writeFileSync(
      page,
      `<body><script>${hill}
const cv=document.createElement('canvas');cv.width=${width * scale};cv.height=${900 * scale};
const c=cv.getContext('2d');c.setTransform(${scale},0,0,${scale},cv.width/2,0);Hill.paint(c,${width});
const grass=new Image();grass.onload=()=>{c.setTransform(1,0,0,1,0,0);c.drawImage(grass,0,0,cv.width,cv.height);document.body.textContent=cv.toDataURL('image/jpeg',.8)};
grass.src='data:image/svg+xml,'+encodeURIComponent(Hill.front(${width}).replace('<svg ','<svg width="${width}" height="900" '));
</script></body>`,
    );
    const html = execFileSync(
      browser,
      ['--headless=new', '--disable-gpu', '--virtual-time-budget=5000', `--user-data-dir=${join(temp, 'profile')}`, '--dump-dom', pathToFileURL(page).href],
      { encoding: 'utf8', maxBuffer: 1e8, timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const data = html.match(/<body>data:image\/jpeg;base64,([^<]+)/)?.[1];
    if (!data) throw new Error(`${name} was not painted.`);
    const jpeg = Buffer.from(data, 'base64');
    writeFileSync(join(OUT, `${name}.jpg`), jpeg);
    console.log(`${name}.jpg  ${width * scale} x ${900 * scale}  ${Math.round(jpeg.length / 1024)} KB`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
