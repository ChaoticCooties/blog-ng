import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASH, phases, scatter } from '../src/life/ash.ts';
import { CREATURES, parseRle, stepCells, type Cell } from '../src/life/creatures.ts';
import { Field, MARGIN } from '../src/life/field.ts';
import { Melt } from '../src/life/melt.ts';

const key = (cells: readonly Cell[]) => cells.map(([x, y]) => `${x},${y}`).sort().join(' ');
const population = (f: Field) => f.world.cells.reduce((n, v) => n + (v ? 1 : 0), 0);

for (const c of CREATURES) {
  test(`${c.name} moves ${c.dx},${c.dy} every ${c.period} generations`, () => {
    const start = parseRle(c.rle);
    let cells: Cell[] = start;
    for (let g = 0; g < c.period; g++) cells = stepCells(cells);
    assert.equal(key(cells), key(start.map(([x, y]) => [x + c.dx, y + c.dy])));
  });
}

test('Left alone, creatures never collide or cross the text', () => {
  const text = { x0: 5, y0: 75, x1: 45, y1: 86 };
  const field = new Field(144, 90, CREATURES, 6, [text]);
  for (let g = 0; g < 4000; g++) {
    field.step();
    const whole = field.walkers.reduce((n, w) => n + w.facing.phases[(field.gen - w.born) % w.facing.creature.period]!.length, 0);
    assert.equal(population(field), whole, `stray cells at generation ${g}`);
    for (let y = text.y0; y <= text.y1; y++) {
      for (let x = text.x0; x <= text.x1; x++) assert.ok(!field.world.alive(x + MARGIN, y + MARGIN));
    }
  }
});

test('Debris that stops changing fades away', () => {
  const field = new Field(60, 60, CREATURES, 0);
  // A block and a blinker.
  for (const [x, y] of [[10, 10], [11, 10], [10, 11], [11, 11], [30, 30], [31, 30], [32, 30]]) {
    field.world.set(x! + MARGIN, y! + MARGIN, 1);
  }
  for (let g = 0; g < 30; g++) field.step();
  assert.equal(population(field), 7);
  for (let g = 0; g < 60; g++) field.step();
  assert.equal(population(field), 0);
});

test('The gradient starts black, ends clear, and dissolves the whole field by the end', () => {
  const melt = new Melt(144, 112);
  for (let i = 0; i < 200; i++) melt.tick(1);
  const row = (y: number) => [...melt.level.subarray(y * 144, (y + 1) * 144)];
  melt.fill(20, 60);
  for (let y = 0; y <= 20; y++) assert.ok(row(y).every((v) => v === 0), `row ${y} is black`);
  for (let y = 80; y < 112; y++) assert.ok(row(y).every((v) => v === 1), `row ${y} is clear`);
  melt.fill(-60, 60);
  assert.ok(melt.level.every((v) => v === 1), 'nothing is left');
});

for (const relic of ASH) {
  test(`${relic.name} repeats every ${relic.period} generations`, () => {
    const cycle = phases(relic);
    assert.equal(key(stepCells(cycle.at(-1)!)), key(cycle[0]!));
    // No shorter cycle hides inside the listed one.
    assert.equal(new Set(cycle.map(key)).size, relic.period);
  });
}

test('Ash stays inside the grid, clear of text and of itself', () => {
  const text = [{ x0: 10, y0: 20, x1: 90, y1: 40 }, { x0: 0, y0: 70, x1: 60, y1: 75 }];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const laid = scatter(120, 100, text, random);
  assert.ok(laid.length > 10);
  const boxes = laid.map(({ shape, x, y }) => ({ x0: x, y0: y, x1: x + shape.w - 1, y1: y + shape.h - 1 }));
  boxes.forEach((b, i) => {
    assert.ok(b.x0 >= 1 && b.y0 >= 1 && b.x1 <= 118 && b.y1 <= 98);
    for (const t of text) assert.ok(b.x1 < t.x0 || b.x0 > t.x1 || b.y1 < t.y0 || b.y0 > t.y1);
    for (const o of boxes.slice(i + 1)) assert.ok(b.x1 < o.x0 || b.x0 > o.x1 || b.y1 < o.y0 || b.y0 > o.y1);
  });
});
