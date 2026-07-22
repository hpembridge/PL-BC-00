// ── Construction preview tab ──
// A cross-section schematic (front cover / spine+rings / back cover) that
// reflects current Construction selections — panel count, centers, exterior
// material color, board material, and the Binding Type attributes that
// affect the assembled piece. Illustrative only, per the handoff's scope
// notes — no real cut/assembly math — but genuinely live off BC.state.

document.addEventListener('DOMContentLoaded', function () {
  const schematic = document.getElementById('construction-schematic');
  const summary = document.getElementById('construction-summary');
  if (!schematic) return;

  const PANEL_COUNTS = { '1-panel': 1, '2-panel': 2, '3-panel': 3, gatefold: 4 };

  function boardSummary(board) {
    if (board.material === 'davey') return `Davey ${board.davey.thickness}`;
    if (board.material === 'plastic') return `Plastic ${board.plastic.thickness}`;
    if (board.material === 'woodshop') return 'Woodshop Component';
    return 'Board not specified';
  }

  function render() {
    const s = BC.state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const panelCount = PANEL_COUNTS[s.construction.panelType] || 1;
    const centersNeeded = Number(s.interior.centersNeeded) || 0;
    const exteriorMaterial = BC.materialById(s.exterior.materialId);
    const centerMaterial = BC.materialById(s.interior.centerMaterialId);
    const exteriorColor = exteriorMaterial ? SharedInputs.colorForName(exteriorMaterial.name) : 'var(--bg-muted)';
    const centerColor = centerMaterial ? SharedInputs.colorForName(centerMaterial.name) : null;
    const ringsPanelIndex = Math.floor((panelCount - 1) / 2);

    let html = '';
    for (let i = 0; i < panelCount; i++) {
      const showRings = bt.rings && i === ringsPanelIndex;
      html += `<div class="schematic-panel" style="background:${exteriorColor}">
        Panel ${i + 1}
        ${showRings ? '<div class="schematic-rings"><span></span><span></span><span></span></div>' : ''}
      </div>`;
      if (i < panelCount - 1) {
        const hasCenter = i < centersNeeded;
        const label = hasCenter ? (centerMaterial ? centerMaterial.name : 'Center') : '';
        const style = hasCenter && centerColor ? `background:${centerColor}` : '';
        html += `<div class="schematic-gap ${hasCenter ? 'has-center' : ''}" style="${style}">${SharedInputs.escapeHtml(label)}</div>`;
      }
    }
    schematic.innerHTML = html;

    const pills = [`Board: ${boardSummary(s.board)}`];
    if (s.exterior.viscoreRequired) pills.push('Viscore Required');
    if (bt.rings) pills.push('Rings');
    if (bt.corners.present && bt.corners.wrapped) pills.push(`Corners — ${bt.corners.size}`);
    if (bt.tabs.present && bt.tabs.wrapped) pills.push(`Tabs — ${bt.tabs.size}`);
    if (bt.slidePocket.present) pills.push(`Slide Pocket — ${bt.slidePocket.openingPosition === 'top' ? 'Top' : 'Side'}`);
    if (bt.screwpost.present) pills.push(`Screwpost — ${bt.screwpost.style === 'hidden' ? 'Hidden' : 'Exposed'}`);
    if (bt.screwpost.present && bt.screwpost.style === 'hidden') {
      pills.push(`Hidden Screwpost — ${bt.screwpost.hiddenScrewpostMaterial.menuStyle === 'bookcloth' ? 'Bookcloth' : 'Regular'}`);
    }
    if (bt.cord.present) pills.push(`Cord${bt.cord.tube ? ' (Tube)' : ''}`);

    summary.innerHTML = pills.map(p => `<span class="summary-pill">${SharedInputs.escapeHtml(p)}</span>`).join('');
  }

  BC.subscribe(render);
  render();
});
