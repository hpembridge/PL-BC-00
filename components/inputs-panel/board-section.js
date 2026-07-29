// ── Board ──
// Renders the list of board-spec cards (Applies to / Board Size / Material /
// Thickness or Sailcloth Reveal) — fully dynamic since the number of specs
// varies. See BC's "Board specs" section in bindery-calculator.js for the
// underlying model and the auto-add/auto-remove logic that keeps every panel
// covered by exactly one spec as cards are narrowed/widened/deleted.
//
// The spec-card list only gets a full innerHTML rebuild when the *set* of
// spec ids changes (a card was added or removed) — otherwise this just
// syncs values/visibility in place, the same way every other field in this
// app avoids stealing focus mid-keystroke. A <select> (not a free-typed
// input) is used for Applies To/Material/Thickness specifically so its
// options can be repopulated on every render without that concern.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-board');
  const listEl = document.getElementById('board-specs-list');
  if (!section || !listEl) return;

  let renderedIds = null; // last-rendered spec id order — detects add/remove

  function appliesToOptionsHtml(spec) {
    return BC.availableGroupsForSpec(spec.id)
      .map(g => `<option value="${g.id}">${SharedInputs.escapeHtml(g.label)}</option>`)
      .join('');
  }

  function cardHtml(spec, panelCount) {
    const showAppliesTo = panelCount > 1;
    return `
      <div class="board-spec-card" data-spec-id="${spec.id}">
        <div class="board-spec-card-header">
          ${showAppliesTo ? `
            <div class="form-group board-spec-applies">
              <label class="form-label">Applies to</label>
              <select class="form-select board-applies-select">${appliesToOptionsHtml(spec)}</select>
            </div>
          ` : ''}
          ${!spec.primary ? '<button type="button" class="icon-btn board-spec-delete" aria-label="Remove board spec">&times;</button>' : ''}
        </div>

        <!-- Board Size: computed default until "Custom" is checked — the
             primary spec defaults to BC.defaultBoardSize() (largest defined
             insert width/height + largest defined offsets, per the
             handoff); every other spec mirrors whatever the primary spec
             currently resolves to. Same mirror+Custom pattern either way,
             just a different default source — see syncCard/wireCard below. -->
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
          <label class="form-label">Material</label>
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
      </div>
    `;
  }

  function wireCard(cardEl, spec) {
    const appliesSelect = cardEl.querySelector('.board-applies-select');
    if (appliesSelect) {
      appliesSelect.addEventListener('change', () => {
        BC.setBoardSpecAppliesTo(spec.id, appliesSelect.value);
      });
    }

    const deleteBtn = cardEl.querySelector('.board-spec-delete');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => BC.removeBoardSpec(spec.id));
    }

    cardEl.querySelector('.board-material-select').addEventListener('change', e => {
      BC.updateBoardSpec(spec.id, { material: e.target.value });
    });
    cardEl.querySelector('.board-davey-thickness').addEventListener('change', e => {
      BC.updateBoardSpec(spec.id, { davey: { thickness: e.target.value } });
    });
    cardEl.querySelector('.board-plastic-thickness').addEventListener('change', e => {
      BC.updateBoardSpec(spec.id, { plastic: { thickness: e.target.value } });
    });

    // Board Size: shows a computed default (BC.effectiveBoardWidth/Height —
    // the insert-size+offset default for the primary spec, or whatever the
    // primary spec resolves to for every other spec) until "Custom" is
    // checked, at which point it prefills with that same current value (a
    // starting point to tweak, not a blank slate) and becomes editable.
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
    const appliesSelect = cardEl.querySelector('.board-applies-select');
    if (appliesSelect) {
      const optionsHtml = appliesToOptionsHtml(spec);
      if (appliesSelect.innerHTML !== optionsHtml) appliesSelect.innerHTML = optionsHtml;
      appliesSelect.value = spec.appliesTo;
    }

    cardEl.querySelector('.board-material-select').value = spec.material;
    cardEl.querySelector('.board-davey-fields').hidden = spec.material !== 'davey';
    cardEl.querySelector('.board-plastic-fields').hidden = spec.material !== 'plastic';
    cardEl.querySelector('.board-woodshop-fields').hidden = spec.material !== 'woodshop';
    cardEl.querySelector('.board-davey-thickness').value = spec.davey.thickness;
    cardEl.querySelector('.board-plastic-thickness').value = spec.plastic.thickness;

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
      listEl.innerHTML = specs.map(s => cardHtml(s, MOCK_PRODUCTION_CONFIG.panelCount)).join('');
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
