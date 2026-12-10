// ── Cover Visualizer ──
// Standalone experiment (see Healey's to-do: "visualizer"). Renders the flat
// cover construction described in the Figma frame "Full Wrap Material Size"
// (node 23:813) — board, sailcloth reveal, liner/center, spine, interior
// boards/wrapped panels/corners/tabs — as a CAD-style line drawing (SVG):
// one line type per layer instead of material fills, an overall material
// size dimension, and a title block. Each layer is toggle-able from the
// Layers panel; dimensions, panel count, and per-panel board material are
// editable from the left sidebar.
//
// The SVG's static structure (defs, layer groups, dimension parts, title
// block) lives in cover-visualizer.html. This file only sets geometry
// attributes/text and appends the repeated per-panel / per-gap shapes.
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

  const BOARD_MATERIALS = [
    { value: 'davey', label: 'Davey Board' },
    { value: 'plastic', label: 'Plastic' },
    { value: 'woodshop', label: 'Woodshop Component' },
  ];

  const PANEL_COUNT_OPTIONS = [1, 2, 3];

  // Binding types with their own offsets — keys match BC state.settings.offsets
  // and the checkboxes in the stage's context bar (data-binding-type).
  const BINDING_TYPES = [
    { key: 'interiorBoards', label: 'Interior Boards' },
    { key: 'slidePocket', label: 'Slide Pocket' },
    { key: 'rings', label: 'Rings' },
    { key: 'screwpost', label: 'Screwpost' },
    { key: 'cord', label: 'Cord' },
  ];

  // Drawing margins (px) around the material outline — room for the
  // overall dimensions (top/left) and the title block (below).
  const DRAWING_MARGIN = { top: 72, right: 36, bottom: 24, left: 72 };
  const DIM_OFFSET = 36; // distance from the outline to a dimension line
  const DIM_EXT_GAP = 6; // gap between the outline and an extension line
  const TITLE_BLOCK = { width: 324, height: 160, gapAbove: 36 };
  const TITLE_BLOCK_VALUE_MAX_CHARS = 34;

  let zoom = 1;
  let sheetSize = { w: 0, h: 0 }; // unzoomed drawing size (px), set by buildStage()
  let lastSlots = []; // per-panel geometry from the last buildStage(), used by drag-and-drop

  // ── State ──
  // Seeded once from MOCK_PRODUCTION_CONFIG / BC.state; everything from here
  // on is edited locally in this visualizer.
  const state = {
    vars: {}, // materialWrapIn, insertHIn, centerGapIn
    // Per-binding-type offsets (in), same set as the Bindery Calculator's
    // Settings flyout. `applied` = checked in the stage's context bar. The
    // drawing uses the LARGEST vertical and LARGEST horizontal offset among
    // the applied types (separately), matching BC's largestDefinedOffset();
    // none applied → 0. See effectiveOffsets().
    bindingTypes: {},
    panelCount: 2, // 1 | 2 | 3
    // One entry per panel: { material, revealIn, materialLinked, revealLinked,
    // widthIn, widthLinked }. materialLinked/revealLinked/widthLinked panels
    // move together — editing any of them updates every other
    // currently-linked panel too. revealLinked is its own independent link
    // (Sailcloth Reveal has its own chain button, separate from the board
    // material's) even though both start out linked together.
    panels: [],
    // How many panels (front-to-back, 0..panelCount) are Interior Boards
    // (rigid inserts held by Corners or Tabs), Wrapped Panels (flat
    // fabric-wrapped panels, no corner/tab treatment), or Lexide Panels
    // (rigid laminate panels, no corner/tab treatment — same shape as a
    // Wrapped Panel, different material family). You can have as many of
    // each as cover panels, but the three counts together can never exceed
    // panelCount — see clampPanelTypeCounts(). Whatever's left over is Liner
    // (or, if nothing's left over, a Center strip at each gap).
    interiorBoardCount: 0,
    wrappedCount: 2,
    lexideCount: 0,
    // What sits in each panel position, front-to-back: 'interiorBoard' |
    // 'wrapped' | 'lexide' | null (liner only). The counts above stay the
    // source of truth for HOW MANY of each; this array says WHERE — it's
    // kept in sync by syncPanelTypes() and rearranged by dragging a part
    // on the drawing (see initPartDrag()).
    panelTypes: [],
    heldBy: 'tabs', // 'corners' | 'tabs' — mutually exclusive, driven by a single toggle
    jobNumber: '',
    jobName: '',
    visible: {
      bleed: true, board: true, reveal: true, liner: true, spine: true,
      interiorBoards: true, treatment: true, wrapped: true, lexide: true,
      dimensions: true, titleBlock: true,
    },
  };

  function seedFromCalculator() {
    const s = BC.state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const board = BC.primaryBoardSpec();

    state.vars = {
      materialWrapIn: measureVal(s.construction.wrap, 0.75),
      insertHIn: Number(bt.interiorBoards.insertSize.height) || 11,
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

    // Seeded from BC's Settings offsets; applied = present on the mock job.
    state.bindingTypes = {};
    BINDING_TYPES.forEach(({ key }) => {
      const off = s.settings.offsets[key];
      state.bindingTypes[key] = {
        applied: !!(bt[key] && bt[key].present),
        vertical: off.vertical,
        horizontal: off.horizontal,
      };
    });

    state.heldBy = bt.interiorBoards.heldBy === 'corners' ? 'corners' : 'tabs';
    // The job's real Interior Boards binding type applies to every panel;
    // Wrapped Panels isn't enabled by default in the mock job.
    state.interiorBoardCount = bt.interiorBoards.present ? state.panelCount : 0;
    state.wrappedCount = Math.min(state.wrappedCount, state.panelCount - state.interiorBoardCount);
    if (!s.interior.wrappedPanels.enabled) state.wrappedCount = 0;
    syncPanelTypes();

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
    state.lexideCount = Math.min(state.lexideCount, n - state.interiorBoardCount - state.wrappedCount);
    syncPanelTypes();
  }

  // Keeps state.panelTypes matching the counts while preserving existing
  // placements: resize to panelCount, drop surplus of a type from the
  // back-most positions, then fill missing ones into the front-most empty
  // (liner-only) positions, in Interior → Wrapped → Lexide order.
  const PANEL_TYPES = [
    { type: 'interiorBoard', countKey: 'interiorBoardCount' },
    { type: 'wrapped', countKey: 'wrappedCount' },
    { type: 'lexide', countKey: 'lexideCount' },
  ];

  function syncPanelTypes() {
    const types = state.panelTypes.slice(0, state.panelCount);
    while (types.length < state.panelCount) types.push(null);

    PANEL_TYPES.forEach(({ type, countKey }) => {
      let surplus = types.filter((t) => t === type).length - state[countKey];
      for (let i = types.length - 1; i >= 0 && surplus > 0; i--) {
        if (types[i] === type) { types[i] = null; surplus--; }
      }
    });
    PANEL_TYPES.forEach(({ type, countKey }) => {
      let missing = state[countKey] - types.filter((t) => t === type).length;
      for (let i = 0; i < types.length && missing > 0; i++) {
        if (types[i] === null) { types[i] = type; missing--; }
      }
    });
    state.panelTypes = types;
  }

  // Swap what sits in two panel positions (drag-and-drop on the drawing).
  function swapPanelTypes(a, b) {
    const t = state.panelTypes;
    [t[a], t[b]] = [t[b], t[a]];
  }

  // Interior Boards / Wrapped Panels / Lexide Panels share one pool
  // (panelCount) — after changing whichever one the caller just set, pull
  // down the OTHER two (in a fixed order) just enough to fit.
  const PANEL_TYPE_COUNT_KEYS = ['interiorBoardCount', 'wrappedCount', 'lexideCount'];

  function clampPanelTypeCounts(justChanged) {
    let total = PANEL_TYPE_COUNT_KEYS.reduce((sum, key) => sum + state[key], 0);
    for (const key of PANEL_TYPE_COUNT_KEYS) {
      if (key === justChanged || total <= state.panelCount) continue;
      const reduceBy = Math.min(state[key], total - state.panelCount);
      state[key] -= reduceBy;
      total -= reduceBy;
    }
  }

  function setInteriorBoardCount(n) {
    state.interiorBoardCount = n;
    clampPanelTypeCounts('interiorBoardCount');
    syncPanelTypes();
  }

  function setWrappedCount(n) {
    state.wrappedCount = n;
    clampPanelTypeCounts('wrappedCount');
    syncPanelTypes();
  }

  function setLexideCount(n) {
    state.lexideCount = n;
    clampPanelTypeCounts('lexideCount');
    syncPanelTypes();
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
  // Largest vertical / horizontal offset among the binding types checked
  // in the context bar (each dimension independently), in inches.
  function effectiveOffsets() {
    const applied = BINDING_TYPES.map(({ key }) => state.bindingTypes[key]).filter((t) => t.applied);
    return {
      v: applied.length ? Math.max(...applied.map((t) => t.vertical)) : 0,
      h: applied.length ? Math.max(...applied.map((t) => t.horizontal)) : 0,
    };
  }

  function geometry() {
    const v = state.vars;
    const off = effectiveOffsets();
    const n = state.panelCount;
    const boardWIn = state.panels.map((p) => p.widthIn + 2 * off.h);
    const boardHIn = v.insertHIn + 2 * off.v;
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
  function el(tag, className) {
    const node = document.createElement(tag || 'div');
    if (className) node.className = className;
    return node;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function setAttrs(node, attrs) {
    Object.keys(attrs).forEach((k) => node.setAttribute(k, attrs[k]));
    return node;
  }

  // One repeated drawing primitive (a board rect, a spine centerline…).
  // Only used for shapes that repeat per panel / per gap — everything
  // static is already in the HTML.
  function svgEl(tag, className, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (className) node.setAttribute('class', className);
    return setAttrs(node, attrs || {});
  }

  function clearGroup(id) {
    const g = document.getElementById(id);
    while (g.firstChild) g.removeChild(g.firstChild);
    return g;
  }

  // Inches → shop-print notation, to the nearest 1/16" (e.g. 19 1/2").
  // Falls back to a 3-place decimal for values that aren't a 1/16 multiple.
  function formatInches(n) {
    const sixteenths = Math.round(n * 16);
    if (Math.abs(n * 16 - sixteenths) > 1e-6) return n.toFixed(3) + '"';
    const whole = Math.floor(sixteenths / 16);
    let num = sixteenths % 16;
    if (!num) return whole + '"';
    let den = 16;
    while (num % 2 === 0) { num /= 2; den /= 2; }
    return (whole ? whole + ' ' : '') + num + '/' + den + '"';
  }

  function truncate(text, max) {
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  }

  // Four corner-miter triangles inside a box of size (w, h) at (x, y).
  function addCorners(group, x, y, w, h, size, panelIndex) {
    const r = x + w, b = y + h;
    [
      [[x, y], [x + size, y], [x, y + size]],
      [[r, y], [r, y + size], [r - size, y]],
      [[x, b], [x, b - size], [x + size, b]],
      [[r, b], [r - size, b], [r, b - size]],
    ].forEach((pts) => {
      group.appendChild(svgEl('polygon', 'cv-fill cv-fill--hatch-dense cv-part', {
        points: pts.map((pt) => pt.join(',')).join(' '), 'data-panel-index': panelIndex,
      }));
    });
  }

  // Top + bottom tab strips inside a box of size (w, h) at (x, y).
  function addTabs(group, x, y, w, h, tabHeight, panelIndex) {
    [y, y + h - tabHeight].forEach((tabY) => {
      group.appendChild(svgEl('rect', 'cv-fill cv-fill--hatch-dense cv-part', {
        x: x, y: tabY, width: w, height: tabHeight, 'data-panel-index': panelIndex,
      }));
    });
  }

  // Positions one static dimension group (#cv-dim-width / #cv-dim-height).
  // Horizontal dims sit above the outline, vertical dims to its left.
  function placeDimension(id, orientation, length, label) {
    const g = document.getElementById(id);
    const part = (name) => g.querySelector('[data-part="' + name + '"]');
    const d = -DIM_OFFSET;
    const extFar = -(DIM_OFFSET + DIM_EXT_GAP);
    if (orientation === 'horizontal') {
      setAttrs(part('ext-start'), { x1: 0, y1: -DIM_EXT_GAP, x2: 0, y2: extFar });
      setAttrs(part('ext-end'), { x1: length, y1: -DIM_EXT_GAP, x2: length, y2: extFar });
      setAttrs(part('line'), { x1: 0, y1: d, x2: length, y2: d });
      setAttrs(part('text'), { x: length / 2, y: d - 8, transform: '' });
    } else {
      setAttrs(part('ext-start'), { x1: -DIM_EXT_GAP, y1: 0, x2: extFar, y2: 0 });
      setAttrs(part('ext-end'), { x1: -DIM_EXT_GAP, y1: length, x2: extFar, y2: length });
      setAttrs(part('line'), { x1: d, y1: 0, x2: d, y2: length });
      const tx = d - 8, ty = length / 2;
      setAttrs(part('text'), { x: tx, y: ty, transform: 'rotate(-90 ' + tx + ' ' + ty + ')' });
    }
    part('text').textContent = label;
  }

  function constructionSummary() {
    const parts = [];
    if (state.interiorBoardCount) parts.push(state.interiorBoardCount + ' int. board (' + state.heldBy + ')');
    if (state.wrappedCount) parts.push(state.wrappedCount + ' wrapped');
    if (state.lexideCount) parts.push(state.lexideCount + ' lexide');
    const mode = linerCenterMode();
    if (mode !== 'None') parts.push(mode.toLowerCase());
    return parts.join(' · ') || '—';
  }

  function updateTitleBlock(outerWIn, outerHIn) {
    const set = (id, text) => { document.getElementById(id).textContent = truncate(text, TITLE_BLOCK_VALUE_MAX_CHARS); };
    set('cv-tb-job-number', state.jobNumber || '—');
    set('cv-tb-job-name', state.jobName || '—');
    set('cv-tb-panels', String(state.panelCount));
    set('cv-tb-construction', constructionSummary());
    set('cv-tb-material-size', formatInches(outerWIn) + ' × ' + formatInches(outerHIn));
    set('cv-tb-date', new Date().toLocaleDateString('en-US'));
  }

  function applyLayerVisibility() {
    document.querySelectorAll('#cv-stage .cv-layer-group').forEach((g) => {
      const key = g.dataset.layer;
      const hidden = Object.prototype.hasOwnProperty.call(state.visible, key) && !state.visible[key];
      g.classList.toggle('cv-layer-hidden', hidden);
    });
  }

  // "Liner" if any panel isn't Interior Board or Wrapped Panel-covered
  // (there's a full sheet showing), "Center" if every panel is covered (only
  // the thin strip at each gap shows), "None" if there are no gaps at all
  // and the single panel is fully covered. Read-only — purely derived from
  // the counts, never toggled directly.
  function linerCenterMode() {
    const total = state.interiorBoardCount + state.wrappedCount + state.lexideCount;
    if (total < state.panelCount) return 'Liner';
    return geometry().gapsCount > 0 ? 'Center' : 'None';
  }

  // Horizontal spans ({x, w} in px) the Liner / Center layer covers —
  // same rules as the Cover-Visualizer branch:
  //  - Center: one Center Gap + 2in strip per gap.
  //  - Liner, no woodshop panels: one continuous sheet, inset by offH.
  //  - Liner with any woodshop panel: a woodshop board is bare except for
  //    its Sailcloth Reveal strip at each gap it borders, so the liner only
  //    backs that strip — each gap's piece mirrors the Reveal layer's shape
  //    (a fully-wrapped neighbor's reveal spans its whole board, so two
  //    non-woodshop boards still read as one piece). Outer faces of a
  //    non-woodshop end panel keep the offH-inset sheet edge.
  function linerSpans(g, stageX, flatW, offH, centerGap) {
    const mode = linerCenterMode();
    const spans = [];
    const gapLeft = (gapIdx) => stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx]);

    if (mode === 'Center') {
      const centerWidth = centerGap + in2px(CENTER_EXTRA_IN);
      for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
        spans.push({ x: gapLeft(gapIdx) + centerGap / 2 - centerWidth / 2, w: centerWidth });
      }
      return spans;
    }
    if (mode !== 'Liner') return spans;

    const innerLeft = stageX + offH;
    const innerRight = stageX + flatW - offH;
    if (!state.panels.some((p) => p.material === 'woodshop')) {
      spans.push({ x: innerLeft, w: innerRight - innerLeft });
      return spans;
    }

    for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
      const left = gapLeft(gapIdx);
      let leftBound = left - in2px(g.revealInFor(gapIdx));
      if (gapIdx === 0) leftBound = Math.max(leftBound, innerLeft);
      let rightBound = left + centerGap + in2px(g.revealInFor(gapIdx + 1));
      if (gapIdx === g.gapsCount - 1) rightBound = Math.min(rightBound, innerRight);
      spans.push({ x: leftBound, w: rightBound - leftBound });
    }

    const lastIdx = state.panelCount - 1;
    if (state.panels[0].material !== 'woodshop') {
      const boundEdge = g.gapsCount > 0 ? gapLeft(0) - in2px(g.revealInFor(0)) : innerRight;
      const w = Math.max(0, boundEdge - innerLeft);
      if (w > 0) spans.push({ x: innerLeft, w: w });
    }
    if (lastIdx > 0 && state.panels[lastIdx].material !== 'woodshop') {
      const left = gapLeft(g.gapsCount - 1) + centerGap + in2px(g.revealInFor(lastIdx));
      const w = Math.max(0, innerRight - left);
      if (w > 0) spans.push({ x: left, w: w });
    }
    return spans;
  }

  function buildStage() {
    const g = geometry();
    const v = state.vars;

    const outerW = in2px(g.outerWIn), outerH = in2px(g.outerHIn);
    const wrap = in2px(v.materialWrapIn);
    const flatW = in2px(g.flatCoverWIn), flatH = in2px(g.flatCoverHIn);
    const off = effectiveOffsets();
    const offH = in2px(off.h), offV = in2px(off.v);
    const insertH = in2px(v.insertHIn);
    const centerGap = in2px(v.centerGapIn);
    const cornerSize = in2px(CORNER_SIZE_IN);
    const tabHeight = in2px(TAB_HEIGHT_IN);

    // ── Sheet + origin ──
    const m = DRAWING_MARGIN;
    const contentW = Math.max(outerW, TITLE_BLOCK.width);
    const sheetW = m.left + contentW + m.right;
    const sheetH = m.top + outerH + TITLE_BLOCK.gapAbove + TITLE_BLOCK.height + m.bottom;
    const svg = document.getElementById('cv-stage');
    svg.setAttribute('viewBox', '0 0 ' + sheetW + ' ' + sheetH);
    sheetSize = { w: sheetW, h: sheetH };
    applyZoom();
    setAttrs(document.getElementById('cv-sheet'), { width: sheetW, height: sheetH });
    document.getElementById('cv-drawing-origin').setAttribute('transform', 'translate(' + m.left + ' ' + m.top + ')');

    // ── Material Bleed: overall cut line ──
    setAttrs(document.getElementById('cv-material-outline'), { width: outerW, height: outerH });

    // The Flat Cover Size rect, inset by materialWrap on every side.
    const stageX = wrap, stageY = wrap;

    // Per-panel slot geometry, reused by boards and interior boards /
    // wrapped / lexide panels below. What sits where comes from
    // state.panelTypes (rearranged by dragging).
    const slots = state.panels.map((p, i) => ({
      boardX: stageX + in2px(g.boardXIn[i]),
      boardW: in2px(g.boardWIn[i]),
      x: stageX + in2px(g.boardXIn[i]) + offH,
      y: stageY + offV,
      w: in2px(p.widthIn),
      isInteriorBoard: state.panelTypes[i] === 'interiorBoard',
      isWrapped: state.panelTypes[i] === 'wrapped',
      isLexide: state.panelTypes[i] === 'lexide',
    }));
    lastSlots = slots;

    // ── Board Outline: one rect per board, gaps between them ──
    const boardGroup = clearGroup('cv-board-group');
    slots.forEach((slot) => {
      boardGroup.appendChild(svgEl('rect', 'cv-line cv-line--board', {
        x: slot.boardX, y: stageY, width: slot.boardW, height: flatH, 'data-board-index': slots.indexOf(slot),
      }));
    });

    // ── Cover Material Reveal: hatched region per gap, from one board's
    // reveal edge, through the gap, to the next board's reveal edge. Full
    // board width when the panel is fully wrapped (davey/plastic), a thin
    // user-set sliver for a woodshop component.
    const revealGroup = clearGroup('cv-reveal-group');
    for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
      const leftReveal = in2px(g.revealInFor(gapIdx));
      const rightReveal = in2px(g.revealInFor(gapIdx + 1));
      const gapLeftEdge = stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx]);
      revealGroup.appendChild(svgEl('rect', 'cv-fill cv-fill--hatch-light', {
        x: gapLeftEdge - leftReveal, y: stageY, width: leftReveal + centerGap + rightReveal, height: flatH,
      }));
    }

    // ── Liner / Center (read-only mode — see linerCenterMode(); visibility
    // toggleable). Same height as the inserts (inset by offV). Drawn with an
    // opaque sheet-colored fill so it hides the reveal hatch beneath it.
    const linerGroup = clearGroup('cv-liner-group');
    const linerHeight = flatH - 2 * offV;
    const linerTop = stageY + offV;
    linerSpans(g, stageX, flatW, offH, centerGap).forEach((span) => {
      linerGroup.appendChild(svgEl('rect', 'cv-line cv-line--phantom', {
        x: span.x, y: linerTop, width: span.w, height: linerHeight,
      }));
    });

    // ── Spine: fills the full Center Gap width, full cover height ──
    const spineGroup = clearGroup('cv-spine-group');
    for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
      const gapLeftEdge = stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx]);
      spineGroup.appendChild(svgEl('rect', 'cv-fill cv-fill--spine', {
        x: gapLeftEdge, y: stageY, width: centerGap, height: flatH,
      }));
    }

    // ── Interior Boards (+ Corners/Tabs), Wrapped Panels, Lexide Panels, on top ──
    const partGroups = {
      interiorBoard: clearGroup('cv-interior-board-group'),
      wrapped: clearGroup('cv-wrapped-group'),
      lexide: clearGroup('cv-lexide-group'),
    };
    const treatmentGroup = clearGroup('cv-treatment-group');
    slots.forEach((slot, i) => {
      if (!slot.isInteriorBoard && !slot.isWrapped && !slot.isLexide) return;
      const partGroup = slot.isInteriorBoard ? partGroups.interiorBoard
        : (slot.isWrapped ? partGroups.wrapped : partGroups.lexide);
      partGroup.appendChild(svgEl('rect', 'cv-line cv-line--part cv-part', {
        x: slot.x, y: slot.y, width: slot.w, height: insertH, 'data-panel-index': i,
      }));
      const label = svgEl('text', 'cv-part-label cv-part', {
        x: slot.x + slot.w / 2, y: slot.y + insertH / 2, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
        'data-panel-index': i,
      });
      label.textContent = slot.isInteriorBoard ? 'INTERIOR BOARD' : (slot.isWrapped ? 'WRAPPED PANEL' : 'LEXIDE PANEL');
      partGroup.appendChild(label);

      if (slot.isInteriorBoard && state.heldBy === 'corners') {
        addCorners(treatmentGroup, slot.x, slot.y, slot.w, insertH, cornerSize, i);
      }
      if (slot.isInteriorBoard && state.heldBy === 'tabs') {
        addTabs(treatmentGroup, slot.x, slot.y, slot.w, insertH, tabHeight, i);
      }
    });

    // ── Dimensions: overall material size ──
    placeDimension('cv-dim-width', 'horizontal', outerW, formatInches(g.outerWIn));
    placeDimension('cv-dim-height', 'vertical', outerH, formatInches(g.outerHIn));

    // ── Title block: bottom-right of the sheet ──
    const tbX = m.left + contentW - TITLE_BLOCK.width;
    const tbY = m.top + outerH + TITLE_BLOCK.gapAbove;
    document.getElementById('cv-title-block').setAttribute('transform', 'translate(' + tbX + ' ' + tbY + ')');
    updateTitleBlock(g.outerWIn, g.outerHIn);

    applyLayerVisibility();
  }

  // ── Variables panel (editable dimensions + panel count) ──
  const VAR_FIELDS = [
    { key: 'materialWrapIn', label: 'Material Wrap' },
    { key: 'centerGapIn', label: 'Center Gap' },
  ];

  // Offsets live in the Insert Sizes panel — they position each insert
  // inside its board, so they read alongside the insert dimensions.
  // (Offsets are per binding type now — see the Offsets table in
  // buildInsertSizesPanel() and the stage's context bar.)

  function buildVarsPanel() {
    const list = document.getElementById('cv-vars-list');
    list.innerHTML = '';

    // Panel Count — single-select buttons, same pattern used everywhere
    // else in the Bindery Calculator. 1 and 3 panels reuse the exact same
    // geometry as 2 — just more/fewer boards side by side.
    const countRow = el('div', 'cv-var-row cv-var-row--stacked');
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
  // the board material's). Only meaningful for panels set to Woodshop
  // Component, which show bare board except for this thin cover-material
  // strip at each gap they border.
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
      row.appendChild(Object.assign(el('span', 'cv-board-material-label'), { textContent: panelDisplayLabel(i) }));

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

    // Offsets — one V × H row per binding type (seeded from the calculator's
    // Settings). Rows for types not checked in the context bar are dimmed;
    // the drawing uses the largest of the checked ones.
    container.appendChild(Object.assign(el('div', 'cv-panel-subheading'), { textContent: 'Offsets (V × H)' }));
    BINDING_TYPES.forEach(({ key, label }) => {
      const t = state.bindingTypes[key];
      const row = el('div', 'cv-board-material-row cv-offset-row' + (t.applied ? '' : ' cv-offset-row--inactive'));
      row.dataset.bindingType = key;
      row.appendChild(Object.assign(el('span', 'cv-board-material-label'), { textContent: label }));
      ['vertical', 'horizontal'].forEach((dim, idx) => {
        if (idx === 1) row.appendChild(Object.assign(el('span', 'cv-var-unit'), { textContent: '×' }));
        const input = document.createElement('input');
        input.type = 'number';
        input.step = '0.0625';
        input.min = '0';
        input.className = 'cv-number-input';
        input.title = label + ' ' + dim + ' offset';
        input.value = t[dim];
        input.addEventListener('input', () => {
          const n = parseFloat(input.value);
          if (!Number.isNaN(n) && n >= 0) {
            t[dim] = n;
            updateOffsetSummary();
            buildStage();
          }
        });
        row.appendChild(input);
      });
      row.appendChild(Object.assign(el('span', 'cv-var-unit'), { textContent: 'in' }));
      container.appendChild(row);
    });
    container.appendChild(el('div', 'cv-board-material-note cv-offset-summary'));
    updateOffsetSummary();
  }

  // "Using 1/4" V × 3/8" H" — the effective offsets and which checked
  // binding type sets each.
  function updateOffsetSummary() {
    const note = document.querySelector('#cv-insert-sizes .cv-offset-summary');
    if (!note) return;
    const applied = BINDING_TYPES.filter(({ key }) => state.bindingTypes[key].applied);
    if (!applied.length) {
      note.textContent = 'No binding types checked — offsets are 0.';
      return;
    }
    const off = effectiveOffsets();
    const source = (dim, value) => applied.find(({ key }) => state.bindingTypes[key][dim] === value).label;
    note.textContent = 'Using ' + formatInches(off.v) + ' V (' + source('vertical', off.v) + ') × '
      + formatInches(off.h) + ' H (' + source('horizontal', off.h) + ')';
  }

  // ── Binding types context bar (static checkboxes in the HTML) ──
  function initBindingTypeBar() {
    document.querySelectorAll('.cv-context-bar [data-binding-type]').forEach((checkbox) => {
      const key = checkbox.dataset.bindingType;
      checkbox.checked = state.bindingTypes[key].applied;
      checkbox.addEventListener('change', () => {
        state.bindingTypes[key].applied = checkbox.checked;
        buildInsertSizesPanel(); // re-dims the Offsets rows + summary
        buildStage();
      });
    });
  }

  // ── Layers panel (visibility only — the drawing uses fixed line types) ──
  // Rows with `present` only show while that part exists in the drawing
  // (e.g. no Wrapped Panels row when the count is None). A function
  // `label` names the row after what's actually drawn — Liner vs. Center,
  // Corners vs. Tabs.
  const LAYER_DEFS = [
    { id: 'bleed', label: 'Material Bleed' },
    { id: 'board', label: 'Board Outline' },
    { id: 'reveal', label: 'Cover Material Reveal' },
    { id: 'liner', label: () => linerCenterMode(), present: () => linerCenterMode() !== 'None' },
    { id: 'spine', label: 'Spine', present: () => state.panelCount > 1 },
    { id: 'interiorBoards', label: 'Interior Boards', present: () => state.interiorBoardCount > 0 },
    {
      id: 'treatment', label: () => (state.heldBy === 'corners' ? 'Corners' : 'Tabs'),
      present: () => state.interiorBoardCount > 0,
    },
    { id: 'wrapped', label: 'Wrapped Panels', present: () => state.wrappedCount > 0 },
    { id: 'lexide', label: 'Lexide Panels', present: () => state.lexideCount > 0 },
    { id: 'dimensions', label: 'Dimensions' },
    { id: 'titleBlock', label: 'Title Block' },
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

  function sectionName(text) {
    return Object.assign(el('span', 'cv-layer-name cv-layer-name--strong'), { textContent: text });
  }

  function buildLayersPanel() {
    const list = document.getElementById('cv-layers-list');
    list.innerHTML = '';

    LAYER_DEFS.forEach((def) => {
      if (def.present && !def.present()) return;
      const row = el('label', 'cv-layer-row');

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = state.visible[def.id];
      checkbox.addEventListener('change', () => {
        state.visible[def.id] = checkbox.checked;
        applyLayerVisibility();
      });
      row.appendChild(checkbox);

      const name = el('span', 'cv-layer-name');
      name.textContent = typeof def.label === 'function' ? def.label() : def.label;
      row.appendChild(name);

      list.appendChild(row);
    });

    // ── Interior Boards: rigid inserts held by Corners or Tabs, with a
    // count (0..panelCount), same as Wrapped Panels below.
    const boardsRow = el('div', 'cv-heldby-row');
    boardsRow.appendChild(sectionName('Interior Boards'));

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

    list.appendChild(boardsRow);

    // ── Wrapped Panels: flat, fabric-wrapped panels — no corner/tab
    // treatment. Constrained together with Interior Boards so the two never
    // add up to more than the job's panel count.
    const wrappedRow = el('div', 'cv-heldby-row');
    wrappedRow.appendChild(sectionName('Wrapped Panels'));

    wrappedRow.appendChild(countButtonGroup(state.panelCount, state.wrappedCount, (n) => {
      setWrappedCount(n);
      buildLayersPanel();
      buildStage();
    }));

    list.appendChild(wrappedRow);

    // ── Lexide Panels: rigid laminate panels — same shape as a Wrapped
    // Panel, no corner/tab treatment. Shares the panel-type pool above.
    const lexideRow = el('div', 'cv-heldby-row');
    lexideRow.appendChild(sectionName('Lexide Panels'));

    lexideRow.appendChild(countButtonGroup(state.panelCount, state.lexideCount, (n) => {
      setLexideCount(n);
      buildLayersPanel();
      buildStage();
    }));

    list.appendChild(lexideRow);
  }

  // ── Zoom ──
  // Zoom resizes the SVG itself (its viewBox keeps the drawing in
  // proportion), so the scroll area always matches the visible size.
  function applyZoom() {
    setAttrs(document.getElementById('cv-stage'), { width: sheetSize.w * zoom, height: sheetSize.h * zoom });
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

  // ── Drag-and-drop: rearrange Interior Boards / Wrapped / Lexide Panels ──
  // Grab any part (its rect, label, or corners/tabs) and drop it over
  // another panel position — the two positions swap (dropping on a
  // liner-only position just moves it). While dragging, the part's shapes
  // follow the pointer via a transform and the target board is outlined.
  // In Angular this becomes (pointerdown)/(pointermove)/(pointerup)
  // handlers updating panelTypes, or CDK drag-drop.
  function initPartDrag() {
    const svg = document.getElementById('cv-stage');
    const origin = document.getElementById('cv-drawing-origin');
    let drag = null; // { from, start: {x, y}, target, pointerId }

    const toDrawing = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(origin.getScreenCTM().inverse());
    const partShapes = (i) => svg.querySelectorAll('.cv-part[data-panel-index="' + i + '"]');

    function nearestPanel(x) {
      let best = 0, bestDist = Infinity;
      lastSlots.forEach((slot, i) => {
        const d = Math.abs(slot.boardX + slot.boardW / 2 - x);
        if (d < bestDist) { best = i; bestDist = d; }
      });
      return best;
    }

    function markTarget(i) {
      svg.querySelectorAll('.cv-drop-target').forEach((n) => n.classList.remove('cv-drop-target'));
      if (i !== null) {
        const board = svg.querySelector('[data-board-index="' + i + '"]');
        if (board) board.classList.add('cv-drop-target');
      }
    }

    svg.addEventListener('pointerdown', (e) => {
      const part = e.target.closest('.cv-part');
      if (!part || state.panelCount < 2) return;
      e.preventDefault();
      const from = Number(part.dataset.panelIndex);
      drag = { from, start: toDrawing(e), target: from, pointerId: e.pointerId };
      svg.setPointerCapture(e.pointerId);
      svg.classList.add('cv-drawing--dragging');
      const dragLayer = document.getElementById('cv-drag-layer');
      partShapes(from).forEach((n) => {
        n.classList.add('cv-part--dragging');
        dragLayer.appendChild(n); // lift above the other parts while moving
      });
      markTarget(from);
    });

    svg.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const pt = toDrawing(e);
      const dx = pt.x - drag.start.x, dy = pt.y - drag.start.y;
      partShapes(drag.from).forEach((n) => n.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')'));
      drag.target = nearestPanel(pt.x);
      markTarget(drag.target);
    });

    function endDrag(e, commit) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const { from, target } = drag;
      drag = null;
      svg.classList.remove('cv-drawing--dragging');
      if (commit && target !== from) {
        swapPanelTypes(from, target);
        buildLayersPanel();
      }
      clearGroup('cv-drag-layer');
      buildStage(); // redraws everything in place, clearing drag transforms/highlight
    }

    svg.addEventListener('pointerup', (e) => endDrag(e, true));
    svg.addEventListener('pointercancel', (e) => endDrag(e, false));
  }

  function rebuildAll() {
    buildStage();
    buildVarsPanel();
    buildMaterialsPanel();
    buildSailclothRevealPanel();
    buildInsertSizesPanel();
    buildLayersPanel();
  }

  function init() {
    seedFromCalculator();
    document.getElementById('cv-job-label').textContent =
      '(' + state.jobNumber + ') ' + state.jobName + ' — ' + state.panelCount + '-panel, held by ' + state.heldBy;
    rebuildAll();
    initZoom();
    applyZoom();
    initPartDrag();
    initBindingTypeBar();
  }

  init();
})();
