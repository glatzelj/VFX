import { STATUSES, SITE_URL, SITE_NAME } from '../config.js';
import { html, layout, searchBox, filmTile, poster, kind, status, TBD, studioLinks, techniqueLinks, peopleLinks, seqUrl, ext, bestSource, sourceItem,
  explorer, paragraphs, plural, pager, host, safeUrl, resultCard } from './components.js';

const EXAMPLES = ['Who created the dinosaurs in Jurassic Park?', 'Blade Runner 2049 miniatures', 'Practical explosions', 'Motion capture'];

export const home = ({ films, recent, techniques, studios, totals }) => layout({
  bodyClass: 'home',
  jsonLd: { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: `${SITE_URL}/`, potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/search?q={query}`, 'query-input': 'required name=query' } },
  body: html`
<section class="hero">
  <h1>Discover how movie magic is made.</h1>
  <div class="hero-search">
    <p class="lead">Explore the visual effects, studios, artists and techniques behind iconic moments in cinema.</p>
    ${searchBox()}
    <p class="examples"><span>Try</span>${EXAMPLES.map((e) => html`<a href="/search?q=${encodeURIComponent(e)}">${e}</a>`)}</p>
  </div>
</section>
<section class="band" aria-labelledby="h-films">
  <div class="band-head"><h2 id="h-films">Popular films</h2><a href="/films">All ${plural(totals.films, 'film')}</a></div>
  ${films.length ? html`<ul class="tiles">${films.map(filmTile)}</ul>` : html`<p class="empty">No films have been added yet.</p>`}
</section>
<section class="band" aria-labelledby="h-recent">
  <div class="band-head"><h2 id="h-recent">Recently added breakdowns</h2><a href="/search">All ${plural(totals.sequences, 'sequence')}</a></div>
  <ul class="index">${recent.map((s) => html`<li>
    <a class="index-title" href="${seqUrl(s)}">${s.title}</a>
    <span>${s.film_title}, ${s.year}</span>
    <span>${s.studios.length ? s.studios.map((x) => x.name).join(', ') : 'Studio not yet documented'}</span>
    ${kind(s.classification)}
  </li>`)}</ul>
</section>
<section class="band split" aria-label="Techniques and studios">
  <div>
    <div class="band-head"><h2>Browse by technique</h2><a href="/techniques">About each technique</a></div>
    <ul class="wordlist">${techniques.map((t) => html`<li><a href="/techniques/${t.slug}">${t.name}<sup>${t.entries}</sup></a></li>`)}</ul>
  </div>
  <div>
    <div class="band-head"><h2>Featured VFX studios</h2><a href="/studios">Studio directory</a></div>
    <ul class="studio-short">${studios.map((s) => html`<li><a href="/studios/${s.slug}">${s.name}</a><span>${plural(s.films, 'film')}, ${plural(s.entries, 'sequence')}</span></li>`)}</ul>
  </div>
</section>` });

export const searchPage = ({ text, filters, found }) => layout({
  title: text ? `“${text}”` : 'Search the archive', path: '/search', section: 'search', robots: 'noindex, follow',
  body: html`<h1 class="${text ? 'vh' : 'page-title'}">Search the archive</h1>${explorer({ action: '/search', text, filters, found, hero: true })}` });

export const filmsPage = ({ films, total, text, sort, page, pages }) => layout({
  title: 'Films', path: '/films', section: '/films', description: 'Every film in the archive, with its documented visual effects sequences.',
  body: html`<div class="page-head"><h1 class="page-title">Films</h1>
    <form class="listbar" action="/films" role="search">
      <label>Find a film or director <input type="search" name="q" value="${text}" maxlength="100"></label>
      <label>Sort by <select name="sort" data-autosubmit>${[['title', 'Title'], ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['entries', 'Most documented']].map(([v, l]) => html`<option value="${v}" ${v === sort ? html`selected` : ''}>${l}</option>`)}</select></label>
      <button type="submit">Show</button>
    </form></div>
    ${total ? html`<ul class="tiles">${films.map(filmTile)}</ul>${pager({ page, pages }, (p) => `/films?${new URLSearchParams({ q: text, sort, page: p })}`)}`
    : html`<div class="empty"><h2>No films match “${text}”</h2><p><a class="button" href="/films">Show all films</a></p></div>`}` });

const row = (label, value) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`;

const sequenceCard = (s) => {
  const source = bestSource(s);
  return html`<li class="seq">
  <div class="seq-main">
    <h3><a href="${seqUrl(s)}">${s.title}</a></h3>
    <p class="tags">${kind(s.classification)}${status(s.status)}</p>
    <p class="prose">${s.description}</p>
    ${s.production_notes && html`<p class="prose note"><strong>Production note.</strong> ${s.production_notes}</p>`}
  </div>
  <dl class="facts">
    ${row('Studio', studioLinks(s))}
    ${row('People', peopleLinks(s))}
    ${row('Techniques', techniqueLinks(s))}
    ${row('Best source', source ? ext(source.url, source.title) : TBD)}
  </dl>
  <a class="more-link" href="${seqUrl(s)}">How it was made<span class="vh">: ${s.title}</span></a>
</li>`;
};

export const filmPage = ({ film, sequences, sources }) => layout({
  title: `${film.title} (${film.year}) visual effects`, path: `/films/${film.slug}`, section: '/films', description: film.vfx_overview || film.synopsis,
  image: safeUrl(film.poster_url) || undefined,
  jsonLd: { '@context': 'https://schema.org', '@type': 'Movie', name: film.title, datePublished: String(film.year), url: `${SITE_URL}/films/${film.slug}`, ...(film.director && { director: { '@type': 'Person', name: film.director } }) },
  body: html`<article>
  <header class="film-head">
    <figure>${poster(film, { eager: true, size: 'poster-l' })}<figcaption>${film.poster_url ? film.poster_credit : 'Placeholder artwork, not the film’s poster'}</figcaption></figure>
    <div>
      <h1>${film.title}</h1>
      <dl class="facts facts-wide">
        ${row('Released', film.year)}
        ${row('Director', film.director || TBD)}
        ${row('VFX supervisor', film.vfx_supervisor ? html`${film.vfx_supervisor} <span class="cite">${ext(film.vfx_supervisor_source_url, host(film.vfx_supervisor_source_url))}</span>` : TBD)}
        ${row('Documented', plural(film.entries, 'VFX entry', 'VFX entries'))}
      </dl>
      ${film.synopsis && html`<p class="synopsis">${film.synopsis}</p>`}
      <div class="prose lead-prose">${film.vfx_overview ? paragraphs(film.vfx_overview) : TBD}</div>
    </div>
  </header>
  <section class="band" aria-labelledby="h-seq">
    <div class="band-head"><h2 id="h-seq">VFX sequences</h2></div>
    ${sequences.length ? html`<ul class="seqs">${sequences.map(sequenceCard)}</ul>` : html`<div class="empty"><h3>No sequences documented yet</h3><p>This film is in the archive, but its effects have not been written up.</p></div>`}
  </section>
  ${sources.length ? html`<section class="band" aria-labelledby="h-src"><div class="band-head"><h2 id="h-src">About the film’s effects</h2></div><ul class="sources">${sources.map(sourceItem)}</ul></section>` : ''}
</article>` });

const EXPLAIN = {
  verified: 'An editor has read the cited sources and they support this entry. Any credit still being checked is marked in the table.',
  unverified: 'These details come from published sources that an editor has not finished checking. Follow the links before relying on them.',
  community: 'A reader sent this in. An editor has not checked it yet.',
  demo: 'This placeholder shows how an entry works. It makes no factual claims, so do not cite it.',
};

export const sequencePage = ({ s, siblings }) => {
  const group = (types) => s.sources.filter((x) => types.includes(x.type));
  const groups = [['Video breakdowns', group(['breakdown'])], ['Interviews and behind the scenes', group(['interview', 'behind_the_scenes'])], ['Articles and references', group(['article', 'studio', 'reference'])]];
  return layout({
    title: `${s.title}, ${s.film_title} (${s.year})`, path: seqUrl(s), section: '/films', description: `How ${s.title} in ${s.film_title} was made. ${s.description}`, image: safeUrl(s.poster_url) || undefined,
    robots: s.status === 'demo' ? 'noindex' : undefined,
    jsonLd: { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Films', '/films'], [s.film_title, `/films/${s.film_slug}`], [s.title, seqUrl(s)]].map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + p })) },
    body: html`<article class="entry">
  <header class="entry-head">
    <a class="entry-poster" href="/films/${s.film_slug}" aria-label="${s.film_title} (${s.year})">${poster(s, { eager: true })}</a>
    <div>
      <p class="result-film"><a href="/films/${s.film_slug}">${s.film_title}</a> ${s.year}</p>
      <h1>${s.title}</h1>
      <p class="lead">${s.description || TBD}</p>
    </div>
  </header>
  <div class="entry-grid">
    <aside aria-label="Key facts">
      <dl class="facts">
        ${row('Method', kind(s.classification))}
        ${row('Studio', studioLinks(s))}
        ${row('People', peopleLinks(s))}
        ${row('Techniques', techniqueLinks(s))}
        ${row('Software', s.software || TBD)}
      </dl>
      <div class="trust trust-${s.status}"><p>${status(s.status)}</p><p>${EXPLAIN[s.status]}</p></div>
    </aside>
    <div class="entry-body">
      <section><h2>How it was made</h2><div class="prose">${s.how_achieved ? paragraphs(s.how_achieved) : html`<p>${TBD}</p>`}</div></section>
      <section><h2>Production notes</h2><div class="prose">${s.production_notes ? paragraphs(s.production_notes) : html`<p>${TBD}</p>`}</div></section>
      <section><h2>Credits</h2>
        ${s.credits.length ? html`<div class="scroll"><table class="credits"><thead><tr><th>Name</th><th>Role</th><th>Source</th><th>Status</th></tr></thead><tbody>
          ${s.credits.map((c) => html`<tr><td>${c.artist && html`<strong>${c.artist}</strong>`}${c.studio && html`<a href="/studios/${c.studio_slug}">${c.studio}</a>`}</td><td>${c.role || TBD}</td><td>${ext(c.source_url, host(c.source_url))}</td><td>${status(c.verified ? 'verified' : 'unverified')}</td></tr>`)}
        </tbody></table></div>` : html`<p>${TBD}</p>`}
      </section>
      <section><h2>Watch and read</h2>
        ${groups.map(([name, items]) => html`<h3>${name}</h3>${items.length ? html`<ul class="sources">${items.map(sourceItem)}</ul>` : html`<p>${TBD}</p>`}`)}
      </section>
    </div>
  </div>
  ${siblings.length ? html`<section class="band"><div class="band-head"><h2>More from ${s.film_title}</h2><a href="/films/${s.film_slug}">Film page</a></div>
    <ul class="index">${siblings.map((x) => html`<li><a class="index-title" href="${seqUrl(x)}">${x.title}</a><span>${x.studios.length ? x.studios.map((y) => y.name).join(', ') : 'Studio not yet documented'}</span><span>${x.techniques.map((t) => t.name).join(', ')}</span>${kind(x.classification)}</li>`)}</ul></section>` : ''}
</article>` });
};

export const techniquesPage = (techniques) => layout({
  title: 'Browse by technique', path: '/techniques', section: '/techniques', description: 'Visual effects techniques, from miniatures and matte painting to motion capture and simulation.',
  body: html`<div class="page-head"><h1 class="page-title">Browse by technique</h1></div>
  <ul class="defs">${techniques.map((t) => html`<li><h2><a href="/techniques/${t.slug}">${t.name}</a></h2><p class="prose">${t.description}</p><span class="n">${plural(t.entries, 'sequence')}</span></li>`)}</ul>` });

export const techniquePage = ({ technique, text, filters, found }) => layout({
  title: technique.name, path: `/techniques/${technique.slug}`, section: '/techniques', description: technique.description, robots: text ? 'noindex, follow' : undefined,
  body: html`<div class="page-head"><h1 class="page-title">${technique.name}</h1><p class="lead">${technique.description}</p></div>
  ${explorer({ action: `/techniques/${technique.slug}`, text, filters, found, placeholder: `Search within ${technique.name.toLowerCase()}…` })}` });

export const studiosPage = ({ studios, text }) => layout({
  title: 'VFX studio directory', path: '/studios', section: '/studios', description: 'A searchable directory of visual effects studios and the film sequences they worked on.',
  body: html`<div class="page-head"><h1 class="page-title">VFX studios</h1>
    <form class="listbar" action="/studios" role="search"><label>Find a studio, or a film they worked on <input type="search" name="q" value="${text}" maxlength="100"></label><button type="submit">Show</button></form></div>
  ${studios.length ? html`<ul class="defs">${studios.map((s) => html`<li><h2><a href="/studios/${s.slug}">${s.name}</a></h2>
    <div><p class="prose">${s.description || TBD}</p>${s.filmList.length ? html`<p class="films-line">${s.filmList.map((f, i) => html`${i ? ', ' : ''}<a href="/films/${f.slug}">${f.title}</a>`)}</p>` : ''}</div>
    <span class="n">${plural(s.entries, 'sequence')}</span></li>`)}</ul>`
    : html`<div class="empty"><h2>No studios match “${text}”</h2><p><a class="button" href="/studios">Show all studios</a></p></div>`}` });

export const studioPage = ({ studio, sequences }) => {
  const credits = sequences.flatMap((s) => s.credits.filter((c) => c.studio_id === studio.id).map((c) => ({ ...c, s })));
  return layout({
    title: studio.name, path: `/studios/${studio.slug}`, section: '/studios', description: studio.description,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Organization', name: studio.name, ...(studio.website && { url: studio.website }) },
    body: html`<div class="page-head studio-head">
    <div>${safeUrl(studio.logo_url) && html`<img class="logo" src="${studio.logo_url}" alt="" height="56"><p class="cite">${studio.logo_credit}</p>`}<h1 class="page-title">${studio.name}</h1><p class="lead">${studio.description || TBD}</p></div>
    <dl class="facts">${row('Website', studio.website ? ext(studio.website, host(studio.website)) : TBD)}${row('Also known as', studio.aliases || 'None recorded')}${row('In the archive', `${plural(studio.films, 'film')}, ${plural(studio.entries, 'sequence')}`)}</dl>
  </div>
  <section class="band"><div class="band-head"><h2>Sequences</h2>${studio.entries ? html`<a href="/search?studio=${studio.slug}">Search and filter these</a>` : ''}</div>
    ${sequences.length ? html`<ol class="results">${sequences.map(resultCard)}</ol>` : html`<div class="empty"><h3>No sequences linked yet</h3><p>This studio is listed, but no credits have been added.</p></div>`}</section>
  ${credits.length ? html`<section class="band"><div class="band-head"><h2>Credits and sources</h2></div><div class="scroll"><table class="credits"><thead><tr><th>Sequence</th><th>Credit</th><th>Source</th><th>Status</th></tr></thead><tbody>
    ${credits.map((c) => html`<tr><td><a href="${seqUrl(c.s)}">${c.s.title}</a><span>${c.s.film_title}</span></td><td>${c.artist && html`<strong>${c.artist}</strong>`}<span>${c.role}</span></td><td>${ext(c.source_url, host(c.source_url))}</td><td>${status(c.verified ? 'verified' : 'unverified')}</td></tr>`)}
  </tbody></table></div></section>` : ''}` });
};

export const aboutPage = () => layout({
  title: 'Sourcing and artwork', path: '/about', section: '/about', description: 'How VFX Shot Finder checks credits, labels uncertainty and handles film artwork.',
  body: html`<div class="page-head"><h1 class="page-title">Sourcing and artwork</h1><p class="lead">Every credit links to where it came from. Anything unknown is left blank and marked “Not yet documented”.</p></div>
  <div class="about prose">
    <h2>What the labels mean</h2>
    <dl class="labels">${Object.entries(STATUSES).map(([k, v]) => html`<div><dt>${status(k)}</dt><dd>${v.help}</dd></div>`)}</dl>
    <h2>Practical, CGI or hybrid</h2>
    <dl class="labels">
      <div><dt>${kind('practical')}</dt><dd>Achieved mainly in front of the camera, with rigs, sets, miniatures or animatronics.</dd></div>
      <div><dt>${kind('cgi')}</dt><dd>The effect itself is mainly computer generated, even when it sits in filmed footage.</dd></div>
      <div><dt>${kind('hybrid')}</dt><dd>Physical and digital work both play a substantial part in the sequence.</dd></div>
    </dl>
    <h2>Film artwork</h2>
    <p>The posters shown here are original abstract placeholders, not real film posters. Licensed artwork can replace them film by film, with its credit shown beside it.</p>
    <h2>Videos and articles</h2>
    <p>Breakdowns, interviews and articles belong to their publishers. This site links to them and does not copy or embed them.</p>
  </div>` });

export const errorPage = ({ code, title, message }) => layout({
  title, robots: 'noindex', body: html`<div class="page-head error-page"><h1 class="page-title">${title}</h1><p class="lead">${message}</p>${code === 404 ? html`${searchBox()}<p><a href="/films">Browse all films</a></p>` : html`<p><a class="button" href="/">Go to the homepage</a></p>`}</div>` });
