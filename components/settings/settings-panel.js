// ── Settings ──
// The Settings button itself lives in the job header row in
// bindery-calculator.html (next to Edit Job Details), but its flyout panel
// is this standalone component — wired here regardless of where the trigger
// button physically sits in the DOM, same approach binding-type-section.js
// already uses for Edit Job Details. Vertical/Horizontal per binding type
// are plain .dim-pair fields (data-dim="vertical"/"horizontal" instead of
// the usual "width"/"height" — shared-inputs.js's dim-pair wiring is generic
// enough not to care), so SharedInputs.init/render handles all of them with
// no bespoke code here beyond the overlay open/close.

document.addEventListener('DOMContentLoaded', function () {
  const overlay = document.getElementById('settings-flyout-overlay');
  const openBtn = document.getElementById('settings-btn');
  if (!overlay || !openBtn) return;

  SharedInputs.init(overlay);
  BC.subscribe(() => SharedInputs.render(overlay));
  SharedInputs.render(overlay);

  openBtn.addEventListener('click', () => overlay.classList.add('open'));
  document.getElementById('settings-flyout-close').addEventListener('click', () => overlay.classList.remove('open'));
  document.getElementById('settings-flyout-done').addEventListener('click', () => overlay.classList.remove('open'));
  overlay.addEventListener('click', e => {
    if (e.target === overlay) overlay.classList.remove('open');
  });
});
