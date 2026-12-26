import { PORT } from './src/config.js';
import { createApp } from './src/app.js';
import { seedIfEmpty } from './src/seed.js';
import { reindex } from './src/search.js';
import { adminEnabled, MIN_PASSWORD } from './src/auth.js';

if (seedIfEmpty()) console.log('Added the starting films.');
else reindex();
createApp().listen(PORT, () => {
  console.log(`VFX Shot Finder is running at http://localhost:${PORT}`);
  if (!adminEnabled()) console.log(`Admin is off. Set ADMIN_PASSWORD (at least ${MIN_PASSWORD} characters) to turn it on.`);
});
