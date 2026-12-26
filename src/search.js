import { db, q } from './db.js';
import { CLASSIFICATIONS } from './config.js';
import { sequencesByIds } from './queries.js';

// Question words and filler, so "Who created the dinosaurs in Jurassic Park?" searches for "dinosaurs jurassic park".
const STOP = new Set(`a an and are as at be been by can did do does done for from had has have how i in into is it its made make making
  me my of on or shot shots scene scenes sequence sequences film films movie movies show some that the their them there they this to used using was were what when
  where which who whom why with work worked working would create created creating creation achieve achieved find tell about particular studio studios
  artist artists combination vfx visual effect effects`.split(/\s+/));

// Words people type → words the archive uses. Each alternative is tried as well as the original.
const SYNONYMS = {
  trex: ['t rex'], rex: ['tyrannosaurus'], tyrannosaurus: ['rex'], computer: ['cgi'], cg: ['cgi'], digital: ['cgi'], cgi: ['digital'],
  mocap: ['motion capture'], models: ['miniature'], model: ['miniature'], hologram: ['joi'], corridor: ['hallway'], hallway: ['corridor'],
  sandstorm: ['storm'], deaging: ['de aging'], crowd: ['crowds'], explosion: ['destruction'], raptor: ['velociraptor'],
  hovercar: ['spinner'], navi: ['na vi'], stopmotion: ['stop motion'], city: ['cityscape'],
};

export const tokens = (text) => (String(text).normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().match(/[a-z0-9]+/g) || []).slice(0, 16);
const quote = (t) => `"${t}"`;

export function reindex() {
  db.transaction(() => {
    db.exec('DELETE FROM search; DELETE FROM search_words;');
    const strip = (s) => String(s ?? '').replace(/['’]/g, '');
    const insert = q('INSERT INTO search(rowid, film, title, people, studios, techniques, body) VALUES (?,?,?,?,?,?,?)');
    const words = new Map();
    for (const r of q(`SELECT s.*, f.title film, f.year, f.director, f.vfx_supervisor,
        (SELECT group_concat(artist || ' ' || role, ' ') FROM credits WHERE sequence_id = s.id) people,
        (SELECT group_concat(st.name || ' ' || st.aliases, ' ') FROM credits c JOIN studios st ON st.id = c.studio_id WHERE c.sequence_id = s.id) studios,
        (SELECT group_concat(t.name || ' ' || t.keywords, ' ') FROM sequence_techniques x JOIN techniques t ON t.id = x.technique_id WHERE x.sequence_id = s.id) techniques
      FROM sequences s JOIN films f ON f.id = s.film_id`).all()) {
      const kind = r.classification === 'unknown' ? '' : CLASSIFICATIONS[r.classification];
      const row = [`${r.film} ${r.year}`, r.title, `${r.people ?? ''} ${r.vfx_supervisor} ${r.director}`, r.studios,
        `${r.techniques ?? ''} ${kind}`, `${r.description} ${r.how_achieved} ${r.software} ${r.production_notes}`].map(strip);
      insert.run(r.id, ...row);
      for (const w of tokensAll(row.join(' '))) if (w.length > 3) words.set(w, (words.get(w) || 0) + 1);
    }
    const add = q('INSERT INTO search_words VALUES (?,?)');
    for (const [w, n] of words) add.run(w, n);
  })();
}
const tokensAll = (text) => String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];

/** Edit distance counting a swapped pair of letters as one edit; gives up beyond `max`. */
export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    [prev2, prev] = [prev, row];
  }
  return prev[b.length];
}

const hasMatch = (word) => q('SELECT 1 FROM search WHERE search MATCH ? LIMIT 1').get(quote(word))
  || q('SELECT 1 FROM search_words WHERE word >= ? AND word < ? LIMIT 1').get(word, `${word}\uffff`)
  || (SYNONYMS[word] || []).some((s) => q('SELECT 1 FROM search WHERE search MATCH ? LIMIT 1').get(quote(s)));

function correct(word) {
  if (word.length < 4 || hasMatch(word)) return word;
  const max = word.length > 7 ? 2 : 1;
  let best = word, bestD = max + 1, bestN = 0;
  for (const { word: w, uses } of q('SELECT * FROM search_words WHERE length(word) BETWEEN ? AND ?').iterate(word.length - max, word.length + max)) {
    const d = distance(word, w, max);
    if (d < bestD || (d === bestD && d <= max && uses > bestN)) [best, bestD, bestN] = [w, d, uses];
  }
  return best;
}

const clause = (word) => {
  const alts = [`${quote(word)}*`, ...(SYNONYMS[word] || []).map(quote)];
  return alts.length > 1 ? `(${alts.join(' OR ')})` : alts[0];
};

// Best match first, with demonstration placeholders always last.
const run = (match) => q(`SELECT s.id FROM search JOIN sequences s ON s.id = search.rowid WHERE search MATCH ?
  ORDER BY s.status = 'demo', bm25(search, 8, 20, 5, 6, 2, 1) LIMIT 5000`).all(match).map((r) => r.id);

/** Ranked sequence ids for a text query, plus how the query was interpreted. */
export function match(text) {
  const all = tokens(text);
  if (!all.length) return { ids: q(`SELECT id FROM sequences ORDER BY status = 'demo', created_at DESC, id DESC`).all().map((r) => r.id), mode: 'all' };
  const useful = all.filter((t) => !STOP.has(t));
  const typed = useful.length ? useful : all;
  const words = typed.map(correct);
  const corrected = words.some((w, i) => w !== typed[i]) ? words.join(' ') : null;
  let ids = run(words.map(clause).join(' AND '));
  if (ids.length) return { ids, mode: 'exact', corrected };
  if (words.length > 1) ids = run(words.map(clause).join(' OR '));
  return { ids, mode: ids.length ? 'partial' : 'none', corrected };
}

const list = (v) => [].concat(v ?? []).map(String).filter(Boolean).slice(0, 30);
export function readFilters(query) {
  return { film: list(query.film), year: list(query.year), technique: list(query.technique), studio: list(query.studio), type: list(query.type) };
}

export const PAGE_SIZE = 20;

/**
 * Search with facets. Options inside one filter widen the results (OR); separate filters narrow them (AND).
 * Each option's count shows what choosing it would return given the other filters.
 */
export function search({ text = '', filters = {}, page = 1, locked = {} }) {
  const found = match(text);
  const idJson = JSON.stringify(found.ids);
  const facts = new Map(q(`SELECT s.id, s.classification type, f.slug film, f.title film_label, f.year FROM sequences s JOIN films f ON f.id = s.film_id
    WHERE s.id IN (SELECT value FROM json_each(?))`).all(idJson).map((r) => [r.id, {
    type: [[r.type, CLASSIFICATIONS[r.type]]], film: [[r.film, r.film_label]], year: [[String(r.year), String(r.year)]], technique: [], studio: [],
  }]));
  for (const r of q(`SELECT x.sequence_id id, t.slug, t.name FROM sequence_techniques x JOIN techniques t ON t.id = x.technique_id
    WHERE x.sequence_id IN (SELECT value FROM json_each(?))`).all(idJson)) facts.get(r.id).technique.push([r.slug, r.name]);
  for (const r of q(`SELECT DISTINCT c.sequence_id id, st.slug, st.name FROM credits c JOIN studios st ON st.id = c.studio_id
    WHERE c.sequence_id IN (SELECT value FROM json_each(?))`).all(idJson)) facts.get(r.id).studio.push([r.slug, r.name]);

  const passes = (fact, name, wanted) => !wanted?.length || fact[name].some(([slug]) => wanted.includes(slug));
  const base = found.ids.filter((id) => facts.has(id) && Object.entries(locked).every(([k, v]) => passes(facts.get(id), k, [v])));
  const names = ['type', 'technique', 'studio', 'film', 'year'];
  const kept = base.filter((id) => names.every((n) => passes(facts.get(id), n, filters[n])));

  const facets = {};
  for (const name of names) {
    if (locked[name]) continue;
    const options = new Map();
    for (const id of base) for (const [slug, label] of facts.get(id)[name]) if (!options.has(slug)) options.set(slug, { slug, label, count: 0 });
    for (const id of base) {
      if (!names.every((n) => n === name || passes(facts.get(id), n, filters[n]))) continue;
      for (const [slug] of facts.get(id)[name]) options.get(slug).count++;
    }
    for (const slug of filters[name] || []) if (!options.has(slug)) options.set(slug, { slug, label: slug.replace(/-/g, ' '), count: 0 });
    facets[name] = [...options.values()].map((o) => ({ ...o, on: (filters[name] || []).includes(o.slug) }))
      .sort((a, b) => (name === 'year' ? b.slug - a.slug : b.count - a.count || a.label.localeCompare(b.label)));
  }
  const pages = Math.max(1, Math.ceil(kept.length / PAGE_SIZE));
  page = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), pages);
  return {
    ...found, total: kept.length, beforeFilters: base.length, facets, page, pages,
    results: sequencesByIds(kept.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)),
  };
}

/** Quick jump list for the search box: matching films, studios, techniques and sequences. */
export function suggest(text) {
  const words = tokens(text).filter((t) => !STOP.has(t) || tokens(text).length === 1);
  if (!words.length) return [];
  const starts = (name) => {
    const parts = tokens(name);
    return words.every((w) => parts.some((p) => p.startsWith(w)));
  };
  const pick = (rows, n) => rows.filter((r) => starts(r.match)).slice(0, n);
  const films = pick(q(`SELECT title label, title || ' ' || year AS "match", year detail, '/films/' || slug url FROM films ORDER BY views DESC`).all(), 3);
  const studios = pick(q(`SELECT name label, name || ' ' || aliases AS "match", 'VFX studio' detail, '/studios/' || slug url FROM studios ORDER BY name`).all(), 2);
  const techniques = pick(q(`SELECT name label, name || ' ' || keywords AS "match", 'Technique' detail, '/techniques/' || slug url FROM techniques ORDER BY name`).all(), 2);
  const { ids } = match(text);
  const sequences = sequencesByIds(ids.slice(0, 5)).map((s) => ({ label: s.title, detail: s.film_title, url: `/films/${s.film_slug}/${s.slug}` }));
  return [...films, ...studios, ...techniques, ...sequences].slice(0, 9).map(({ label, detail, url }) => ({ label, detail: String(detail), url }));
}
