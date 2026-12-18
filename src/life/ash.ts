/**
 * Ash: the still lifes and oscillators that a Game of Life field settles into.
 *
 * The creatures on the splash travel. Ash stays where it is, so it rests in the empty
 * space behind the page's text, dimmer and smaller than the creatures. It keeps clear
 * of text at rest, and parts around text that moves over it.
 */
import { parseRle, stepCells, type Cell } from './creatures.ts';
import type { Box } from './field.ts';
import { threshold } from './melt.ts';

export interface Relic {
  name: string;
  rle: string;
  /** Generations in one full cycle. A still life has a period of 1. */
  period: number;
  /** How often it turns up, next to the others of its size. */
  weight: number;
}

/** Patterns from the Life Lexicon. test/life.test.ts checks that each one repeats as listed. */
export const ASH: readonly Relic[] = [
  { name: 'Block', rle: '2o$2o!', period: 1, weight: 9 },
  { name: 'Blinker', rle: '3o!', period: 2, weight: 8 },
  { name: 'Beehive', rle: 'b2o$o2bo$b2o!', period: 1, weight: 6 },
  { name: 'Loaf', rle: 'b2o$o2bo$bobo$2bo!', period: 1, weight: 3 },
  { name: 'Boat', rle: '2o$obo$bo!', period: 1, weight: 3 },
  { name: 'Tub', rle: 'bo$obo$bo!', period: 1, weight: 2 },
  { name: 'Ship', rle: '2o$obo$b2o!', period: 1, weight: 2 },
  { name: 'Pond', rle: 'b2o$o2bo$o2bo$b2o!', period: 1, weight: 2 },
  { name: 'Toad', rle: 'b3o$3o!', period: 2, weight: 2 },
  { name: 'Beacon', rle: '2o$2o$2b2o$2b2o!', period: 2, weight: 2 },
  { name: 'Traffic light', rle: '4bo$4bo$4bo2$3o3b3o2$4bo$4bo$4bo!', period: 2, weight: 3 },
  { name: 'Honey farm', rle: '6bo$5bobo$5bobo$6bo2$b2o7b2o$o2bo5bo2bo$b2o7b2o2$6bo$5bobo$5bobo$6bo!', period: 1, weight: 3 },
  { name: 'Pulsar', rle: '2b3o3b3o2$o4bobo4bo$o4bobo4bo$o4bobo4bo$2b3o3b3o2$2b3o3b3o$o4bobo4bo$o4bobo4bo$o4bobo4bo2$2b3o3b3o!', period: 3, weight: 3 },
  { name: "Kok's galaxy", rle: '6ob2o$6ob2o$7b2o$2o5b2o$2o5b2o$2o5b2o$2o$2ob6o$2ob6o!', period: 8, weight: 2 },
];

/** A pattern is large from this many cells across. Large ones are rare, and placed first. */
const LARGE = 8;
/** Cells of the grid per attempt to place a small pattern. Fewer cells means denser ash. */
const SMALL_EVERY = 110;
/** Cells of the grid per large pattern, where there's room. */
const LARGE_EVERY = 9000;
/** Ash gathers in drifts about this many cells across, with open ground between them. */
const DRIFT = 42;
/** Empty cells kept around text, between small patterns, and around large ones. */
const CLEAR = 3;
const APART = 7;
const ALONE = 12;
/** How far from moving text the ash starts to thin out, in cells. */
const PART = 4;
/** From deepest to palest. Each cell takes one of two neighbors, so a pattern isn't flat. */
const SHADES = ['#1A3524', '#20412D', '#274F38', '#2D5C41'];

/** The cells of each generation in a pattern's cycle. */
export function phases(relic: Relic): Cell[][] {
  const out: Cell[][] = [];
  let cells = parseRle(relic.rle);
  for (let g = 0; g < relic.period; g++) {
    out.push(cells);
    cells = stepCells(cells);
  }
  return out;
}

interface Shape {
  relic: Relic;
  /** Every cell that's ever alive, with one bit per generation it's alive in. */
  cells: { x: number; y: number; alive: number }[];
  w: number;
  h: number;
}

/** A pattern turned by `turns` quarter turns, with its top-left corner at the origin. */
function shape(relic: Relic, turns: number): Shape {
  const seen = new Map<string, { x: number; y: number; alive: number }>();
  phases(relic).forEach((cells, g) => {
    for (let [x, y] of cells) {
      for (let t = 0; t < turns; t++) [x, y] = [-y, x];
      const key = `${x},${y}`;
      const cell = seen.get(key) ?? { x, y, alive: 0 };
      cell.alive |= 1 << g;
      seen.set(key, cell);
    }
  });
  const cells = [...seen.values()];
  const x0 = Math.min(...cells.map((c) => c.x));
  const y0 = Math.min(...cells.map((c) => c.y));
  for (const c of cells) [c.x, c.y] = [c.x - x0, c.y - y0];
  return { relic, cells, w: Math.max(...cells.map((c) => c.x)) + 1, h: Math.max(...cells.map((c) => c.y)) + 1 };
}

const SHAPES: readonly Shape[][] = ASH.map((relic) => [0, 1, 2, 3].map((turns) => shape(relic, turns)));

export interface Laid {
  shape: Shape;
  /** The top-left cell. */
  x: number;
  y: number;
  /** The generation it starts in. */
  offset: number;
}

/** Scatters ash over a grid of cells, clear of the `keepOut` boxes and of itself. */
export function scatter(cols: number, rows: number, keepOut: readonly Box[], random: () => number): Laid[] {
  const laid: Laid[] = [];
  const taken: Box[] = [];
  const clear = (b: Box, gap: number) =>
    b.x0 >= 1 && b.y0 >= 1 && b.x1 <= cols - 2 && b.y1 <= rows - 2 && !keepOut.some((k) => overlap(b, k, CLEAR)) && !taken.some((t) => overlap(b, t, gap));

  const drift = noise(Math.ceil(cols / DRIFT) + 2, Math.ceil(rows / DRIFT) + 2, random);

  /** Tries `attempts` random spots, and stops once `most` patterns fit. */
  function place(pool: readonly Shape[][], attempts: number, most: number, gap: number, drifts: boolean): void {
    const total = pool.reduce((n, turns) => n + turns[0]!.relic.weight, 0);
    for (let i = 0, placed = 0; i < attempts && placed < most; i++) {
      let pick = random() * total;
      const turns = pool.find((t) => (pick -= t[0]!.relic.weight) < 0) ?? pool[0]!;
      const s = turns[Math.floor(random() * 4)]!;
      const x = Math.floor(random() * (cols - s.w));
      const y = Math.floor(random() * (rows - s.h));
      const offset = Math.floor(random() * s.relic.period);
      const box = { x0: x, y0: y, x1: x + s.w - 1, y1: y + s.h - 1 };
      if (drifts && random() > drift((x + s.w / 2) / DRIFT, (y + s.h / 2) / DRIFT)) continue;
      if (!clear(box, gap)) continue;
      taken.push(box);
      laid.push({ shape: s, x, y, offset });
      placed++;
    }
  }

  const isLarge = (turns: readonly Shape[]) => Math.max(turns[0]!.w, turns[0]!.h) >= LARGE;
  const large = Math.round((cols * rows) / LARGE_EVERY);
  place(SHAPES.filter(isLarge), large * 60, large, ALONE, false);
  place(SHAPES.filter((s) => !isLarge(s)), Math.round((cols * rows) / SMALL_EVERY), Infinity, APART, true);
  return laid;
}

function overlap(a: Box, b: Box, gap: number): boolean {
  return a.x0 - gap <= b.x1 && a.x1 + gap >= b.x0 && a.y0 - gap <= b.y1 && a.y1 + gap >= b.y0;
}

/** Smooth noise over a lattice of random values. It returns the share of ash to keep at a point. */
function noise(cols: number, rows: number, random: () => number): (x: number, y: number) => number {
  const lattice = Float32Array.from({ length: cols * rows }, random);
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [ease(x - ix), ease(y - iy)];
    const at = (i: number, j: number) => lattice[Math.min(rows - 1, iy + j) * cols + Math.min(cols - 1, ix + i)]!;
    const v = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
    // Push the middle values apart, so drifts have edges.
    return 0.12 + 0.88 * ease(Math.min(1, Math.max(0, (v - 0.3) / 0.4)));
  };
}

/** A small seeded generator, so the same screen always gets the same ash. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Dot {
  el: SVGRectElement;
  x: number;
  y: number;
  alive: number;
  on: boolean;
}

interface Cluster extends Box {
  period: number;
  offset: number;
  dots: Dot[];
}

/** Draws ash into an SVG that covers the page, one `<rect>` per cell. */
export class Ash {
  private readonly svg: SVGSVGElement;
  private clusters: Cluster[] = [];
  private cell = 8; // CSS pixels per cell.

  constructor(svg: SVGSVGElement) {
    this.svg = svg;
  }

  /** Lays ash over the SVG's area. `text` holds the boxes to stay out of, in CSS pixels from its corner. */
  lay(text: readonly { x: number; y: number; width: number; height: number }[]): void {
    const { width, height } = this.svg.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // A little smaller than the splash's cells, so the ash reads as farther away.
    const size = Math.max(6, Math.min(13, Math.sqrt(innerWidth * innerHeight) / 125)) * 0.9;
    const cell = (this.cell = Math.round(size * dpr) / dpr);
    const line = Math.max(1, Math.round(cell * dpr * 0.1)) / dpr;
    const cols = Math.floor(width / cell);
    const rows = Math.floor(height / cell);
    const keepOut = text.map(
      (r): Box => ({ x0: Math.floor(r.x / cell), y0: Math.floor(r.y / cell), x1: Math.ceil((r.x + r.width) / cell), y1: Math.ceil((r.y + r.height) / cell) }),
    );

    const random = seeded(cols * 7919 + rows);
    const made: SVGRectElement[] = [];
    this.clusters = scatter(cols, rows, keepOut, random).map(({ shape: s, x, y, offset }) => {
      // Large patterns are the palest, so they lead and the small ones recede.
      const tone = Math.max(s.w, s.h) >= LARGE ? SHADES.length - 2 : Math.floor(random() * (SHADES.length - 2));
      const dots = s.cells.map((c): Dot => {
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        const grain = (((x + c.x) * 73856093) ^ ((y + c.y) * 19349663)) >>> 4;
        el.setAttribute('x', String((x + c.x) * cell + line));
        el.setAttribute('y', String((y + c.y) * cell + line));
        el.setAttribute('width', String(cell - line));
        el.setAttribute('height', String(cell - line));
        el.setAttribute('fill', SHADES[tone + (grain % 2)]!);
        const on = Boolean((c.alive >> offset) & 1);
        if (!on) el.style.opacity = '0';
        made.push(el);
        return { el, x: x + c.x, y: y + c.y, alive: c.alive, on };
      });
      return { x0: x, y0: y, x1: x + s.w - 1, y1: y + s.h - 1, period: s.relic.period, offset, dots };
    });
    this.svg.replaceChildren(...made);
  }

  /**
    Shows generation `gen`, and parts the ash around `text`, given in viewport pixels.
    Only ash near the screen changes, unless `everywhere` is set.
  */
  update(gen: number, text: readonly DOMRect[], everywhere = false): void {
    const { cell } = this;
    const origin = this.svg.getBoundingClientRect();
    const boxes = text.map((r) => ({
      x0: (r.left - origin.left) / cell,
      y0: (r.top - origin.top) / cell,
      x1: (r.right - origin.left) / cell,
      y1: (r.bottom - origin.top) / cell,
    }));
    const top = (-origin.top - innerHeight * 0.5) / cell;
    const bottom = (-origin.top + innerHeight * 1.5) / cell;

    for (const c of this.clusters) {
      if (!everywhere && (c.y1 < top || c.y0 > bottom)) continue;
      const near = boxes.filter((b) => b.x0 - PART <= c.x1 + 1 && b.x1 + PART >= c.x0 && b.y0 - PART <= c.y1 + 1 && b.y1 + PART >= c.y0);
      const phase = (((gen + c.offset) % c.period) + c.period) % c.period;
      for (const d of c.dots) {
        let on = Boolean((d.alive >> phase) & 1);
        for (const b of on ? near : []) {
          const dx = Math.max(b.x0 - d.x - 1, d.x - b.x1, 0);
          const dy = Math.max(b.y0 - d.y - 1, d.y - b.y1, 0);
          if (threshold(d.x, d.y) >= Math.hypot(dx, dy) / PART) on = false;
        }
        if (on === d.on) continue;
        d.on = on;
        d.el.style.opacity = on ? '' : '0';
      }
    }
  }
}
