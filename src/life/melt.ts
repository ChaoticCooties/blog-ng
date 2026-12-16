/**
 * The glitched gradient that eats the dark field away to show the page behind it.
 *
 * Every cell gets a level from 0 (the ground) to 1 (page). The gradient is an ordered
 * dither, torn into horizontal runs that slide at different speeds per row. The
 * pattern belongs to the cells, so a cell dissolves in place as the gradient passes.
 */

const BAYER = bayer(8);

export class Melt {
  readonly cols: number;
  readonly rows: number;
  readonly level: Float32Array;

  private readonly shift: Float32Array;
  private readonly speed: Float32Array;
  private readonly run: Float32Array;
  private readonly tear: Float32Array;
  private readonly seed: Float32Array;
  private readonly random: () => number;

  constructor(cols: number, rows: number, random: () => number = Math.random) {
    this.cols = cols;
    this.rows = rows;
    this.random = random;
    this.level = new Float32Array(cols * rows);
    const perRow = () => new Float32Array(rows);
    [this.shift, this.speed, this.run, this.tear, this.seed] = [perRow(), perRow(), perRow(), perRow(), perRow()];
    // Rows travel in slabs one to four rows thick, so tears read as bands.
    for (let y = 0; y < rows; ) {
      const slab = 1 + Math.floor(random() ** 2 * 4);
      const speed = (random() - 0.5) * 0.5;
      const run = 3 + random() ** 2 * 26;
      const seed = random() * 1e4;
      for (let i = 0; i < slab && y < rows; i++, y++) {
        this.speed[y] = speed;
        this.run[y] = run;
        this.seed[y] = seed;
      }
    }
  }

  /** Moves the glitch one step. `energy`, from 0 to 1, makes tears more frequent. */
  tick(energy: number): void {
    const { rows, shift, speed, tear, random } = this;
    for (let y = 0; y < rows; y++) {
      shift[y]! += speed[y]! * (1 + energy * 5);
      tear[y]! *= 0.8;
    }
    const tears = random() < 0.12 + energy * 0.8 ? 1 + Math.floor(energy * 3) : 0;
    for (let n = 0; n < tears; n++) {
      const from = Math.floor(random() * rows);
      const jump = (random() - 0.5) * 40;
      const lift = (random() - 0.5) * 0.7;
      for (let y = from; y < Math.min(rows, from + 1 + Math.floor(random() * 5)); y++) {
        shift[y]! += jump;
        tear[y] = lift;
      }
    }
  }

  /** Lays the gradient over `depth` rows, starting at row `front`. Rows can be fractions. */
  fill(front: number, depth: number): void {
    const { cols, rows, level, shift, run, tear, seed } = this;
    for (let y = 0, k = 0; y < rows; y++) {
      const u = Math.min(1, Math.max(0, (y - front) / depth));
      // No noise at either end, so both edges meet their neighbor cleanly.
      const noise = Math.pow(4 * u * (1 - u), 0.75);
      for (let x = 0; x < cols; x++, k++) {
        const streak = hash(Math.floor((x + shift[y]!) / run[y]!), seed[y]!) - 0.5;
        const dither = BAYER[(y & 7) * 8 + (x & 7)]! - 0.5;
        level[k] = u + noise * (streak * 0.5 + dither * 0.34 + tear[y]!);
      }
    }
  }
}

/** The dither threshold for a cell, from 0 to 1. */
export function threshold(x: number, y: number): number {
  return BAYER[(y & 7) * 8 + (x & 7)]!;
}

function hash(n: number, seed: number): number {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function bayer(size: number): Float32Array {
  let m = [[0]];
  while (m.length < size) {
    const n = m.length;
    m = Array.from({ length: n * 2 }, (_, y) =>
      Array.from({ length: n * 2 }, (_, x) => 4 * m[y % n]![x % n]! + [[0, 2], [3, 1]][y < n ? 0 : 1]![x < n ? 0 : 1]!),
    );
  }
  return Float32Array.from(m.flat(), (v) => (v + 0.5) / (size * size));
}
