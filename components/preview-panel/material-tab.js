// ── Material preview — roll diagram + detail editor ──
// Shows whichever material is currently selected (BC.state.ui.selectedMaterialId,
// falling back to the first row in the Material Table if nothing/nothing-valid
// is selected): Material Name, Pattern Sensitive, Roll Width, an Orientation
// toggle, and a row of Application tabs (one per Application this material
// is tagged with — a material can be used for more than one, e.g. Slide
// Pocket + Interior Board Wrap), plus a roll-width x 1-yard cross-section
// tiling whichever Application tab is active. The cut dimension per
// Application comes from BC.cutDimensionsFor() in bindery-calculator.js
// (placeholder formulas from the handoff, not the old fixed
// MOCK_PRODUCTION_CONFIG.figureMaterial every material used to share) — see
// BC.yardageStatsForMaterial() for how that feeds the tiling math. Selection
// is shared with the Material Table below (material-table.js) via
// BC.selectMaterial — editing any field here updates the same material row
// the table shows, and vice versa; both just read/write BC.state.
//
// Tiling is illustrative only, consistent with the rest of this prototype
// (no real cut/assembly math): columns are floor()'d across the roll width
// (width can't overflow — the remainder is waste), rows are ceil()'d down a
// 36" (1 yard) reference length (height CAN overflow past that line, rather
// than clipping a partial row).

document.addEventListener('DOMContentLoaded', function () {
  const nameInput = document.getElementById('material-detail-name');
  const patternCheckbox = document.getElementById('material-detail-pattern');
  const rollWidthInput = document.getElementById('material-detail-rollwidth');
  const orientationToggle = document.getElementById('material-detail-orientation');
  const emptyEl = document.getElementById('material-detail-empty');
  const detailEl = document.getElementById('material-detail-fields');
  const tabsEl = document.getElementById('material-application-tabs');
  const diagram = document.getElementById('roll-diagram');
  const rulerTop = document.getElementById('roll-ruler-top');
  const grid = document.getElementById('roll-grid');
  const widthLabel = document.getElementById('roll-width-label');
  const yardageLabel = document.getElementById('roll-yardage-label');
  const wasteLabel = document.getElementById('roll-waste-label');
  if (!nameInput) return;

  // One pixel-per-inch scale for BOTH axes, so tiles render at their true
  // aspect ratio (a fluid/percentage width alongside a fixed-px height, as
  // this used to be, made every tile look squished — the two axes were on
  // different scales). The grid's own width is set from this too, in px,
  // not percent.
  const PX_PER_INCH = 6;
  const YARD_HEIGHT = 36 * PX_PER_INCH;

  function selectedMaterial() {
    const materials = BC.state.materials;
    if (!materials.length) return null;
    const id = BC.state.ui.selectedMaterialId;
    return materials.find(m => m.id === id) || materials[0];
  }

  // Which Application tab is showing for this material — falls back to its
  // first Application whenever the stored selection doesn't apply to it
  // (e.g. it was left over from a different material, or never set).
  function effectiveApplication(m) {
    if (!m.applications || !m.applications.length) return null;
    const selected = BC.state.ui.selectedApplication;
    return m.applications.includes(selected) ? selected : m.applications[0];
  }

  function renderApplicationTabs(m, activeApp) {
    tabsEl.hidden = !m.applications || m.applications.length < 2;
    tabsEl.innerHTML = (m.applications || []).map(app => `
      <button type="button" class="btn-group-option${app === activeApp ? ' active' : ''}" data-value="${SharedInputs.escapeHtml(app)}">${SharedInputs.escapeHtml(app)}</button>
    `).join('');
    tabsEl.querySelectorAll('.btn-group-option').forEach(btn => {
      btn.addEventListener('click', () => BC.selectApplication(btn.dataset.value));
    });
  }

  nameInput.addEventListener('change', () => {
    const m = selectedMaterial();
    const name = nameInput.value.trim();
    if (m && name) BC.updateMaterial(m.id, { name });
  });

  patternCheckbox.addEventListener('change', () => {
    const m = selectedMaterial();
    if (m) BC.updateMaterial(m.id, { patternSensitive: patternCheckbox.checked });
  });

  rollWidthInput.addEventListener('input', () => {
    const m = selectedMaterial();
    if (m) BC.updateMaterial(m.id, { rollSize: rollWidthInput.value === '' ? 54 : Number(rollWidthInput.value) });
  });

  orientationToggle.querySelectorAll('.seg-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = selectedMaterial();
      if (m) BC.updateMaterial(m.id, { orientation: btn.dataset.value });
    });
  });

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function render() {
    const m = selectedMaterial();

    if (!m) {
      detailEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }
    detailEl.hidden = false;
    emptyEl.hidden = true;

    if (document.activeElement !== nameInput) nameInput.value = m.name;
    patternCheckbox.checked = !!m.patternSensitive;
    if (document.activeElement !== rollWidthInput) rollWidthInput.value = m.rollSize;

    const orientation = m.orientation || 'landscape';
    orientationToggle.querySelectorAll('.seg-toggle-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.value === orientation);
    });

    const activeApp = effectiveApplication(m);
    renderApplicationTabs(m, activeApp);

    const rollWidth = m.rollSize || 54;
    const stats = BC.yardageStatsForMaterial(m, activeApp); // { pieceWidth, pieceHeight, columns, wasteWidth, rows, totalQty, totalYards }

    widthLabel.textContent = `Roll width: ${rollWidth}"`;
    diagram.classList.toggle('pattern-sensitive', !!m.patternSensitive);

    // Build the tile grid: `stats.rows` rows (illustrating a bit past the
    // 1-yard reference line when the piece height overflows it), each with
    // `stats.columns` tiles sized to the piece width plus a trailing waste
    // strip for whatever's left of the roll width. Everything's sized in px
    // off the same PX_PER_INCH scale so tiles keep their true aspect ratio.
    // Tile color is fixed (not derived from the material name) — see
    // .roll-tile in material-tab.css.
    const tileWidthPx = stats.pieceWidth * PX_PER_INCH;
    const wasteWidthPx = stats.wasteWidth * PX_PER_INCH;
    const rowHeightPx = stats.pieceHeight * PX_PER_INCH;
    const gridWidthPx = rollWidth * PX_PER_INCH;
    const gridHeightPx = stats.rows * rowHeightPx;

    grid.style.width = gridWidthPx + 'px';
    // Keep the top ruler's bracket the same width as the grid it's labeling
    // (it used to just stretch to fill the panel, which no longer lines up
    // now that the grid is sized to a true pixel-per-inch scale).
    rulerTop.style.width = gridWidthPx + 'px';

    let rowsHtml = '';
    for (let r = 0; r < stats.rows; r++) {
      let tilesHtml = '';
      for (let c = 0; c < stats.columns; c++) {
        tilesHtml += `<div class="roll-tile" style="width:${tileWidthPx}px"></div>`;
      }
      const wasteHtml = stats.wasteWidth > 0 ? `<div class="roll-waste" style="width:${wasteWidthPx}px"></div>` : '';
      rowsHtml += `<div class="roll-grid-row" style="height:${rowHeightPx}px">${tilesHtml}${wasteHtml}</div>`;
    }
    // A dashed line at the 36" (1 yard) mark, so overflow past it is obvious
    // even when it cuts across the middle of a row rather than landing on a
    // row boundary — the ruler-side bracket alone is easy to miss.
    if (gridHeightPx > YARD_HEIGHT) {
      rowsHtml += `<div class="roll-yard-line" style="top:${YARD_HEIGHT}px"></div>`;
    }
    grid.innerHTML = rowsHtml;

    if (stats.columns > 0) {
      yardageLabel.textContent = `${stats.totalYards} yd / ${stats.totalQty} qty`;
      wasteLabel.textContent = stats.wasteWidth > 0
        ? `Waste: ${round2(stats.wasteWidth)}" x ${stats.totalYards} yd`
        : 'No waste';
    } else {
      yardageLabel.textContent = `Roll is too narrow for a ${stats.pieceWidth}" piece`;
      wasteLabel.textContent = '';
    }
  }

  BC.subscribe(render);
  render();
});
