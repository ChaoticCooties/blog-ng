import { CREATURES, type Tone } from './creatures.ts';
import { Field, MARGIN, TONES, type Box } from './field.ts';
import { Melt, threshold } from './melt.ts';

const RATE = 13; // Generations per second.
const NEAR_RATE = 5;
const NEAR_SCALE = 3.4; // Cell size of the blurred foreground, relative to the field.
const NEAR_POOL = CREATURES.filter((c) => ['turtle', 'goose', 'crab', 'swan', 'spider'].includes(c.id));

/** The field's background. `--bg` in global.css has to match it. */
export const GROUND = '#0E1712';
/** Blog-palette colors from a newborn cell down to a cold one, by heat. */
const STOPS: readonly number[] = [1, 0.62, 0.4, 0.24, 0.13];
const RAMPS: Record<Tone, readonly string[]> = {
  lichen: ['#E2EAE1', '#C3D5C8', '#8FAE8C', '#36704D', '#14231A'],
  sage: ['#DCE8D9', '#A3C2A1', '#5F9270', '#2F6144', '#14231A'],
  fern: ['#C3D5C8', '#5FA57C', '#36704D', '#28543A', '#14231A'],
};
/** Below this heat, a dead cell is drawn as a character. */
const EMBER = 0.13;
const EMBERS = ['%', '*', '+', ':', '.'];
/** Fixed per-pixel heat offsets, which keep large bodies from looking flat. */
const GRAIN = [0, -0.06, 0.05, -0.13];

/** Colors of the glitched gradient, from the level where each one starts. Past the last, the page shows. */
export const MELT: readonly (readonly [level: number, color: number])[] = (
  [[0.32, '#14231A'], [0.42, '#1D3B29'], [0.49, '#28543A'], [0.55, '#5FA57C'], [0.58, '#36704D'], [0.62, '#1D3B29'], [0.67, '#14231A']] as const
).map(([level, hex]) => [level, abgr(hex)] as const);
export const PAGE = 0.71;
/** From this level, the gaps between cells show the page's text. */
const LIGHT = 0.5;
const VOID = abgr(GROUND);
/** How far from hovering text the field starts to thin out, in cells. */
const PART = 5;
/** A creature's colors over the gradient, from cold to newborn. */
const BODY = ['#36704D', '#5FA57C', '#A3C2A1', '#DCE8D9'].map(abgr);

export class View {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly near?: HTMLCanvasElement;
  private readonly lo = document.createElement('canvas');
  private readonly loCtx = this.lo.getContext('2d')!;
  private readonly tile = document.createElement('canvas');
  private readonly glyphs = document.createElement('canvas');
  private readonly table = colorTable();

  private field!: Field;
  private melt!: Melt;
  private mesh!: CanvasPattern;
  private nearField?: Field;
  private image!: ImageData;
  private light!: ImageData;
  private cut!: Uint8Array; // Cells that make way for text.
  private px = 10; // Device pixels per cell.
  private dpr = 1;
  private due = 0;
  private nearDue = 0;
  private last = 0;
  private raf = 0;
  private visible = true;
  private ripples: { x: number; y: number; age: number }[] = [];

  /** Runs before every frame is drawn, with the seconds since the last one. */
  onFrame?: (dt: number) => void;
  /** Where the gradient starts and how deep it is, in CSS pixels from the canvas top. */
  front = Infinity;
  depth = 1;
  /** How hard the gradient glitches, from 0 to 1. */
  energy = 0;
  /** Returns boxes of text in front of the canvas, in viewport pixels. The field parts around them. */
  text?: () => readonly DOMRect[];
  /** Leaves the ground clear, so whatever is behind the canvas shows between the creatures. */
  open = false;

  /** `near` is an optional second canvas for a large, out-of-focus creature. */
  constructor(canvas: HTMLCanvasElement, near?: HTMLCanvasElement) {
    this.canvas = canvas;
    this.near = near;
    this.ctx = canvas.getContext('2d')!;
  }

  /** Builds a field for the canvas size. Creatures stay out of `text`, given in CSS pixels. */
  resize(text: readonly DOMRect[]): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cell = Math.max(6, Math.min(13, Math.sqrt(w * h) / 125));
    this.px = Math.round(cell * this.dpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const cols = Math.ceil(this.canvas.width / this.px);
    const rows = Math.ceil(this.canvas.height / this.px);
    this.melt = new Melt(cols, rows);

    const css = this.px / this.dpr;
    const top = this.canvas.getBoundingClientRect().top;
    const keepOut = text.map(
      (r): Box => ({
        x0: Math.floor(r.left / css),
        y0: Math.floor((r.top - top) / css),
        x1: Math.ceil(r.right / css),
        y1: Math.ceil((r.bottom - top) / css),
      }),
    );
    this.field = new Field(cols, rows, CREATURES, Math.max(3, Math.min(13, Math.round((cols * rows) / 2100))), keepOut);
    this.image = this.loCtx.createImageData(cols, rows);
    this.light = this.loCtx.createImageData(cols, rows);
    this.cut = new Uint8Array(cols * rows);
    this.lo.width = cols;
    this.lo.height = rows;

    if (this.near) {
      this.near.width = Math.ceil(cols / NEAR_SCALE);
      this.near.height = Math.ceil(rows / NEAR_SCALE);
      this.nearField = new Field(this.near.width, this.near.height, NEAR_POOL, 1);
    }

    this.drawMesh();
    this.drawGlyphs();
    // Run ahead, so the first frame already has full bodies and trails.
    for (let i = 0; i < 24; i++) {
      this.field.step();
      this.field.cool(1 / RATE);
      this.nearField?.step();
      this.nearField?.cool(1 / NEAR_RATE);
    }
    this.draw();
  }

  start(): void {
    if (this.raf) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) this.start();
  }

  release(clientX: number, clientY: number): void {
    const [x, y] = this.locate(clientX, clientY);
    this.field.release(x, y);
    this.ripples.push({ x, y, age: 0 });
  }

  scatter(from: readonly [number, number], to: readonly [number, number]): void {
    const [x0, y0] = this.locate(...from);
    const [x1, y1] = this.locate(...to);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      this.field.scatter(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n));
    }
  }

  /** The creature under the pointer, and the CSS pixel point just above its back. */
  identify(clientX: number, clientY: number): { name: string; credit: string; x: number; y: number } | undefined {
    const w = this.field.at(...this.locate(clientX, clientY));
    if (!w) return undefined;
    const b = this.field.boxOf(w, this.field.gen);
    const css = this.px / this.dpr;
    if ((b.y0 - MARGIN) * css > this.front + this.depth * 0.2) return undefined;
    const { name, credit } = w.facing.creature;
    return { name, credit, x: ((b.x0 + b.x1 + 1) / 2 - MARGIN) * css, y: (b.y0 - MARGIN) * css };
  }

  private locate(clientX: number, clientY: number): [x: number, y: number] {
    const r = this.canvas.getBoundingClientRect();
    const css = this.px / this.dpr;
    return [Math.floor((clientX - r.left) / css), Math.floor((clientY - r.top) / css)];
  }

  private frame = (now: number): void => {
    this.raf = 0;
    if (!this.visible) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;

    this.due += dt * RATE;
    if (this.due >= 1) {
      this.due = Math.min(1, this.due - 1);
      this.field.step();
      this.melt.tick(this.energy);
    }
    this.nearDue += dt * NEAR_RATE;
    if (this.nearDue >= 1) {
      this.nearDue = Math.min(1, this.nearDue - 1);
      this.nearField?.step();
    }
    this.field.cool(dt);
    this.nearField?.cool(dt * 0.5);
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < 0.9);
    this.onFrame?.(dt);
    this.draw();
  };

  /** Marks the cells under the text, and thins out the ones around it. */
  private part(): void {
    const { cut, field } = this;
    cut.fill(0);
    if (!this.text) return;
    const css = this.px / this.dpr;
    const origin = this.canvas.getBoundingClientRect();
    for (const r of this.text()) {
      const [x0, x1] = [(r.left - origin.left) / css, (r.right - origin.left) / css];
      const [y0, y1] = [(r.top - origin.top) / css, (r.bottom - origin.top) / css];
      for (let y = Math.max(0, Math.floor(y0 - PART)); y < Math.min(field.rows, y1 + PART); y++) {
        const dy = Math.max(y0 - y - 1, y - y1, 0);
        for (let x = Math.max(0, Math.floor(x0 - PART)); x < Math.min(field.cols, x1 + PART); x++) {
          const dx = Math.max(x0 - x - 1, x - x1, 0);
          if (threshold(x, y) >= Math.hypot(dx, dy) / PART) cut[y * field.cols + x] = 1;
        }
      }
    }
  }

  draw(): void {
    const { ctx, px, field, glyphs, melt } = this;
    const css = px / this.dpr;
    const front = this.front / css;
    const depth = this.depth / css;
    if (front < field.rows) melt.fill(front, depth);
    this.part();
    const { heat, shade } = field;
    const wide = field.world.cols;
    const embers: number[] = [];
    const ground = this.open ? 0 : VOID;
    const out = new Uint32Array(this.image.data.buffer);
    const pale = new Uint32Array(this.light.data.buffer).fill(0);
    let k = 0;
    for (let y = 0; y < field.rows; y++) {
      let i = (y + MARGIN) * wide + MARGIN;
      for (let x = 0; x < field.cols; x++, i++, k++) {
        if (this.cut[k]) {
          out[k] = 0;
          continue;
        }
        const h = heat[i]!;
        if (y > front) {
          const v = melt.level[k]!;
          if (v >= MELT[0]![0]) {
            const color = meltColor(v, h, x, y, (y - front) / depth);
            out[k] = v < LIGHT ? color : 0;
            if (v >= LIGHT) pale[k] = color;
            continue;
          }
          // Characters scatter ahead of the first green cells.
          if (h <= EMBER && v > 0.17 && threshold(x + 3, y + 5) < 0.4) {
            out[k] = ground;
            embers.push(x, y, (v - 0.17) * 0.9, 3);
            continue;
          }
        }
        if (h < EMBER) {
          out[k] = ground;
          if (h > 0.012) embers.push(x, y, h, shade[i]!);
        } else {
          out[k] = this.table[rowOf(shade[i]!, x, y) + ((h * 255) | 0)]!;
        }
      }
    }
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.mesh;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // The mesh cuts gaps between the light cells, and draws background lines on the dark ones.
    if (front < field.rows) this.layer(this.light, 'destination-out');
    this.layer(this.image, 'source-atop');

    for (let e = 0; e < embers.length; e += 4) {
      const stage = Math.min(EMBERS.length - 1, Math.floor((1 - embers[e + 2]! / EMBER) * EMBERS.length));
      ctx.drawImage(glyphs, stage * px, (embers[e + 3]! - 1) * px, px, px, embers[e]! * px, embers[e + 1]! * px, px, px);
    }
    this.drawRipples();
    this.drawNear();
  }

  /** Stretches one pixel per cell over the canvas, then applies the mesh. */
  private layer(image: ImageData, mesh: GlobalCompositeOperation): void {
    const { ctx, px, field } = this;
    this.loCtx.putImageData(image, 0, 0);
    ctx.drawImage(this.lo, 0, 0, field.cols * px, field.rows * px);
    ctx.globalCompositeOperation = mesh;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** The out-of-focus layer: a few dozen pixels that CSS stretches and blurs. */
  private drawNear(): void {
    const f = this.nearField;
    if (!this.near || !f) return;
    const ctx = this.near.getContext('2d')!;
    const image = ctx.createImageData(f.cols, f.rows);
    const out = new Uint32Array(image.data.buffer);
    let k = 0;
    for (let y = 0; y < f.rows; y++) {
      let i = (y + MARGIN) * f.world.cols + MARGIN;
      for (let x = 0; x < f.cols; x++, i++, k++) {
        const h = Math.min(0.62, f.heat[i]!);
        const color = this.table[rowOf(f.shade[i]!, 0, 0) + ((h * 255) | 0)]!;
        out[k] = (color & 0xffffff) | (Math.min(255, (h / 0.5) * 255) << 24);
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  private drawRipples(): void {
    const { ctx, px } = this;
    for (const r of this.ripples) {
      const t = r.age / 0.9;
      const radius = 1 + 11 * (1 - (1 - t) ** 2.4);
      const stage = Math.min(EMBERS.length - 1, Math.floor(t * EMBERS.length));
      const n = Math.ceil(Math.PI * 2 * radius);
      for (let a = 0; a < n; a++) {
        const x = Math.round(r.x + Math.cos((a / n) * Math.PI * 2) * radius);
        const y = Math.round(r.y + Math.sin((a / n) * Math.PI * 2) * radius);
        ctx.drawImage(this.glyphs, stage * px, 0, px, px, x * px, y * px, px, px);
      }
    }
  }

  /** Hairlines that split the stretched image into separate pixels. */
  private drawMesh(): void {
    const { tile, px } = this;
    tile.width = tile.height = px * 16;
    const m = tile.getContext('2d')!;
    const line = Math.max(1, Math.round(px * 0.1));
    m.fillStyle = GROUND;
    for (let i = 0; i < tile.width; i += px) {
      m.fillRect(i, 0, line, tile.height);
      m.fillRect(0, i, tile.width, line);
    }
    this.mesh = this.ctx.createPattern(tile, 'repeat')!;
  }

  private drawGlyphs(): void {
    const { glyphs, px } = this;
    glyphs.width = px * EMBERS.length;
    glyphs.height = px * TONES.length;
    const g = glyphs.getContext('2d')!;
    g.font = `600 ${Math.round(px * 1.05)}px ui-monospace, Menlo, Consolas, monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    TONES.forEach((tone, row) => {
      g.fillStyle = RAMPS[tone][2]!;
      EMBERS.forEach((ch, i) => {
        g.globalAlpha = 0.7 - i * 0.11;
        g.fillText(ch, (i + 0.5) * px, (row + 0.55) * px);
      });
    });
  }
}

/** A cell in the gradient. Creatures keep their shape over it, then break up with it. */
function meltColor(v: number, h: number, x: number, y: number, depth: number): number {
  if (h >= EMBER && threshold(x, y) > (depth - 0.45) / 0.4) {
    return BODY[Math.min(BODY.length - 1, (h * 5) | 0)]!;
  }
  if (v >= PAGE) return 0;
  let color = MELT[0]![1];
  for (const [level, c] of MELT) if (v >= level) color = c;
  return color;
}

/** A hex color as the 32-bit integer that ImageData expects. */
function abgr(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}

/** Where a cell's 256 colors start. Each pixel gets one of four fixed grains. */
function rowOf(shade: number, x: number, y: number): number {
  const grain = ((x * 73856093) ^ (y * 19349663)) >>> 4;
  return (Math.max(0, shade - 1) * GRAIN.length + (grain % GRAIN.length)) * 256;
}

function colorTable(): Uint32Array {
  const table = new Uint32Array(TONES.length * GRAIN.length * 256);
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  TONES.forEach((tone, t) => {
    const colors = RAMPS[tone].map(rgb);
    GRAIN.forEach((grain, g) => {
      for (let v = 0; v < 256; v++) {
        const h = Math.min(1, Math.max(EMBER, v / 255 + grain));
        let s = STOPS.findIndex((stop) => h >= stop);
        if (s === -1) s = STOPS.length - 1;
        const hi = colors[Math.max(0, s - 1)]!;
        const lo = colors[s]!;
        const span = s > 0 ? STOPS[s - 1]! - STOPS[s]! : 1;
        const f = s > 0 ? Math.min(1, Math.max(0, (h - STOPS[s]!) / span)) : 0;
        const [r, gr, b] = [0, 1, 2].map((c) => Math.round(lo[c]! + (hi[c]! - lo[c]!) * f));
        table[(t * GRAIN.length + g) * 256 + v] = (255 << 24) | (b! << 16) | (gr! << 8) | r!;
      }
    });
  });
  return table;
}
