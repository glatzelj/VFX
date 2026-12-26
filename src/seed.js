import { pathToFileURL } from 'node:url';
import { db, q, slugify } from './db.js';
import { reindex } from './search.js';
import * as data from './seed-data.js';

/** Fill an empty database with the starting films. Never touches a database that already has content. */
export function seedIfEmpty() {
  if (q('SELECT (SELECT count(*) FROM films) + (SELECT count(*) FROM studios) + (SELECT count(*) FROM techniques) n').get().n) return false;
  db.transaction(() => {
    const id = (r) => Number(r.lastInsertRowid);
    const techniques = new Map(data.techniques.map(([name, description, keywords]) =>
      [name, id(q('INSERT INTO techniques(slug,name,description,keywords) VALUES (?,?,?,?)').run(slugify(name), name, description, keywords))]));
    const studios = new Map(data.studios.map(([name, aliases, website, description]) =>
      [name, id(q('INSERT INTO studios(slug,name,aliases,website,description) VALUES (?,?,?,?,?)').run(slugify(name), name, aliases, website, description))]));
    const find = (map, name) => { if (!map.has(name)) throw new Error(`Seed data names something undefined: ${name}`); return map.get(name); };
    const source = q('INSERT INTO sources(film_id,sequence_id,title,url,type,notes) VALUES (?,?,?,?,?,?)');
    let minute = 0;
    // Interleave films so "recently added" shows a spread rather than one film.
    const queue = [];
    for (const f of data.films) {
      const filmId = id(q(`INSERT INTO films(slug,title,year,director,vfx_supervisor,vfx_supervisor_source_url,art_motif,art_color,synopsis,vfx_overview)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).run(slugify(f.title), f.title, f.year, f.director, f.vfx_supervisor, f.vfx_supervisor_source_url, f.art_motif, f.art_color, f.synopsis, f.vfx_overview));
      for (const s of f.sources) source.run(filmId, null, s.title, s.url, s.type, s.notes);
      f.sequences.forEach((s, i) => queue.push({ s, i, filmId }));
    }
    for (const { s, filmId, i } of queue) {
      const seqId = id(q(`INSERT INTO sequences(film_id,slug,title,description,how_achieved,classification,software,production_notes,status,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,datetime('now', ?))`).run(filmId, slugify(s.title), s.title, s.description, s.how_achieved, s.classification,
        s.software || '', s.production_notes || '', s.status, `-${i * 100 + minute++} minutes`));
      for (const t of s.techniques) q('INSERT INTO sequence_techniques VALUES (?,?)').run(seqId, find(techniques, t));
      for (const c of s.credits) q('INSERT INTO credits(sequence_id,studio_id,artist,role,source_url,verified) VALUES (?,?,?,?,?,?)')
        .run(seqId, c.studio ? find(studios, c.studio) : null, c.artist, c.role, c.source_url, Number(c.verified));
      for (const x of s.sources) source.run(null, seqId, x.title, x.url, x.type, x.notes);
    }
  })();
  reindex();
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(seedIfEmpty() ? 'Added the starting films.' : 'The database already has content, so nothing was changed.');
}
