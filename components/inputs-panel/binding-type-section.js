// ── Binding Type ──
// Insert Details/Held By/Size/Board Type are read-only here — sourced from
// MOCK_PRODUCTION_CONFIG.bindingType.interiorBoards (standing in for the job
// record) and shown as pills; the only way to change them is the "Edit Job
// Details" flyout (simulating a Job Maintenance edit). The Tab/Corner Wrap
// and Board Wrap materials, Opening Position, Screwpost Style, Hidden
// Screwpost Style, and Cord's Tube are specific to this calculation, so
// they're editable directly here instead — same as the material dropdowns,
// these are local to this tool and never write back.
//
// Interior Boards merges what used to be two separate items (Corners and
// Tabs) into one — a job holds its inserts with one or the other, never
// both, per the job record's `heldBy` field. Hidden Screwpost Material is a
// sub-option of Screwpost, only relevant when Screwpost is present and its
// style is "hidden": the Regular/Bookcloth choice still affects the calc,
// but either way a material must also be specified — it's an additional
// Material Table application, seeded the same way as Interior Boards/Slide
// Pocket.
//
// BC.notify() is called after every edit so every subscribed component —
// this section's own field sync, and Overs' job quantity — re-renders.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-binding-type');
  if (!section) return;

  // ── Read-only pill/field sync (Present, Wrapped, Size, Rings) ──

  function setActiveButton(group, value) {
    group.querySelectorAll('.btn-group-option').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.value === value);
    });
  }

  function wireButtonGroup(group, onSelect) {
    group.querySelectorAll('.btn-group-option').forEach(btn => {
      btn.addEventListener('click', () => {
        setActiveButton(group, btn.dataset.value);
        onSelect(btn.dataset.value);
        renderDisplay();
        BC.notify();
      });
    });
  }

  // Board Type's fixed set of options (Job Details) — Board Wrap only
  // applies when it's "Wrapped Board"; Black Lexide/White Board have no wrap
  // material at all.
  const BOARD_TYPE_LABELS = {
    'black-lexide': 'Black Lexide',
    'white-board': 'White Board',
    'wrapped-board': 'Wrapped Board',
  };

  const slidePocketPosGroup = document.getElementById('bt-slide-pocket-position');
  const screwpostStyleGroup = document.getElementById('bt-screwpost-style');
  const hiddenScrewpostStyleGroup = document.getElementById('bt-hidden-screwpost-style');
  const cordTube = document.getElementById('bt-cord-tube');

  wireButtonGroup(slidePocketPosGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.slidePocket.openingPosition = val; });
  wireButtonGroup(screwpostStyleGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.screwpost.style = val; });
  wireButtonGroup(hiddenScrewpostStyleGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.screwpost.hiddenScrewpostMaterial.menuStyle = val; });

  cordTube.addEventListener('change', () => {
    MOCK_PRODUCTION_CONFIG.bindingType.cord.tube = cordTube.checked;
    cordTube.closest('.check-row').classList.toggle('checked', cordTube.checked);
    BC.notify();
  });

  function renderDisplay() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;

    // Interior Boards — card only appears at all when present. Insert
    // Details, Held By + Size, and Board Type are read-only pills; the
    // Tab/Corner Wrap field's label follows whichever of Corners/Tabs is
    // actually holding the inserts.
    const ib = bt.interiorBoards;
    document.getElementById('bt-interior-boards-card').hidden = !ib.present;
    const heldByLabel = ib.heldBy === 'corners' ? 'Corners' : 'Tabs';
    document.getElementById('bt-interior-boards-insert-pill').textContent =
      `${ib.insertSize.width}" × ${ib.insertSize.height}" · ${ib.insertSize.inserts} inserts / ${ib.insertSize.carriers} carriers`;
    document.getElementById('bt-interior-boards-heldby-pill').textContent = `${heldByLabel} — ${ib.size}`;
    document.getElementById('bt-interior-boards-boardtype-pill').textContent = `Board: ${BOARD_TYPE_LABELS[ib.boardType] || ib.boardType}`;
    document.getElementById('bt-interior-boards-wrap-label').textContent = `${heldByLabel === 'Corners' ? 'Corner' : 'Tab'} Wrap`;
    document.getElementById('bt-interior-boards-board-wrap-group').hidden = ib.boardType !== 'wrapped-board';

    // Slide Pocket
    document.getElementById('bt-slide-pocket-card').hidden = !bt.slidePocket.present;
    setActiveButton(slidePocketPosGroup, bt.slidePocket.openingPosition);

    // Rings — descriptive spec pill, read from the job record.
    document.getElementById('bt-rings-card').hidden = !bt.rings.present;
    document.getElementById('bt-rings-spec-pill').textContent = bt.rings.spec;

    // Screwpost
    document.getElementById('bt-screwpost-card').hidden = !bt.screwpost.present;
    setActiveButton(screwpostStyleGroup, bt.screwpost.style);
    document.getElementById('bt-hidden-screwpost-subgroup').hidden = bt.screwpost.style !== 'hidden';
    setActiveButton(hiddenScrewpostStyleGroup, bt.screwpost.hiddenScrewpostMaterial.menuStyle);

    // Cord — descriptive spec pill, plus the editable Tube checkbox.
    document.getElementById('bt-cord-card').hidden = !bt.cord.present;
    document.getElementById('bt-cord-spec-pill').textContent = bt.cord.spec;
    cordTube.checked = bt.cord.tube;
    cordTube.closest('.check-row').classList.toggle('checked', bt.cord.tube);
  }

  SharedInputs.init(section); // wires the material text+datalist fields
  BC.subscribe(() => { SharedInputs.render(section); renderDisplay(); });
  renderDisplay();

  // ── Edit Job Details flyout ──
  // Job Quantity, plus Present/Wrapped/Size (and Rings) for Binding Type —
  // the only editors for those fields, since the main section above just
  // displays them read-only.

  const overlay = document.getElementById('edit-job-flyout-overlay');
  const jobQtyInput = document.getElementById('flyout-job-quantity');

  const interiorBoardsPresent = document.getElementById('flyout-interior-boards-present');
  const interiorBoardsFields = document.getElementById('flyout-interior-boards-fields');
  const interiorBoardsHeldByGroup = document.getElementById('flyout-interior-boards-heldby');
  const interiorBoardsSize = document.getElementById('flyout-interior-boards-size');
  const interiorBoardsBoardTypeGroup = document.getElementById('flyout-interior-boards-boardtype');
  const interiorBoardsInsertWidth = document.getElementById('flyout-interior-boards-insert-width');
  const interiorBoardsInsertHeight = document.getElementById('flyout-interior-boards-insert-height');
  const interiorBoardsInserts = document.getElementById('flyout-interior-boards-inserts');
  const interiorBoardsCarriers = document.getElementById('flyout-interior-boards-carriers');

  const slidePocketPresent = document.getElementById('flyout-slide-pocket-present');
  const rings = document.getElementById('flyout-rings');
  const screwpostPresent = document.getElementById('flyout-screwpost-present');
  const cordPresent = document.getElementById('flyout-cord-present');

  function wireCheckbox(checkbox, onChange) {
    checkbox.addEventListener('change', () => {
      onChange(checkbox.checked);
      checkbox.closest('.check-row').classList.toggle('checked', checkbox.checked);
      refreshFlyoutVisibility();
      renderDisplay();
      BC.notify();
    });
  }

  wireCheckbox(interiorBoardsPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.interiorBoards.present = checked; });
  wireCheckbox(slidePocketPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.slidePocket.present = checked; });
  wireCheckbox(rings, checked => { MOCK_PRODUCTION_CONFIG.bindingType.rings.present = checked; });
  wireCheckbox(screwpostPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.screwpost.present = checked; });
  wireCheckbox(cordPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.cord.present = checked; });

  wireButtonGroup(interiorBoardsHeldByGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.interiorBoards.heldBy = val; });
  wireButtonGroup(interiorBoardsBoardTypeGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.interiorBoards.boardType = val; });

  jobQtyInput.addEventListener('input', () => {
    MOCK_PRODUCTION_CONFIG.jobQuantity = jobQtyInput.value === '' ? 0 : Number(jobQtyInput.value);
    BC.notify();
  });
  interiorBoardsSize.addEventListener('input', () => {
    MOCK_PRODUCTION_CONFIG.bindingType.interiorBoards.size = interiorBoardsSize.value;
    renderDisplay();
    BC.notify();
  });
  function updateInsertSize() {
    const insertSize = MOCK_PRODUCTION_CONFIG.bindingType.interiorBoards.insertSize;
    insertSize.width = interiorBoardsInsertWidth.value === '' ? null : Number(interiorBoardsInsertWidth.value);
    insertSize.height = interiorBoardsInsertHeight.value === '' ? null : Number(interiorBoardsInsertHeight.value);
    insertSize.inserts = interiorBoardsInserts.value === '' ? 0 : Number(interiorBoardsInserts.value);
    insertSize.carriers = interiorBoardsCarriers.value === '' ? 0 : Number(interiorBoardsCarriers.value);
    renderDisplay();
    BC.notify();
  }
  [interiorBoardsInsertWidth, interiorBoardsInsertHeight, interiorBoardsInserts, interiorBoardsCarriers]
    .forEach(el => el.addEventListener('input', updateInsertSize));

  // Nested sub-option visibility within the flyout itself (present → the rest of the fields).
  function refreshFlyoutVisibility() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    interiorBoardsFields.hidden = !bt.interiorBoards.present;
  }

  function syncFlyoutFromConfig() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    jobQtyInput.value = MOCK_PRODUCTION_CONFIG.jobQuantity;

    interiorBoardsPresent.checked = bt.interiorBoards.present;
    setActiveButton(interiorBoardsHeldByGroup, bt.interiorBoards.heldBy);
    interiorBoardsSize.value = bt.interiorBoards.size;
    setActiveButton(interiorBoardsBoardTypeGroup, bt.interiorBoards.boardType);
    interiorBoardsInsertWidth.value = bt.interiorBoards.insertSize.width ?? '';
    interiorBoardsInsertHeight.value = bt.interiorBoards.insertSize.height ?? '';
    interiorBoardsInserts.value = bt.interiorBoards.insertSize.inserts ?? '';
    interiorBoardsCarriers.value = bt.interiorBoards.insertSize.carriers ?? '';
    slidePocketPresent.checked = bt.slidePocket.present;
    rings.checked = bt.rings.present;
    screwpostPresent.checked = bt.screwpost.present;
    cordPresent.checked = bt.cord.present;

    [interiorBoardsPresent, slidePocketPresent, rings, screwpostPresent, cordPresent]
      .forEach(cb => cb.closest('.check-row').classList.toggle('checked', cb.checked));

    refreshFlyoutVisibility();
  }

  document.getElementById('edit-job-details-btn').addEventListener('click', () => {
    syncFlyoutFromConfig();
    overlay.classList.add('open');
  });
  document.getElementById('edit-job-flyout-close').addEventListener('click', () => {
    overlay.classList.remove('open');
  });
  document.getElementById('edit-job-flyout-done').addEventListener('click', () => {
    overlay.classList.remove('open');
  });
  overlay.addEventListener('click', e => {
    if (e.target === overlay) overlay.classList.remove('open');
  });
});
