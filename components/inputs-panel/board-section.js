// ── Board ──
// Board Size, Material, and its sub-options are mostly shared patterns.
// Two bespoke bits: the Woodshop Component reveal's custom-width input
// (a button-driven variant of the default/Custom pattern, not the checkbox
// one shared-inputs.js knows about), and the Half-Panels read-only readout,
// which is derived from Board Size + Construction's panel type.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-board');
  if (!section) return;

  const revealCustomInput = document.getElementById('board-woodshop-reveal-custom');
  const halfPanelsEl = document.getElementById('board-half-panels');

  revealCustomInput.addEventListener('input', () => {
    BC.set('board.woodshop.revealCustomWidth', revealCustomInput.value === '' ? null : Number(revealCustomInput.value));
  });

  // Half-Panels = half of Board width, paired with the full Board height
  // (only the width is split when a gatefold folds the board in two).
  function renderHalfPanels() {
    const width = BC.state.board.width;
    const height = BC.state.board.height;
    if (width == null || width === '') {
      halfPanelsEl.textContent = '—';
      return;
    }
    const halfWidth = SharedInputs.formatInches(Number(width) / 2);
    const heightText = height ? SharedInputs.formatInches(height) : '—';
    halfPanelsEl.textContent = `${halfWidth} x ${heightText}`;
  }

  function render() {
    SharedInputs.render(section);
    renderHalfPanels();
    if (document.activeElement !== revealCustomInput) {
      revealCustomInput.value = BC.state.board.woodshop.revealCustomWidth ?? '';
    }
  }

  SharedInputs.init(section);
  BC.subscribe(render);
  render();
});
