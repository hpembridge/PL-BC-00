// ── Binding Type ──
// Everything here is read-only, sourced from MOCK_PRODUCTION_CONFIG.bindingType
// (standing in for the job record) — except the material dropdowns
// (Corners/Tabs/Slide Pocket/Hidden Screwpost Material), which are editable
// but local to this tool (they never write back to the "job record").
//
// Corners/Tabs each have a `present` master toggle and a `wrapped` sub-option
// — size/material only apply when both are true. Hidden Screwpost Material
// is a sub-option of Screwpost, only relevant when Screwpost is present and
// its style is "hidden": the regular/bookcloth choice still affects the
// calc, but either way a material must also be specified — it's an
// additional Material Table application, seeded the same way as
// Corners/Tabs/Slide Pocket.
//
// The Edit Job Details flyout edits MOCK_PRODUCTION_CONFIG directly, since
// that object isn't part of BC.state (it represents the external job record,
// not calculator state). It calls BC.notify() after each change so every
// subscribed component — this section's own display, and Overs' job
// quantity — re-renders.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-binding-type');
  if (!section) return;

  function renderDisplay() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;

    const cornersActive = bt.corners.present && bt.corners.wrapped;
    document.getElementById('bt-corners-material-wrapper').hidden = !cornersActive;
    document.getElementById('bt-corners-value').textContent = !bt.corners.present
      ? 'Not present'
      : bt.corners.wrapped ? `Wrapped — ${bt.corners.size}` : 'Present — not wrapped';

    const tabsActive = bt.tabs.present && bt.tabs.wrapped;
    document.getElementById('bt-tabs-material-wrapper').hidden = !tabsActive;
    document.getElementById('bt-tabs-value').textContent = !bt.tabs.present
      ? 'Not present'
      : bt.tabs.wrapped ? `Wrapped — ${bt.tabs.size}` : 'Present — not wrapped';

    document.getElementById('bt-slide-pocket-material-wrapper').hidden = !bt.slidePocket.present;
    document.getElementById('bt-slide-pocket-value').textContent = bt.slidePocket.present
      ? `Present — ${bt.slidePocket.openingPosition === 'top' ? 'Top' : 'Side'} opening`
      : 'Not present';

    document.getElementById('bt-rings-value').textContent = bt.rings ? 'Yes' : 'No';

    document.getElementById('bt-screwpost-value').textContent = bt.screwpost.present
      ? `Present — ${bt.screwpost.style === 'hidden' ? 'Hidden' : 'Exposed'}`
      : 'Not present';

    const hiddenScrewpostActive = bt.screwpost.present && bt.screwpost.style === 'hidden';
    document.getElementById('bt-hidden-screwpost-subgroup').hidden = !hiddenScrewpostActive;
    document.getElementById('bt-hidden-screwpost-menu-style-value').textContent =
      bt.screwpost.hiddenScrewpostMaterial.menuStyle === 'bookcloth' ? 'Bookcloth' : 'Regular';

    document.getElementById('bt-cord-value').textContent = bt.cord.present
      ? `Present${bt.cord.tube ? ' — Tube' : ''}`
      : 'Not present';
  }

  SharedInputs.init(section); // wires the material-select dropdowns
  BC.subscribe(() => { SharedInputs.render(section); renderDisplay(); });
  renderDisplay();

  // ── Edit Job Details flyout ──

  const overlay = document.getElementById('edit-job-flyout-overlay');
  const jobQtyInput = document.getElementById('flyout-job-quantity');

  const cornersPresent = document.getElementById('flyout-corners-present');
  const cornersFields = document.getElementById('flyout-corners-fields');
  const cornersWrapped = document.getElementById('flyout-corners-wrapped');
  const cornersSize = document.getElementById('flyout-corners-size');

  const tabsPresent = document.getElementById('flyout-tabs-present');
  const tabsFields = document.getElementById('flyout-tabs-fields');
  const tabsWrapped = document.getElementById('flyout-tabs-wrapped');
  const tabsSize = document.getElementById('flyout-tabs-size');

  const slidePocketPresent = document.getElementById('flyout-slide-pocket-present');
  const slidePocketPosGroup = document.getElementById('flyout-slide-pocket-position');
  const rings = document.getElementById('flyout-rings');

  const screwpostPresent = document.getElementById('flyout-screwpost-present');
  const screwpostFields = document.getElementById('flyout-screwpost-fields');
  const screwpostStyleGroup = document.getElementById('flyout-screwpost-style');
  const hiddenScrewpostMenuStyleWrapper = document.getElementById('flyout-hidden-screwpost-menu-style-wrapper');
  const menuStyleGroup = document.getElementById('flyout-menu-style');

  const cordPresent = document.getElementById('flyout-cord-present');
  const cordTube = document.getElementById('flyout-cord-tube');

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
        refreshFlyoutVisibility();
        BC.notify();
      });
    });
  }

  function wireCheckbox(checkbox, onChange) {
    checkbox.addEventListener('change', () => {
      onChange(checkbox.checked);
      checkbox.closest('.check-row').classList.toggle('checked', checkbox.checked);
      refreshFlyoutVisibility();
      BC.notify();
    });
  }

  wireCheckbox(cornersPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.corners.present = checked; });
  wireCheckbox(cornersWrapped, checked => { MOCK_PRODUCTION_CONFIG.bindingType.corners.wrapped = checked; });
  wireCheckbox(tabsPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.tabs.present = checked; });
  wireCheckbox(tabsWrapped, checked => { MOCK_PRODUCTION_CONFIG.bindingType.tabs.wrapped = checked; });
  wireCheckbox(slidePocketPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.slidePocket.present = checked; });
  wireCheckbox(rings, checked => { MOCK_PRODUCTION_CONFIG.bindingType.rings = checked; });
  wireCheckbox(screwpostPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.screwpost.present = checked; });
  wireCheckbox(cordPresent, checked => { MOCK_PRODUCTION_CONFIG.bindingType.cord.present = checked; });
  wireCheckbox(cordTube, checked => { MOCK_PRODUCTION_CONFIG.bindingType.cord.tube = checked; });

  wireButtonGroup(slidePocketPosGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.slidePocket.openingPosition = val; });
  wireButtonGroup(screwpostStyleGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.screwpost.style = val; });
  wireButtonGroup(menuStyleGroup, val => { MOCK_PRODUCTION_CONFIG.bindingType.screwpost.hiddenScrewpostMaterial.menuStyle = val; });

  jobQtyInput.addEventListener('input', () => {
    MOCK_PRODUCTION_CONFIG.jobQuantity = jobQtyInput.value === '' ? 0 : Number(jobQtyInput.value);
    BC.notify();
  });
  cornersSize.addEventListener('input', () => {
    MOCK_PRODUCTION_CONFIG.bindingType.corners.size = cornersSize.value;
    BC.notify();
  });
  tabsSize.addEventListener('input', () => {
    MOCK_PRODUCTION_CONFIG.bindingType.tabs.size = tabsSize.value;
    BC.notify();
  });

  // Nested sub-option visibility within the flyout itself (present → wrapped,
  // screwpost present → style, hidden style → menu style).
  function refreshFlyoutVisibility() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    cornersFields.hidden = !bt.corners.present;
    tabsFields.hidden = !bt.tabs.present;
    screwpostFields.hidden = !bt.screwpost.present;
    hiddenScrewpostMenuStyleWrapper.hidden = !(bt.screwpost.present && bt.screwpost.style === 'hidden');
  }

  function syncFlyoutFromConfig() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    jobQtyInput.value = MOCK_PRODUCTION_CONFIG.jobQuantity;

    cornersPresent.checked = bt.corners.present;
    cornersWrapped.checked = bt.corners.wrapped;
    cornersSize.value = bt.corners.size;
    tabsPresent.checked = bt.tabs.present;
    tabsWrapped.checked = bt.tabs.wrapped;
    tabsSize.value = bt.tabs.size;
    slidePocketPresent.checked = bt.slidePocket.present;
    rings.checked = bt.rings;
    screwpostPresent.checked = bt.screwpost.present;
    cordPresent.checked = bt.cord.present;
    cordTube.checked = bt.cord.tube;

    [cornersPresent, cornersWrapped, tabsPresent, tabsWrapped, slidePocketPresent, rings, screwpostPresent, cordPresent, cordTube]
      .forEach(cb => cb.closest('.check-row').classList.toggle('checked', cb.checked));

    setActiveButton(slidePocketPosGroup, bt.slidePocket.openingPosition);
    setActiveButton(screwpostStyleGroup, bt.screwpost.style);
    setActiveButton(menuStyleGroup, bt.screwpost.hiddenScrewpostMaterial.menuStyle);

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
