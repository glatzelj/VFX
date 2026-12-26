import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const PORT = Number(process.env.PORT) || 3000;
export const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
export const SITE_NAME = 'VFX Shot Finder';

// Vocabulary shared by the database, public pages and admin forms.
export const CLASSIFICATIONS = {
  practical: 'Practical',
  cgi: 'CGI',
  hybrid: 'Hybrid',
  unknown: 'Not yet documented',
};

export const STATUSES = {
  verified: { label: 'Confirmed', help: 'An editor has read the cited sources and they support this entry.' },
  unverified: { label: 'Unverified', help: 'Sources are cited, but an editor has not yet confirmed the details against them.' },
  community: { label: 'Community-submitted', help: 'Sent in by a reader and not yet checked by an editor.' },
  demo: { label: 'Demonstration data', help: 'A placeholder that shows how an entry works. Do not cite it.' },
};

export const SOURCE_TYPES = {
  breakdown: 'Video breakdown',
  interview: 'Interview',
  behind_the_scenes: 'Behind the scenes',
  article: 'Article',
  studio: 'Studio page',
  reference: 'Reference',
};

export const MOTIFS = {
  ripple: 'Ripple (concentric rings)',
  fold: 'Fold (mirrored city)',
  haze: 'Haze (sun and strata)',
  dust: 'Dust (radiating wedges)',
  canopy: 'Canopy (floating forms)',
};
