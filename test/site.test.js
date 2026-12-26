import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vfx-test-'));
process.env.ADMIN_PASSWORD = 'test-password-123';
const { createApp } = await import('../src/app.js');
const { seedIfEmpty } = await import('../src/seed.js');
const { search, distance } = await import('../src/search.js');
const { db } = await import('../src/db.js');
seedIfEmpty();

let server, base, cookie;
before(async () => { server = createApp().listen(0); await new Promise((r) => server.once('listening', r)); base = `http://localhost:${server.address().port}`; });
after(() => { server.close(); server.closeAllConnections(); db.close(); fs.rmSync(process.env.DATA_DIR, { recursive: true }); });

const get = (url) => fetch(base + url, { headers: { cookie: cookie || '' }, redirect: 'manual' });
const post = (url, body, headers = {}) => fetch(base + url, { method: 'POST', redirect: 'manual', headers: { origin: base, cookie: cookie || '', ...headers }, body: body instanceof FormData ? body : new URLSearchParams(body) });
const titles = (text, filters = {}) => search({ text, filters }).results.map((r) => r.title);

test('search answers the questions people ask', () => {
  assert.equal(titles('Who created the dinosaurs in Jurassic Park?')[0], 'Dinosaur animation: from go motion to digital');
  assert.deepEqual(titles('Which studio worked on Rachael in Blade Runner 2049?'), ['Rachael returns']);
  assert.equal(titles('t-rex')[0], 'T. rex paddock attack');
  assert.ok(titles('ILM').includes('Gallimimus stampede'));
  assert.ok(titles('Weta Digital').includes('Pandora’s jungle'));
  assert.ok(titles('Eric Armstrong').includes('Gallimimus stampede'));
});
test('search corrects spelling and reports no match', () => {
  const typo = search({ text: 'jurasic prak' });
  assert.equal(typo.corrected, 'jurassic park');
  assert.ok(typo.total > 0);
  assert.equal(search({ text: 'zzzqqq' }).total, 0);
  assert.equal(distance('prak', 'park', 1), 1);
});
test('search survives hostile input', () => {
  for (const t of ['"', '*', 'a OR', 'NEAR(', "'; DROP TABLE films;--", '(((', '-', 'film:x', '日本']) assert.doesNotThrow(() => search({ text: t }));
});
test('filters: OR inside a facet, AND across facets, with correct counts', () => {
  const all = search({ filters: {} });
  const n = (slug) => all.facets.type.find((f) => f.slug === slug).count;
  assert.equal(search({ filters: { type: ['cgi', 'practical'] } }).total, n('cgi') + n('practical'));
  const both = search({ filters: { type: ['practical'], film: ['inception'] } });
  assert.ok(both.total && both.results.every((r) => r.classification === 'practical' && r.film_slug === 'inception'));
  assert.equal(search({ filters: { type: ['practical'], film: ['avatar'] } }).total, 0);
});
test('every credit has a source, and only sourced supervisors are stored', () => {
  assert.equal(db.prepare("SELECT count(*) n FROM credits WHERE source_url NOT LIKE 'http%'").get().n, 0);
  assert.throws(() => db.prepare("INSERT INTO credits(sequence_id, artist, source_url) VALUES (1, 'Someone', '')").run());
});
test('every internal link on the public site works', async () => {
  const seen = new Set(['/']), queue = ['/'];
  while (queue.length) {
    const url = queue.shift(), res = await get(url);
    assert.ok(res.status === 200 || url.startsWith('/admin'), `${url} returned ${res.status}`);
    if (!res.headers.get('content-type')?.includes('html')) continue;
    for (const [, href] of (await res.text()).matchAll(/(?:href|src)="(\/[^"#]*)"/g)) {
      const link = href.replace(/&amp;/g, '&');
      if (!seen.has(link)) { seen.add(link); queue.push(link); }
    }
  }
  assert.ok(seen.size > 60);
  assert.equal((await get('/films/nope')).status, 404);
});
test('admin needs a password and rejects other sites', async () => {
  assert.equal((await get('/admin')).headers.get('location'), '/admin/login');
  assert.equal((await post('/admin/films/new', { title: 'X', year: 2000 })).headers.get('location'), '/admin/login');
  assert.equal((await post('/admin/login', { password: 'wrong' })).status, 401);
  assert.equal((await post('/admin/login', { password: 'test-password-123' }, { origin: 'https://evil.example' })).status, 403);
  const ok = await post('/admin/login', { password: 'test-password-123' });
  cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await get('/admin')).status, 200);
});
test('an editor can add, credit, verify, search and delete without code', async () => {
  const { default: sharp } = await import('sharp');
  const png = await sharp({ create: { width: 900, height: 1350, channels: 3, background: '#345' } }).png().toBuffer();
  const form = (rights) => { const f = new FormData(); f.set('title', '<b>Test & Film</b>'); f.set('year', '1999'); f.set('poster', new Blob([png], { type: 'image/png' }), 'p.png'); if (rights) f.set('poster_rights', 'yes'); return f; };
  assert.equal((await post('/admin/films/new', form(false))).status, 400);
  const film = (await post('/admin/films/new', form(true))).headers.get('location').match(/films\/(\d+)/)[1];
  const row = db.prepare('SELECT * FROM films WHERE id = ?').get(film);
  assert.match(row.poster_url, /^\/uploads\/.+\.webp$/);
  assert.equal((await get(row.poster_url)).status, 200);

  const noSource = await post(`/admin/films/${film}`, { title: 'T', year: 1999, vfx_supervisor: 'Nobody' });
  assert.equal(noSource.status, 400);
  assert.match(await noSource.text(), /Add a source link/);

  const loc = (await post('/admin/sequences/new', { film_id: film, title: 'Zeppelin crash', classification: 'practical', status: 'unverified', technique: '1' })).headers.get('location');
  const id = loc.match(/sequences\/(\d+)/)[1];
  assert.equal((await post(`/admin/sequences/${id}/credits`, { artist: 'Jo Smith' })).status, 400);
  assert.equal((await post(`/admin/sequences/${id}/credits`, { artist: 'Jo Smith', source_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await post(`/admin/sequences/${id}/credits`, { new_studio: 'Tiny Models', artist: 'Jo Smith', source_url: 'https://example.com/a', verified: '1' })).status, 303);
  assert.equal((await post(`/admin/sequences/${id}/sources`, { title: 'Interview', url: 'https://example.com/a', type: 'interview' })).status, 303);
  assert.deepEqual(titles('zeppelin'), ['Zeppelin crash']);
  assert.deepEqual(titles('Tiny Models'), ['Zeppelin crash']);

  const page = await (await get(`/films/${row.slug}`)).text();
  assert.ok(page.includes('&lt;b&gt;Test &amp; Film') && !page.includes('<b>Test'));
  const studio = db.prepare("SELECT id FROM studios WHERE name = 'Tiny Models'").get().id;
  assert.equal((await post(`/admin/studios/${studio}/delete`, {})).status, 400, 'a studio in use is protected');
  assert.equal((await post(`/admin/films/${film}/delete`, {})).status, 303);
  assert.deepEqual(titles('zeppelin'), []);
});
