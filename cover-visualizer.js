// ── Cover Visualizer ──
// Standalone experiment (see Healey's to-do: "visualizer"). Renders the flat
// cover construction described in the Figma frame "Full Wrap Material Size"
// (node 23:813) — board, sailcloth reveal, liner/center, spine, interior
// boards/wrapped panels/corners/tabs — as a stack of layers, each
// toggle-able (and re-colorable) from the Layers panel, with dimensions,
// panel count, and per-panel board material editable from the left sidebar.
//
// Deliberately its own HTML/CSS/JS rather than another Bindery Calculator
// preview tab: it reads MOCK_PRODUCTION_CONFIG and BC.state (loaded via the
// <script> tags in cover-visualizer.html, same files bindery-calculator.html
// uses) once, as seed values, but keeps its own local, editable copy from
// then on — this is a visual sandbox, not a second writer of the
// calculator's real state.
//
// Inches → px: 72px per inch (Healey's Figma variables were set up the same
// way — e.g. Insert Width 612px = 8.5in × 72).

(function () {
  'use strict';

  const PX_PER_IN = 72;
  const in2px = (inches) => inches * PX_PER_IN;

  // Mirrors BC's internal measureValue() (not exposed on the BC object) —
  // every {value, custom, customValue} measure field in state follows this
  // same shape.
  function measureVal(measure, fallback) {
    const raw = measure && measure.custom ? measure.customValue : measure && measure.value;
    const n = Number(raw);
    return raw !== null && raw !== undefined && raw !== '' && !Number.isNaN(n) ? n : fallback;
  }

  // Fixed corner-miter size — no state field drives this today (the Figma
  // frame hardcodes 90px/1.25in regardless of insert size), so it's kept as
  // a constant here too rather than invented from unrelated state.
  const CORNER_SIZE_IN = 1.25;
  const TAB_HEIGHT_IN = 1;

  // The narrow "Center" strip shown at a gap once every panel on both sides
  // of it is covered (Interior Board or Wrapped Panel) — same height as a
  // full Liner sheet, but only Center Gap + 2in wide.
  const CENTER_EXTRA_IN = 2;

  // Material swatch photos (materials-manifest.js) are shot to real-world
  // scale at 9in x 12in — same in2px conversion as everything else here, so
  // the repeating tile reads at true physical scale against the panels,
  // spine, etc. This assumes every swatch photo's frame is exactly 9x12in of
  // material with no crop/padding; CSS scales whatever the file is to this
  // box, it doesn't need to match pixel-for-pixel.
  const MATERIAL_SWATCH_WIN = 9;
  const MATERIAL_SWATCH_HIN = 12;

  const BOARD_MATERIALS = [
    { value: 'davey', label: 'Davey Board' },
    { value: 'plastic', label: 'Plastic' },
    { value: 'woodshop', label: 'Woodshop Component' },
  ];

  const PANEL_COUNT_OPTIONS = [1, 2, 3];

  // Every layer is now a material lookup rather than a flat color (see
  // MATERIAL_SCOPE / state.materials below). These are background-color
  // fallbacks only: shown before a material's typed in, and behind whatever
  // transparency a PNG swatch has.
  //
  // 'board' here is the actual board substrate (the Board Outline rect,
  // z0 in buildStage) — only visible/meaningful when a panel's Materials-
  // panel selection is "Woodshop Component" (davey/plastic panels are fully
  // wrapped by Cover Material, so the bare board never shows). Don't confuse
  // it with 'interiorBoard', the rigid insert fill under Corners/Tabs.
  const MATERIAL_FALLBACK_COLORS = {
    board: '#ffffff',
    interiorBoard: '#eeeeee',
    cover: '#ffdb8e',
    treatment: '#2d2d2d', // Corners + Tabs — mutually exclusive, so they share one material.
    panel: '#ffffff',
    liner: '#ffffff',
  };

  // Which MATERIALS list (materials-manifest.js) each material field's
  // datalist pulls from. Per Healey: woodshop components are only for the
  // main board substrate (when a panel's set to Woodshop Component) —
  // Interior Board, Cover Material, Corners/Tabs, Wrapped Panels, and
  // Liner/Center all share the Bookcloth list.
  const MATERIAL_SCOPE = {
    board: 'woodshop',
    interiorBoard: 'bookcloth',
    cover: 'bookcloth',
    treatment: 'bookcloth',
    panel: 'bookcloth',
    liner: 'bookcloth',
  };

  // ── State ──
  // Seeded once from MOCK_PRODUCTION_CONFIG / BC.state; everything from here
  // on is edited locally in this visualizer.
  const state = {
    vars: {}, // materialWrapIn, insertHIn, offH, offV, centerGapIn
    panelCount: 2, // 1 | 2 | 3
    // One entry per panel: { material, revealIn, materialLinked, revealLinked,
    // widthIn, widthLinked }. materialLinked/revealLinked/widthLinked panels
    // move together — editing any of them updates every other
    // currently-linked panel too. revealLinked is its own independent link
    // (Sailcloth Reveal has its own chain button, separate from the board
    // material's) even though both start out linked together.
    panels: [],
    // How many panels (front-to-back, 0..panelCount) are Interior Boards
    // (rigid inserts held by Corners or Tabs) vs. Wrapped Panels (flat
    // fabric-wrapped panels, no corner/tab treatment). Not plain on/off —
    // you can have as many of either as cover panels, but fewer; whatever's
    // left over is Liner (or, if nothing's left over, a Center strip at
    // each gap). interiorBoardCount + wrappedCount can never exceed
    // panelCount.
    interiorBoardCount: 0,
    wrappedCount: 2,
    heldBy: 'tabs', // 'corners' | 'tabs' — mutually exclusive, driven by a single toggle
    jobNumber: '',
    jobName: '',
    visible: {
      board: true, reveal: true,
      spine: true, treatment: true,
    },
    // One entry per material field — { text, path }. `text` is exactly what
    // the user's typed (kept even if it doesn't match anything, so the field
    // doesn't feel like it reverts); `path` is only updated on an exact
    // (case-insensitive) match against that field's MATERIAL_SCOPE list, and
    // otherwise keeps showing whatever image last resolved.
    materials: {
      board: { text: '', path: null },
      interiorBoard: { text: '', path: null },
      cover: { text: '', path: null },
      treatment: { text: '', path: null },
      panel: { text: '', path: null },
      liner: { text: '', path: null },
    },
  };

  function seedFromCalculator() {
    const s = BC.state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const board = BC.primaryBoardSpec();

    state.vars = {
      materialWrapIn: measureVal(s.construction.wrap, 0.75),
      insertHIn: Number(bt.interiorBoards.insertSize.height) || 11,
      offH: s.settings.offsets.interiorBoards.horizontal,
      offV: s.settings.offsets.interiorBoards.vertical,
      centerGapIn: measureVal(s.interior.centerGap, 0.75),
    };

    const seedMaterial = (board && board.material) || 'davey';
    const seedReveal = board && board.material === 'woodshop' ? measureVal(board.woodshop.reveal, 1) : 1;
    const seedWidth = Number(bt.interiorBoards.insertSize.width) || 8.5;

    state.panelCount = MOCK_PRODUCTION_CONFIG.panelCount;
    state.panels = [];
    for (let i = 0; i < state.panelCount; i++) {
      state.panels.push({
        material: seedMaterial, revealIn: seedReveal,
        materialLinked: true, revealLinked: true, widthIn: seedWidth, widthLinked: true,
      });
    }

    state.heldBy = bt.interiorBoards.heldBy === 'corners' ? 'corners' : 'tabs';
    // The job's real Interior Boards binding type applies to every panel;
    // Wrapped Panels isn't enabled by default in the mock job.
    state.interiorBoardCount = bt.interiorBoards.present ? state.panelCount : 0;
    state.wrappedCount = Math.min(state.wrappedCount, state.panelCount - state.interiorBoardCount);
    if (!s.interior.wrappedPanels.enabled) state.wrappedCount = 0;

    state.jobNumber = MOCK_PRODUCTION_CONFIG.jobNumber;
    state.jobName = MOCK_PRODUCTION_CONFIG.jobName;
  }

  // Front/Back for 2 panels, Interior Left/Center/Right for 3 (same naming
  // BC.panelLabel already uses elsewhere in the app), or just "Cover" for a
  // single-panel job.
  function panelDisplayLabel(i) {
    if (state.panelCount === 1) return 'Cover';
    const label = BC.panelLabel(state.panelCount, i);
    return state.panelCount === 2 ? label : ('Interior ' + label);
  }

  // ── Panel count / linking helpers ──

  function setPanelCount(n) {
    const anchor = state.panels[0] || { material: 'davey', revealIn: 1, widthIn: 8.5 };
    const panels = [];
    for (let i = 0; i < n; i++) {
      panels.push(state.panels[i] || {
        material: anchor.material, revealIn: anchor.revealIn,
        materialLinked: true, revealLinked: true, widthIn: anchor.widthIn, widthLinked: true,
      });
    }
    state.panels = panels;
    state.panelCount = n;
    state.interiorBoardCount = Math.min(state.interiorBoardCount, n);
    state.wrappedCount = Math.min(state.wrappedCount, n - state.interiorBoardCount);
  }

  function setInteriorBoardCount(n) {
    state.interiorBoardCount = n;
    if (state.interiorBoardCount + state.wrappedCount > state.panelCount) {
      state.wrappedCount = state.panelCount - state.interiorBoardCount;
    }
  }

  function setWrappedCount(n) {
    state.wrappedCount = n;
    if (state.interiorBoardCount + state.wrappedCount > state.panelCount) {
      state.interiorBoardCount = state.panelCount - state.wrappedCount;
    }
  }

  function setPanelMaterial(i, material) {
    const p = state.panels[i];
    p.material = material;
    if (p.materialLinked) {
      state.panels.forEach((other, j) => { if (j !== i && other.materialLinked) other.material = material; });
    }
  }

  function setPanelReveal(i, revealIn) {
    const p = state.panels[i];
    p.revealIn = revealIn;
    if (p.revealLinked) {
      state.panels.forEach((other, j) => { if (j !== i && other.revealLinked) other.revealIn = revealIn; });
    }
  }

  function togglePanelMaterialLink(i) {
    const p = state.panels[i];
    const wasLinked = p.materialLinked;
    p.materialLinked = !wasLinked;
    if (!wasLinked) {
      const other = state.panels.find((o, j) => j !== i && o.materialLinked);
      if (other) p.material = other.material;
    }
  }

  // Sailcloth Reveal has its own chain link, independent of the board
  // material's — see buildSailclothRevealPanel().
  function togglePanelRevealLink(i) {
    const p = state.panels[i];
    const wasLinked = p.revealLinked;
    p.revealLinked = !wasLinked;
    if (!wasLinked) {
      const other = state.panels.find((o, j) => j !== i && o.revealLinked);
      if (other) p.revealIn = other.revealIn;
    }
  }

  function setPanelWidth(i, widthIn) {
    const p = state.panels[i];
    p.widthIn = widthIn;
    if (p.widthLinked) {
      state.panels.forEach((other, j) => { if (j !== i && other.widthLinked) other.widthIn = widthIn; });
    }
  }

  function togglePanelWidthLink(i) {
    const p = state.panels[i];
    const wasLinked = p.widthLinked;
    p.widthLinked = !wasLinked;
    if (!wasLinked) {
      const other = state.panels.find((o, j) => j !== i && o.widthLinked);
      if (other) p.widthIn = other.widthIn;
    }
  }

  // ── Derived geometry (px) ──
  function geometry() {
    const v = state.vars;
    const n = state.panelCount;
    const boardWIn = state.panels.map((p) => p.widthIn + 2 * v.offH);
    const boardHIn = v.insertHIn + 2 * v.offV;
    const gapsCount = Math.max(n - 1, 0);
    const totalBoardsWIn = boardWIn.reduce((a, b) => a + b, 0);
    const flatCoverWIn = totalBoardsWIn + gapsCount * v.centerGapIn;
    const flatCoverHIn = boardHIn;
    const outerWIn = flatCoverWIn + 2 * v.materialWrapIn;
    const outerHIn = flatCoverHIn + 2 * v.materialWrapIn;

    // Left edge (in) of each board within the flat cover, left to right.
    const boardXIn = [];
    let cursor = 0;
    for (let i = 0; i < n; i++) {
      boardXIn.push(cursor);
      cursor += boardWIn[i] + (i < n - 1 ? v.centerGapIn : 0);
    }

    // A non-woodshop board is fully wrapped by its cover material (no
    // exposed board reveal) — so its reveal simply spans the whole board
    // face. A woodshop component only shows a thin, user-set reveal next to
    // whichever gap(s) it borders, with the rest of the board bare.
    const revealInFor = (i) => (state.panels[i].material === 'woodshop' ? state.panels[i].revealIn : boardWIn[i]);

    return { boardWIn, boardHIn, flatCoverWIn, flatCoverHIn, outerWIn, outerHIn, boardXIn, revealInFor, gapsCount };
  }

  // ── DOM helpers ──
  function el(tag, className, styles) {
    const node = document.createElement(tag || 'div');
    if (className) node.className = className;
    if (styles) Object.assign(node.style, styles);
    return node;
  }

  function px(n) {
    return n + 'px';
  }

  // Every material field's list lives in MATERIALS (materials-manifest.js),
  // grouped by MATERIAL_SCOPE[key] ('woodshop' | 'bookcloth').
  function materialOptionsFor(key) {
    return (window.MATERIALS && window.MATERIALS[MATERIAL_SCOPE[key]]) || [];
  }

  function findMaterial(key, typedName) {
    const needle = typedName.trim().toLowerCase();
    if (!needle) return null;
    return materialOptionsFor(key).find((m) => m.name.toLowerCase() === needle) || null;
  }

  // Style object for whichever div(s) render a given material field —
  // fallback background-color underneath (shown before anything's typed, and
  // through any transparency in the swatch photo), stretched to cover once a
  // material's resolved.
  // 9x12in swatch, same in2px conversion as the rest of the stage — see
  // MATERIAL_SWATCH_WIN/HIN above.
  const MATERIAL_TILE_SIZE = px(in2px(MATERIAL_SWATCH_WIN)) + ' ' + px(in2px(MATERIAL_SWATCH_HIN));

  function materialStyle(key) {
    const m = state.materials[key];
    const style = { backgroundColor: MATERIAL_FALLBACK_COLORS[key] };
    if (m.path) {
      style.backgroundImage = 'url("' + m.path + '")';
      style.backgroundSize = MATERIAL_TILE_SIZE;
      style.backgroundRepeat = 'repeat';
      style.backgroundPosition = 'top left';
    }
    return style;
  }

  // Four corner-miter triangles inside a box of size (w, h) at (x, y).
  function addCorners(container, x, y, w, h, size, fillStyle) {
    const specs = [
      { left: x, top: y, clip: 'polygon(0 0, 100% 0, 0 100%)', position: 'top-left' },
      { left: x + w - size, top: y, clip: 'polygon(100% 0, 100% 100%, 0 0)', position: 'top-right' },
      { left: x, top: y + h - size, clip: 'polygon(0 100%, 0 0, 100% 100%)', position: 'bottom-left' },
      { left: x + w - size, top: y + h - size, clip: 'polygon(100% 100%, 0 100%, 100% 0)', position: 'bottom-right' },
    ];
    specs.forEach((spec) => {
      // Not a plain `id` — every Interior Board slot gets its own set of 4
      // corners, and ids have to be document-unique, so this repeats per
      // slot. Select by data-corner (and/or the matching modifier class) for
      // your gradient overlay instead — e.g. [data-corner="top-left"] or
      // .cv-shape-corner-top-left.
      const c = el('div', 'cv-layer cv-shape-corner cv-shape-corner-' + spec.position, Object.assign({
        left: px(spec.left), top: px(spec.top), width: px(size), height: px(size),
        clipPath: spec.clip,
      }, fillStyle));
      c.dataset.layer = 'corner';
      c.dataset.corner = spec.position;
      container.appendChild(c);
    });
  }

  // Top + bottom tab strips inside a box of size (w, h) at (x, y).
  function addTabs(container, x, y, w, h, tabHeight, fillStyle) {
    [y, y + h - tabHeight].forEach((tabY) => {
      const t = el('div', 'cv-layer cv-shape-tab', Object.assign({
        left: px(x), top: px(tabY), width: px(w), height: px(tabHeight),
      }, fillStyle));
      t.dataset.layer = 'tab';
      container.appendChild(t);
    });
  }

  // "Liner" if any panel isn't Interior Board or Wrapped Panel-covered
  // (there's a full sheet showing), "Center" if every panel is covered (only
  // the thin strip at each gap shows), "None" if there are no gaps at all
  // and the single panel is fully covered. Read-only — purely derived from
  // the counts, never toggled directly.
  function linerCenterMode() {
    const total = state.interiorBoardCount + state.wrappedCount;
    if (total < state.panelCount) return 'Liner';
    return geometry().gapsCount > 0 ? 'Center' : 'None';
  }

  function buildStage() {
    const g = geometry();
    const v = state.vars;
    const stage = document.getElementById('cv-stage');
    stage.innerHTML = '';

    const outerW = in2px(g.outerWIn), outerH = in2px(g.outerHIn);
    const wrap = in2px(v.materialWrapIn);
    const flatW = in2px(g.flatCoverWIn), flatH = in2px(g.flatCoverHIn);
    const offH = in2px(v.offH), offV = in2px(v.offV);
    const insertH = in2px(v.insertHIn);
    const centerGap = in2px(v.centerGapIn);
    const cornerSize = in2px(CORNER_SIZE_IN);
    const tabHeight = in2px(TAB_HEIGHT_IN);

    stage.style.width = px(outerW);
    stage.style.height = px(outerH);

    // "Stage" = the Flat Cover Size rect, inset by materialWrap on every side.
    const stageX = wrap, stageY = wrap;

    // z0 — Board Outline: every board side by side, gaps between them. The
    // actual board substrate — only visible where nothing above it covers
    // the panel (i.e. matters for Woodshop Component panels; Davey/Plastic
    // are fully wrapped by Cover Material so this rarely peeks through).
    const boardOutline = el('div', 'cv-layer cv-shape-board', Object.assign({
      left: px(stageX), top: px(stageY), width: px(flatW), height: px(flatH), overflow: 'hidden',
      display: state.visible.board ? '' : 'none',
    }, materialStyle('board')));
    boardOutline.dataset.layer = 'board';
    stage.appendChild(boardOutline);

    // Per-panel slot geometry, reused by interior boards and wrapped panels
    // below.
    const slots = state.panels.map((p, i) => ({
      x: stageX + in2px(g.boardXIn[i]) + offH,
      y: stageY + offV,
      w: in2px(p.widthIn),
      isInteriorBoard: i < state.interiorBoardCount,
      isWrapped: i >= state.interiorBoardCount && i < state.interiorBoardCount + state.wrappedCount,
    }));

    // z1 — Cover Material Reveal: one continuous piece of wrap material per
    // gap, running from one board's reveal edge, through the gap, to the
    // next board's reveal edge — so it still shows through the gap when the
    // Spine layer is hidden. Full board width on a side when that panel is
    // fully wrapped (davey/plastic — the two adjoining gaps' reveal shapes
    // then meet in the middle of the board, reading as one piece), or a
    // thin user-set sliver when it's a woodshop component.
    for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
      const leftReveal = in2px(g.revealInFor(gapIdx));
      const rightReveal = in2px(g.revealInFor(gapIdx + 1));
      const gapLeftEdge = stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx]);
      const revealEl = el('div', 'cv-layer cv-shape-reveal', Object.assign({
        left: px(gapLeftEdge - leftReveal), top: px(stageY),
        width: px(leftReveal + centerGap + rightReveal), height: px(flatH),
        display: state.visible.reveal ? '' : 'none',
      }, materialStyle('cover')));
      revealEl.dataset.layer = 'reveal';
      stage.appendChild(revealEl);
    }

    // z2 — Liner / Center (read-only — see linerCenterMode()). If any panel
    // isn't covered by an Interior Board or Wrapped Panel, the whole
    // interior is one continuous Liner sheet (whatever's covering the other
    // panels renders on top of it). Once every panel IS covered, only a
    // narrow "Center" strip shows at each gap.
    const linerHeight = flatH - 2 * offV;
    const linerTop = stageY + offV;
    const mode = linerCenterMode();
    if (mode === 'Liner') {
      const anyWoodshop = state.panels.some((p) => p.material === 'woodshop');
      if (!anyWoodshop) {
        const liner = el('div', 'cv-layer cv-shape-liner', Object.assign({
          left: px(stageX + offH), top: px(linerTop), width: px(flatW - 2 * offH), height: px(linerHeight),
        }, materialStyle('liner')));
        liner.dataset.layer = 'liner';
        stage.appendChild(liner);
      } else {
        // At least one panel is a Woodshop Component: its board is bare
        // except for the thin cover-material Sailcloth Reveal strip at each
        // gap it borders (see the Reveal loop above / revealInFor). The
        // liner behind a woodshop panel only needs to back that same strip
        // — not the whole board — so each gap's liner piece mirrors the
        // Reveal layer's shape exactly, rather than one continuous sheet.
        // A non-woodshop panel's revealInFor() already returns its full
        // board width, so gaps between two non-woodshop boards still read
        // as one continuous piece, same as before.
        for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
          const leftReveal = in2px(g.revealInFor(gapIdx));
          const rightReveal = in2px(g.revealInFor(gapIdx + 1));
          const gapLeftEdge = stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx]);
          const liner = el('div', 'cv-layer cv-shape-liner', Object.assign({
            left: px(gapLeftEdge - leftReveal), top: px(linerTop),
            width: px(leftReveal + centerGap + rightReveal), height: px(linerHeight),
          }, materialStyle('liner')));
          liner.dataset.layer = 'liner';
          stage.appendChild(liner);
        }

        // The two outer faces (first panel's left edge, last panel's right
        // edge) never border a gap, so they never get a Reveal strip
        // either way — a non-woodshop end panel is still fully wrapped
        // there, so it keeps the old offH-inset sheet edge; a woodshop end
        // panel is bare board all the way out, so it gets nothing extra.
        const lastIdx = state.panelCount - 1;
        if (state.panels[0].material !== 'woodshop') {
          const boundEdge = g.gapsCount > 0
            ? stageX + in2px(g.boardXIn[0] + g.boardWIn[0]) - in2px(g.revealInFor(0))
            : stageX + flatW - offH;
          const left = stageX + offH;
          const width = Math.max(0, boundEdge - left);
          if (width > 0) {
            const outer = el('div', 'cv-layer cv-shape-liner', Object.assign({
              left: px(left), top: px(linerTop), width: px(width), height: px(linerHeight),
            }, materialStyle('liner')));
            outer.dataset.layer = 'liner';
            stage.appendChild(outer);
          }
        }
        if (lastIdx > 0 && state.panels[lastIdx].material !== 'woodshop') {
          const lastGapIdx = g.gapsCount - 1;
          const left = stageX + in2px(g.boardXIn[lastGapIdx] + g.boardWIn[lastGapIdx] + v.centerGapIn)
            + in2px(g.revealInFor(lastIdx));
          const right = stageX + flatW - offH;
          const width = Math.max(0, right - left);
          if (width > 0) {
            const outer = el('div', 'cv-layer cv-shape-liner', Object.assign({
              left: px(left), top: px(linerTop), width: px(width), height: px(linerHeight),
            }, materialStyle('liner')));
            outer.dataset.layer = 'liner';
            stage.appendChild(outer);
          }
        }
      }
    } else if (mode === 'Center') {
      const centerWidth = centerGap + in2px(CENTER_EXTRA_IN);
      for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
        const gapCenter = stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx] + v.centerGapIn / 2);
        const center = el('div', 'cv-layer cv-shape-liner', Object.assign({
          left: px(gapCenter - centerWidth / 2), top: px(linerTop), width: px(centerWidth), height: px(linerHeight),
        }, materialStyle('liner')));
        center.dataset.layer = 'liner';
        stage.appendChild(center);
      }
    }

    // z3 — Spine: one embossed groove per gap, width = Center Gap. Not a
    // material of its own — it's the cover material (the Reveal layer,
    // directly beneath) pressed into a groove, so it's shaded rather than
    // filled with a flat color (see .cv-shape-spine).
    for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
      const gapLeftEdge = stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx]);
      const spine = el('div', 'cv-layer cv-shape-spine', {
        left: px(gapLeftEdge), top: px(stageY), width: px(centerGap), height: px(flatH),
        display: state.visible.spine ? '' : 'none',
      });
      spine.dataset.layer = 'spine';
      stage.appendChild(spine);
    }

    // z4-6 — Interior Boards (+ Corners/Tabs) and Wrapped Panels, on top.
    slots.forEach((slot) => {
      if (slot.isInteriorBoard) {
        const board = el('div', 'cv-layer cv-shape-panel', Object.assign({
          left: px(slot.x), top: px(slot.y), width: px(slot.w), height: px(insertH),
        }, materialStyle('interiorBoard')));
        board.dataset.layer = 'interior-board';
        stage.appendChild(board);

        if (state.visible.treatment && state.heldBy === 'corners') {
          addCorners(stage, slot.x, slot.y, slot.w, insertH, cornerSize, materialStyle('treatment'));
        }
        if (state.visible.treatment && state.heldBy === 'tabs') {
          addTabs(stage, slot.x, slot.y, slot.w, insertH, tabHeight, materialStyle('treatment'));
        }
      } else if (slot.isWrapped) {
        const panel = el('div', 'cv-layer cv-shape-panel', Object.assign({
          left: px(slot.x), top: px(slot.y), width: px(slot.w), height: px(insertH),
        }, materialStyle('panel')));
        panel.dataset.layer = 'panel';
        stage.appendChild(panel);
      }
    });
  }

  // ── Variables panel (editable dimensions + panel count) ──
  const VAR_FIELDS = [
    { key: 'materialWrapIn', label: 'Material Wrap' },
    { key: 'centerGapIn', label: 'Center Gap' },
    { key: 'offV', label: 'Vertical Offset' },
    { key: 'offH', label: 'Horizontal Offset' },
  ];

  function buildVarsPanel() {
    const list = document.getElementById('cv-vars-list');
    list.innerHTML = '';

    // Panel Count — single-select buttons, same pattern used everywhere
    // else in the Bindery Calculator. 1 and 3 panels reuse the exact same
    // geometry as 2 — just more/fewer boards side by side.
    const countRow = el('div', 'cv-var-row', { flexDirection: 'column', alignItems: 'flex-start', gap: '6px' });
    const countName = el('span', 'cv-var-name');
    countName.textContent = 'Panel Count';
    const countGroup = el('div', 'btn-group');
    PANEL_COUNT_OPTIONS.forEach((n) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-group-option' + (state.panelCount === n ? ' active' : '');
      btn.textContent = String(n);
      btn.addEventListener('click', () => {
        setPanelCount(n);
        rebuildAll();
      });
      countGroup.appendChild(btn);
    });
    countRow.appendChild(countName);
    countRow.appendChild(countGroup);
    list.appendChild(countRow);

    VAR_FIELDS.forEach((field) => {
      const row = el('div', 'cv-var-row');
      const name = el('span', 'cv-var-name');
      name.textContent = field.label;

      const group = el('div', 'cv-var-input-group');
      const input = document.createElement('input');
      input.type = 'number';
      input.step = '0.0625';
      input.min = '0';
      input.className = 'cv-number-input';
      input.value = state.vars[field.key];
      input.addEventListener('input', () => {
        const n = parseFloat(input.value);
        if (!Number.isNaN(n) && n >= 0) {
          state.vars[field.key] = n;
          buildStage();
        }
      });
      const unit = el('span', 'cv-var-unit');
      unit.textContent = 'in';

      group.appendChild(input);
      group.appendChild(unit);
      row.appendChild(name);
      row.appendChild(group);
      row.dataset.varKey = field.key;
      list.appendChild(row);
    });
  }

  // Linking propagates values in state immediately (see setPanelWidth/
  // setPanelReveal), but the *other* panels' input elements still need their
  // displayed value refreshed to match — done by patching just those
  // elements' .value directly rather than rebuilding the whole panel on
  // every keystroke (a rebuild would steal focus from whichever input the
  // user is actively typing in).
  function syncLinkedDisplays(containerId, exceptIndex, valueKey) {
    document.querySelectorAll('#' + containerId + ' [data-panel-index]').forEach((inputEl) => {
      const idx = Number(inputEl.dataset.panelIndex);
      if (idx !== exceptIndex) inputEl.value = state.panels[idx][valueKey];
    });
  }

  // ── Materials panel (per-panel board material + chain link) ──
  function chainButton(linked, onToggle) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cv-chain-btn' + (linked ? ' linked' : '');
    btn.title = linked ? 'Unlink from other panels' : 'Link to other panels';
    btn.innerHTML = '<i class="fa-solid ' + (linked ? 'fa-link' : 'fa-link-slash') + '"></i>';
    btn.addEventListener('click', onToggle);
    return btn;
  }

  function buildMaterialsPanel() {
    const container = document.getElementById('cv-board-material');
    container.innerHTML = '';

    state.panels.forEach((p, i) => {
      const row = el('div', 'cv-board-material-row');
      const label = el('span', 'cv-board-material-label');
      label.textContent = panelDisplayLabel(i);
      row.appendChild(label);

      const select = document.createElement('select');
      select.className = 'cv-select';
      BOARD_MATERIALS.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.value;
        opt.textContent = m.label;
        if (p.material === m.value) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener('change', () => {
        setPanelMaterial(i, select.value);
        buildMaterialsPanel();
        buildSailclothRevealPanel();
        buildStage();
      });
      row.appendChild(select);

      row.appendChild(chainButton(p.materialLinked, () => {
        togglePanelMaterialLink(i);
        buildMaterialsPanel();
        buildStage();
      }));

      container.appendChild(row);
    });
  }

  // ── Sailcloth Reveal panel (own section, own chain link — decoupled from
  // the board material's; per Healey, only meaningful for panels set to
  // Woodshop Component, which show bare board except for this thin
  // cover-material strip at each gap they border) ──
  function buildSailclothRevealPanel() {
    const container = document.getElementById('cv-sailcloth-reveal');
    container.innerHTML = '';

    const woodshopPanels = state.panels
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.material === 'woodshop');

    if (woodshopPanels.length === 0) {
      container.appendChild(Object.assign(el('div', 'cv-board-material-note'), {
        textContent: 'Only applies to panels set to Woodshop Component.',
      }));
      return;
    }

    woodshopPanels.forEach(({ p, i }) => {
      const row = el('div', 'cv-board-material-row');
      const label = el('span', 'cv-board-material-label');
      label.textContent = panelDisplayLabel(i);
      row.appendChild(label);

      const input = document.createElement('input');
      input.type = 'number';
      input.step = '0.0625';
      input.min = '0';
      input.className = 'cv-number-input';
      input.value = p.revealIn;
      input.dataset.panelIndex = i;
      input.addEventListener('input', () => {
        const n = parseFloat(input.value);
        if (!Number.isNaN(n) && n >= 0) {
          setPanelReveal(i, n);
          syncLinkedDisplays('cv-sailcloth-reveal', i, 'revealIn');
          buildStage();
        }
      });
      row.appendChild(input);
      row.appendChild(Object.assign(el('span', 'cv-var-unit'), { textContent: 'in' }));

      row.appendChild(chainButton(p.revealLinked, () => {
        togglePanelRevealLink(i);
        buildSailclothRevealPanel();
        buildStage();
      }));

      container.appendChild(row);
    });
  }

  // ── Insert Sizes panel (per-panel width + chain link, shared height) ──
  function buildInsertSizesPanel() {
    const container = document.getElementById('cv-insert-sizes');
    container.innerHTML = '';

    state.panels.forEach((p, i) => {
      const row = el('div', 'cv-board-material-row');
      const label = el('span', 'cv-board-material-label');
      label.textContent = panelDisplayLabel(i);
      row.appendChild(label);

      const input = document.createElement('input');
      input.type = 'number';
      input.step = '0.0625';
      input.min = '0';
      input.className = 'cv-number-input';
      input.placeholder = 'Width';
      input.value = p.widthIn;
      input.dataset.panelIndex = i;
      input.addEventListener('input', () => {
        const n = parseFloat(input.value);
        if (!Number.isNaN(n) && n >= 0) {
          setPanelWidth(i, n);
          syncLinkedDisplays('cv-insert-sizes', i, 'widthIn');
          buildStage();
        }
      });
      row.appendChild(input);
      row.appendChild(Object.assign(el('span', 'cv-var-unit'), { textContent: 'in' }));

      row.appendChild(chainButton(p.widthLinked, () => {
        togglePanelWidthLink(i);
        buildInsertSizesPanel();
        buildStage();
      }));

      container.appendChild(row);
    });

    // Height is shared across every panel — one field, no chain, no label
    // (matches every panel's Width row lining up above it).
    const heightRow = el('div', 'cv-board-material-row');
    const heightInput = document.createElement('input');
    heightInput.type = 'number';
    heightInput.step = '0.0625';
    heightInput.min = '0';
    heightInput.className = 'cv-number-input';
    heightInput.placeholder = 'Height';
    heightInput.value = state.vars.insertHIn;
    heightInput.addEventListener('input', () => {
      const n = parseFloat(heightInput.value);
      if (!Number.isNaN(n) && n >= 0) {
        state.vars.insertHIn = n;
        buildStage();
      }
    });
    heightRow.appendChild(heightInput);
    heightRow.appendChild(Object.assign(el('span', 'cv-var-unit'), { textContent: 'in' }));
    container.appendChild(heightRow);
  }

  // ── Layers panel (visibility + material) ──
  const LAYER_DEFS = [
    { id: 'board', label: 'Board', materialKey: 'board' },
    { id: 'reveal', label: 'Cover Material / Sailcloth Reveal', materialKey: 'cover' },
    { id: 'spine', label: 'Spine' },
  ];

  function countButtonGroup(max, current, onSelect) {
    const group = el('div', 'btn-group');
    for (let n = 0; n <= max; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-group-option' + (current === n ? ' active' : '');
      btn.textContent = n === 0 ? 'None' : String(n);
      btn.addEventListener('click', () => onSelect(n));
      group.appendChild(btn);
    }
    return group;
  }

  // Swatch (live preview, non-interactive) + text input (with datalist
  // autocomplete) pair for one material field. Typing an exact match (case-
  // insensitive) against that field's MATERIAL_SCOPE list resolves the
  // image; anything else — a typo, a partial name, an empty field — just
  // updates the remembered text and leaves whatever image last resolved on
  // screen (per Healey: no flicker/reset while typing).
  function materialInput(key, titleLabel) {
    const wrap = el('div', 'cv-material-input-group');

    const swatch = el('span', 'cv-material-swatch');
    Object.assign(swatch.style, materialStyle(key));

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cv-material-text-input';
    input.placeholder = 'Material name…';
    input.title = titleLabel + ' material';
    input.setAttribute('list', 'cv-materials-' + MATERIAL_SCOPE[key]);
    input.value = state.materials[key].text;
    input.addEventListener('input', () => {
      state.materials[key].text = input.value;
      const match = findMaterial(key, input.value);
      if (match) {
        state.materials[key].path = match.path;
        Object.assign(swatch.style, materialStyle(key));
        buildStage();
      }
    });

    wrap.appendChild(swatch);
    wrap.appendChild(input);
    return wrap;
  }

  // Label + materialInput, styled like the Materials/Insert Sizes panel rows.
  // `standalone` adds the row's own horizontal padding — needed when it's
  // appended straight into cv-layers-list (which has none of its own), but
  // skipped inside boardsRow/wrappedRow/linerRow, which already pad
  // themselves (.cv-heldby-row).
  function materialRow(labelText, key, standalone) {
    const row = el('div', 'cv-board-material-row' + (standalone ? ' cv-layer-material-row' : ''));
    const label = el('span', 'cv-board-material-label');
    label.textContent = labelText;
    row.appendChild(label);
    row.appendChild(materialInput(key, labelText));
    return row;
  }

  function buildLayersPanel() {
    const list = document.getElementById('cv-layers-list');
    list.innerHTML = '';

    LAYER_DEFS.forEach((def) => {
      const row = el('label', 'cv-layer-row');

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = state.visible[def.id];
      checkbox.addEventListener('change', () => {
        state.visible[def.id] = checkbox.checked;
        buildStage();
      });
      row.appendChild(checkbox);

      const name = el('span', 'cv-layer-name');
      name.textContent = def.label;
      row.appendChild(name);

      if (def.materialKey) {
        const previewSwatch = el('span', 'cv-layer-swatch');
        Object.assign(previewSwatch.style, materialStyle(def.materialKey));
        row.appendChild(previewSwatch);
      } else {
        row.appendChild(el('span', 'cv-layer-swatch', { background: 'transparent' }));
      }

      list.appendChild(row);

      if (def.materialKey) {
        list.appendChild(materialRow(def.label, def.materialKey, true));
      }
    });

    // ── Interior Boards: rigid inserts held by Corners or Tabs. Renamed
    // from "Panel Treatment" — now with its own count (0..panelCount)
    // instead of a plain on/off, same as Wrapped Panels below. Positioned
    // above Wrapped Panels per Healey's note.
    const boardsRow = el('div', 'cv-heldby-row');
    boardsRow.appendChild(Object.assign(el('span', 'cv-layer-name'), { textContent: 'Interior Boards' }));
    boardsRow.lastChild.style.fontWeight = '600';

    boardsRow.appendChild(countButtonGroup(state.panelCount, state.interiorBoardCount, (n) => {
      setInteriorBoardCount(n);
      buildLayersPanel();
      buildStage();
    }));

    const heldBySegmented = el('div', 'btn-group');
    ['corners', 'tabs'].forEach((mode) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-group-option' + (state.heldBy === mode ? ' active' : '');
      btn.textContent = mode === 'corners' ? 'Corners' : 'Tabs';
      btn.addEventListener('click', () => {
        state.heldBy = mode;
        buildLayersPanel();
        buildStage();
      });
      heldBySegmented.appendChild(btn);
    });
    boardsRow.appendChild(heldBySegmented);

    boardsRow.appendChild(materialRow('Interior Board', 'interiorBoard'));
    boardsRow.appendChild(materialRow('Corners / Tabs', 'treatment'));

    list.appendChild(boardsRow);

    // ── Wrapped Panels: flat, fabric-wrapped panels — no corner/tab
    // treatment. Also 0..panelCount, and constrained together with Interior
    // Boards so the two never add up to more than the job's panel count.
    const wrappedRow = el('div', 'cv-heldby-row');
    wrappedRow.appendChild(Object.assign(el('span', 'cv-layer-name'), { textContent: 'Wrapped Panels' }));
    wrappedRow.lastChild.style.fontWeight = '600';

    wrappedRow.appendChild(countButtonGroup(state.panelCount, state.wrappedCount, (n) => {
      setWrappedCount(n);
      buildLayersPanel();
      buildStage();
    }));

    wrappedRow.appendChild(materialRow('Wrapped Panel', 'panel'));

    list.appendChild(wrappedRow);

    // ── Liner / Center — read-only, fully derived from the counts above
    // (never toggled directly): Liner whenever some panel isn't covered by
    // an Interior Board or Wrapped Panel, Center once every panel is.
    const linerRow = el('div', 'cv-heldby-row');
    linerRow.appendChild(Object.assign(el('span', 'cv-layer-name'), { textContent: 'Liner / Center' }));
    linerRow.lastChild.style.fontWeight = '600';

    const readonlyField = el('div', 'readonly-field');
    const readonlyValue = el('span', 'readonly-value');
    readonlyValue.textContent = linerCenterMode();
    readonlyField.appendChild(readonlyValue);
    linerRow.appendChild(readonlyField);

    linerRow.appendChild(materialRow('Liner / Center', 'liner'));

    list.appendChild(linerRow);
  }

  // ── Zoom ──
  let zoom = 1;
  function applyZoom() {
    document.getElementById('cv-stage-scale').style.transform = 'scale(' + zoom + ')';
    document.getElementById('cv-zoom-label').textContent = Math.round(zoom * 100) + '%';
  }

  function initZoom() {
    document.getElementById('cv-zoom-in').addEventListener('click', () => {
      zoom = Math.min(2, Math.round((zoom + 0.1) * 100) / 100);
      applyZoom();
    });
    document.getElementById('cv-zoom-out').addEventListener('click', () => {
      zoom = Math.max(0.2, Math.round((zoom - 0.1) * 100) / 100);
      applyZoom();
    });
    document.getElementById('cv-zoom-reset').addEventListener('click', () => {
      zoom = 1;
      applyZoom();
    });
  }

  function rebuildAll() {
    buildStage();
    buildVarsPanel();
    buildMaterialsPanel();
    buildSailclothRevealPanel();
    buildInsertSizesPanel();
    buildLayersPanel();
  }

  // One <datalist> per MATERIALS group (materials-manifest.js), built once —
  // every material input's `list` attribute (see materialInput) points at
  // 'cv-materials-' + scope.
  function buildMaterialDatalists() {
    Object.keys(window.MATERIALS || {}).forEach((scope) => {
      const datalist = document.createElement('datalist');
      datalist.id = 'cv-materials-' + scope;
      window.MATERIALS[scope].forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.name;
        datalist.appendChild(opt);
      });
      document.body.appendChild(datalist);
    });
  }

  function init() {
    seedFromCalculator();
    document.getElementById('cv-job-label').textContent =
      '(' + state.jobNumber + ') ' + state.jobName;
    buildMaterialDatalists();
    rebuildAll();
    initZoom();
    applyZoom();
  }

  init();
})();
