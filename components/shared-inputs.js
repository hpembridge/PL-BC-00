// ── Shared input patterns — wiring ──
// Section components build their markup with the data-* attributes below,
// then call SharedInputs.init(rootEl) once and SharedInputs.render(rootEl)
// whenever BC state changes (typically from a BC.subscribe callback). init
// wires listeners; render syncs displayed values/visibility from state —
// keeping the two separate means render can be called as often as needed
// without double-binding events.

const SharedInputs = (function () {
  'use strict';

  function formatInches(value) {
    if (value == null || value === '') return '';
    const n = Number(value);
    if (Number.isNaN(n)) return String(value) + '"';
    let s = String(n);
    if (s.startsWith('0.')) s = s.slice(1); // .75 not 0.75, matching the handoff's notation
    return s + '"';
  }

  // ── Measurement: default value (disabled) + Custom checkbox override ──
  // data-path resolves to a {value, custom, customValue} object in BC.state.

  function initMeasureFields(root) {
    root.querySelectorAll('.measure-field[data-path]').forEach(field => {
      const path = field.dataset.path;
      const input = field.querySelector('.measure-input');
      const checkbox = field.querySelector('.measure-custom-checkbox');

      checkbox.addEventListener('change', () => {
        const custom = checkbox.checked;
        BC.set(path + '.custom', custom);
        if (!custom) BC.set(path + '.customValue', null);
        else input.focus();
      });

      input.addEventListener('input', () => {
        BC.set(path + '.customValue', input.value === '' ? null : Number(input.value));
      });
    });
  }

  function renderMeasureFields(root) {
    root.querySelectorAll('.measure-field[data-path]').forEach(field => {
      const path = field.dataset.path;
      const m = BC.get(path);
      if (!m) return;
      const input = field.querySelector('.measure-input');
      const checkbox = field.querySelector('.measure-custom-checkbox');
      checkbox.checked = m.custom;
      input.disabled = !m.custom;
      const value = m.custom ? m.customValue : m.value;
      if (document.activeElement !== input) input.value = value ?? '';
      input.placeholder = m.custom ? '0.00' : '';
    });
  }

  // ── Measurement: W" x H" dimension pair ──
  // data-path resolves to an object with .width / .height in BC.state.

  function initDimPairs(root) {
    root.querySelectorAll('.dim-pair[data-path]').forEach(pair => {
      const path = pair.dataset.path;
      pair.querySelectorAll('.dim-input').forEach(input => {
        const dim = input.dataset.dim; // 'width' | 'height'
        input.addEventListener('input', () => {
          BC.set(path + '.' + dim, input.value === '' ? null : input.value);
        });
      });
    });
  }

  function renderDimPairs(root) {
    root.querySelectorAll('.dim-pair[data-path]').forEach(pair => {
      const path = pair.dataset.path;
      const obj = BC.get(path);
      if (!obj) return;
      pair.querySelectorAll('.dim-input').forEach(input => {
        const dim = input.dataset.dim;
        const v = obj[dim];
        if (document.activeElement !== input) input.value = v == null ? '' : v;
      });
    });
  }

  // ── Single-select button group ──
  // data-path resolves to a scalar in BC.state; each option button carries
  // data-value.

  function initButtonGroups(root) {
    root.querySelectorAll('.btn-group[data-path]').forEach(group => {
      const path = group.dataset.path;
      group.querySelectorAll('.btn-group-option').forEach(btn => {
        btn.addEventListener('click', () => {
          BC.set(path, btn.dataset.value);
        });
      });
    });
  }

  function renderButtonGroups(root) {
    root.querySelectorAll('.btn-group[data-path]').forEach(group => {
      const path = group.dataset.path;
      const current = BC.get(path);
      group.querySelectorAll('.btn-group-option').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === String(current));
      });
    });
  }

  // ── Whole-row checkbox ──
  // data-path resolves to a boolean. Optional data-reveals is a selector
  // (scoped to the same root) whose [hidden] is toggled with the checkbox.

  function initCheckRows(root) {
    root.querySelectorAll('.check-row[data-path]').forEach(row => {
      const path = row.dataset.path;
      const checkbox = row.querySelector('input[type="checkbox"]');
      checkbox.addEventListener('change', () => {
        BC.set(path, checkbox.checked);
      });
    });
  }

  function renderCheckRows(root) {
    root.querySelectorAll('.check-row[data-path]').forEach(row => {
      const path = row.dataset.path;
      const checked = !!BC.get(path);
      const checkbox = row.querySelector('input[type="checkbox"]');
      checkbox.checked = checked;
      row.classList.toggle('checked', checked);
      if (row.dataset.reveals) {
        const target = root.querySelector(row.dataset.reveals);
        if (target) target.hidden = !checked;
      }
    });
  }

  // ── Material field (two-way synced with the Material Table) ──
  // A free-text input (with a datalist of every material already defined
  // anywhere in the job, for autocomplete/reuse across Applications) plus a
  // Pattern Sensitive checkbox, replacing the old <select> dropdown.
  // data-path still resolves to a materialId (or null) in BC.state — typing
  // a name that matches an existing material (by name, any Application)
  // reuses that same Material Table row and just adds this field's
  // Application to it (so e.g. "Holliston Arrestox Navy" used for both Slide
  // Pocket and Tabs is one row, not two); typing a new name creates one.
  // There's no standalone "add material" control anymore — every row in the
  // Material Table exists because some field here resolved it into being
  // (see BC.resolveMaterial/BC.unlinkMaterialApplication). The checkbox
  // reads/writes that material's patternSensitive flag, so checking it here
  // is the same edit as checking it in the Material preview's detail editor.
  // data-application is the Application this field itself represents.

  const MATERIALS_DATALIST_ID = 'materials-datalist';

  function initMaterialFields(root) {
    root.querySelectorAll('.material-field[data-path]').forEach(field => {
      const path = field.dataset.path;
      const application = field.dataset.application;
      const input = field.querySelector('.material-input');
      const checkbox = field.querySelector('.material-pattern-input');
      input.setAttribute('list', MATERIALS_DATALIST_ID);

      // Commit on change (blur/Enter/datalist pick), not on every keystroke —
      // otherwise a new Material Table row would get created on each
      // character typed.
      input.addEventListener('change', () => {
        const previousId = BC.get(path);
        if (previousId) BC.unlinkMaterialApplication(previousId, application);

        const name = input.value.trim();
        if (!name) {
          BC.set(path, null);
          return;
        }
        const id = BC.resolveMaterial(application, name, checkbox.checked);
        BC.set(path, id);
      });

      checkbox.addEventListener('change', () => {
        const id = BC.get(path);
        if (id) BC.updateMaterial(id, { patternSensitive: checkbox.checked });
        // If no material is linked yet (name not committed), the checked
        // state just waits in the DOM and is picked up as the initial
        // patternSensitive value whenever the name field's change handler
        // above creates the material.
      });
    });
  }

  function renderMaterialFields(root) {
    // One shared datalist of every material name defined anywhere in the
    // job, deduped, used by every material field regardless of Application.
    let datalist = document.getElementById(MATERIALS_DATALIST_ID);
    if (!datalist) {
      datalist = document.createElement('datalist');
      datalist.id = MATERIALS_DATALIST_ID;
      document.body.appendChild(datalist);
    }
    const seen = new Set();
    const names = BC.state.materials.filter(m => {
      const key = m.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    datalist.innerHTML = names.map(m => `<option value="${escapeHtml(m.name)}"></option>`).join('');

    root.querySelectorAll('.material-field[data-path]').forEach(field => {
      const path = field.dataset.path;
      const input = field.querySelector('.material-input');
      const checkbox = field.querySelector('.material-pattern-input');

      const current = BC.get(path);
      const material = current ? BC.materialById(current) : null;
      if (document.activeElement !== input) input.value = material ? material.name : '';
      // Only sync the checkbox down from state when a material is actually
      // linked — otherwise a stray BC.notify() (from unrelated state changes)
      // would stomp a pre-check the user made before typing a name yet.
      if (material) checkbox.checked = !!material.patternSensitive;
    });
  }

  // ── Pattern direction ──
  // A 2-option button group that only appears once a pattern-sensitive
  // material is applied. data-material-path points at the same materialId
  // path as the field's dropdown; data-path is where the direction is stored.

  function renderPatternDirection(root) {
    root.querySelectorAll('.pattern-direction[data-material-path]').forEach(el => {
      const materialId = BC.get(el.dataset.materialPath);
      const material = materialId ? BC.materialById(materialId) : null;
      el.hidden = !material || !material.patternSensitive;
    });
  }

  // ── Generic conditional visibility ──
  // data-show-if="path"            → visible when BC.get(path) is truthy
  // data-show-if-equals="path:val" → visible when BC.get(path) === val
  //                                   (val may be "a|b|c" to match any of them)

  function renderConditionals(root) {
    root.querySelectorAll('[data-show-if]').forEach(el => {
      el.hidden = !BC.get(el.dataset.showIf);
    });
    root.querySelectorAll('[data-show-if-equals]').forEach(el => {
      const [path, vals] = el.dataset.showIfEquals.split(':');
      const current = String(BC.get(path));
      el.hidden = !vals.split('|').includes(current);
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  // Deterministic pseudo-color from a material name, so the same material
  // reads as the same swatch color everywhere it's shown in the preview.
  function colorForName(str) {
    if (!str) return '#c9ced6';
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    return `hsl(${hash % 360}, 55%, 65%)`;
  }

  function init(root) {
    initMeasureFields(root);
    initDimPairs(root);
    initButtonGroups(root);
    initCheckRows(root);
    initMaterialFields(root);
    render(root);
  }

  function render(root) {
    renderMeasureFields(root);
    renderDimPairs(root);
    renderButtonGroups(root);
    renderCheckRows(root);
    renderMaterialFields(root);
    renderPatternDirection(root);
    renderConditionals(root);
  }

  return { init, render, formatInches, escapeHtml, colorForName };
})();
