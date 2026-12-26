// A tiny template helper: html`…${value}…` escapes every value unless it is already html`…`.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (v) => String(v).replace(/[&<>"']/g, (ch) => MAP[ch]);
const render = (v) => {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (Array.isArray(v)) return v.map(render).join('');
  return v instanceof Safe ? v.s : escape(v);
};
export const html = (parts, ...values) => new Safe(parts.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ''), ''));
export const raw = (s) => new Safe(String(s));
export const paragraphs = (text) => String(text || '').split(/\n\s*\n/).filter((p) => p.trim()).map((p) => html`<p>${p.trim()}</p>`);
/** Only http(s) and site-relative links are ever rendered. */
export const safeUrl = (u) => (/^(https?:\/\/|\/(?!\/))/i.test(u || '') ? u : '');
export const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
