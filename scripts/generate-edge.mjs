// Draws the torn pixel edge under the header: public/edge.png, one pixel per cell.
// Uses the same gradient and colors as the live field on the front page.
// Usage: node scripts/generate-edge.mjs
import sharp from 'sharp';
import { Melt } from '../src/life/melt.ts';
import { GROUND, MELT, PAGE } from '../src/life/view.ts';

const COLS = 256;
const ROWS = 7;

let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const melt = new Melt(COLS, ROWS, random);
melt.fill(-0.5, ROWS + 0.5);
const pixels = new Uint32Array(COLS * ROWS);
const [r, g, b] = [1, 3, 5].map((i) => parseInt(GROUND.slice(i, i + 2), 16));
const ground = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
melt.level.forEach((v, i) => {
  pixels[i] = v >= PAGE ? 0 : (MELT.findLast(([level]) => v >= level)?.[1] ?? ground);
});
await sharp(Buffer.from(pixels.buffer), { raw: { width: COLS, height: ROWS, channels: 4 } })
  .png({ palette: true })
  .toFile('public/edge.png');
