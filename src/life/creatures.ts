// The creatures are published Game of Life spaceships. Patterns and facts come
// from the Life Lexicon. test/life.test.ts checks that each one travels as listed.

export type Cell = readonly [x: number, y: number];

/** Blog-palette shading for a creature, from palest to deepest. */
export type Tone = 'lichen' | 'sage' | 'fern';

export interface Creature {
  id: string;
  name: string;
  credit: string;
  rle: string;
  /** Generations in one full cycle. */
  period: number;
  /** Cells moved per cycle, in the pattern's own orientation. */
  dx: number;
  dy: number;
  tone: Tone;
}

export const CREATURES: readonly Creature[] = [
  {
    id: 'glider', name: 'Glider', credit: 'Richard Guy, 1970',
    rle: 'bob$2bo$3o!',
    period: 4, dx: 1, dy: 1, tone: 'lichen',
  },
  {
    id: 'fish', name: 'Fish', credit: 'John Conway, 1970',
    rle: 'bo2bo$o4b$o3bo$4o!',
    period: 4, dx: -2, dy: 0, tone: 'lichen',
  },
  {
    id: 'turtle', name: 'Turtle', credit: 'Dean Hickerson, 1989',
    rle: 'b3o7bo$b2o2bob2ob2o$3b3o4bo$bo2bobo3bo$o4bo4bo$o4bo4bo$bo2bobo3bo$3b3o4bo$b2o2bob2ob2o$b3o7bo!',
    period: 3, dx: -1, dy: 0, tone: 'fern',
  },
  {
    id: 'snail', name: 'Snail', credit: 'Tim Coe, 1996',
    rle: 'bo$bo$o$b3o17b3o3b3o$b2obo9bo3bobo6b3o$2bo11b2obo7bo4b4o$6bo6bo3bobo3b2obo5b2o$3bo2bob3o3b2o9bo8b2obo$3b2obo5bo5bo17bo$9bob7o2$9bob7o$3b2obo5bo5bo17bo$3bo2bob3o3b2o9bo8b2obo$6bo6bo3bobo3b2obo5b2o$2bo11b2obo7bo4b4o$b2obo9bo3bobo6b3o$b3o17b3o3b3o$o$bo$bo!',
    period: 5, dx: -1, dy: 0, tone: 'sage',
  },
  {
    id: 'swan', name: 'Swan', credit: 'Tim Coe, 1996',
    rle: 'bo10b2o$5o6b2o$o2b2o8bo7b2o$2b2obo5b2o6b3obo$11b2o3bob2o$5bobo6b2o$10b3obo4bo$7b3o3bo4bo$8bo7bo$8bo6bo2$11bo!',
    period: 4, dx: -1, dy: -1, tone: 'lichen',
  },
  {
    id: 'spider', name: 'Spider', credit: 'David Bell, 1997',
    rle: '9bo7bo9b$3b2obobob2o3b2obobob2o3b$3obob3o9b3obob3o$o3bobo5bobo5bobo3bo$4b2o6bobo6b2o4b$b2o9bobo9b2ob$b2ob2o15b2ob2ob$5bo15bo!',
    period: 5, dx: 0, dy: -1, tone: 'sage',
  },
  {
    id: 'wasp', name: 'Wasp', credit: 'David Bell, 1998',
    rle: '10b2ob2o$8b2obob2ob2o$5b3obo2b3o2b4o$b3o4b3o5bo4bo$obobob3obo8b2o$obobob4o$bobo4bo2bo$10bo$2bo$2bo!',
    period: 3, dx: 0, dy: -1, tone: 'lichen',
  },
  {
    id: 'goose', name: 'Canada goose', credit: 'Jason Summers, 1999',
    rle: '3o10b$o9b2ob$bo6b3obo$3b2o2b2o4b$4bo8b$8bo4b$4b2o3bo3b$3bobob2o4b$3bobo2bob2ob$2bo4b2o4b$2b2o9b$2b2o!',
    period: 4, dx: -1, dy: -1, tone: 'sage',
  },
  {
    id: 'dragon', name: 'Dragon', credit: 'Paul Tooke, 2000',
    rle: '13bo2b2o6bo2b3o$5bo3b4ob6o4bo2b3o$b5o4bo4bo4b3o$o6b2obo6b2ob3o2bob3o$b5ob3o8b4o3bob3o$5bo2bo14bo$8b2o10b2ob2o$8b2o10b2ob2o$5bo2bo14bo$b5ob3o8b4o3bob3o$o6b2obo6b2ob3o2bob3o$b5o4bo4bo4b3o$5bo3b4ob6o4bo2b3o$13bo2b2o6bo2b3o!',
    period: 6, dx: -1, dy: 0, tone: 'fern',
  },
  {
    id: 'crab', name: 'Crab', credit: 'Jason Summers, 2000',
    rle: '8b2o3b$7b2o4b$9bo3b$11b2o$10bo2b2$9bo2bo$b2o5b2o3b$2o5bo5b$2bo4bobo3b$4b2o2bo4b$4b2o!',
    period: 4, dx: -1, dy: -1, tone: 'fern',
  },
  {
    id: 'seal', name: 'Seal', credit: 'Nicolay Beluchenko, 2005',
    rle: '3bo2b2o$b3obobobo$bo2b3o2b2o$o2b6obob3o$bo2b3obob5o$6bobobobo$obo3bobob5o$o2bobo2bob2o3bo$3bo2b2o7b3o$bo3b5ob3o2b2o$4bo9bo$2bobo9bo$4b2ob5o3bo$6bob3o2bo5b2o$6bo2bo3bob3ob2o$8b2o3b3obo2bo3bo$8b2o4b2ob4o3b3o$19bobo2bo$13bobo5b2o2b2o$13bo2bo5bob3o5bo$13bo3bo4b2o2bo3bo2bo$15b3o5b2o8bo$15bobo2bo2bo5b2o2bo$17bo2b2ob2obo2bo$16bo7bobo$17bo3b4o$18bo3bo2$23bo$22bobo$21b2o$21bobo$21b2o$23bo$22bo!',
    period: 6, dx: -1, dy: -1, tone: 'lichen',
  },
  {
    id: 'lobster', name: 'Lobster', credit: 'Matthias Merzenich, 2011',
    rle: '12b3o$12bo$13bo2b2o$16b2o$12b2o$13b2o$12bo2bo2$14bo2bo$14bo3bo$15b3obo$20bo$2o2bobo13bo$obob2o13bo$o4bo2b2o13b2o$6bo3bo6b2o2b2o2bo$2b2o6bo6bo2bo$2b2o4bobo4b2o$9bo5bo3bo3bo$10bo2bo4b2o$11b2o3bo5bobo$15bo8b2o$15bo4bo$14bo3bo$14bo5b2o$15bo5bo!',
    period: 7, dx: -1, dy: -1, tone: 'sage',
  },
  {
    id: 'copperhead', name: 'Copperhead', credit: 'zdr, 2016',
    rle: 'b2o2b2o$3b2o$3b2o$obo2bobo$o6bo2$o6bo$b2o2b2o$2b4o2$3b2o$3b2o!',
    period: 10, dx: 0, dy: -1, tone: 'sage',
  },
];

export function parseRle(rle: string): Cell[] {
  const cells: Cell[] = [];
  let x = 0;
  let y = 0;
  for (const [, count, tag] of rle.matchAll(/(\d*)([bo$!])/g)) {
    const n = Number(count || 1);
    if (tag === '!') break;
    if (tag === '$') {
      y += n;
      x = 0;
    } else {
      if (tag === 'o') for (let i = 0; i < n; i++) cells.push([x + i, y]);
      x += n;
    }
  }
  return cells;
}

/** Advances a free-standing pattern by one generation on an unbounded plane. */
export function stepCells(cells: readonly Cell[]): Cell[] {
  const counts = new Map<string, number>();
  const live = new Set(cells.map(([x, y]) => `${x},${y}`));
  for (const [x, y] of cells) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        if (i || j) {
          const key = `${x + i},${y + j}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
    }
  }
  const next: Cell[] = [];
  for (const [key, n] of counts) {
    if (n === 3 || (n === 2 && live.has(key))) {
      const [x, y] = key.split(',').map(Number);
      next.push([x!, y!]);
    }
  }
  return next;
}

/** A creature turned to face one direction, with every phase precomputed. */
export interface Facing {
  creature: Creature;
  dx: number;
  dy: number;
  phases: Cell[][];
  /** Box that contains every phase, relative to the release point. */
  box: { x0: number; y0: number; x1: number; y1: number };
}

const TURNS: ReadonlyArray<(c: Cell) => Cell> = [
  ([x, y]) => [x, y],
  ([x, y]) => [-x, y],
  ([x, y]) => [x, -y],
  ([x, y]) => [-x, -y],
  ([x, y]) => [y, x],
  ([x, y]) => [-y, x],
  ([x, y]) => [y, -x],
  ([x, y]) => [-y, -x],
];

const facings = new Map<string, Facing>();

export function isDiagonal(c: Creature): boolean {
  return c.dx !== 0 && c.dy !== 0;
}

/** Turns a creature so that it travels toward the signs of (sx, sy). */
export function face(creature: Creature, sx: number, sy: number): Facing {
  const key = `${creature.id}:${sx},${sy}`;
  const cached = facings.get(key);
  if (cached) return cached;

  const turn = TURNS.find((t) => {
    const [x, y] = t([creature.dx, creature.dy]);
    return Math.sign(x) === sx && Math.sign(y) === sy;
  });
  if (!turn) throw new Error(`${creature.id} can't travel toward ${sx},${sy}`);

  let cells = parseRle(creature.rle).map(turn);
  const cx = Math.round((Math.min(...cells.map((c) => c[0])) + Math.max(...cells.map((c) => c[0]))) / 2);
  const cy = Math.round((Math.min(...cells.map((c) => c[1])) + Math.max(...cells.map((c) => c[1]))) / 2);
  cells = cells.map(([x, y]) => [x - cx, y - cy]);

  const phases: Cell[][] = [];
  for (let p = 0; p < creature.period; p++) {
    phases.push(cells);
    cells = stepCells(cells);
  }
  const [dx, dy] = turn([creature.dx, creature.dy]);
  const all = phases.flat();
  const facing: Facing = {
    creature,
    dx,
    dy,
    phases,
    box: {
      x0: Math.min(...all.map((c) => c[0])),
      y0: Math.min(...all.map((c) => c[1])),
      x1: Math.max(...all.map((c) => c[0])),
      y1: Math.max(...all.map((c) => c[1])),
    },
  };
  facings.set(key, facing);
  return facing;
}
