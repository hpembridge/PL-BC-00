// ── Left rail — anchor nav ──
// Clicking a link scrolls the center panel to that section (smoothly, and
// without dropping a #hash in the URL — that's the one thing plain <a> tags
// don't give us for free here). A scroll-spy keeps the active link in sync
// as the user scrolls manually too. Not a separate page/tab — just one
// scrolling document.
//
// The scroll-spy recomputes the current section directly from live
// positions on every scroll frame, rather than reacting to
// IntersectionObserver's batched isIntersecting entries. The
// IntersectionObserver version used a shrunk "top 30% of the panel" root
// and set active on whichever entries reported isIntersecting — but for
// short/adjacent sections, landing on one section's top can put the very
// next section's top in that same 30% band in the same batch, and
// whichever entry happened to be processed last (always the later section,
// since they're observed in document order) won, silently overwriting the
// correct highlight. That's why Overs and Binding Type (nothing before/
// after them to race with) worked, and every section in between activated
// its neighbor instead.

document.addEventListener('DOMContentLoaded', function () {
  const rail = document.getElementById('bc-rail');
  const inputsPanel = document.getElementById('bc-inputs');
  if (!rail || !inputsPanel) return;

  const links = Array.from(rail.querySelectorAll('.rail-link'));

  function setActive(link) {
    links.forEach(l => l.classList.remove('active'));
    link.classList.add('active');
  }

  links.forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const target = document.getElementById(link.dataset.target);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  const sections = links
    .map(link => document.getElementById(link.dataset.target))
    .filter(Boolean);
  if (!sections.length) return;

  // A section counts as "current" once its top has scrolled up to (or past)
  // this offset from the panel's own top edge.
  const ACTIVATION_OFFSET = 24;
  // How close to the bottom of the scrollable area counts as "at the bottom".
  const BOTTOM_EPSILON = 2;

  function updateActiveFromScroll() {
    // Once scrolled to the bottom, always activate the last section —
    // don't rely on its top crossing ACTIVATION_OFFSET. If a trailing
    // section (here, Binding Type) is shorter than the panel and the
    // remaining scroll room below it (just bc-inputs' bottom padding) isn't
    // enough to drag its top all the way up to that threshold, its top
    // would otherwise never "arrive" — leaving the previous section
    // highlighted forever even once you've scrolled all the way down.
    const atBottom = inputsPanel.scrollTop + inputsPanel.clientHeight >= inputsPanel.scrollHeight - BOTTOM_EPSILON;
    if (atBottom) {
      const lastLink = links.find(l => l.dataset.target === sections[sections.length - 1].id);
      if (lastLink) setActive(lastLink);
      return;
    }

    const panelTop = inputsPanel.getBoundingClientRect().top;
    let current = sections[0];
    for (const section of sections) {
      const top = section.getBoundingClientRect().top - panelTop;
      if (top <= ACTIVATION_OFFSET) current = section; // last one we've scrolled past wins
    }
    const link = links.find(l => l.dataset.target === current.id);
    if (link) setActive(link);
  }

  let ticking = false;
  inputsPanel.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateActiveFromScroll();
      ticking = false;
    });
  });

  updateActiveFromScroll();
});
