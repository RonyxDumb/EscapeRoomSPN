/* Reads and checks the monuments data file (data/monuments.json).
   Each stage: id, city, name, hint, text[] (paragraphs; "## " = heading),
   questions[] { question, options[], answer (index of the right option: 0 = first) },
   and optionally lat, lng (no coordinates = no walking needed) and radius (meters). */
export function parseMonuments(j) {
 if (!j || !Array.isArray(j.stages) || !j.stages.length) throw new Error('"stages" must be a non-empty list');
 const ids = new Set();
 const stages = j.stages.map((s, i) => {
  const where = `stage #${i + 1}`;
  for (const k of ['id', 'name', 'city', 'hint']) if (typeof s[k] !== 'string' || !s[k].trim()) throw new Error(`${where}: "${k}" is missing`);
  if (!/^[a-zA-Z0-9_-]+$/.test(s.id)) throw new Error(`${where}: "id" may contain only letters, digits, - and _`);
  if (ids.has(s.id)) throw new Error(`${where}: duplicate id "${s.id}"`); ids.add(s.id);
  const hasLoc = s.lat !== undefined || s.lng !== undefined;
  if (hasLoc && (!Number.isFinite(s.lat) || !Number.isFinite(s.lng) || Math.abs(s.lat) > 90 || Math.abs(s.lng) > 180)) throw new Error(`${where}: invalid "lat"/"lng"`);
  if (s.radius !== undefined && !(Number.isFinite(s.radius) && s.radius > 0)) throw new Error(`${where}: "radius" must be a number of meters`);
  if (!Array.isArray(s.text) || !s.text.length || s.text.some(p => typeof p !== 'string')) throw new Error(`${where}: "text" must be a list of paragraphs`);
  if (!Array.isArray(s.questions) || !s.questions.length) throw new Error(`${where}: "questions" needs at least 1 question`);
  const qs = s.questions.map((q, k) => {
   const w = `${where}, question ${k + 1}`;
   if (typeof q.question !== 'string' || !q.question.trim()) throw new Error(`${w}: "question" is missing`);
   if (!Array.isArray(q.options) || q.options.length < 2) throw new Error(`${w}: "options" needs at least 2 answers`);
   if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) throw new Error(`${w}: "answer" must be the index (0, 1, 2…) of the right option`);
   return { q: q.question, o: q.options.map(String), a: q.answer };
  });
  return { id: s.id, r: s.radius, ll: hasLoc ? [s.lat, s.lng] : null, c: s.city, n: s.name, h: s.hint, t: s.text, qs };
 });
 const ok = v => Number.isFinite(v) && v > 0;
 return { stages, arrive: ok(j.arriveMeters) ? j.arriveMeters : 80, minutes: ok(j.durationMinutes) ? Math.min(j.durationMinutes, 600) : 60 };
}
