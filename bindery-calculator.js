// ── Bindery Calculator — shared state store ──
// No framework here, so this is the one place all sections/preview panels
// read and write shared data. Components subscribe to be re-rendered
// whenever state changes; they never reach into each other's DOM directly.
//
// Load order matters: this file must load before any component script that
// calls BC.* at init. loader.js's SCRIPTS array is ordered accordingly.
// State itself is built at parse time (not deferred to DOMContentLoaded) so
// it's always ready regardless of exactly when a component's own
// DOMContentLoaded handler happens to fire.

const BC = (function () {
  'use strict';

  // Application values a Material Table row can be tagged with, and which
  // center-panel field(s) filter against each one.
  const APPLICATIONS = [
    'Exterior Material',
    'Wrapped Panel',
    'Pocket',
    'Liner',
    'Center',
    'Corners',
    'Tabs',
    'Slide Pocket',
    'Hidden Screwpost Material',
  ];

  let nextMaterialId = 1;

  const state = {
    overs: null, // number | null

    construction: {
      panelType: '1-panel', // '1-panel' | '2-panel' | '3-panel' | 'gatefold'
      wrap: { value: 0.75, custom: false, customValue: null },
    },

    exterior: {
      materialId: null,
      viscoreRequired: false,
      patternDirection: null, // 'height-from-width' | 'width-from-width'
    },

    board: {
      width: null,
      height: null,
      material: null, // 'davey' | 'plastic' | 'woodshop'
      davey: { thickness: '.120' },
      plastic: { thickness: '.120' },
      woodshop: {
        revealMode: 'preset', // 'preset' (Sailcloth Reveal 1") | 'custom'
        revealCustomWidth: null,
        sides: 'front-only', // 'front-only' | 'front-back'
      },
    },

    interior: {
      wrappedPanels: {
        enabled: false,
        width: null, height: null,
        count: null,
        wrap: { value: 0.75, custom: false, customValue: null },
        materialId: null,
        patternDirection: null,
      },
      lexidePanels: {
        enabled: false,
        width: null, height: null,
        count: null,
      },
      pocket: {
        enabled: false,
        height: { value: 2.5, custom: false, customValue: null },
        materialId: null,
        patternDirection: null,
      },
      liner: {
        enabled: false,
        width: null, height: null,
        materialId: null,
        patternDirection: null,
      },
      centerGap: { value: 0.75, custom: false, customValue: null },
      centersNeeded: 0, // 0 | 1 | 2
      centerMaterialId: null,
      centerPatternDirection: null,
    },

    bindingType: {
      cornersMaterialId: null,
      tabsMaterialId: null,
      slidePocketMaterialId: null,
      hiddenScrewpostMaterialId: null,
    },

    materials: [], // { id, application, name, patternSensitive, rollSize:{value,custom,customValue} }
  };

  const listeners = [];

  function subscribe(fn) {
    listeners.push(fn);
    return () => {
      const i = listeners.indexOf(fn);
      if (i > -1) listeners.splice(i, 1);
    };
  }

  function notify() {
    listeners.forEach(fn => fn(state));
  }

  // Set a value at a dot path (e.g. "interior.pocket.enabled") and notify.
  function set(path, value) {
    const parts = path.split('.');
    let obj = state;
    for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
    obj[parts[parts.length - 1]] = value;
    notify();
  }

  function get(path) {
    return path.split('.').reduce((obj, key) => (obj == null ? obj : obj[key]), state);
  }

  // ── Materials ──

  function addMaterial({ application, name, patternSensitive = false, rollSize }) {
    const row = {
      id: 'mat-' + nextMaterialId++,
      application,
      name,
      patternSensitive,
      rollSize: rollSize || 54, // plain number — the Material Table breaks the default/Custom pattern (see handoff)
    };
    state.materials.push(row);
    notify();
    return row.id;
  }

  function updateMaterial(id, patch) {
    const row = state.materials.find(m => m.id === id);
    if (!row) return;
    Object.assign(row, patch);
    notify();
  }

  // All fields in state that hold a materialId, keyed by their dot path.
  function materialRefPaths() {
    return [
      'exterior.materialId',
      'interior.wrappedPanels.materialId',
      'interior.pocket.materialId',
      'interior.liner.materialId',
      'interior.centerMaterialId',
      'bindingType.cornersMaterialId',
      'bindingType.tabsMaterialId',
      'bindingType.slidePocketMaterialId',
      'bindingType.hiddenScrewpostMaterialId',
    ];
  }

  function removeMaterial(id) {
    const i = state.materials.findIndex(m => m.id === id);
    if (i === -1) return;
    state.materials.splice(i, 1);
    // Any field currently pointing at the deleted material reverts to "None Specified".
    materialRefPaths().forEach(path => {
      if (get(path) === id) set(path, null);
    });
    notify();
  }

  function materialsFor(application) {
    return state.materials.filter(m => m.application === application);
  }

  function materialById(id) {
    return state.materials.find(m => m.id === id) || null;
  }

  // ── Binding Type / mock config helpers ──

  // Binding Type's Corners/Tabs/Slide Pocket/Hidden Screwpost materials are
  // seeded from Job Maintenance (here, the mock config) rather than added by
  // hand. Editing them afterward is local to this tool — it never writes
  // back. Corners/Tabs only get a material when both present and wrapped
  // (unwrapped corners/tabs have no material); Hidden Screwpost Material
  // only applies when screwpost is present and its style is 'hidden'.
  function initMaterialsFromMockConfig() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    if (bt.corners.present && bt.corners.wrapped) {
      const id = addMaterial({ application: 'Corners', ...bt.corners.material });
      set('bindingType.cornersMaterialId', id);
    }
    if (bt.tabs.present && bt.tabs.wrapped) {
      const id = addMaterial({ application: 'Tabs', ...bt.tabs.material });
      set('bindingType.tabsMaterialId', id);
    }
    if (bt.slidePocket.present) {
      const id = addMaterial({ application: 'Slide Pocket', ...bt.slidePocket.material });
      set('bindingType.slidePocketMaterialId', id);
    }
    if (bt.screwpost.present && bt.screwpost.style === 'hidden') {
      const id = addMaterial({ application: 'Hidden Screwpost Material', ...bt.screwpost.hiddenScrewpostMaterial.material });
      set('bindingType.hiddenScrewpostMaterialId', id);
    }
  }

  // Centers Needed's max option depends on panel type (handoff, Interior section).
  function maxCentersFor(panelType) {
    switch (panelType) {
      case '1-panel': return 0;
      case '2-panel': return 1;
      case '3-panel': return 2;
      case 'gatefold': return 2;
      default: return 0;
    }
  }

  // ── Cut entries ──
  // One entry per Application that currently has a material assigned, with
  // an illustrative "cut dimension" pulled from whichever field feeds that
  // application (real cut math is out of scope — see handoff's Notes on
  // scope). Shared by the Material preview tab and the Export report so
  // both read the same numbers.

  function numOr(value, fallback) {
    const n = Number(value);
    return value !== null && value !== '' && !Number.isNaN(n) ? n : fallback;
  }

  function measureValue(measure, fallback) {
    const v = measure.custom ? measure.customValue : measure.value;
    return numOr(v, fallback);
  }

  function parseSize(str, fallback) {
    const n = parseFloat(str);
    return Number.isNaN(n) ? fallback : n;
  }

  function getCutEntries() {
    const s = state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    return [
      { application: 'Exterior Material', materialId: s.exterior.materialId, dimension: numOr(s.board.width, 10), direction: s.exterior.patternDirection },
      { application: 'Wrapped Panel', materialId: s.interior.wrappedPanels.materialId, dimension: numOr(s.interior.wrappedPanels.width, 6), direction: s.interior.wrappedPanels.patternDirection },
      { application: 'Pocket', materialId: s.interior.pocket.materialId, dimension: measureValue(s.interior.pocket.height, 2.5), direction: s.interior.pocket.patternDirection },
      { application: 'Liner', materialId: s.interior.liner.materialId, dimension: numOr(s.interior.liner.width, 6), direction: s.interior.liner.patternDirection },
      { application: 'Center', materialId: s.interior.centerMaterialId, dimension: numOr(s.board.height, 6), direction: s.interior.centerPatternDirection },
      { application: 'Corners', materialId: s.bindingType.cornersMaterialId, dimension: parseSize(bt.corners.size, 4), direction: null },
      { application: 'Tabs', materialId: s.bindingType.tabsMaterialId, dimension: parseSize(bt.tabs.size, 4), direction: null },
      { application: 'Slide Pocket', materialId: s.bindingType.slidePocketMaterialId, dimension: 6, direction: null },
      { application: 'Hidden Screwpost Material', materialId: s.bindingType.hiddenScrewpostMaterialId, dimension: 4, direction: null },
    ];
  }

  initMaterialsFromMockConfig();

  // ── Job header row (job number/name + breadcrumb) ──
  // Static markup lives in bindery-calculator.html / components/topbar —
  // this just feeds them from the mock config, same source as everything
  // else in Binding Type. Subscribed defensively in case a future edit path
  // ever changes job number/name; today nothing writes to these fields.
  function renderJobHeader() {
    const jobNumberEl = document.getElementById('bc-job-number');
    const jobNameEl = document.getElementById('bc-job-name');
    const breadcrumbEl = document.getElementById('bc-breadcrumb-job');
    if (jobNumberEl) jobNumberEl.textContent = MOCK_PRODUCTION_CONFIG.jobNumber;
    if (jobNameEl) jobNameEl.textContent = MOCK_PRODUCTION_CONFIG.jobName;
    if (breadcrumbEl) breadcrumbEl.textContent = `(${MOCK_PRODUCTION_CONFIG.jobNumber}) ${MOCK_PRODUCTION_CONFIG.jobName}`;
  }
  renderJobHeader();
  subscribe(renderJobHeader);

  // ── Shell chrome: preview tabs, Cancel / Export ──
  // Cancel/Export are placeholders for now — see Task #9 (Wire Cancel/Export
  // buttons and final review pass) for the real report-building behavior.

  function cancel() {
    if (confirm('Discard this calculation and close?')) {
      window.location.href = 'index.html';
    }
  }

  // Printable report for the figuring team / material pullers — same
  // materials-and-quantities data as the right-panel preview, plus the cut
  // dimensions computed in the Interior section (handoff, "Layout" and
  // "Material Table"). Self-contained inline styles since this opens in a
  // fresh window with no access to the app's own stylesheet.
  function exportReport() {
    const s = state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const totalQty = MOCK_PRODUCTION_CONFIG.jobQuantity + (s.overs || 0);

    function boardSummary() {
      if (s.board.material === 'davey') return `Davey ${s.board.davey.thickness}`;
      if (s.board.material === 'plastic') return `Plastic ${s.board.plastic.thickness}`;
      if (s.board.material === 'woodshop') return 'Woodshop Component';
      return 'Not specified';
    }

    const materialRows = getCutEntries()
      .filter(e => e.materialId && materialById(e.materialId))
      .map(e => {
        const m = materialById(e.materialId);
        return `<tr>
          <td>${esc(e.application)}</td>
          <td>${esc(m.name)}</td>
          <td>${m.patternSensitive ? 'Yes' : 'No'}</td>
          <td>${m.rollSize}"</td>
          <td>${e.dimension}"</td>
          <td>${totalQty}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="6">No materials applied.</td></tr>';

    const interiorRows = [];
    if (s.interior.wrappedPanels.enabled) {
      const w = s.interior.wrappedPanels;
      const wrapVal = w.wrap.custom ? w.wrap.customValue : w.wrap.value;
      interiorRows.push(`<tr><td>Wrapped Panel(s)</td><td>${esc(w.width || '—')}" x ${esc(w.height || '—')}"</td><td>${esc(w.count ?? '—')}</td><td>Wrap ${esc(wrapVal ?? '—')}"</td></tr>`);
    }
    if (s.interior.lexidePanels.enabled) {
      const l = s.interior.lexidePanels;
      interiorRows.push(`<tr><td>Lexide Panel(s)</td><td>${esc(l.width || '—')}" x ${esc(l.height || '—')}"</td><td>${esc(l.count ?? '—')}</td><td>—</td></tr>`);
    }
    if (s.interior.pocket.enabled) {
      const p = s.interior.pocket;
      const h = p.height.custom ? p.height.customValue : p.height.value;
      interiorRows.push(`<tr><td>Pocket</td><td>—</td><td>—</td><td>Height ${esc(h ?? '—')}"</td></tr>`);
    }
    if (s.interior.liner.enabled) {
      const l = s.interior.liner;
      interiorRows.push(`<tr><td>Liner</td><td>${esc(l.width || '—')}" x ${esc(l.height || '—')}"</td><td>—</td><td>—</td></tr>`);
    }
    const interiorHtml = interiorRows.length
      ? interiorRows.join('')
      : '<tr><td colspan="4">No interior panels/pocket/liner specified.</td></tr>';

    function esc(v) {
      return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    const html = `<!doctype html>
<html>
<head>
<meta charset="UTF-8" />
<title>Bindery Calculator — Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1a1d23; margin: 32px; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  h2 { font-size: 14px; margin: 24px 0 8px; border-bottom: 1px solid #dde2ea; padding-bottom: 4px; }
  .sub { color: #6b7280; font-size: 13px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 8px; }
  th, td { border: 1px solid #dde2ea; padding: 6px 8px; text-align: left; }
  th { background: #f3f4f6; }
  .pills span { display: inline-block; background: #f3f4f6; border: 1px solid #dde2ea; border-radius: 999px; padding: 3px 10px; margin: 2px; font-size: 12px; }
  .note { color: #9aa3b0; font-size: 11px; margin-top: 4px; }
  button { font-size: 13px; padding: 8px 16px; margin-bottom: 20px; cursor: pointer; }
  @media print { button { display: none; } }
</style>
</head>
<body>
  <button onclick="window.print()">Print</button>
  <h1>Bindery Calculator — Report</h1>
  <div class="sub">Job quantity: ${totalQty} (job ${MOCK_PRODUCTION_CONFIG.jobQuantity} + overs ${s.overs || 0}) · Panel type: ${esc(s.construction.panelType)} · Board: ${esc(boardSummary())}</div>

  <h2>Construction &amp; Binding</h2>
  <div class="pills">
    ${bt.rings ? '<span>Rings</span>' : ''}
    ${bt.corners.present && bt.corners.wrapped ? `<span>Corners — ${esc(bt.corners.size)}</span>` : ''}
    ${bt.tabs.present && bt.tabs.wrapped ? `<span>Tabs — ${esc(bt.tabs.size)}</span>` : ''}
    ${bt.slidePocket.present ? `<span>Slide Pocket — ${bt.slidePocket.openingPosition === 'top' ? 'Top' : 'Side'}</span>` : ''}
    ${bt.screwpost.present ? `<span>Screwpost — ${bt.screwpost.style === 'hidden' ? 'Hidden' : 'Exposed'}</span>` : ''}
    ${bt.screwpost.present && bt.screwpost.style === 'hidden' ? `<span>Hidden Screwpost — ${bt.screwpost.hiddenScrewpostMaterial.menuStyle === 'bookcloth' ? 'Bookcloth' : 'Regular'}</span>` : ''}
    ${bt.cord.present ? `<span>Cord${bt.cord.tube ? ' (Tube)' : ''}</span>` : ''}
    ${s.exterior.viscoreRequired ? '<span>Viscore Required</span>' : ''}
  </div>

  <h2>Materials &amp; Quantities</h2>
  <table>
    <thead><tr><th>Application</th><th>Material</th><th>Pattern Sensitive</th><th>Roll Size</th><th>Cut Dimension</th><th>Quantity Needed</th></tr></thead>
    <tbody>${materialRows}</tbody>
  </table>
  <div class="note">Cut dimensions and quantities are illustrative placeholders — see prototype scope notes.</div>

  <h2>Interior — Cut Dimensions</h2>
  <table>
    <thead><tr><th>Item</th><th>Size</th><th>Count</th><th>Notes</th></tr></thead>
    <tbody>${interiorHtml}</tbody>
  </table>
</body>
</html>`;

    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
      alert('Could not open the report — check your browser\'s popup blocker.');
      return;
    }
    reportWindow.document.write(html);
    reportWindow.document.close();
  }

  return {
    APPLICATIONS,
    state,
    subscribe,
    notify,
    set,
    get,
    addMaterial,
    updateMaterial,
    removeMaterial,
    materialsFor,
    materialById,
    maxCentersFor,
    getCutEntries,
    cancel,
    exportReport,
  };
})();

function switchPreviewTab(name) {
  document.querySelectorAll('.bc-preview-tab').forEach(btn => btn.classList.remove('active'));
  document.getElementById('bc-tab-btn-' + name).classList.add('active');
  document.querySelectorAll('.bc-preview-panel').forEach(panel => panel.classList.remove('active'));
  document.getElementById('bc-tab-' + name).classList.add('active');
}
