/**
 * A bounded Game of Life grid. Cells hold 0 when dead or a shade number when
 * alive. Births follow Conway's rule, and the shade is an extra: a new cell
 * takes the commonest shade among its three parents.
 */
export class World {
  readonly cols: number;
  readonly rows: number;
  cells: Uint8Array;
  private spare: Uint8Array;

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    this.cells = new Uint8Array(cols * rows);
    this.spare = new Uint8Array(cols * rows);
  }

  set(x: number, y: number, shade: number): void {
    if (x > 0 && y > 0 && x < this.cols - 1 && y < this.rows - 1) this.cells[y * this.cols + x] = shade;
  }

  alive(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows && this.cells[y * this.cols + x] !== 0;
  }

  step(): void {
    const { cols: w, rows: h, cells: a, spare: b } = this;
    b.fill(0);
    for (let y = 1; y < h - 1; y++) {
      // Sliding column sums keep this to three reads per cell.
      let i = y * w + 1;
      let left = column(a, i - 1, w);
      let mid = column(a, i, w);
      for (let x = 1; x < w - 1; x++, i++) {
        const right = column(a, i + 1, w);
        const self = a[i]!;
        const n = left + mid + right - (self ? 1 : 0);
        if (self) {
          if (n === 2 || n === 3) b[i] = self;
        } else if (n === 3) {
          b[i] = inherit(a, i, w);
        }
        left = mid;
        mid = right;
      }
    }
    this.cells = b;
    this.spare = a;
  }
}

function column(a: Uint8Array, i: number, w: number): number {
  return (a[i - w] ? 1 : 0) + (a[i] ? 1 : 0) + (a[i + w] ? 1 : 0);
}

function inherit(a: Uint8Array, i: number, w: number): number {
  let first = 0;
  let second = 0;
  for (let y = -w; y <= w; y += w) {
    for (let x = -1; x <= 1; x++) {
      const v = a[i + y + x]!;
      if (!v) continue;
      if (!first) first = v;
      else if (v === first || v === second) return v;
      else second = v;
    }
  }
  return first;
}
