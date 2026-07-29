// ── Material Table ──
// The roster of this job's materials — Material Name / Application / Total
// Yardage / Waste, read-only here (editing Name, Pattern Sensitive, and Roll
// Width happens in the detail editor above — see material-tab.js/html, which
// this shares BC.state with). Built entirely from what's assigned in
// bc-inputs — there's no standalone "add material" control; a row exists
// only because some field's material resolved into it (BC.resolveMaterial)
// and disappears once no field references it (BC.unlinkMaterialApplication).
// A material used by more than one Application (e.g. the same "Holliston
// Arrestox Navy" assigned to both Slide Pocket and Tabs) is a single row
// listing every Application it's tagged with, not one row per Application.
// Clicking a row (or its eye icon) selects it, driving the detail
// editor + roll diagram above via BC.selectMaterial. Rows have no inputs of
// their own, so the whole tbody can simply be re-rendered on every
// BC.notify() without worrying about stealing focus.

document.addEventListener('DOMContentLoaded', function () {
  const tbody = document.getElementById('material-table-body');
  if (!tbody) return;

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  // Same tiling math as material-tab.js's roll diagram (BC.yardageStatsForMaterial
  // — tiles the job's fixed figure size across this material's roll, in
  // whichever orientation it's set to), so the table and diagram always agree.
  function yardageAndWaste(m) {
    const stats = BC.yardageStatsForMaterial(m);
    if (stats.columns === 0) return { yardage: '—', waste: 'Roll too narrow' };
    return {
      yardage: `${stats.totalYards} yd`,
      waste: stats.wasteWidth > 0 ? `${round2(stats.wasteWidth)}" x ${stats.totalYards} yd` : 'None',
    };
  }

  function rowHtml(m, selectedId) {
    const selected = m.id === selectedId;
    const { yardage, waste } = yardageAndWaste(m);
    const applicationText = m.applications.join(', ');
    return `
      <tr data-id="${m.id}" class="${selected ? 'selected' : ''}">
        <td class="col-select">
          <input type="radio" class="row-select" name="material-table-select" aria-label="View ${SharedInputs.escapeHtml(m.name)}" ${selected ? 'checked' : ''} />
        </td>
        <td class="col-name"><strong>${SharedInputs.escapeHtml(m.name)}</strong></td>
        <td class="col-application"><em>${SharedInputs.escapeHtml(applicationText)}</em></td>
        <td class="col-yardage">${yardage}</td>
        <td class="col-waste">${waste}</td>
        <td class="col-delete"><button type="button" class="row-delete" aria-label="Delete material">&times;</button></td>
      </tr>
    `;
  }

  function wireRow(tr) {
    const id = tr.dataset.id;
    tr.addEventListener('click', e => {
      if (e.target.closest('.row-delete')) return;
      BC.selectMaterial(id);
    });
    // Explicit listener too, so keyboard arrow-key navigation between radios
    // in the group (which fires 'change' without a 'click' on the row)
    // still selects the row, not just a mouse click anywhere on it.
    tr.querySelector('.row-select').addEventListener('change', () => {
      BC.selectMaterial(id);
    });
    tr.querySelector('.row-delete').addEventListener('click', e => {
      e.stopPropagation();
      BC.removeMaterial(id);
    });
  }

  function render() {
    const materials = BC.state.materials;
    // Same "effective selection" fallback as material-tab.js: if nothing (or
    // nothing valid) is selected, the first row reads as selected.
    const selectedId = materials.find(m => m.id === BC.state.ui.selectedMaterialId)
      ? BC.state.ui.selectedMaterialId
      : (materials[0] ? materials[0].id : null);

    tbody.innerHTML = materials.length
      ? materials.map(m => rowHtml(m, selectedId)).join('')
      : '<tr class="material-table-empty"><td colspan="6">No materials yet — assign one in the sections on the left.</td></tr>';
    tbody.querySelectorAll('tr[data-id]').forEach(wireRow);
  }

  BC.subscribe(render);
  render();
});
