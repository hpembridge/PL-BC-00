// ── Interior ──
// Wrapped Panel(s)/Lexide Panel(s)/Pocket/Liner use the same "add button
// that disables once its item is added" pattern as 00-PL-MCS's Binding Type
// section: each "+ X" button sets interior.<key>.enabled = true and reveals
// that item's card; the card's own remove (×) button sets it back to false.
// Since each item can only ever have one card (unlike MCS's Decoration
// section, which allows repeats via a generated uid), a button just needs to
// disable itself while its card is showing and re-enable when removed —
// see INTERIOR_ITEMS/updateInteriorAddButtons below.
//
// Plus Center Gap / Centers Needed / Center Material below. Centers Needed's
// available options depend on Construction's panel type (handoff: 1-panel
// hides centers entirely, 2-panel allows up to 1, 3-panel/gatefold up to 2)
// — that's bespoke here since shared-inputs' button group doesn't know about
// cross-field limits.
//
// Wrapped Panel Count is the same single-select button group pattern as
// Centers Needed (options 1..max, defaulting to max — see
// bindery-calculator.js's initial state), except its max is simply the
// job's panel count rather than a derived cap, so its options are generated
// here from MOCK_PRODUCTION_CONFIG.panelCount instead of hardcoded in the
// HTML.

const INTERIOR_ITEMS = [
  { key: 'wrappedPanels', addBtnId: 'iadd-wrappedPanels', cardId: 'interior-wrappedPanels-card' },
  { key: 'lexidePanels', addBtnId: 'iadd-lexidePanels', cardId: 'interior-lexidePanels-card' },
  { key: 'pocket', addBtnId: 'iadd-pocket', cardId: 'interior-pocket-card' },
  { key: 'liner', addBtnId: 'iadd-liner', cardId: 'interior-liner-card' },
];

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-interior');
  if (!section) return;

  INTERIOR_ITEMS.forEach(({ key, addBtnId }) => {
    const addBtn = document.getElementById(addBtnId);
    if (addBtn) addBtn.addEventListener('click', () => BC.set(`interior.${key}.enabled`, true));
  });

  section.querySelectorAll('.interior-remove-btn').forEach(btn => {
    btn.addEventListener('click', () => BC.set(`interior.${btn.dataset.key}.enabled`, false));
  });

  function updateInteriorAddButtons() {
    INTERIOR_ITEMS.forEach(({ key, addBtnId, cardId }) => {
      const enabled = !!BC.state.interior[key].enabled;
      const addBtn = document.getElementById(addBtnId);
      const card = document.getElementById(cardId);
      if (addBtn) addBtn.disabled = enabled;
      if (card) card.hidden = !enabled;
    });
  }

  const lexideCount = document.getElementById('lexide-panels-count');

  lexideCount.addEventListener('input', () => {
    BC.set('interior.lexidePanels.count', lexideCount.value === '' ? null : Number(lexideCount.value));
  });

  // Built once, before SharedInputs.init(section) wires up every .btn-group
  // on the page — panel count is fixed job data, never changes at runtime.
  // Options run 1..panelCount (no 0 — see bindery-calculator.js's initial
  // state for why the default is the max, not 0).
  const wrappedCountGroup = document.getElementById('wrapped-panels-count-group');
  if (wrappedCountGroup) {
    wrappedCountGroup.innerHTML = Array.from({ length: MOCK_PRODUCTION_CONFIG.panelCount }, (_, i) => i + 1)
      .map(n => `<button type="button" class="btn-group-option" data-value="${n}">${n}</button>`)
      .join('');
  }

  // Hide Centers Needed options above the current panel type's max, and
  // clamp an already-selected value down if the panel type changed under it.
  // Liner and Centers are mutually exclusive: whenever Liner is enabled, the
  // whole Centers Needed field hides and its value is forced to 0 (which in
  // turn hides Center Material too, via its own data-show-if-equals).
  function updateCentersNeededOptions() {
    const centersNeededField = document.getElementById('centers-needed-field');
    const linerEnabled = BC.state.interior.liner.enabled;
    if (centersNeededField) centersNeededField.hidden = linerEnabled;
    if (linerEnabled) {
      if (Number(BC.state.interior.centersNeeded) !== 0) BC.set('interior.centersNeeded', 0);
      return;
    }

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
    updateInteriorAddButtons();
    updateCentersNeededOptions();
    if (document.activeElement !== lexideCount) {
      lexideCount.value = BC.state.interior.lexidePanels.count ?? '';
    }
  }

  SharedInputs.init(section);
  BC.subscribe(render);
  render();
});
