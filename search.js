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

function filterGroups(input, groups, selector, empty) {
  const items = Array.from(groups, group => ({
    group,
    rows: Array.from(group.querySelectorAll(selector), row => ({
      row,
      text: normalize(searchText(row))
    }))
  }));
  function filter() {
    const query = normalize(input.value).trim();
    const words = query.split(' ');
    for (const {group, rows} of items) {
      const results = group.querySelector('.results');
      if (results) {
        results.hidden = !query;
        group.querySelector('.preview').hidden = Boolean(query);
      }
      let matched = false;
      const name = normalize(group.querySelector('h2').textContent);
      for (const {row, text} of rows) {
        row.hidden = !words.every(word => text.includes(word) || name.includes(word));
        matched ||= !row.hidden;
      }
      group.hidden = !matched;
    }
    empty.hidden = items.some(({group}) => !group.hidden);
  }
  input.parentElement.hidden = false;
  input.hidden = false;
  input.addEventListener('input', filter);
  window.addEventListener('pageshow', filter);
  filter();
  return filter;
}

const faq = document.getElementById('filter');
if (faq) {
  const update = filterGroups(faq, document.querySelectorAll('.faq-group'), '.answer', document.getElementById('no-answers'));
  // An in-page link may lead to an answer hidden by the current filter.
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.closest('[hidden]')) {
      faq.value = '';
      update();
      target.scrollIntoView();
    }
  });
} else {
  filterGroups(document.querySelector('#search input'), document.querySelectorAll('.sections section'),
               '.results li', document.getElementById('empty'));
}
