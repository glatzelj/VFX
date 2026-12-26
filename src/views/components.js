import { html, raw, paragraphs, safeUrl, host, plural } from './html.js';
import { CLASSIFICATIONS, STATUSES, SOURCE_TYPES, SITE_NAME, SITE_URL } from '../config.js';
import { artFor } from '../art.js';

export const TBD = html`<span class="tbd">Not yet documented</span>`;

export function layout({ title, description, path = '/', body, robots, jsonLd, image, bodyClass = '', section = '' }) {
  const full = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME}: discover how movie magic is made`;
  const desc = String(description || 'Explore the visual effects, studios, artists and techniques behind iconic moments in cinema.').slice(0, 200);
  const nav = [['Films', '/films'], ['Techniques', '/techniques'], ['Studios', '/studios'], ['About', '/about']];
  return '<!doctype html>' + html`<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${full}</title>
<meta name="description" content="${desc}">
${robots && html`<meta name="robots" content="${robots}">`}
<link rel="canonical" href="${SITE_URL}${path}">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title || SITE_NAME}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${SITE_URL}${path}">
${image && html`<meta property="og:image" content="${image.startsWith('/') ? SITE_URL + image : image}">`}
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#151412">
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/static/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static/css/site.css">
${jsonLd && raw(`<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`)}
<script src="/static/js/site.js" defer></script>
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-head">
  <a class="brand" href="/">${SITE_NAME}</a>
  ${bodyClass !== 'home' && section !== 'search' && searchBox({ compact: true })}
  <nav aria-label="Main">${nav.map(([label, url]) => html`<a href="${url}" ${section === url && raw('aria-current="page"')}>${label}</a>`)}</nav>
</header>
<main id="main">${body}</main>
<footer class="site-foot">
  <p><strong>${SITE_NAME}</strong> links to original breakdowns, interviews and articles. It never rehosts them.</p>
  <nav aria-label="Footer"><a href="/films">Films</a><a href="/techniques">Techniques</a><a href="/studios">Studios</a><a href="/about">Sourcing and artwork</a><a href="/admin">Admin</a></nav>
</footer>
</body>
</html>`;
}

export const searchBox = ({ value = '', compact = false, autofocus = false } = {}) => html`
<form class="searchbox ${compact && 'searchbox-compact'}" action="/search" role="search" data-suggest>
  <label class="vh" for="${compact ? 'q-head' : 'q'}">Search the archive</label>
  <input id="${compact ? 'q-head' : 'q'}" name="q" type="search" value="${value}" autocomplete="off" enterkeyhint="search" maxlength="200" ${autofocus && raw('autofocus')}
    placeholder="${compact ? 'Search the archive' : 'Search a film, scene, VFX studio or technique…'}">
  <button type="submit">Search</button>
</form>`;

export function poster(film, { eager = false, size = '' } = {}) {
  const slug = film.film_slug || film.slug;
  const title = film.film_title || film.title;
  const url = safeUrl(film.poster_url);
  const loading = eager ? 'eager' : 'lazy';
  if (url) return html`<span class="poster ${size}"><img src="${url}" alt="Poster for ${title}" width="400" height="600" loading="${loading}" decoding="async"></span>`;
  const art = artFor({ ...film, slug });
  return html`<span class="poster art ink-${art.ink} ${size}"><img src="/art/${slug}.svg?v=${art.motif}${art.color.slice(1)}" alt="" width="400" height="600" loading="${loading}" decoding="async"><span class="art-title ${title.length > 14 && 'long'}" aria-hidden="true">${title}</span></span>`;
}

export const filmTile = (film, i = 0) => html`<li><a class="tile" href="/films/${film.slug}">
  ${poster(film, { eager: i < 5 })}
  <span class="tile-title">${film.title}</span>
  <span class="tile-meta"><span>${film.year}</span><span>${plural(film.entries, 'VFX entry', 'VFX entries')}</span></span>
</a></li>`;

/** Solid disc = physical, open ring = digital, half = both. Always shown with its word. */
export const kind = (c) => html`<span class="kind kind-${c}">${c === 'unknown' ? 'Not documented' : CLASSIFICATIONS[c]}</span>`;
export const status = (s) => html`<span class="status status-${s}" title="${STATUSES[s].help}">${STATUSES[s].label}</span>`;

export const join = (items, sep = ', ') => items.map((x, i) => html`${i ? sep : ''}${x}`);
export const studioLinks = (seq) => (seq.studios.length ? join(seq.studios.map((s) => html`<a href="/studios/${s.slug}">${s.name}</a>`)) : TBD);
export const techniqueLinks = (seq) => (seq.techniques.length ? join(seq.techniques.map((t) => html`<a href="/techniques/${t.slug}">${t.name}</a>`)) : TBD);
const names = (seq) => [...new Set(seq.people.map((p) => p.artist))];
export const peopleLinks = (seq) => (names(seq).length ? join(names(seq).map((n) => html`<a href="/search?q=${encodeURIComponent(n)}">${n}</a>`)) : TBD);
export const seqUrl = (s) => `/films/${s.film_slug}/${s.slug}`;
export const ext = (url, label, cls = '') => (safeUrl(url) ? html`<a class="ext ${cls}" href="${url}" rel="noopener external" target="_blank">${label}<span class="vh"> (opens in a new tab)</span></a>` : label);

const RANK = ['breakdown', 'interview', 'behind_the_scenes', 'studio', 'article', 'reference'];
export const bestSource = (seq) => [...seq.sources].sort((a, b) => RANK.indexOf(a.type) - RANK.indexOf(b.type))[0];

/** Search result: enough on the card to answer "how, and by whom" without opening it. */
export const resultCard = (seq) => html`<li class="result">
  <a class="result-art" href="${seqUrl(seq)}" tabindex="-1" aria-hidden="true">${poster(seq, { size: 'poster-s' })}</a>
  <div>
    <p class="result-film"><a href="/films/${seq.film_slug}">${seq.film_title}</a> ${seq.year}</p>
    <h3><a href="${seqUrl(seq)}">${seq.title}</a></h3>
    <p class="prose">${seq.description}</p>
    <p class="tags">${kind(seq.classification)}${status(seq.status)}</p>
  </div>
  <dl class="facts">
    <div><dt>Studio</dt><dd>${studioLinks(seq)}</dd></div>
    <div><dt>People</dt><dd>${peopleLinks(seq)}</dd></div>
    <div><dt>Techniques</dt><dd>${techniqueLinks(seq)}</dd></div>
  </dl>
</li>`;

export const sourceItem = (s) => html`<li>${ext(s.url, s.title)}<span class="source-meta">${SOURCE_TYPES[s.type] || s.type}, ${host(s.url)}${s.notes && html`. ${s.notes}`}</span></li>`;

const FACETS = { type: 'Practical or CGI', technique: 'Technique', studio: 'Studio', film: 'Film', year: 'Year' };

/** The search experience: form, filters and results. Works as a plain form; site.js makes it update live. */
export function explorer({ action, text, filters, found, placeholder, hero = false }) {
  const link = (over) => {
    const p = new URLSearchParams();
    if (text) p.set('q', text);
    for (const [k, v] of Object.entries({ ...filters, ...over })) for (const x of [].concat(v)) if (x !== undefined && x !== '') p.append(k, x);
    const qs = p.toString();
    return qs ? `${action}?${qs}` : action;
  };
  const active = Object.entries(found.facets).flatMap(([name, options]) => options.filter((o) => o.on).map((o) => ({ name, ...o })));
  const cleared = Object.fromEntries(Object.keys(filters).map((k) => [k, []]));
  return html`<form class="explorer" action="${action}" data-live role="search">
  <div class="explorer-search ${hero && 'searchbox'}">
    <label class="vh" for="q">Search</label>
    <input id="q" name="q" type="search" value="${text}" autocomplete="off" maxlength="200" placeholder="${placeholder || 'Search a film, scene, VFX studio or technique…'}">
    <button type="submit">Search</button>
  </div>
  <div class="explorer-grid" id="results">
    <details class="filters" open data-filters>
      <summary>Filters${active.length ? html` <span>${active.length} on</span>` : ''}</summary>
      ${Object.entries(found.facets).filter(([, options]) => options.length).map(([name, options]) => html`<fieldset>
        <legend>${FACETS[name]}</legend>
        ${options.slice(0, 8).map((o) => option(name, o))}
        ${options.length > 8 && html`<details class="more" ${options.slice(8).some((o) => o.on) && raw('open')}><summary>${options.length - 8} more</summary>${options.slice(8).map((o) => option(name, o))}</details>`}
      </fieldset>`)}
      <noscript><button type="submit">Apply filters</button></noscript>
    </details>
    <section aria-label="Results">
      <div class="results-head">
        <p aria-live="polite" class="count">${plural(found.total, 'sequence')}${text && html` for “${text}”`}</p>
        ${active.length ? html`<ul class="chips">${active.map((a) => html`<li><a href="${link({ [a.name]: filters[a.name].filter((x) => x !== a.slug) })}" data-nav><span class="vh">Remove filter </span>${a.label}</a></li>`)}<li><a class="clear" href="${link(cleared)}" data-nav>Clear filters</a></li></ul>` : ''}
      </div>
      ${found.corrected && found.total ? html`<p class="notice">No exact match for that spelling. Showing results for <strong>${found.corrected}</strong>.</p>` : ''}
      ${found.mode === 'partial' && found.total ? html`<p class="notice">Nothing matches every word, so these match some of them.</p>` : ''}
      ${found.total ? html`<ol class="results">${found.results.map(resultCard)}</ol>${pager(found, (page) => link({ page }))}` : emptyResults(found, link(cleared), text)}
    </section>
  </div>
</form>`;
}
const option = (name, o) => html`<label class="${!o.count && !o.on && 'off'}"><input type="checkbox" name="${name}" value="${o.slug}" ${o.on && raw('checked')} ${!o.count && !o.on && raw('disabled')}><span>${o.label}</span><span class="n">${o.count}</span></label>`;

const emptyResults = (found, clearUrl, text) => (found.beforeFilters
  ? html`<div class="empty"><h2>No sequences fit these filters</h2><p>${plural(found.beforeFilters, 'sequence matches', 'sequences match')} your search without them.</p><p><a class="button" href="${clearUrl}" data-nav>Clear filters</a></p></div>`
  : html`<div class="empty"><h2>${text ? 'Nothing in the archive matches yet' : 'No sequences documented yet'}</h2><p>Try a film title, a studio such as ILM, or a technique such as miniatures. You can also <a href="/films">browse every film</a> or <a href="/techniques">start from a technique</a>.</p></div>`);

export const pager = ({ page, pages }, link) => pages > 1 && html`<nav class="pager" aria-label="Pages">
  ${page > 1 ? html`<a href="${link(page - 1)}" rel="prev" data-nav>Previous</a>` : html`<span></span>`}
  <span>Page ${page} of ${pages}</span>
  ${page < pages ? html`<a href="${link(page + 1)}" rel="next" data-nav>Next</a>` : html`<span></span>`}
</nav>`;

export { html, raw, paragraphs, safeUrl, host, plural };
