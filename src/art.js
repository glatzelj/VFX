import { MOTIFS } from './config.js';

// Original abstract placeholder artwork, drawn from a film's chosen motif and colour.
// It is used until a licensed poster is added, and never copies real poster art.
const names = Object.keys(MOTIFS);
const hash = (s) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
const DARK = '#12110f', PAPER = '#efe8da';
const SWATCHES = ['#c8492f', '#5f7f95', '#d9812b', '#2f8f94', '#8a6fa8', '#6f8f4e', '#b8a14a', '#a8485f'];

export function artFor(film) {
  const seed = hash(film.slug || film.film_slug || film.title || 'film');
  const motif = MOTIFS[film.art_motif] ? film.art_motif : names[seed % names.length];
  const color = /^#[0-9a-f]{6}$/i.test(film.art_color || '') ? film.art_color : SWATCHES[(seed >>> 4) % SWATCHES.length];
  return { motif, color, seed, ink: motif === 'canopy' || motif === 'ripple' ? 'light' : 'dark' };
}

const draw = {
  ripple(c, r) {
    const cx = 250 + r() * 60, cy = 410 + r() * 40;
    let s = `<rect width="400" height="600" fill="${mix(c, DARK, 0.12)}"/>`;
    for (let i = 13; i > 0; i--) s += `<ellipse cx="${cx}" cy="${cy}" rx="${i * i * 2.1 + 10}" ry="${(i * i * 2.1 + 10) * 0.62}" fill="${i % 2 ? mix(c, DARK, 0.86 - i * 0.02) : mix(c, DARK, 0.1 + i * 0.012)}"/>`;
    return s + `<circle cx="${cx}" cy="${cy}" r="5" fill="${PAPER}"/>`;
  },
  fold(c, r) {
    const sky = mix(c, PAPER, 0.62);
    let s = `<rect width="400" height="600" fill="${sky}"/>`;
    const block = (x, w, h, up, tone) => {
      const y = up ? 0 : 600 - h;
      let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${tone}"/><rect x="${x + w * 0.62}" y="${y}" width="${w * 0.38}" height="${h}" fill="${mix(tone, DARK, 0.45)}"/>`;
      for (let wy = 14; wy < h - 10; wy += 13) for (let wx = 5; wx < w * 0.55; wx += 9) if (r() > 0.35) out += `<rect x="${x + wx}" y="${up ? h - wy - 6 : y + wy}" width="4" height="6" fill="${sky}" opacity=".75"/>`;
      return out;
    };
    for (const [layer, tone] of [[0, mix(c, PAPER, 0.28)], [1, mix(c, DARK, 0.18)], [2, mix(c, DARK, 0.68)]]) {
      for (let x = -14 + layer * 7; x < 400;) {
        const w = 34 + r() * 30, d = Math.abs(x + w / 2 - 205) / 205;
        s += block(x, w, 320 - layer * 92 - (1 - d) * 90 * (layer ? 1 : 0.2) + r() * 36 - 18, false, tone);
        if (layer < 2) s += block(x + 9, w, 40 + d * 95 - layer * 62 + r() * 20, true, mix(tone, sky, layer ? 0.72 : 0.6));
        x += w + 3;
      }
    }
    return s;
  },
  haze(c, r) {
    let s = `<rect width="400" height="600" fill="${mix(c, PAPER, 0.16)}"/><circle cx="${230 + r() * 60}" cy="300" r="104" fill="${mix(c, PAPER, 0.62)}"/>`;
    for (let i = 0; i < 6; i++) {
      const y = 316 + i * 48;
      const tone = mix(c, DARK, 0.06 + i * 0.155);
      s += `<rect y="${y}" width="400" height="${600 - y}" fill="${tone}"/>`;
      let x = r() * 60 - 20;
      while (x < 400) { const w = 14 + r() * 46, h = 12 + r() * (74 - i * 7); s += r() > 0.45 ? `<rect x="${x}" y="${y - h}" width="${w}" height="${h + 1}" fill="${tone}"/>` : `<path d="M${x} ${y + 1}l${w * 0.3} ${-h}h${w * 0.4}l${w * 0.3} ${h}z" fill="${tone}"/>`; x += w + 16 + r() * 66; }
    }
    return s;
  },
  dust(c, r) {
    const cx = 120 + r() * 40, cy = 452;
    let s = `<rect width="400" height="600" fill="${mix(c, PAPER, 0.72)}"/>`;
    for (let i = 0; i < 17; i++) {
      const a = Math.PI * (1.0 + i / 17), b = a + Math.PI * (0.018 + r() * 0.03);
      s += `<path d="M${cx} ${cy}L${cx + Math.cos(a) * 900} ${cy + Math.sin(a) * 900}L${cx + Math.cos(b) * 900} ${cy + Math.sin(b) * 900}z" fill="${mix(c, PAPER, 0.35 - r() * 0.35)}"/>`;
    }
    s += `<rect y="${cy}" width="400" height="150" fill="${mix(c, DARK, 0.25)}"/><path d="M0 ${cy + 46}L400 ${cy + 14}V600H0z" fill="${mix(c, DARK, 0.62)}"/><path d="M0 ${cy + 110}L400 ${cy + 62}V600H0z" fill="${DARK}"/>`;
    for (let i = 0; i < 5; i++) { const x = cx - 26 + i * 44, h = 7 + r() * 9; s += `<rect x="${x}" y="${cy - h + 2}" width="${13 + r() * 15}" height="${h}" fill="${DARK}"/>`; }
    return s;
  },
  canopy(c, r) {
    let s = `<rect width="400" height="600" fill="${mix(c, DARK, 0.76)}"/><circle cx="318" cy="186" r="120" fill="${mix(c, DARK, 0.52)}"/>`;
    for (const [x, y, w, k] of [[262, 262, 220, 0.38], [96, 352, 250, 0.16], [300, 440, 290, 0.0]]) {
      const edge = []; const n = 9;
      for (let i = 0; i <= n; i++) edge.push(`${x - w / 2 + (w * i) / n},${y + Math.sin((Math.PI * i) / n) * w * (0.32 + r() * 0.24)}`);
      const tone = mix(c, DARK, k);
      s += `<polygon points="${edge.join(' ')}" fill="${mix(tone, DARK, 0.42)}"/><ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${w * 0.075}" fill="${mix(tone, PAPER, 0.16)}"/>`;
      for (let i = 0; i < 7; i++) { const tx = x - w * 0.4 + r() * w * 0.8, h = 12 + r() * 26; s += `<rect x="${tx}" y="${y - h}" width="2" height="${h}" fill="${mix(tone, PAPER, 0.16)}"/><ellipse cx="${tx + 1}" cy="${y - h}" rx="${8 + r() * 11}" ry="${3 + r() * 3}" fill="${mix(tone, PAPER, 0.3)}"/>`; }
    }
    for (let i = 0; i < 46; i++) s += `<circle cx="${(r() * 400).toFixed(1)}" cy="${(220 + r() * 380).toFixed(1)}" r="${(0.8 + r() * 2.2).toFixed(1)}" fill="${PAPER}" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
    return s;
  },
};

export function artSvg(film) {
  const { motif, color, seed } = artFor(film);
  const shapes = draw[motif](color, random(seed)).replace(/\d+\.\d{3,}/g, (n) => (+n).toFixed(1));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">${shapes}</svg>`;
}
