// ── Exterior ──
// Exterior Material and Viscore Required are fully driven by shared-inputs
// (material dropdown two-way sync + pattern-direction visibility, whole-row
// checkbox). No bespoke wiring needed.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-exterior');
  if (!section) return;

  SharedInputs.init(section);
  BC.subscribe(() => SharedInputs.render(section));
});
