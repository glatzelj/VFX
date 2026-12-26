// Progressive enhancement only: every page works without this file.

// Suggestions under the search boxes
for (const form of document.querySelectorAll('[data-suggest]')) {
  const input = form.querySelector('input');
  const list = Object.assign(document.createElement('ul'), { id: `${input.id}-list`, className: 'suggest', hidden: true });
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Suggestions');
  form.append(list);
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-expanded': 'false', 'aria-controls': list.id, 'aria-autocomplete': 'list' })) input.setAttribute(k, v);
  let timer, request, at = -1;
  const close = () => { list.hidden = true; at = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = (i) => {
    const items = [...list.children];
    at = (i + items.length + 1) % (items.length + 1);
    if (at === items.length) at = -1;
    items.forEach((el, n) => el.setAttribute('aria-selected', n === at));
    at < 0 ? input.removeAttribute('aria-activedescendant') : input.setAttribute('aria-activedescendant', items[at].id);
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    request?.abort();
    if (input.value.trim().length < 2) return close();
    timer = setTimeout(async () => {
      try {
        request = new AbortController();
        const found = await (await fetch(`/api/suggest?q=${encodeURIComponent(input.value)}`, { signal: request.signal })).json();
        if (!found.length || document.activeElement !== input) return close();
        list.replaceChildren(...found.map((s, i) => {
          const li = Object.assign(document.createElement('li'), { id: `${list.id}-${i}` });
          li.setAttribute('role', 'option');
          const a = Object.assign(document.createElement('a'), { href: s.url, tabIndex: -1 });
          a.append(Object.assign(document.createElement('span'), { textContent: s.label }), Object.assign(document.createElement('small'), { textContent: s.detail }));
          li.append(a);
          return li;
        }));
        at = -1;
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
      } catch { /* Typing again cancels the old request; searching still works without suggestions. */ }
    }, 120);
  });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark(at + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); location.href = list.children[at].firstChild.href; }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault());
  input.addEventListener('blur', close);
}

// Live search and filters: fetch the same page and swap in its results
const live = document.querySelector('[data-live]');
if (live) {
  const small = matchMedia('(max-width: 860px)');
  const fold = () => { const f = document.querySelector('[data-filters]'); if (f) f.open = !small.matches; };
  fold();
  small.addEventListener('change', fold);
  let timer, request;
  const load = async (url, { push = true, top = false } = {}) => {
    request?.abort();
    const mine = (request = new AbortController());
    const old = document.getElementById('results');
    old.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch(url, { signal: mine.signal });
      if (!res.ok) throw new Error(res.status);
      const next = new DOMParser().parseFromString(await res.text(), 'text/html');
      const fresh = next.getElementById('results');
      const focus = document.activeElement?.closest('#results') && document.activeElement;
      const wasOpen = document.querySelector('[data-filters]').open;
      const more = [...old.querySelectorAll('.more[open]')].map((d) => d.parentElement.querySelector('legend').textContent);
      fresh.querySelector('[data-filters]').open = wasOpen;
      for (const d of fresh.querySelectorAll('.more')) if (more.includes(d.parentElement.querySelector('legend').textContent)) d.open = true;
      old.replaceWith(fresh);
      if (focus?.name) fresh.querySelector(`input[name="${CSS.escape(focus.name)}"][value="${CSS.escape(focus.value)}"]`)?.focus({ preventScroll: true });
      else if (focus) { fresh.tabIndex = -1; fresh.focus({ preventScroll: true }); }
      document.title = next.title;
      if (push) history.pushState(null, '', url);
      if (top) live.scrollIntoView({ block: 'start' });
    } catch (e) {
      if (e.name !== 'AbortError') location.href = url;
    }
  };
  const current = () => {
    const params = new URLSearchParams([...new FormData(live)].filter(([, v]) => v !== ''));
    return live.getAttribute('action') + (params.size ? `?${params}` : '');
  };
  live.addEventListener('input', (e) => { if (e.target.name === 'q') { clearTimeout(timer); timer = setTimeout(() => load(current()), 220); } });
  live.addEventListener('change', (e) => { if (e.target.type === 'checkbox') load(current()); });
  live.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); load(current()); });
  live.addEventListener('click', (e) => {
    const a = e.target.closest('[data-nav]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    load(a.href, { top: Boolean(a.closest('.pager')) });
  });
  addEventListener('popstate', () => { live.elements.q.value = new URLSearchParams(location.search).get('q') || ''; load(location.href, { push: false }); });
}

for (const s of document.querySelectorAll('[data-autosubmit]')) s.addEventListener('change', () => s.form.submit());
document.addEventListener('submit', (e) => {
  const ask = e.submitter?.dataset.confirm || e.target.dataset.confirm;
  if (ask && !confirm(ask)) e.preventDefault();
});
