const reference = document.getElementById('include-reference');
const faq = document.getElementById('filter');
const search = faq || document.querySelector('#search input');

function normalize(text) {
  return text.toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ');
}

function searchText(row) {
  if (row.dataset.terms) return row.dataset.terms;
  if (!row.querySelector('.versions')) return row.textContent;
  const copy = row.cloneNode(true);
  copy.querySelectorAll('.versions, .original-copy').forEach(node => node.remove());
  return copy.textContent;
}

const groups = Array.from(document.querySelectorAll('.faq-group, .sections section'), group => ({
  group,
  name: normalize(group.querySelector('h2').textContent),
  rows: Array.from(group.querySelectorAll('.answer, .results li'), row => ({
    row,
    local: Boolean(row.querySelector('.edition')),
    text: normalize(searchText(row))
  }))
}));

function filter() {
  if (!search) return;
  const query = normalize(search.value).trim();
  const words = query.split(' ');
  for (const {group, name, rows} of groups) {
    if (!faq) {
      group.querySelector('.results').hidden = !query;
      group.querySelector('.preview').hidden = Boolean(query);
    }
    let matched = false;
    for (const {row, local, text} of rows) {
      row.hidden = (!local && reference?.checked === false) ||
        !words.every(word => text.includes(word) || name.includes(word));
      matched ||= !row.hidden;
    }
    group.hidden = !matched;
  }
  document.getElementById(faq ? 'no-answers' : 'empty').hidden = groups.some(({group}) => !group.hidden);
}

// Keep this choice within LANBlue. A fresh visit always starts with local edits.
const root = new URL('.', document.querySelector('#blue-menu a').href).href;
function setScope(url, include) {
  if (include) url.searchParams.set('reference', '1');
  else url.searchParams.delete('reference');
  return url;
}

function updateLinks() {
  const include = !reference || reference.checked;
  for (const link of document.querySelectorAll('#blue-menu a, #site-menu a[aria-current], main a[href]')) {
    if (link.getAttribute('href').startsWith('#') || !link.href.startsWith(root)) continue;
    const url = new URL(link.href);
    if (url.pathname.endsWith('.html') && include !== url.searchParams.has('reference')) {
      link.href = setScope(url, include);
    }
  }
}

function referenceTarget() {
  const target = document.getElementById(location.hash.slice(1));
  const row = target?.closest('.answer, .faq-group, .sections section');
  return row && !row.querySelector('.edition') ? target : null;
}

function revealTarget() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target) return;
  if (!reference.checked && referenceTarget()) {
    reference.checked = true;
    updateLinks();
  }
  if (search && target.closest('[hidden]')) search.value = '';
  filter();
  if (target.closest('.faq-group, .sections section')) target.scrollIntoView();
}

if (reference) {
  reference.checked = new URL(location.href).searchParams.get('reference') === '1';
  reference.addEventListener('change', () => {
    const url = setScope(new URL(location.href), reference.checked);
    if (!reference.checked && referenceTarget()) url.hash = '';
    try { history.replaceState(history.state, '', url); } catch {}
    updateLinks();
    filter();
  });
  window.addEventListener('hashchange', revealTarget);
  revealTarget();
}
updateLinks();
if (search) {
  search.parentElement.hidden = false;
  search.hidden = false;
  search.addEventListener('input', filter);
  window.addEventListener('pageshow', filter);
  filter();
}
