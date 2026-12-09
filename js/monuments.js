/* Reads and checks the monuments data file (data/monuments.json).
   Each stage: id, city, lat, lng, name, hint, info, question, options[], answer (index of the right option). */
export function parseMonuments(j) {
 if (!j || !Array.isArray(j.stages) || !j.stages.length) throw new Error('"stages" must be a non-empty list');
 const ids = new Set();
 const stages = j.stages.map((s, i) => {
  const where = `stage #${i + 1}`;
  for (const k of ['id', 'name', 'city', 'hint', 'info', 'question']) if (typeof s[k] !== 'string' || !s[k].trim()) throw new Error(`${where}: "${k}" is missing`);
  if (!/^[a-zA-Z0-9_-]+$/.test(s.id)) throw new Error(`${where}: "id" may contain only letters, digits, - and _`);
  if (ids.has(s.id)) throw new Error(`${where}: duplicate id "${s.id}"`); ids.add(s.id);
  if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng) || Math.abs(s.lat) > 90 || Math.abs(s.lng) > 180) throw new Error(`${where}: invalid "lat"/"lng"`);
  if (!Array.isArray(s.options) || s.options.length < 2) throw new Error(`${where}: "options" needs at least 2 answers`);
  if (!Number.isInteger(s.answer) || s.answer < 0 || s.answer >= s.options.length) throw new Error(`${where}: "answer" must be the index (0, 1, 2…) of the right option`);
  if (s.radius !== undefined && !(Number.isFinite(s.radius) && s.radius > 0)) throw new Error(`${where}: "radius" must be a number of meters`);
  return { id: s.id, r: s.radius, ll: [s.lat, s.lng], c: s.city, n: s.name, h: s.hint, i: s.info, q: s.question, o: s.options.map(String), a: s.answer };
 });
 const ok = v => Number.isFinite(v) && v > 0;
 return { stages, arrive: ok(j.arriveMeters) ? j.arriveMeters : 150, minutes: ok(j.durationMinutes) ? Math.min(j.durationMinutes, 600) : 60 };
}
