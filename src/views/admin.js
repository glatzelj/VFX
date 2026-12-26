import { html, raw, poster, status, kind, plural, safeUrl } from './components.js';
import { MIN_PASSWORD } from '../auth.js';

const page = ({ title, body, saved, error, bare }) => '<!doctype html>' + html`<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Admin</title><meta name="robots" content="noindex"><link rel="icon" href="/static/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/static/css/site.css"><script src="/static/js/site.js" defer></script></head>
<body class="admin"><header class="site-head"><a class="brand" href="/admin">VFX Shot Finder admin</a>
${!bare && html`<nav aria-label="Admin"><a href="/admin">Films</a><a href="/admin/studios">Studios</a><a href="/admin/techniques">Techniques</a><a href="/">View site</a><form method="post" action="/admin/logout"><button class="linkish">Sign out</button></form></nav>`}</header>
<main id="main">${saved && html`<p class="flash" role="status">${saved}</p>`}${error && html`<p class="flash flash-error" role="alert">${error}</p>`}${body}</main></body></html>`;

let n = 0;
const uid = () => `f${(n = (n + 1) % 1e6)}`;
const field = (label, name, value, { type = 'text', help, required, max, rows, list } = {}) => {
  const id = uid();
  return html`<div class="field"><label for="${id}">${label}${required && html` <span class="req">required</span>`}</label>
  ${rows ? html`<textarea id="${id}" name="${name}" rows="${rows}">${value}</textarea>`
    : html`<input id="${id}" name="${name}" type="${type}" value="${value ?? ''}" ${required && raw('required')} ${max && raw(`max="${max}" min="1888"`)} ${list && raw(`list="${list}"`)}>`}
  ${help && html`<p class="help">${help}</p>`}</div>`;
};
const select = (label, name, value, options, help) => {
  const id = uid();
  return html`<div class="field"><label for="${id}">${label}</label><select id="${id}" name="${name}">${options.map(([v, l]) => html`<option value="${v}" ${String(v) === String(value ?? '') && raw('selected')}>${l}</option>`)}</select>${help && html`<p class="help">${help}</p>`}</div>`;
};
const danger = (action, label, warning) => html`<form method="post" action="${action}" class="danger" data-confirm="${warning}"><button class="button-danger">${label}</button></form>`;

export const missing = () => page({ title: 'Not found', body: html`<h1>That record no longer exists</h1><p><a href="/admin">Back to all films</a></p>` });

export const loginPage = ({ enabled, error }) => page({ title: 'Sign in', bare: true, error, body: html`<div class="login"><h1>Sign in</h1>
${enabled ? html`<form method="post" action="/admin/login">${field('Password', 'password', '', { type: 'password', required: true })}<button>Sign in</button></form>`
  : html`<p>The admin area is switched off because no password has been set.</p><p>Set <code>ADMIN_PASSWORD</code> to at least ${MIN_PASSWORD} characters in the site’s settings, then restart the site.</p>`}</div>` });

export const dashboard = ({ films, review, ...rest }) => page({ title: 'Films', ...rest, body: html`
<div class="band-head"><h1>Films</h1><a class="button" href="/admin/films/new">Add a film</a></div>
<div class="scroll"><table class="credits"><thead><tr><th>Film</th><th>Year</th><th>VFX entries</th><th></th></tr></thead><tbody>
${films.map((f) => html`<tr><td><a href="/admin/films/${f.id}">${f.title}</a></td><td>${f.year}</td><td>${f.entries}</td><td><a href="/admin/sequences/new?film=${f.id}">Add a sequence</a></td></tr>`)}
</tbody></table></div>
<div class="band-head"><h2>Needs checking</h2></div>
${review.length ? html`<div class="scroll"><table class="credits"><thead><tr><th>Sequence</th><th>Film</th><th>Status</th><th>What is missing</th></tr></thead><tbody>
${review.map((r) => html`<tr><td><a href="/admin/sequences/${r.id}">${r.title}</a></td><td>${r.film}</td><td>${status(r.status)}</td><td>${[r.open_credits && plural(r.open_credits, 'unverified credit'), !r.credits && 'No credits', !r.sources && 'No sources'].filter(Boolean).join(', ') || 'Confirm the text'}</td></tr>`)}
</tbody></table></div>` : html`<p>Everything is confirmed.</p>`}` });

const sources = (base, list, types) => html`<section id="sources"><h2>Source links</h2><p class="help">Link to the original page or video. Do not upload or copy it.</p>
${[...list, null].map((s) => html`<form method="post" action="${base}/sources${s ? `/${s.id}` : ''}" class="card ${!s && 'card-new'}">
  <h3>${s ? s.title : 'Add a source'}</h3>
  <div class="cols">${field('Title', 'title', s?.title, { required: true })}${field('Link', 'url', s?.url, { type: 'url', required: true })}
  ${select('Type', 'type', s?.type || 'article', Object.entries(types))}${field('Note', 'notes', s?.notes)}</div>
  <p class="actions"><button>${s ? 'Save source' : 'Add source'}</button>${s && html`<button name="action" value="delete" class="button-danger" formnovalidate data-confirm="Delete this source?">Delete</button>`}</p>
</form>`)}</section>`;

export const filmForm = ({ film, motifs, types, sequences, sources: list, ...rest }) => page({ title: film.title || 'Add a film', ...rest, body: html`
<p><a href="/admin">All films</a></p>
<div class="band-head"><h1>${film.id ? film.title : 'Add a film'}</h1>${film.slug && html`<a href="/films/${film.slug}">View on site</a>`}</div>
<form method="post" action="/admin/films/${film.id || 'new'}" enctype="multipart/form-data" class="stack">
  <div class="cols">${field('Film title', 'title', film.title, { required: true })}${field('Release year', 'year', film.year, { type: 'number', required: true, max: 2100 })}
  ${field('Director', 'director', film.director)}${field('VFX supervisor', 'vfx_supervisor', film.vfx_supervisor, { help: 'Leave blank if you do not have a source.' })}
  ${field('Source link for the VFX supervisor', 'vfx_supervisor_source_url', film.vfx_supervisor_source_url, { type: 'url' })}</div>
  ${field('Synopsis', 'synopsis', film.synopsis, { rows: 3, help: 'One or two sentences in your own words.' })}
  ${field('Introduction to the film’s visual effects', 'vfx_overview', film.vfx_overview, { rows: 5 })}
  <fieldset class="group"><legend>Poster</legend>
    <div class="poster-edit"><div>${poster({ ...film, title: film.title || 'New film', slug: film.slug || 'new-film' })}</div><div>
      <p class="help">Until you add a licensed poster, the site shows original placeholder artwork.</p>
      <div class="field"><label for="poster-file">Upload an image</label><input id="poster-file" name="poster" type="file" accept="image/jpeg,image/png,image/webp"><p class="help">Portrait, 2:3 shape, up to 12 MB. It is resized for you.</p></div>
      <label class="check"><input type="checkbox" name="poster_rights" value="yes"> I have permission to use this artwork</label>
      ${field('Or enter an image address', 'poster_url', film.poster_url, { help: 'Only use images you are licensed to show.' })}
      ${field('Artwork credit', 'poster_credit', film.poster_credit, { help: 'Shown under the poster, for example © Studio, used with permission.' })}
      ${film.poster_url && html`<label class="check"><input type="checkbox" name="remove_poster" value="1"> Remove the poster and go back to placeholder artwork</label>`}
    </div></div>
    <div class="cols">${select('Placeholder design', 'art_motif', film.art_motif, [['', 'Choose for me'], ...Object.entries(motifs)])}${field('Placeholder colour', 'art_color', film.art_color || '#c8492f', { type: 'color' })}</div>
  </fieldset>
  <p class="actions"><button>${film.id ? 'Save film' : 'Add film'}</button></p>
</form>
${film.id ? html`<section><div class="band-head"><h2>VFX sequences</h2><a class="button" href="/admin/sequences/new?film=${film.id}">Add a sequence</a></div>
${sequences.length ? html`<div class="scroll"><table class="credits"><tbody>${sequences.map((s) => html`<tr><td><a href="/admin/sequences/${s.id}">${s.title}</a></td><td>${kind(s.classification)}</td><td>${status(s.status)}</td></tr>`)}</tbody></table></div>` : html`<p>No sequences yet.</p>`}</section>
${sources(`/admin/films/${film.id}`, list, types)}
${danger(`/admin/films/${film.id}/delete`, 'Delete this film', `Delete ${film.title} and all of its sequences, credits and sources? This cannot be undone.`)}` : ''}` });

export const sequenceForm = ({ seq, films, techniques, studios, classifications, statuses, types, ...rest }) => {
  const chosen = new Set(seq.techniques.map((t) => t.id));
  const base = `/admin/sequences/${seq.id}`;
  return page({ title: seq.title || 'Add a sequence', ...rest, body: html`
<p><a href="${seq.film_id ? `/admin/films/${seq.film_id}` : '/admin'}">Back to the film</a></p>
<div class="band-head"><h1>${seq.id ? seq.title : 'Add a sequence'}</h1>${seq.slug && html`<a href="/films/${seq.film_slug}/${seq.slug}">View on site</a>`}</div>
<form method="post" action="/admin/sequences/${seq.id || 'new'}" class="stack">
  <div class="cols">${select('Film', 'film_id', seq.film_id, [['', 'Choose a film'], ...films.map((f) => [f.id, `${f.title} (${f.year})`])])}${field('Sequence title', 'title', seq.title, { required: true })}
  ${select('How it was done', 'classification', seq.classification, Object.entries(classifications))}
  ${select('Verification status', 'status', seq.status, Object.entries(statuses).map(([k, v]) => [k, v.label]), 'Choose Confirmed only after reading the sources yourself.')}</div>
  ${field('What appears on screen', 'description', seq.description, { rows: 3 })}
  ${field('How the effect was made', 'how_achieved', seq.how_achieved, { rows: 7, help: 'Leave blank if unknown. Leave an empty line between paragraphs.' })}
  ${field('Software', 'software', seq.software)}
  ${field('Production notes', 'production_notes', seq.production_notes, { rows: 4 })}
  <fieldset class="group"><legend>Techniques</legend><div class="checks">${techniques.map((t) => html`<label class="check"><input type="checkbox" name="technique" value="${t.id}" ${chosen.has(t.id) && raw('checked')}> ${t.name}</label>`)}</div></fieldset>
  <p class="actions"><button>${seq.id ? 'Save sequence' : 'Add sequence'}</button>${!seq.id && html`<span class="help">You can add credits and sources next.</span>`}</p>
</form>
${seq.id ? html`<section id="credits"><h2>Credits</h2><p class="help">Every credit needs a source link. Tick Confirmed only when the source supports it.</p>
${[...seq.credits, null].map((c) => html`<form method="post" action="${base}/credits${c ? `/${c.id}` : ''}" class="card ${!c && 'card-new'}">
  <h3>${c ? [c.artist, c.studio].filter(Boolean).join(', ') : 'Add a credit'}</h3>
  <div class="cols">${select('Studio', 'studio_id', c?.studio_id, [['', 'No studio'], ...studios.map((s) => [s.id, s.name])])}
  ${!c && field('Or add a new studio', 'new_studio', '')}
  ${field('Artist or supervisor', 'artist', c?.artist)}${field('Role', 'role', c?.role)}${field('Source link', 'source_url', c?.source_url, { type: 'url', required: true })}</div>
  <p class="actions"><label class="check"><input type="checkbox" name="verified" value="1" ${c?.verified === 1 && raw('checked')}> Confirmed</label>
  <button>${c ? 'Save credit' : 'Add credit'}</button>${c && html`<button name="action" value="delete" class="button-danger" formnovalidate data-confirm="Delete this credit?">Delete</button>`}</p>
</form>`)}</section>
${sources(base, seq.sources, types)}
${danger(`${base}/delete`, 'Delete this sequence', `Delete ${seq.title}, with its credits and sources? This cannot be undone.`)}` : ''}` });
};

const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const simpleList = ({ table, one, rows, ...rest }) => page({ title: cap(table), ...rest, body: html`
<div class="band-head"><h1>${cap(table)}</h1><a class="button" href="/admin/${table}/new">Add a ${one}</a></div>
<div class="scroll"><table class="credits"><tbody>${rows.map((r) => html`<tr><td><a href="/admin/${table}/${r.id}">${r.name}</a></td><td>${r.description}</td></tr>`)}</tbody></table></div>` });

export const simpleForm = ({ table, one, record: r, ...rest }) => page({ title: r.name || `Add a ${one}`, ...rest, body: html`
<p><a href="/admin/${table}">All ${table}</a></p>
<div class="band-head"><h1>${r.id ? r.name : `Add a ${one}`}</h1>${r.slug && html`<a href="/${table}/${r.slug}">View on site</a>`}</div>
<form method="post" action="/admin/${table}/${r.id || 'new'}" class="stack">
  ${field('Name', 'name', r.name, { required: true })}
  ${table === 'studios' ? html`${field('Other names', 'aliases', r.aliases, { help: 'Abbreviations and former names, so searches find them.' })}${field('Official website', 'website', r.website, { type: 'url' })}` : ''}
  ${field('Short description', 'description', r.description, { rows: 4 })}
  ${table === 'studios' ? html`${field('Logo image address', 'logo_url', r.logo_url, { help: 'Only if you are licensed to show it.' })}${field('Logo credit', 'logo_credit', r.logo_credit)}${safeUrl(r.logo_url) && html`<img src="${r.logo_url}" alt="Current logo" height="56">`}`
    : field('Extra search words', 'keywords', r.keywords, { help: 'Other words people might type for this technique.' })}
  <p class="actions"><button>${r.id ? `Save ${one}` : `Add ${one}`}</button></p>
</form>
${r.id ? danger(`/admin/${table}/${r.id}/delete`, `Delete this ${one}`, `Delete ${r.name}? This cannot be undone.`) : ''}` });
