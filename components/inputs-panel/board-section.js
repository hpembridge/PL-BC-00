// ── Board ──
// Renders the board-spec card (Board Size / Board Material / Thickness or
// Sailcloth Reveal, plus Exterior Material/Wrap/Viscore). There's always
// exactly one spec now (the "Applies to" picker that used to let a spec
// cover just a subset of the job's panels, splitting into multiple cards,
// has been removed) — see BC's "Board specs" section in bindery-calculator.js
// for the underlying model.
//
// The card only gets a full innerHTML rebuild the first time (there's only
// ever one spec id, so this never re-triggers after that) — otherwise this
// just syncs values/visibility in place, the same way every other field in
// this app avoids stealing focus mid-keystroke. A <select> (not a
// free-typed input) is used for Material/Thickness specifically so its
// options can be repopulated on every render without that concern.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-board');
  const listEl = document.getElementById('board-specs-list');
  if (!section || !listEl) return;

  // Panel count is fixed job data (MOCK_PRODUCTION_CONFIG.panelCount never
  // changes at runtime), so this pill is set once here rather than wired up
  // through BC.subscribe like the rest of the section.
  const panelTypePill = document.getElementById('construction-panel-type-pill');
  if (panelTypePill) panelTypePill.textContent = `${MOCK_PRODUCTION_CONFIG.panelCount}-Panel`;

  let renderedIds = null; // last-rendered spec id order — detects add/remove

  function cardHtml(spec) {
    return `
      <div class="board-spec-card" data-spec-id="${spec.id}">
        <!-- Board Size: computed default until "Custom" is checked — see
             BC.defaultBoardSize() (largest defined insert width/height +
             largest defined offsets, per the handoff). -->
        <div class="form-group">
          <label class="form-label">Board Size</label>
          <div class="measure-row">
            <div class="dim-pair board-size-mirror">
              <input type="number" step="0.01" min="0" class="form-input dim-input board-size-width" placeholder="Width" />
              <span class="dim-x">×</span>
              <input type="number" step="0.01" min="0" class="form-input dim-input board-size-height" placeholder="Height" />
              <span class="dim-unit">"</span>
            </div>
            <label class="check-row measure-custom-toggle board-size-custom-toggle">
              <input type="checkbox" class="board-size-custom-checkbox" />
              Custom
            </label>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Board Material</label>
          <select class="form-select board-material-select">
            <option value="davey">Davey</option>
            <option value="plastic">Plastic</option>
            <option value="woodshop">Woodshop Component</option>
          </select>
        </div>

        <div class="bc-subgroup board-davey-fields">
          <div class="form-group">
            <label class="form-label">Thickness</label>
            <select class="form-select board-davey-thickness">
              <option value=".120">.120</option>
              <option value=".98">.98</option>
              <option value=".70">.70</option>
              <option value="padded">Padded</option>
            </select>
          </div>
        </div>

        <div class="bc-subgroup board-plastic-fields">
          <div class="form-group">
            <label class="form-label">Thickness</label>
            <select class="form-select board-plastic-thickness">
              <option value=".120">.120</option>
            </select>
          </div>
        </div>

        <div class="bc-subgroup board-woodshop-fields">
          <div class="measure-field" data-path="boardSpecs.${spec.id}.woodshop.reveal">
            <label class="form-label">Sailcloth Reveal</label>
            <div class="measure-row">
              <div class="measure-input-wrap">
                <input type="number" step="0.01" min="0" class="form-input measure-input" disabled />
                <span class="measure-unit">"</span>
              </div>
              <label class="check-row measure-custom-toggle">
                <input type="checkbox" class="measure-custom-checkbox" />
                Custom
              </label>
            </div>
          </div>
        </div>

        <!-- Exterior Material/Wrap/Viscore moved in from the old standalone
             Exterior section — there's only one exterior wrap for the whole
             piece (see BC.cutDimensionsFor('Exterior Material')). The label
             swaps to "Sailcloth Reveal Material" when this card's core is
             Woodshop Component — see syncCard() below. -->
        <div class="form-group">
          <label class="form-label board-exterior-material-label">Exterior Material</label>
          <div class="material-field" data-path="exterior.materialId" data-application="Exterior Material">
            <input type="text" class="form-input material-input" autocomplete="off" placeholder="Type or select a material" />
            <label class="material-pattern-toggle">
              <input type="checkbox" class="material-pattern-input" />
              Pattern Sensitive
            </label>
          </div>
        </div>

        <div class="board-wrap-viscore-row">
          <div class="measure-field" data-path="construction.wrap">
            <label class="form-label">Wrap</label>
            <div class="measure-row">
              <div class="measure-input-wrap">
                <input type="number" step="0.01" min="0" class="form-input measure-input" disabled />
                <span class="measure-unit">"</span>
              </div>
              <label class="check-row measure-custom-toggle">
                <input type="checkbox" class="measure-custom-checkbox" />
                Custom
              </label>
            </div>
          </div>

          <label class="check-row" data-path="exterior.viscoreRequired">
            <input type="checkbox" />
            Viscore Required
          </label>
        </div>

        <div class="form-group pattern-direction" data-material-path="exterior.materialId" hidden>
          <label class="form-label">Pattern Direction</label>
          <div class="btn-group" data-path="exterior.patternDirection">
            <button type="button" class="btn-group-option" data-value="height-from-width">Cut material height from roll width</button>
            <button type="button" class="btn-group-option" data-value="width-from-width">Cut material width from roll width</button>
          </div>
        </div>
      </div>
    `;
  }

  function wireCard(cardEl, spec) {
    cardEl.querySelector('.board-material-select').addEventListener('change', e => {
      BC.updateBoardSpec(spec.id, { material: e.target.value });
    });
    cardEl.querySelector('.board-davey-thickness').addEventListener('change', e => {
      BC.updateBoardSpec(spec.id, { davey: { thickness: e.target.value } });
    });
    cardEl.querySelector('.board-plastic-thickness').addEventListener('change', e => {
      BC.updateBoardSpec(spec.id, { plastic: { thickness: e.target.value } });
    });

    // Board Size: shows a computed default (BC.effectiveBoardWidth/Height)
    // until "Custom" is checked, at which point it prefills with that same
    // current value (a starting point to tweak, not a blank slate) and
    // becomes editable.
    const customCheckbox = cardEl.querySelector('.board-size-custom-checkbox');
    const widthInput = cardEl.querySelector('.board-size-width');
    const heightInput = cardEl.querySelector('.board-size-height');
    customCheckbox.addEventListener('change', () => {
      const useCustomSize = customCheckbox.checked;
      const patch = { useCustomSize };
      if (useCustomSize) {
        const current = BC.state.boardSpecs[spec.id];
        if (current.width == null) patch.width = BC.effectiveBoardWidth(spec);
        if (current.height == null) patch.height = BC.effectiveBoardHeight(spec);
      }
      BC.updateBoardSpec(spec.id, patch);
    });
    widthInput.addEventListener('input', () => {
      BC.updateBoardSpec(spec.id, { width: widthInput.value === '' ? null : Number(widthInput.value) });
    });
    heightInput.addEventListener('input', () => {
      BC.updateBoardSpec(spec.id, { height: heightInput.value === '' ? null : Number(heightInput.value) });
    });
  }

  function syncCard(cardEl, spec) {
    cardEl.querySelector('.board-material-select').value = spec.material;
    cardEl.querySelector('.board-davey-fields').hidden = spec.material !== 'davey';
    cardEl.querySelector('.board-plastic-fields').hidden = spec.material !== 'plastic';
    cardEl.querySelector('.board-woodshop-fields').hidden = spec.material !== 'woodshop';
    cardEl.querySelector('.board-davey-thickness').value = spec.davey.thickness;
    cardEl.querySelector('.board-plastic-thickness').value = spec.plastic.thickness;

    // Woodshop Component reframes the exterior material as the sailcloth's
    // reveal material, so the label reflects that instead of the generic
    // default.
    const exteriorMaterialLabel = cardEl.querySelector('.board-exterior-material-label');
    if (exteriorMaterialLabel) {
      exteriorMaterialLabel.textContent = spec.material === 'woodshop' ? 'Sailcloth Reveal Material' : 'Exterior Material';
    }

    const widthInput = cardEl.querySelector('.board-size-width');
    const heightInput = cardEl.querySelector('.board-size-height');
    const customCheckbox = cardEl.querySelector('.board-size-custom-checkbox');
    customCheckbox.checked = spec.useCustomSize;
    widthInput.disabled = !spec.useCustomSize;
    heightInput.disabled = !spec.useCustomSize;
    if (document.activeElement !== widthInput) widthInput.value = BC.effectiveBoardWidth(spec) ?? '';
    if (document.activeElement !== heightInput) heightInput.value = BC.effectiveBoardHeight(spec) ?? '';
  }

  function render() {
    const specs = BC.boardSpecList();
    const ids = specs.map(s => s.id).join(',');

    if (ids !== renderedIds) {
      listEl.innerHTML = specs.map(s => cardHtml(s)).join('');
      listEl.querySelectorAll('.board-spec-card').forEach(cardEl => {
        const spec = specs.find(s => s.id === cardEl.dataset.specId);
        SharedInputs.init(cardEl);
        wireCard(cardEl, spec);
      });
      renderedIds = ids;
    }

    listEl.querySelectorAll('.board-spec-card').forEach(cardEl => {
      const spec = specs.find(s => s.id === cardEl.dataset.specId);
      if (!spec) return;
      SharedInputs.render(cardEl);
      syncCard(cardEl, spec);
    });
  }

  BC.subscribe(render);
  render();
});
