// ── Overs ──
// Job quantity is read-only, pulled from the mock production config. Overs
// is the only real input here; total = job quantity + overs (or just job
// quantity if left blank).

document.addEventListener('DOMContentLoaded', function () {
  const section = document.getElementById('section-overs');
  if (!section) return;

  const input = document.getElementById('overs-input');
  const totalEl = document.getElementById('overs-total');

  input.value = BC.state.overs ?? '';

  input.addEventListener('input', () => {
    BC.set('overs', input.value === '' ? null : Number(input.value));
  });

  function render() {
    totalEl.textContent = BC.totalQuantity();
  }

  BC.subscribe(render);
  render();
});
