(() => {
  const key = 'lanblue.theme';
  const file = location.protocol === 'file:';
  const page = new URL(location.href);
  let theme = file && page.searchParams.get('theme');
  if (!theme) {
    try { theme = localStorage.getItem(key); } catch {}
  }
  if (!['light', 'dark'].includes(theme)) theme = 'system';

  // Apply the choice before loading the stylesheet. CSS follows system changes.
  const root = document.documentElement;
  root.dataset.theme = theme;

  function save() {
    try { localStorage.setItem(key, theme); } catch {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    const picker = document.querySelector('.theme');
    picker.querySelector('input[value="' + theme + '"]').checked = true;
    picker.hidden = false;
    picker.addEventListener('change', event => {
      theme = event.target.value;
      root.dataset.theme = theme;
      save();
      if (file && page.searchParams.has('theme')) {
        page.searchParams.set('theme', theme);
        try { history.replaceState(null, '', page); } catch {}
      }
    });

    // Local HTML files can have separate storage. Carry the choice between them.
    if (file) {
      if (page.searchParams.has('theme')) save();
      function carryTheme(event) {
        const link = event.target.closest('a[href]');
        if (!link) return;
        const target = new URL(link.href);
        if (target.protocol !== 'file:' || !target.pathname.endsWith('.html') ||
            target.pathname === page.pathname) return;
        target.searchParams.set('theme', theme);
        link.href = target;
      }
      document.addEventListener('click', carryTheme);
      document.addEventListener('auxclick', carryTheme);
    }
  });
})();
