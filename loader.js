// ── Component loader ──
// Assembles bindery-calculator.html from its building blocks at runtime.
// Same approach as PL-JM-1.25: every section lives in its own standalone
// .html file (openable and reviewable on its own); this script fetches each
// placeholder's file, swaps in the markup from its <body>, then loads the
// component scripts in order and re-fires DOMContentLoaded so each one
// initializes normally.
//
// NOTE: fetch() only works when the page is served over http (e.g.
// `python3 -m http.server`), not by double-clicking the file (file://).

(function () {
  'use strict';

  // Component scripts, loaded in order AFTER the HTML is assembled.
  // mock-data.js and bindery-calculator.js (the shared state store) must
  // come before every section/preview component that reads BC.state at init.
  //
  // sidebar-component.js belongs here rather than a standalone <script> tag:
  // it registers a plain (non-`{once:true}`) DOMContentLoaded listener, and
  // this file re-dispatches DOMContentLoaded once assembly finishes (see
  // assemble(), below) so every dynamically-loaded component initializes.
  // Loading it as a normal <script> tag would mean its listener catches
  // BOTH the real initial DOMContentLoaded and this file's re-dispatched
  // one, inserting the sidebar twice. Loaded here instead, it runs via
  // loadScript() after the real DOMContentLoaded has already fired, so
  // `document.readyState` is no longer 'loading' and it just calls init()
  // once, synchronously, with no listener registered at all.
  const SCRIPTS = [
    'shared/components/sidebar-component.js',
    'components/shared-inputs.js',
    'mock-data.js',
    'bindery-calculator.js',
    'components/left-rail/left-rail.js',
    'components/inputs-panel/overs-section.js',
    'components/inputs-panel/construction-section.js',
    'components/inputs-panel/exterior-section.js',
    'components/inputs-panel/board-section.js',
    'components/inputs-panel/interior-section.js',
    'components/inputs-panel/binding-type-section.js',
    'components/preview-panel/construction-tab.js',
    'components/preview-panel/material-tab.js',
    'components/preview-panel/material-table.js',
  ];

  // Replace one placeholder with the <body> contents of its component file.
  async function resolveInclude(el) {
    const path = el.getAttribute('data-include');
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
      const markup = await res.text();
      const doc = new DOMParser().parseFromString(markup, 'text/html');
      el.replaceWith(...doc.body.childNodes);
    } catch (err) {
      console.error('[loader] could not load ' + path, err);
      el.replaceWith(
        Object.assign(document.createElement('div'), {
          style: 'padding:12px;color:#b00;font:13px system-ui',
          textContent: 'Failed to load component: ' + path,
        })
      );
    }
  }

  // Load one script and wait for it to finish executing.
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Failed to load script: ' + src));
      document.body.appendChild(s);
    });
  }

  let assembled = false;
  async function assemble() {
    if (assembled) return; // never run twice (we re-fire DOMContentLoaded below)
    assembled = true;

    // 1. Resolve every include. Includes can themselves contain further
    //    [data-include] placeholders (e.g. the Material tab wrapper), so
    //    keep resolving passes until none are left.
    let placeholders = Array.from(document.querySelectorAll('[data-include]'));
    while (placeholders.length) {
      await Promise.all(placeholders.map(resolveInclude));
      placeholders = Array.from(document.querySelectorAll('[data-include]'));
    }

    // 2. Now that the DOM is complete, run the component scripts in order.
    for (const src of SCRIPTS) {
      try {
        await loadScript(src);
      } catch (err) {
        console.error('[loader]', err);
      }
    }

    // 3. Re-fire DOMContentLoaded so scripts that init on it wire up correctly.
    document.dispatchEvent(new Event('DOMContentLoaded'));
  }

  // {once:true} so re-firing DOMContentLoaded (to init the component scripts)
  // doesn't re-trigger assemble itself.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', assemble, { once: true });
  } else {
    assemble();
  }
})();
