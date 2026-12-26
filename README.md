# VFX Shot Finder

A searchable archive of how film visual effects were made, who made them and where to learn more.

## Run it

You need Node.js 22 or newer.

```
npm install
cp .env.example .env     # then set ADMIN_PASSWORD (12+ characters)
npm start                # http://localhost:3000
```

The first start creates the database and adds five example films. `npm run dev` restarts on changes and `npm test` runs the tests.

## Add and edit content

Go to `/admin` and sign in. No code is needed:

1. **Add a film.** Upload a licensed poster, or keep the placeholder artwork.
2. **Add a sequence** to it, choosing practical, CGI or hybrid, and its techniques.
3. **Add credits and sources.** A credit cannot be saved without a source link.
4. **Set the status** to Confirmed only once you have read the sources. The admin homepage lists what still needs checking.

Search updates as soon as you save.

## How it is built

Express, SQLite and server-rendered HTML, with no build step and no paid services.

| Where | What |
| --- | --- |
| `src/schema.sql` | Tables: films, sequences, studios, credits, sources, techniques |
| `src/search.js` | Search, spelling correction, filters and suggestions |
| `src/queries.js` | Reading data |
| `src/admin.js`, `src/auth.js` | Admin actions and sign-in |
| `src/views/` | Pages and the components they share |
| `src/art.js` | Placeholder poster artwork |
| `src/seed-data.js` | The example films |

Everything you add lives in the `data` folder (`vfx.db` and `uploads`). **Back that folder up.** Deleting it resets the site to the example films.

## Put it online

It needs a host that runs Node or Docker and keeps a disk between restarts, such as a small VPS, Fly.io, Railway or Render with a disk attached. Hosts that only serve static files will not work.

| Setting | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Turns the admin area on |
| `SITE_URL` | Public address, for search engines |
| `DATA_DIR` | Path of the persistent disk |
| `TRUST_PROXY=1` | Set when the host puts a proxy in front, as most do. It makes sign-in cookies HTTPS-only and limits password attempts per visitor. |

## Posters and copyright

The artwork is original and abstract, drawn by `src/art.js`. Only add posters you are licensed to show, and fill in the credit.

TMDB is not integrated. Search excerpts of its [API terms](https://www.themoviedb.org/api-terms-of-use) say commercial use needs a written agreement and that attribution is required. Read the current terms in full before using any poster API.
