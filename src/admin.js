import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { db, q, slugify, uniqueSlug } from './db.js';
import { CLASSIFICATIONS, STATUSES, SOURCE_TYPES, MOTIFS, UPLOAD_DIR } from './config.js';
import { reindex } from './search.js';
import { sequenceById, listTechniques } from './queries.js';
import { adminEnabled, isAdmin, login, logout, sameOrigin } from './auth.js';
import * as view from './views/admin.js';

export const admin = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });

class Invalid extends Error {}
const text = (v, max = 5000) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const need = (v, label, max) => { const t = text(v, max); if (!t) throw new Invalid(`${label} is missing.`); return t; };
const link = (v, label, required = false) => {
  const t = text(v, 2000);
  if (!t && !required) return '';
  if (!t) throw new Invalid(`${label} is missing.`);
  try { if (/^https?:$/.test(new URL(t).protocol)) return t; } catch { /* fall through */ }
  throw new Invalid(`${label} needs to be a full web address starting with https://`);
};
const artwork = (v, label) => (text(v).startsWith('/uploads/') ? text(v) : link(v, label));
const oneOf = (v, options, fallback) => (Object.hasOwn(options, v) ? v : fallback);

admin.use((req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('X-Robots-Tag', 'noindex'); next(); });
admin.use(sameOrigin);
admin.get('/login', (req, res) => (isAdmin(req) ? res.redirect('/admin') : res.send(view.loginPage({ enabled: adminEnabled() }))));
admin.post('/login', (req, res) => {
  if (!adminEnabled()) return res.status(503).send(view.loginPage({ enabled: false }));
  const error = login(req, res);
  return error ? res.status(401).send(view.loginPage({ enabled: true, error })) : res.redirect('/admin');
});
admin.use((req, res, next) => (isAdmin(req) ? next() : res.redirect('/admin/login')));
admin.post('/logout', (req, res) => { logout(res); res.redirect('/admin/login'); });

const flash = (req) => ({ saved: { saved: 'Saved.', added: 'Added.', deleted: 'Deleted.' }[req.query.done], error: undefined });
/** Run a change, refresh the search index and redirect. On bad input, show the reason and keep what was typed. */
const change = (fn, again) => (req, res, next) => {
  try {
    const to = db.transaction(() => fn(req))();
    reindex();
    res.redirect(303, to);
  } catch (e) {
    const known = e instanceof Invalid ? e.message
      : e.code === 'SQLITE_CONSTRAINT_UNIQUE' ? 'Something with that name already exists.'
      : e.code?.startsWith('SQLITE_CONSTRAINT_FOREIGNKEY') || e.code === 'SQLITE_CONSTRAINT_TRIGGER' ? 'This is still used by other records, so it cannot be deleted. Remove its credits first.' : null;
    if (!known) return next(e);
    res.status(400);
    return again(req, res, known);
  }
};

admin.get('/', (req, res) => res.send(view.dashboard({
  ...flash(req),
  films: q('SELECT f.*, (SELECT count(*) FROM sequences s WHERE s.film_id = f.id) entries FROM films f ORDER BY title COLLATE NOCASE').all(),
  review: q(`SELECT s.id, s.title, s.status, f.title film, (SELECT count(*) FROM credits c WHERE c.sequence_id = s.id AND NOT c.verified) open_credits,
      (SELECT count(*) FROM sources x WHERE x.sequence_id = s.id) sources, (SELECT count(*) FROM credits c WHERE c.sequence_id = s.id) credits
    FROM sequences s JOIN films f ON f.id = s.film_id WHERE s.status <> 'verified' OR open_credits > 0 OR sources = 0 ORDER BY s.status = 'verified', f.title, s.id LIMIT 100`).all(),
})));

// Films
const showFilm = (req, res, extra = {}) => {
  const id = Number(req.params.id);
  const film = id ? q('SELECT * FROM films WHERE id = ?').get(id) : {};
  if (!film) return res.status(404).send(view.missing());
  return res.send(view.filmForm({ film: { ...film, ...extra.typed }, motifs: MOTIFS, types: SOURCE_TYPES, ...flash(req), ...extra,
    sequences: id ? q('SELECT id, title, status, classification FROM sequences WHERE film_id = ? ORDER BY id').all(id) : [],
    sources: id ? q('SELECT * FROM sources WHERE film_id = ? ORDER BY id').all(id) : [] }));
};
const readFilm = (b) => {
  const f = {
    title: need(b.title, 'Film title', 200), year: Number.parseInt(b.year, 10), director: text(b.director, 200),
    vfx_supervisor: text(b.vfx_supervisor, 200), vfx_supervisor_source_url: link(b.vfx_supervisor_source_url, 'VFX supervisor source'),
    poster_url: artwork(b.poster_url, 'Poster image address'), poster_credit: text(b.poster_credit, 300),
    art_motif: oneOf(b.art_motif, MOTIFS, ''), art_color: /^#[0-9a-f]{6}$/i.test(b.art_color) ? b.art_color : '',
    synopsis: text(b.synopsis), vfx_overview: text(b.vfx_overview),
  };
  if (!(f.year >= 1888 && f.year <= 2100)) throw new Invalid('Release year needs to be a four-digit year.');
  if (f.vfx_supervisor && !f.vfx_supervisor_source_url) throw new Invalid('Add a source link for the VFX supervisor, or leave the name blank.');
  return f;
};
const receivePoster = async (req, res, next) => {
  upload.single('poster')(req, res, async (err) => {
    try {
      if (err) throw new Invalid(err.code === 'LIMIT_FILE_SIZE' ? 'That image is over 12 MB. Choose a smaller one.' : 'The image could not be uploaded. Try again.');
      if (req.file) {
        if (req.body.poster_rights !== 'yes') throw new Invalid('Tick the box to confirm you have permission to use this artwork.');
        const name = `${crypto.randomUUID()}.webp`;
        try {
          await sharp(req.file.buffer, { limitInputPixels: 60e6 }).rotate().resize({ width: 800, height: 1200, fit: 'cover', withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(UPLOAD_DIR, name));
        } catch { throw new Invalid('That file is not an image this site can read. Use a JPG, PNG or WebP.'); }
        req.body.poster_url = `/uploads/${name}`;
      } else if (req.body.remove_poster) { req.body.poster_url = ''; req.body.poster_credit = ''; }
      next();
    } catch (e) {
      if (!(e instanceof Invalid)) return next(e);
      res.status(400);
      showFilm(req, res, { error: e.message, typed: req.body });
    }
  });
};
const filmAgain = (req, res, error) => showFilm(req, res, { error, typed: req.body });
admin.get('/films/new', (req, res) => showFilm(req, res));
admin.get('/films/:id', (req, res) => showFilm(req, res));
admin.post('/films/new', receivePoster, change((req) => {
  const f = readFilm(req.body);
  f.slug = uniqueSlug(slugify(f.title), (s) => q('SELECT 1 FROM films WHERE slug = ?').get(s));
  const keys = Object.keys(f);
  const { lastInsertRowid } = q(`INSERT INTO films(${keys}) VALUES (${keys.map((k) => `@${k}`)})`).run(f);
  return `/admin/films/${lastInsertRowid}?done=added`;
}, filmAgain));
admin.post('/films/:id', receivePoster, change((req) => {
  const f = readFilm(req.body);
  q(`UPDATE films SET ${Object.keys(f).map((k) => `${k} = @${k}`)}, updated_at = datetime('now') WHERE id = @id`).run({ ...f, id: Number(req.params.id) });
  return `/admin/films/${req.params.id}?done=saved`;
}, filmAgain));
admin.post('/films/:id/delete', change((req) => { q('DELETE FROM films WHERE id = ?').run(req.params.id); return '/admin?done=deleted'; }, filmAgain));

// Sequences
const showSequence = (req, res, extra = {}) => {
  const id = Number(req.params.id);
  const seq = id ? sequenceById(id) : { film_id: Number(req.query.film), classification: 'unknown', status: 'unverified', techniques: [], credits: [], sources: [] };
  if (!seq) return res.status(404).send(view.missing());
  const typed = extra.typed ? { ...extra.typed, techniques: [].concat(extra.typed.technique ?? []).map((t) => ({ id: Number(t) })) } : {};
  return res.send(view.sequenceForm({ seq: { ...seq, ...typed }, ...flash(req), ...extra,
    films: q('SELECT id, title, year FROM films ORDER BY title COLLATE NOCASE').all(), techniques: listTechniques(),
    studios: q('SELECT id, name FROM studios ORDER BY name COLLATE NOCASE').all(), classifications: CLASSIFICATIONS, statuses: STATUSES, types: SOURCE_TYPES }));
};
const sequenceAgain = (req, res, error) => showSequence(req, res, { error, typed: req.body });
const readSequence = (b) => {
  const film_id = Number(b.film_id);
  if (!q('SELECT 1 FROM films WHERE id = ?').get(film_id)) throw new Invalid('Choose which film this sequence belongs to.');
  return { film_id, title: need(b.title, 'Sequence title', 200), description: text(b.description), how_achieved: text(b.how_achieved, 20000),
    classification: oneOf(b.classification, CLASSIFICATIONS, 'unknown'), software: text(b.software, 300), production_notes: text(b.production_notes, 10000), status: oneOf(b.status, STATUSES, 'unverified') };
};
const setTechniques = (id, chosen) => {
  q('DELETE FROM sequence_techniques WHERE sequence_id = ?').run(id);
  for (const t of new Set([].concat(chosen ?? []).map(Number))) if (q('SELECT 1 FROM techniques WHERE id = ?').get(t)) q('INSERT INTO sequence_techniques VALUES (?,?)').run(id, t);
};
const freeSlug = (film, title, self = 0) => uniqueSlug(slugify(title), (s) => q('SELECT 1 FROM sequences WHERE film_id = ? AND slug = ? AND id <> ?').get(film, s, self));
admin.get('/sequences/new', (req, res) => showSequence(req, res));
admin.get('/sequences/:id', (req, res) => showSequence(req, res));
admin.post('/sequences/new', change((req) => {
  const s = readSequence(req.body);
  s.slug = freeSlug(s.film_id, s.title);
  const keys = Object.keys(s);
  const id = Number(q(`INSERT INTO sequences(${keys}) VALUES (${keys.map((k) => `@${k}`)})`).run(s).lastInsertRowid);
  setTechniques(id, req.body.technique);
  return `/admin/sequences/${id}?done=added`;
}, sequenceAgain));
admin.post('/sequences/:id', change((req) => {
  const id = Number(req.params.id);
  const s = readSequence(req.body);
  const old = q('SELECT film_id, slug FROM sequences WHERE id = ?').get(id);
  if (!old) throw new Invalid('That sequence no longer exists.');
  // Keep the public address stable unless a move to another film would clash.
  s.slug = old.film_id === s.film_id ? old.slug : freeSlug(s.film_id, old.slug, id);
  q(`UPDATE sequences SET ${Object.keys(s).map((k) => `${k} = @${k}`)}, updated_at = datetime('now') WHERE id = @id`).run({ ...s, id });
  setTechniques(id, req.body.technique);
  return `/admin/sequences/${id}?done=saved`;
}, sequenceAgain));
admin.post('/sequences/:id/delete', change((req) => {
  const s = q('DELETE FROM sequences WHERE id = ? RETURNING film_id').get(req.params.id);
  return `/admin/films/${s?.film_id}?done=deleted`;
}, sequenceAgain));

// Credits and sources, edited from the page of the record they belong to
const plainSequence = (req, res, error) => showSequence(req, res, { error });
const readCredit = (b) => {
  let studio_id = Number(b.studio_id) || null;
  const fresh = text(b.new_studio, 150);
  if (fresh) {
    studio_id = q('SELECT id FROM studios WHERE name = ? COLLATE NOCASE').get(fresh)?.id
      ?? Number(q('INSERT INTO studios(slug, name) VALUES (?,?)').run(uniqueSlug(slugify(fresh), (s) => q('SELECT 1 FROM studios WHERE slug = ?').get(s)), fresh).lastInsertRowid);
  }
  const artist = text(b.artist, 200);
  if (!studio_id && !artist) throw new Invalid('A credit needs a studio, a person or both.');
  return { studio_id, artist, role: text(b.role, 200), source_url: link(b.source_url, 'The credit’s source link', true), verified: b.verified ? 1 : 0 };
};
admin.post('/sequences/:id/credits', change((req) => {
  q('INSERT INTO credits(sequence_id,studio_id,artist,role,source_url,verified) VALUES (@sid,@studio_id,@artist,@role,@source_url,@verified)').run({ ...readCredit(req.body), sid: Number(req.params.id) });
  return `/admin/sequences/${req.params.id}?done=added#credits`;
}, plainSequence));
admin.post('/sequences/:id/credits/:cid', change((req) => {
  const key = { cid: Number(req.params.cid), sid: Number(req.params.id) };
  if (req.body.action === 'delete') q('DELETE FROM credits WHERE id = @cid AND sequence_id = @sid').run(key);
  else q('UPDATE credits SET studio_id=@studio_id, artist=@artist, role=@role, source_url=@source_url, verified=@verified WHERE id = @cid AND sequence_id = @sid').run({ ...readCredit(req.body), ...key });
  return `/admin/sequences/${req.params.id}?done=${req.body.action === 'delete' ? 'deleted' : 'saved'}#credits`;
}, plainSequence));

const readSource = (b) => ({ title: need(b.title, 'Source title', 300), url: link(b.url, 'Source link', true), type: oneOf(b.type, SOURCE_TYPES, 'article'), notes: text(b.notes, 500) });
for (const [kind, column, again] of [['films', 'film_id', (req, res, error) => showFilm(req, res, { error })], ['sequences', 'sequence_id', plainSequence]]) {
  admin.post(`/${kind}/:id/sources`, change((req) => {
    q(`INSERT INTO sources(${column},title,url,type,notes) VALUES (@owner,@title,@url,@type,@notes)`).run({ ...readSource(req.body), owner: Number(req.params.id) });
    return `/admin/${kind}/${req.params.id}?done=added#sources`;
  }, again));
  admin.post(`/${kind}/:id/sources/:xid`, change((req) => {
    const key = { xid: Number(req.params.xid), owner: Number(req.params.id) };
    if (req.body.action === 'delete') q(`DELETE FROM sources WHERE id = @xid AND ${column} = @owner`).run(key);
    else q(`UPDATE sources SET title=@title, url=@url, type=@type, notes=@notes WHERE id = @xid AND ${column} = @owner`).run({ ...readSource(req.body), ...key });
    return `/admin/${kind}/${req.params.id}?done=${req.body.action === 'delete' ? 'deleted' : 'saved'}#sources`;
  }, again));
}

// Studios and techniques share one simple list-and-form pattern
const simple = {
  studios: { one: 'studio', read: (b) => ({ name: need(b.name, 'Studio name', 150), aliases: text(b.aliases, 300), website: link(b.website, 'Website'), description: text(b.description), logo_url: artwork(b.logo_url, 'Logo address'), logo_credit: text(b.logo_credit, 300) }) },
  techniques: { one: 'technique', read: (b) => ({ name: need(b.name, 'Technique name', 100), description: text(b.description), keywords: text(b.keywords, 500) }) },
};
for (const [table, { one, read }] of Object.entries(simple)) {
  const show = (req, res, extra = {}) => {
    const record = req.params.id ? q(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id) : {};
    if (!record) return res.status(404).send(view.missing());
    return res.send(view.simpleForm({ table, one, record: { ...record, ...extra.typed }, ...flash(req), ...extra }));
  };
  const again = (req, res, error) => show(req, res, { error, typed: req.body });
  admin.get(`/${table}`, (req, res) => res.send(view.simpleList({ table, one, ...flash(req), rows: q(`SELECT * FROM ${table} ORDER BY name COLLATE NOCASE`).all() })));
  admin.get(`/${table}/new`, (req, res) => show(req, res));
  admin.get(`/${table}/:id`, (req, res) => show(req, res));
  admin.post(`/${table}/new`, change((req) => {
    const r = read(req.body);
    r.slug = uniqueSlug(slugify(r.name), (s) => q(`SELECT 1 FROM ${table} WHERE slug = ?`).get(s));
    const keys = Object.keys(r);
    q(`INSERT INTO ${table}(${keys}) VALUES (${keys.map((k) => `@${k}`)})`).run(r);
    return `/admin/${table}?done=added`;
  }, again));
  admin.post(`/${table}/:id`, change((req) => {
    const r = read(req.body);
    q(`UPDATE ${table} SET ${Object.keys(r).map((k) => `${k} = @${k}`)} WHERE id = @id`).run({ ...r, id: Number(req.params.id) });
    return `/admin/${table}/${req.params.id}?done=saved`;
  }, again));
  admin.post(`/${table}/:id/delete`, change((req) => { q(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id); return `/admin/${table}?done=deleted`; }, (req, res, error) => show(req, res, { error })));
}
admin.use((req, res) => res.status(404).send(view.missing()));
