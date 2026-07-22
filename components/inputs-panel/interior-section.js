// ── Interior ──
// Four independently-revealing checkbox groups (shared check-row pattern
// handles the reveal via data-reveals), plus Center Gap / Centers Needed /
// Center Material below. Centers Needed's available options depend on
// Construction's panel type (handoff: 1-panel hides centers entirely,
// 2-panel allows up to 1, 3-panel/gatefold up to 2) — that's bespoke here
// since shared-inputs' button group doesn't know about cross-field limits.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-interior');
  if (!section) return;

  const wrappedCount = document.getElementById('wrapped-panels-count');
  const lexideCount = document.getElementById('lexide-panels-count');

  wrappedCount.addEventListener('input', () => {
    BC.set('interior.wrappedPanels.count', wrappedCount.value === '' ? null : Number(wrappedCount.value));
  });
  lexideCount.addEventListener('input', () => {
    BC.set('interior.lexidePanels.count', lexideCount.value === '' ? null : Number(lexideCount.value));
  });

  // Hide Centers Needed options above the current panel type's max, and
  // clamp an already-selected value down if the panel type changed under it.
  function updateCentersNeededOptions() {
    const max = BC.maxCentersFor(BC.state.construction.panelType);
    document.querySelectorAll('#centers-needed-group .btn-group-option').forEach(btn => {
      btn.hidden = Number(btn.dataset.value) > max;
    });
    if (Number(BC.state.interior.centersNeeded) > max) {
      BC.set('interior.centersNeeded', max);
    }
  }

  function render() {
    SharedInputs.render(section);
    updateCentersNeededOptions();
    if (document.activeElement !== wrappedCount) {
      wrappedCount.value = BC.state.interior.wrappedPanels.count ?? '';
    }
    if (document.activeElement !== lexideCount) {
      lexideCount.value = BC.state.interior.lexidePanels.count ?? '';
    }
  }

  SharedInputs.init(section);
  BC.subscribe(render);
  render();
});
