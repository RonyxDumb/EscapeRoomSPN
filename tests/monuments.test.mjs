// Checks that data/monuments.json is valid and that the reader rejects broken files.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parseMonuments } from '../js/monuments.js';

const raw = JSON.parse(readFileSync(new URL('../data/monuments.json', import.meta.url)));
const { stages, minutes } = parseMonuments(raw);
assert.ok(stages.length >= 1 && minutes > 0);
for (const s of stages) {
  for (const q of s.qs) assert.ok(q.o[q.a], `${s.id}: answer points to an option`);
  const txt = s.t.join(' ');
  assert.ok(!/correct answer|^questions$/im.test(txt), `${s.id}: the reading text must not contain questions or answer keys`);
  for (const q of s.qs) assert.ok(!txt.includes(q.q), `${s.id}: a question is copied in the text`);
}
const bad = (mut, re) => { const j = structuredClone(raw); mut(j); assert.throws(() => parseMonuments(j), re); };
bad(j => { j.stages = []; }, /stages/);
bad(j => { j.stages[0].questions = []; }, /questions/);
bad(j => { j.stages[0].questions[0].answer = 9; }, /answer/);
bad(j => { j.stages[1].id = j.stages[0].id; }, /duplicate/);
bad(j => { j.stages[1].lat = 'x'; }, /lat/);
bad(j => { j.stages[0].text = []; }, /text/);
console.log(`monuments.json OK – ${stages.length} stages, ${stages.reduce((n, s) => n + s.qs.length, 0)} questions: ${stages.map(s => s.n).join(', ')}`);
