import { q } from './db.js';

const FILM_COLS = `f.*, (SELECT count(*) FROM sequences s WHERE s.film_id = f.id) AS entries`;

export const popularFilms = (limit) =>
  q(`SELECT ${FILM_COLS} FROM films f ORDER BY f.views DESC, entries DESC, f.year LIMIT ?`).all(limit);

export function listFilms({ text = '', sort = 'title', limit = 40, offset = 0 } = {}) {
  const order = { title: 'f.title COLLATE NOCASE', newest: 'f.year DESC, f.title', oldest: 'f.year, f.title', entries: 'entries DESC, f.title' }[sort] || 'f.title COLLATE NOCASE';
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  const where = `f.title LIKE @like ESCAPE '\\' OR f.director LIKE @like ESCAPE '\\' OR f.year = @text`;
  return {
    total: q(`SELECT count(*) n FROM films f WHERE ${where}`).get({ like, text }).n,
    films: q(`SELECT ${FILM_COLS} FROM films f WHERE ${where} ORDER BY ${order} LIMIT @limit OFFSET @offset`).all({ like, text, limit, offset }),
  };
}

export const filmBySlug = (slug) => q(`SELECT ${FILM_COLS} FROM films f WHERE slug = ?`).get(slug);
export const countView = (id) => q('UPDATE films SET views = views + 1 WHERE id = ?').run(id);
export const filmSources = (id) => q('SELECT * FROM sources WHERE film_id = ? ORDER BY type, id').all(id);

/** Attach credits, techniques and sources to sequence rows in three queries, however many rows there are. */
export function hydrate(rows) {
  if (!rows.length) return rows;
  const ids = JSON.stringify(rows.map((r) => r.id));
  const by = new Map(rows.map((r) => [r.id, Object.assign(r, { credits: [], techniques: [], sources: [] })]));
  for (const c of q(`SELECT c.*, st.name studio, st.slug studio_slug FROM credits c LEFT JOIN studios st ON st.id = c.studio_id
      WHERE c.sequence_id IN (SELECT value FROM json_each(?)) ORDER BY c.id`).all(ids)) by.get(c.sequence_id).credits.push(c);
  for (const t of q(`SELECT x.sequence_id, t.id, t.name, t.slug FROM sequence_techniques x JOIN techniques t ON t.id = x.technique_id
      WHERE x.sequence_id IN (SELECT value FROM json_each(?)) ORDER BY t.name`).all(ids)) by.get(t.sequence_id).techniques.push(t);
  for (const s of q(`SELECT * FROM sources WHERE sequence_id IN (SELECT value FROM json_each(?)) ORDER BY id`).all(ids)) by.get(s.sequence_id).sources.push(s);
  for (const r of rows) {
    r.studios = [...new Map(r.credits.filter((c) => c.studio).map((c) => [c.studio_id, { name: c.studio, slug: c.studio_slug }])).values()];
    r.people = r.credits.filter((c) => c.artist);
  }
  return rows;
}

const SEQ = `SELECT s.*, f.title film_title, f.slug film_slug, f.year, f.poster_url, f.poster_credit, f.art_motif, f.art_color
  FROM sequences s JOIN films f ON f.id = s.film_id`;

export const sequencesOfFilm = (id) => hydrate(q(`${SEQ} WHERE s.film_id = ? ORDER BY s.id`).all(id));
export const recentSequences = (n) => hydrate(q(`${SEQ} WHERE s.status <> 'demo' ORDER BY s.created_at DESC, s.id DESC LIMIT ?`).all(n));
export const sequencesByIds = (ids) => {
  const rows = new Map(q(`${SEQ} WHERE s.id IN (SELECT value FROM json_each(?))`).all(JSON.stringify(ids)).map((r) => [r.id, r]));
  return hydrate(ids.map((id) => rows.get(id)).filter(Boolean));
};
export const sequenceBySlug = (film, slug) => hydrate(q(`${SEQ} WHERE f.slug = ? AND s.slug = ?`).all(film, slug))[0];
export const sequenceById = (id) => sequencesByIds([Number(id)])[0];

export const listTechniques = () => q(`SELECT t.*, count(x.sequence_id) entries FROM techniques t
  LEFT JOIN sequence_techniques x ON x.technique_id = t.id GROUP BY t.id ORDER BY t.name`).all();
export const techniqueBySlug = (slug) => q('SELECT * FROM techniques WHERE slug = ?').get(slug);

const STUDIO = `SELECT st.*, count(DISTINCT s.id) entries, count(DISTINCT s.film_id) films
  FROM studios st LEFT JOIN credits c ON c.studio_id = st.id LEFT JOIN sequences s ON s.id = c.sequence_id`;
export function listStudios(text = '') {
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  const rows = q(`${STUDIO} WHERE st.name LIKE @like ESCAPE '\\' OR st.aliases LIKE @like ESCAPE '\\' OR st.description LIKE @like ESCAPE '\\'
    OR EXISTS (SELECT 1 FROM credits c2 JOIN sequences s2 ON s2.id = c2.sequence_id JOIN films f2 ON f2.id = s2.film_id
               WHERE c2.studio_id = st.id AND f2.title LIKE @like ESCAPE '\\')
    GROUP BY st.id ORDER BY st.name COLLATE NOCASE`).all({ like });
  const films = q(`SELECT DISTINCT c.studio_id, f.title, f.slug, f.year FROM credits c JOIN sequences s ON s.id = c.sequence_id
    JOIN films f ON f.id = s.film_id WHERE c.studio_id IS NOT NULL ORDER BY f.year`).all();
  return rows.map((r) => ({ ...r, filmList: films.filter((f) => f.studio_id === r.id) }));
}
export const featuredStudios = (n) => q(`${STUDIO} GROUP BY st.id HAVING entries > 0 ORDER BY films DESC, entries DESC, st.name LIMIT ?`).all(n);
export const studioBySlug = (slug) => q(`${STUDIO} WHERE st.slug = ? GROUP BY st.id`).get(slug);
export const studioSequences = (id) => hydrate(q(`${SEQ} WHERE s.id IN (SELECT sequence_id FROM credits WHERE studio_id = ?) ORDER BY f.year DESC, s.id`).all(id));

export const totals = () => q(`SELECT (SELECT count(*) FROM films) films, (SELECT count(*) FROM sequences) sequences,
  (SELECT count(*) FROM studios) studios, (SELECT count(*) FROM sources) + (SELECT count(DISTINCT source_url) FROM credits) sources`).get();
