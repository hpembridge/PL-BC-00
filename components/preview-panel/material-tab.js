// ── Material preview tab — cut-instruction visualization ──
// One card per Application that currently has a material assigned, showing
// the material's roll and a highlighted region for the piece to be cut from
// it. Sizing is illustrative only (per the handoff's scope notes — real cut
// math is out of scope) but genuinely reacts live to whichever dimension
// field feeds that application, and to the Material Table's roll size.
// Entry data comes from BC.getCutEntries() — shared with the Export report
// so both show the same numbers.

document.addEventListener('DOMContentLoaded', function () {
  const container = document.getElementById('cut-instructions');
  if (!container) return;

  function directionLabel(direction) {
    if (direction === 'width-from-width') return 'Cut material width from roll width';
    if (direction === 'height-from-width') return 'Cut material height from roll width';
    return null;
  }

  function render() {
    const entries = BC.getCutEntries().filter(e => e.materialId && BC.materialById(e.materialId));

    if (!entries.length) {
      container.innerHTML = '<p class="cut-empty">No materials applied yet — assign one in the sections on the left, or add rows in the Material Table below.</p>';
      return;
    }

    container.innerHTML = entries.map(e => {
      const material = BC.materialById(e.materialId);
      const rollSize = material.rollSize;
      const pct = Math.min(90, Math.max(8, (e.dimension / rollSize) * 100));
      const color = SharedInputs.colorForName(material.name);
      const dirLabel = directionLabel(e.direction);

      return `
        <div class="cut-card">
          <div class="cut-card-header">
            <span class="cut-card-application">${SharedInputs.escapeHtml(e.application)}</span>
            <span class="cut-card-meta">${SharedInputs.escapeHtml(material.name)} · ${rollSize}" roll</span>
          </div>
          <div class="cut-roll">
            <div class="cut-region ${material.patternSensitive ? 'pattern-sensitive' : ''}" style="width:${pct}%; background:${color}"></div>
          </div>
          ${dirLabel ? `<div class="cut-direction">${SharedInputs.escapeHtml(dirLabel)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  BC.subscribe(render);
  render();
});
