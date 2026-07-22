// ── Material Table ──
// Add/edit/remove this job's materials — the source of truth every
// center-panel material dropdown reads from and writes back to (see
// BC.materialsFor / BC.updateMaterial / BC.removeMaterial in
// bindery-calculator.js). Rebuilding the whole tbody on every change would
// steal focus mid-keystroke, so render() only rebuilds rows when the set of
// row ids actually changes (add/delete); an in-place edit just updates
// values on the existing row.

document.addEventListener('DOMContentLoaded', function () {
  const tbody = document.getElementById('material-table-body');
  if (!tbody) return;

  const addApplicationSelect = document.getElementById('material-add-application');
  const addNameInput = document.getElementById('material-add-name');
  const addPatternCheckbox = document.getElementById('material-add-pattern');
  const addRollSizeInput = document.getElementById('material-add-rollsize');
  const addBtn = document.getElementById('material-add-btn');

  addApplicationSelect.innerHTML = BC.APPLICATIONS
    .map(a => `<option value="${a}">${a}</option>`).join('');

  function rollSizeFlag(m) {
    return m.rollSize !== 54 ? '<span class="rollsize-flag" title="Non-default roll size">≠ 54&quot;</span>' : '';
  }

  function rowHtml(m) {
    return `
      <tr data-id="${m.id}">
        <td class="col-application">
          <select class="form-select row-application">
            ${BC.APPLICATIONS.map(a => `<option value="${a}" ${a === m.application ? 'selected' : ''}>${a}</option>`).join('')}
          </select>
        </td>
        <td class="col-name"><input type="text" class="form-input row-name" value="${SharedInputs.escapeHtml(m.name)}" /></td>
        <td class="col-pattern" style="text-align: center">
          <input type="checkbox" class="row-pattern" ${m.patternSensitive ? 'checked' : ''} />
        </td>
        <td class="col-rollsize">
          <div class="rollsize-cell">
            <input type="number" min="0" class="form-input row-rollsize" value="${m.rollSize}" />
            ${rollSizeFlag(m)}
          </div>
        </td>
        <td class="col-delete"><button type="button" class="row-delete" aria-label="Delete material">&times;</button></td>
      </tr>
    `;
  }

  function wireRow(tr) {
    const id = tr.dataset.id;
    tr.querySelector('.row-application').addEventListener('change', e => {
      BC.updateMaterial(id, { application: e.target.value });
    });
    tr.querySelector('.row-name').addEventListener('input', e => {
      BC.updateMaterial(id, { name: e.target.value });
    });
    tr.querySelector('.row-pattern').addEventListener('change', e => {
      BC.updateMaterial(id, { patternSensitive: e.target.checked });
    });
    tr.querySelector('.row-rollsize').addEventListener('input', e => {
      BC.updateMaterial(id, { rollSize: e.target.value === '' ? 54 : Number(e.target.value) });
    });
    tr.querySelector('.row-delete').addEventListener('click', () => {
      BC.removeMaterial(id);
    });
  }

  function updateRowValues(tr, m) {
    const appSelect = tr.querySelector('.row-application');
    if (document.activeElement !== appSelect) appSelect.value = m.application;

    const nameInput = tr.querySelector('.row-name');
    if (document.activeElement !== nameInput) nameInput.value = m.name;

    tr.querySelector('.row-pattern').checked = m.patternSensitive;

    const rollInput = tr.querySelector('.row-rollsize');
    if (document.activeElement !== rollInput) rollInput.value = m.rollSize;

    const cell = tr.querySelector('.rollsize-cell');
    const existingFlag = cell.querySelector('.rollsize-flag');
    const nonDefault = m.rollSize !== 54;
    if (nonDefault && !existingFlag) {
      cell.insertAdjacentHTML('beforeend', rollSizeFlag(m));
    } else if (!nonDefault && existingFlag) {
      existingFlag.remove();
    }
  }

  function render() {
    const materials = BC.state.materials;
    const existingRows = Array.from(tbody.querySelectorAll('tr[data-id]'));
    const existingIds = existingRows.map(r => r.dataset.id);
    const currentIds = materials.map(m => m.id);
    const sameSet = existingIds.length === currentIds.length && existingIds.every((id, i) => id === currentIds[i]);

    if (!sameSet) {
      tbody.innerHTML = materials.length
        ? materials.map(rowHtml).join('')
        : '<tr class="material-table-empty"><td colspan="5">No materials yet — add one below.</td></tr>';
      tbody.querySelectorAll('tr[data-id]').forEach(wireRow);
    } else {
      existingRows.forEach(tr => {
        const m = materials.find(mm => mm.id === tr.dataset.id);
        if (m) updateRowValues(tr, m);
      });
    }
  }

  addBtn.addEventListener('click', () => {
    const name = addNameInput.value.trim();
    if (!name) {
      addNameInput.focus();
      return;
    }
    BC.addMaterial({
      application: addApplicationSelect.value,
      name,
      patternSensitive: addPatternCheckbox.checked,
      rollSize: addRollSizeInput.value === '' ? 54 : Number(addRollSizeInput.value),
    });
    addNameInput.value = '';
    addPatternCheckbox.checked = false;
    addRollSizeInput.value = '54';
  });

  BC.subscribe(render);
  render();
});
