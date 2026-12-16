import { face, isDiagonal, type Creature, type Facing, type Tone } from './creatures.ts';
import { World } from './world.ts';

/** Hidden cells around the visible area, so the largest creature can enter whole. */
export const MARGIN = 46;

export const TONES: readonly Tone[] = ['lichen', 'sage', 'fern'];

/** Generations a patch of debris sits still before it fades. */
const SETTLED = 45;
/** Every common still life and oscillator repeats within this many generations. */
const CYCLE = 6;
/** Empty cells kept between two creatures' paths. */
const BERTH = 4;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Walker {
  facing: Facing;
  x: number;
  y: number;
  born: number;
}

/** A Game of Life grid that creatures drift across. It knows nothing about the page. */
export class Field {
  readonly cols: number;
  readonly rows: number;
  readonly world: World;
  /** How brightly each cell glows, from 0 to 1. Cells flare at birth and cool after death. */
  readonly heat: Float32Array;
  /** The shade each cell last had, so dead cells keep their color while they cool. */
  readonly shade: Uint8Array;
  walkers: Walker[] = [];
  gen = 0;

  private readonly pool: readonly Creature[];
  private readonly want: number;
  private readonly keepOut: readonly Box[];
  private readonly fresh: Uint8Array;
  /** Which cells were alive at the last mark. */
  private readonly lit: Uint8Array;
  private readonly calm: Uint16Array;
  private readonly past: Uint8Array[];

  constructor(cols: number, rows: number, pool: readonly Creature[], want: number, keepOut: readonly Box[] = []) {
    this.cols = cols;
    this.rows = rows;
    this.want = want;
    this.world = new World(cols + MARGIN * 2, rows + MARGIN * 2);
    const n = this.world.cells.length;
    this.heat = new Float32Array(n);
    this.shade = new Uint8Array(n);
    this.fresh = new Uint8Array(n);
    this.lit = new Uint8Array(n);
    this.calm = new Uint16Array(n);
    this.past = Array.from({ length: CYCLE }, () => new Uint8Array(n));
    this.keepOut = keepOut.map((b) => ({ x0: b.x0 + MARGIN, y0: b.y0 + MARGIN, x1: b.x1 + MARGIN, y1: b.y1 + MARGIN }));
    const roomiest = Math.max(17, Math.min(cols, rows) * 0.55);
    this.pool = pool.filter((c) => {
      const { box } = face(c, isDiagonal(c) ? 1 : 0, 1);
      return Math.max(box.x1 - box.x0, box.y1 - box.y0) < roomiest;
    });
    for (let i = 0; i < 600 && this.walkers.length < want; i++) this.invite(true);
    this.mark();
  }

  step(): void {
    const { world, calm, past } = this;
    world.step();
    this.gen++;

    this.walkers = this.walkers.filter((w) => {
      const { x, y, cells } = this.place(w);
      if (!cells.every(([cx, cy]) => world.alive(x + cx, y + cy))) return false;
      if (!this.hasLeft(w, x, y)) return true;
      for (const [cx, cy] of cells) world.set(x + cx, y + cy, 0);
      return false;
    });

    const before = past[this.gen % CYCLE]!;
    const now = world.cells;
    for (let i = 0; i < now.length; i++) {
      if (!now[i] === !before[i]) calm[i]!++;
      else calm[i] = 0;
    }
    before.set(now);
    if (this.gen % 8 === 0) this.sweep();
    // New arrivals wait for debris to clear, or they'd keep feeding it.
    if (this.gen % 12 === 0 && this.walkers.length < this.want && this.isClear()) {
      for (let i = 0; i < 30; i++) if (this.invite(false)) break;
    }
    this.mark();
  }

  /** True when every live cell belongs to a creature in one piece. */
  isClear(): boolean {
    let live = 0;
    for (const v of this.world.cells) if (v) live++;
    return live === this.walkers.reduce((n, w) => n + this.place(w).cells.length, 0);
  }

  /** Moves every cell's glow toward where it should be. `dt` is in seconds. */
  cool(dt: number): void {
    const { heat, fresh } = this;
    const { cells } = this.world;
    const rise = 1 - Math.exp(-dt / 0.045);
    const fall = Math.exp(-dt / 0.34);
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) heat[i]! += ((fresh[i] ? 1 : 0.62) - heat[i]!) * rise;
      else if (heat[i]! > 0.004) heat[i]! *= fall;
      else heat[i] = 0;
    }
  }

  /** The creature under a visible cell, if it's still in one piece. */
  at(cx: number, cy: number): Walker | undefined {
    const x = cx + MARGIN;
    const y = cy + MARGIN;
    return this.walkers.find((w) => {
      const b = this.boxOf(w, this.gen);
      return x >= b.x0 - 1 && x <= b.x1 + 1 && y >= b.y0 - 1 && y <= b.y1 + 1;
    });
  }

  /** Sets a creature down on a visible cell, headed for its nearest neighbor. */
  release(cx: number, cy: number): void {
    const x = cx + MARGIN;
    const y = cy + MARGIN;
    if (!this.pool.length) return;
    const creature = pick(this.pool);
    let best = Infinity;
    let toX = Math.random() - 0.5;
    let toY = Math.random() - 0.5;
    for (const w of this.walkers) {
      const b = this.boxOf(w, this.gen);
      const dx = (b.x0 + b.x1) / 2 - x;
      const dy = (b.y0 + b.y1) / 2 - y;
      const d = Math.hypot(dx, dy);
      if (d < best && d > 1) [best, toX, toY] = [d, dx, dy];
    }
    const across = Math.abs(toX) > Math.abs(toY);
    const sx = isDiagonal(creature) || across ? Math.sign(toX) || 1 : 0;
    const sy = isDiagonal(creature) || !across ? Math.sign(toY) || 1 : 0;
    this.add({ facing: face(creature, sx, sy), x, y, born: this.gen });
    this.mark();
  }

  /** Throws live cells around a visible cell. */
  scatter(cx: number, cy: number): void {
    const shade = 1 + Math.floor(Math.random() * TONES.length);
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) if (Math.random() < 0.42) this.world.set(cx + MARGIN + i, cy + MARGIN + j, shade);
    }
    this.mark();
  }

  private add(w: Walker): void {
    const shade = TONES.indexOf(w.facing.creature.tone) + 1;
    for (const [cx, cy] of w.facing.phases[0]!) this.world.set(w.x + cx, w.y + cy, shade);
    this.walkers.push(w);
  }

  /** Brings in one creature on a path that stays clear of the others and the page's text. */
  private invite(anywhere: boolean): boolean {
    if (!this.pool.length) return false;
    const creature = pick(this.pool);
    if (this.walkers.some((w) => w.facing.creature === creature)) return false;
    const s = Math.random() < 0.5 ? 1 : -1;
    const t = Math.random() < 0.5 ? 1 : -1;
    const facing = isDiagonal(creature) ? face(creature, s, t) : Math.random() < 0.5 ? face(creature, s, 0) : face(creature, 0, s);

    const w: Walker = {
      facing,
      x: MARGIN + Math.floor(Math.random() * this.cols),
      y: MARGIN + Math.floor(Math.random() * this.rows),
      born: this.gen,
    };
    if (!anywhere) {
      while (this.inView(this.boxOf(w, this.gen))) {
        w.x -= facing.dx;
        w.y -= facing.dy;
      }
    }
    const start = this.boxOf(w, this.gen);
    if (start.x0 < 2 || start.y0 < 2 || start.x1 > this.world.cols - 3 || start.y1 > this.world.rows - 3) return false;
    for (let y = start.y0 - 2; y <= start.y1 + 2; y++) {
      for (let x = start.x0 - 2; x <= start.x1 + 2; x++) if (this.world.alive(x, y)) return false;
    }
    if (!this.pathIsClear(w)) return false;
    this.add(w);
    return true;
  }

  private pathIsClear(w: Walker): boolean {
    for (let gen = this.gen; ; gen += 4) {
      const b = this.boxOf(w, gen);
      if (gen > this.gen && !this.inView(b) && this.hasLeft(w, ...this.origin(w, gen))) return true;
      if (this.keepOut.some((k) => overlap(b, k, 1))) return false;
      if (this.walkers.some((o) => overlap(b, this.boxOf(o, gen), BERTH))) return false;
    }
  }

  /** Clears debris that has stopped changing. Whole patches go at once, so nothing reignites. */
  private sweep(): void {
    const { cells, cols: w } = this.world;
    const seen = new Uint8Array(cells.length);
    for (let start = 0; start < cells.length; start++) {
      if (!cells[start] || seen[start]) continue;
      const patch = [start];
      seen[start] = 1;
      let still = true;
      for (let k = 0; k < patch.length; k++) {
        const i = patch[k]!;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const j = i + dy * w + dx;
            if (j < 0 || j >= cells.length) continue;
            if (this.calm[j]! < SETTLED) still = false;
            if (cells[j] && !seen[j]) {
              seen[j] = 1;
              patch.push(j);
            }
          }
        }
      }
      if (still) for (const i of patch) cells[i] = 0;
    }
  }

  /** Notes which cells are newborn and what shade each live cell has. */
  private mark(): void {
    const { fresh, shade } = this;
    const { cells } = this.world;
    for (let i = 0; i < cells.length; i++) {
      fresh[i] = cells[i] && !this.lit[i] ? 1 : 0;
      this.lit[i] = cells[i] ? 1 : 0;
      if (cells[i]) shade[i] = cells[i]!;
    }
  }

  private origin(w: Walker, gen: number): [x: number, y: number] {
    const cycles = Math.floor((gen - w.born) / w.facing.creature.period);
    return [w.x + cycles * w.facing.dx, w.y + cycles * w.facing.dy];
  }

  private place(w: Walker) {
    const [x, y] = this.origin(w, this.gen);
    return { x, y, cells: w.facing.phases[(this.gen - w.born) % w.facing.creature.period]! };
  }

  boxOf(w: Walker, gen: number): Box {
    const [x, y] = this.origin(w, gen);
    const { box } = w.facing;
    return { x0: x + box.x0, y0: y + box.y0, x1: x + box.x1, y1: y + box.y1 };
  }

  private inView(b: Box): boolean {
    return b.x1 >= MARGIN - 1 && b.y1 >= MARGIN - 1 && b.x0 <= MARGIN + this.cols && b.y0 <= MARGIN + this.rows;
  }

  private hasLeft(w: Walker, x: number, y: number): boolean {
    const { box, dx, dy } = w.facing;
    return (
      (dx < 0 && x + box.x1 < MARGIN - 1) ||
      (dx > 0 && x + box.x0 > MARGIN + this.cols) ||
      (dy < 0 && y + box.y1 < MARGIN - 1) ||
      (dy > 0 && y + box.y0 > MARGIN + this.rows)
    );
  }
}

function overlap(a: Box, b: Box, gap: number): boolean {
  return a.x0 - gap <= b.x1 && a.x1 + gap >= b.x0 && a.y0 - gap <= b.y1 && a.y1 + gap >= b.y0;
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}
