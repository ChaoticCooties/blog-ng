import assert from 'node:assert/strict';
import { test } from 'node:test';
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
