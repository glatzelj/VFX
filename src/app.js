import path from 'node:path';
import express from 'express';
import compression from 'compression';
import { ROOT, UPLOAD_DIR, SITE_URL } from './config.js';
import * as data from './queries.js';
import { search, suggest, readFilters } from './search.js';
import { artSvg } from './art.js';
import { q } from './db.js';
import { admin } from './admin.js';
import * as pages from './views/pages.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // One reverse proxy (Render, Fly, Railway, Nginx) may sit in front of the site.
  app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : 'loopback');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data: blob:; style-src 'self'; script-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
    next();
  });
  app.use(compression());
  app.use('/static', express.static(path.join(ROOT, 'public'), { maxAge: '1h' }));
  app.use('/static/fonts', express.static(path.join(ROOT, 'public/fonts'), { maxAge: '1y', immutable: true }));
  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '1y', immutable: true }));
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));

  const one = (v) => String([].concat(v ?? '')[0]).slice(0, 200).trim();
  const missing = (res, what) => res.status(404).send(pages.errorPage({ code: 404, title: `${what} not found`, message: 'It may have been renamed or removed. Search the archive to find it.' }));

  app.get('/', (req, res) => res.send(pages.home({
    films: data.popularFilms(10), recent: data.recentSequences(7), techniques: data.listTechniques().filter((t) => t.entries), studios: data.featuredStudios(8), totals: data.totals(),
  })));
  app.get('/search', (req, res) => {
    const text = one(req.query.q), filters = readFilters(req.query);
    res.send(pages.searchPage({ text, filters, found: search({ text, filters, page: one(req.query.page) }) }));
  });
  app.get('/api/suggest', (req, res) => res.set('Cache-Control', 'public, max-age=60').json(suggest(one(req.query.q))));

  app.get('/films', (req, res) => {
    const size = 40, text = one(req.query.q), sort = one(req.query.sort) || 'title';
    const { total } = data.listFilms({ text, sort, limit: 1 });
    const count = Math.max(1, Math.ceil(total / size));
    const page = Math.min(Math.max(1, parseInt(one(req.query.page), 10) || 1), count);
    res.send(pages.filmsPage({ total, text, sort, page, pages: count, ...data.listFilms({ text, sort, limit: size, offset: (page - 1) * size }) }));
  });
  app.get('/films/:film', (req, res) => {
    const film = data.filmBySlug(req.params.film);
    if (!film) return missing(res, 'Film');
    data.countView(film.id);
    return res.send(pages.filmPage({ film, sequences: data.sequencesOfFilm(film.id), sources: data.filmSources(film.id) }));
  });
  app.get('/films/:film/:sequence', (req, res) => {
    const s = data.sequenceBySlug(req.params.film, req.params.sequence);
    if (!s) return missing(res, 'Sequence');
    return res.send(pages.sequencePage({ s, siblings: data.sequencesOfFilm(s.film_id).filter((x) => x.id !== s.id) }));
  });

  app.get('/techniques', (req, res) => res.send(pages.techniquesPage(data.listTechniques())));
  app.get('/techniques/:slug', (req, res) => {
    const technique = data.techniqueBySlug(req.params.slug);
    if (!technique) return missing(res, 'Technique');
    const text = one(req.query.q), filters = { ...readFilters(req.query), technique: [] };
    return res.send(pages.techniquePage({ technique, text, filters, found: search({ text, filters, page: one(req.query.page), locked: { technique: technique.slug } }) }));
  });
  app.get('/studios', (req, res) => { const text = one(req.query.q); res.send(pages.studiosPage({ text, studios: data.listStudios(text) })); });
  app.get('/studios/:slug', (req, res) => {
    const studio = data.studioBySlug(req.params.slug);
    return studio ? res.send(pages.studioPage({ studio, sequences: data.studioSequences(studio.id) })) : missing(res, 'Studio');
  });
  app.get('/about', (req, res) => res.send(pages.aboutPage()));

  app.get('/art/:slug.svg', (req, res) => {
    const film = q('SELECT slug, title, art_motif, art_color FROM films WHERE slug = ?').get(req.params.slug) || { slug: req.params.slug };
    res.type('image/svg+xml').set('Cache-Control', 'public, max-age=604800').send(artSvg(film));
  });
  app.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${SITE_URL}/sitemap.xml\n`));
  app.get('/sitemap.xml', (req, res) => {
    const urls = ['/', '/films', '/techniques', '/studios', '/about',
      ...q("SELECT '/films/' || slug u FROM films").all().map((r) => r.u),
      ...q("SELECT '/films/' || f.slug || '/' || s.slug u FROM sequences s JOIN films f ON f.id = s.film_id WHERE s.status <> 'demo'").all().map((r) => r.u),
      ...q("SELECT '/techniques/' || slug u FROM techniques").all().map((r) => r.u), ...q("SELECT '/studios/' || slug u FROM studios").all().map((r) => r.u)];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${SITE_URL}${u}</loc></url>`).join('')}</urlset>`);
  });

  app.use('/admin', admin);
  app.use((req, res) => missing(res, 'Page'));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    const bad = err.status >= 400 && err.status < 500;
    if (!bad) console.error(err);
    if (res.headersSent) return res.end();
    return res.status(bad ? err.status : 500).send(pages.errorPage({ code: err.status || 500, title: bad ? 'That request did not work' : 'Something went wrong on our side', message: bad ? 'Check the address and try again.' : 'The page could not be loaded. Try again in a moment.' }));
  });
  return app;
}
