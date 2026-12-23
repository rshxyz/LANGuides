(() => {
  // A direct link opens the instructions. Normal page visits leave them folded.
  function expandInstructions() {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches('details.llm-instructions > summary')) target.parentElement.open = true;
  }
  expandInstructions();
  window.addEventListener('hashchange', expandInstructions);

  // A copied preview link should open the same version as the reader saw.
  const recommended = document.querySelector('.versions input#recommended');
  if (recommended) {
    const picker = recommended.closest('.versions');
    function selectVersion() {
      const target = document.getElementById(location.hash.slice(1));
      if (!target || target.id === 'top') return;
      const draft = target === recommended || target.closest('.lanblue-copy');
      const choice = draft ? recommended : picker.querySelector('#current');
      if (choice.checked) return;
      choice.checked = true;
      if (!picker.contains(target)) target.scrollIntoView();
    }
    selectVersion();
    window.addEventListener('hashchange', selectVersion);
    picker.addEventListener('change', event => {
      history.replaceState(null, '', '#' + event.target.id);
    });
  }

  const status = document.createElement('div');
  status.className = 'copy-status';
  status.setAttribute('role', 'status');
  document.body.append(status);
  let timer;

  function announce(message) {
    clearTimeout(timer);
    status.textContent = message;
    timer = setTimeout(() => { status.textContent = ''; }, 1800);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Local files and some embedded browsers restrict the Clipboard API.
      const field = document.createElement('textarea');
      field.value = text;
      field.readOnly = true;
      field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      const previous = document.activeElement;
      document.body.append(field);
      field.select();
      try {
        return document.execCommand('copy');
      } catch {
        return false;
      } finally {
        field.remove();
        previous?.focus({preventScroll: true});
      }
    }
  }

  // Copy the exact prompt displayed in the panel, including line breaks.
  for (const panel of document.querySelectorAll('details.llm-instructions')) {
    const prompt = panel.querySelector('pre');
    if (!prompt) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Copy instructions and code';
    button.addEventListener('click', async () => {
      const instructions = prompt.textContent;
      if (await copy(instructions)) {
        announce('Instructions and code copied');
        return;
      }
      let field = panel.querySelector('textarea');
      if (!field) {
        field = document.createElement('textarea');
        field.readOnly = true;
        field.rows = 6;
        field.setAttribute('aria-label', 'Instructions and code');
        field.value = instructions;
        button.after(field);
      }
      field.focus();
      field.select();
      announce('Copy the selected text');
    });
    prompt.before(button);
  }

  document.addEventListener('click', async event => {
    const link = event.target.closest('a.section-link');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    const url = new URL(link.href);
    if (url.protocol === 'file:') url.searchParams.delete('theme');
    if (!await copy(url.href)) {
      window.prompt('Copy this section link', url.href);
      return;
    }
    announce('Link copied');
  });
})();
