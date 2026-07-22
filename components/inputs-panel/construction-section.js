// ── Construction ──
// Panel Type and Wrap are both fully driven by the shared-inputs patterns —
// no bespoke wiring needed beyond init/render.

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-construction');
  if (!section) return;

  SharedInputs.init(section);
  BC.subscribe(() => SharedInputs.render(section));
});
