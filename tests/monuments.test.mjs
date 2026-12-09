// Checks that data/monuments.json is valid and that the reader rejects broken files.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parseMonuments } from '../js/monuments.js';

const raw = JSON.parse(readFileSync(new URL('../data/monuments.json', import.meta.url)));
const { stages, arrive, minutes } = parseMonuments(raw);
assert.ok(minutes > 0);
assert.ok(stages.length >= 1);
assert.equal(arrive, raw.arriveMeters ?? 150);
for (const s of stages) {
  assert.ok(s.o[s.a], `${s.id}: answer points to an option`);
  assert.match(s.n + s.h + s.i + s.q + s.o.join(''), /^[\x00-\x7F’–]*$/u, `${s.id}: English text expected (no accents)`);
}
const bad = (mut, re) => { const j = structuredClone(raw); mut(j); assert.throws(() => parseMonuments(j), re); };
bad(j => { j.stages = []; }, /stages/);
bad(j => { delete j.stages[0].question; }, /question/);
bad(j => { j.stages[0].answer = 9; }, /answer/);
bad(j => { j.stages[1].id = j.stages[0].id; }, /duplicate/);
bad(j => { j.stages[0].lat = 'x'; }, /lat/);
bad(j => { j.stages[0].options = ['only one']; }, /options/);
console.log(`monuments.json OK – ${stages.length} stages: ${stages.map(s => s.n).join(', ')}`);
