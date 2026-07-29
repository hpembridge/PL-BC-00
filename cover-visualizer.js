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

  const BOARD_MATERIALS = [
    { value: 'davey', label: 'Davey Board' },
    { value: 'plastic', label: 'Plastic' },
    { value: 'woodshop', label: 'Woodshop Component' },
  ];

  const PANEL_COUNT_OPTIONS = [1, 2, 3];

  const DEFAULT_COLORS = {
    board: '#ffffff',
    insertGuide: '#959595',
    reveal: '#ffdb8e',
    liner: '#ffffff',
    interiorBoard: '#eeeeee',
    panel: '#ffffff',
    corner: '#2d2d2d',
    tab: '#a1d4e0',
  };

  // ── State ──
  // Seeded once from MOCK_PRODUCTION_CONFIG / BC.state; everything from here
  // on is edited locally in this visualizer.
  const state = {
    vars: {}, // materialWrapIn, insertHIn, offH, offV, centerGapIn
    panelCount: 2, // 1 | 2 | 3
    // One entry per panel: { material, revealIn, materialLinked, widthIn, widthLinked }.
    // materialLinked/widthLinked panels move together — editing any of them
    // updates every other currently-linked panel too.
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
      bleed: false, board: true, insertGuide: true, reveal: true,
      spine: true, treatment: true,
    },
    colors: Object.assign({}, DEFAULT_COLORS),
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
        materialLinked: true, widthIn: seedWidth, widthLinked: true,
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
        materialLinked: true, widthIn: anchor.widthIn, widthLinked: true,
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
    if (p.materialLinked) {
      state.panels.forEach((other, j) => { if (j !== i && other.materialLinked) other.revealIn = revealIn; });
    }
  }

  function togglePanelMaterialLink(i) {
    const p = state.panels[i];
    const wasLinked = p.materialLinked;
    p.materialLinked = !wasLinked;
    if (!wasLinked) {
      const other = state.panels.find((o, j) => j !== i && o.materialLinked);
      if (other) { p.material = other.material; p.revealIn = other.revealIn; }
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

  // Four corner-miter triangles inside a box of size (w, h) at (x, y).
  function addCorners(container, x, y, w, h, size, color) {
    const specs = [
      { left: x, top: y, clip: 'polygon(0 0, 100% 0, 0 100%)' },
      { left: x + w - size, top: y, clip: 'polygon(100% 0, 100% 100%, 0 0)' },
      { left: x, top: y + h - size, clip: 'polygon(0 100%, 0 0, 100% 100%)' },
      { left: x + w - size, top: y + h - size, clip: 'polygon(100% 100%, 0 100%, 100% 0)' },
    ];
    specs.forEach((spec) => {
      const c = el('div', 'cv-layer cv-shape-corner', {
        left: px(spec.left), top: px(spec.top), width: px(size), height: px(size),
        clipPath: spec.clip, background: color,
      });
      c.dataset.layer = 'corner';
      container.appendChild(c);
    });
  }

  // Top + bottom tab strips inside a box of size (w, h) at (x, y).
  function addTabs(container, x, y, w, h, tabHeight, color) {
    [y, y + h - tabHeight].forEach((tabY) => {
      const t = el('div', 'cv-layer cv-shape-tab', {
        left: px(x), top: px(tabY), width: px(w), height: px(tabHeight), background: color,
      });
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
    const c = state.colors;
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

    // z0 — Material Bleed: outermost roll/wrap boundary.
    const bleed = el('div', 'cv-layer cv-shape-bleed', {
      left: 0, top: 0, width: px(outerW), height: px(outerH),
      display: state.visible.bleed ? '' : 'none',
    });
    bleed.dataset.layer = 'bleed';
    stage.appendChild(bleed);

    // "Stage" = the Flat Cover Size rect, inset by materialWrap on every side.
    const stageX = wrap, stageY = wrap;

    // z1 — Board Outline: every board side by side, gaps between them.
    const boardOutline = el('div', 'cv-layer cv-shape-board', {
      left: px(stageX), top: px(stageY), width: px(flatW), height: px(flatH), overflow: 'hidden',
      background: c.board, display: state.visible.board ? '' : 'none',
    });
    boardOutline.dataset.layer = 'board';
    stage.appendChild(boardOutline);

    // Per-panel slot geometry, reused by insert guides, liner/center,
    // interior boards, and wrapped panels below.
    const slots = state.panels.map((p, i) => ({
      x: stageX + in2px(g.boardXIn[i]) + offH,
      y: stageY + offV,
      w: in2px(p.widthIn),
      isInteriorBoard: i < state.interiorBoardCount,
      isWrapped: i >= state.interiorBoardCount && i < state.interiorBoardCount + state.wrappedCount,
    }));

    // z2 — Insert Guides: dashed reference rect inside each board.
    slots.forEach((slot) => {
      const guide = el('div', 'cv-layer cv-shape-insert-guide', {
        left: px(slot.x), top: px(slot.y), width: px(slot.w), height: px(insertH),
        borderColor: c.insertGuide, display: state.visible.insertGuide ? '' : 'none',
      });
      guide.dataset.layer = 'insert-guide';
      stage.appendChild(guide);
    });

    // z3 — Cover Material Reveal: one continuous piece of wrap material per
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
      const revealEl = el('div', 'cv-layer cv-shape-reveal', {
        left: px(gapLeftEdge - leftReveal), top: px(stageY),
        width: px(leftReveal + centerGap + rightReveal), height: px(flatH), background: c.reveal,
        display: state.visible.reveal ? '' : 'none',
      });
      revealEl.dataset.layer = 'reveal';
      stage.appendChild(revealEl);
    }

    // z4 — Liner / Center (read-only — see linerCenterMode()). If any panel
    // isn't covered by an Interior Board or Wrapped Panel, the whole
    // interior is one continuous Liner sheet (whatever's covering the other
    // panels renders on top of it). Once every panel IS covered, only a
    // narrow "Center" strip shows at each gap.
    const linerHeight = flatH - 2 * offV;
    const linerTop = stageY + offV;
    const mode = linerCenterMode();
    if (mode === 'Liner') {
      const liner = el('div', 'cv-layer cv-shape-liner', {
        left: px(stageX + offH), top: px(linerTop), width: px(flatW - 2 * offH), height: px(linerHeight),
        background: c.liner,
      });
      liner.dataset.layer = 'liner';
      stage.appendChild(liner);
    } else if (mode === 'Center') {
      const centerWidth = centerGap + in2px(CENTER_EXTRA_IN);
      for (let gapIdx = 0; gapIdx < g.gapsCount; gapIdx++) {
        const gapCenter = stageX + in2px(g.boardXIn[gapIdx] + g.boardWIn[gapIdx] + v.centerGapIn / 2);
        const center = el('div', 'cv-layer cv-shape-liner', {
          left: px(gapCenter - centerWidth / 2), top: px(linerTop), width: px(centerWidth), height: px(linerHeight),
          background: c.liner,
        });
        center.dataset.layer = 'liner';
        stage.appendChild(center);
      }
    }

    // z5 — Spine: one embossed groove per gap, width = Center Gap. Not a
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

    // z6-8 — Interior Boards (+ Corners/Tabs) and Wrapped Panels, on top.
    slots.forEach((slot) => {
      if (slot.isInteriorBoard) {
        const board = el('div', 'cv-layer cv-shape-panel', {
          left: px(slot.x), top: px(slot.y), width: px(slot.w), height: px(insertH), background: c.interiorBoard,
        });
        board.dataset.layer = 'interior-board';
        stage.appendChild(board);

        if (state.visible.treatment && state.heldBy === 'corners') {
          addCorners(stage, slot.x, slot.y, slot.w, insertH, cornerSize, c.corner);
        }
        if (state.visible.treatment && state.heldBy === 'tabs') {
          addTabs(stage, slot.x, slot.y, slot.w, insertH, tabHeight, c.tab);
        }
      } else if (slot.isWrapped) {
        const panel = el('div', 'cv-layer cv-shape-panel', {
          left: px(slot.x), top: px(slot.y), width: px(slot.w), height: px(insertH), background: c.panel,
        });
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

  // ── Materials panel (per-panel board material + chain link + reveal) ──
  function revealInputFor(i) {
    const wrap = el('div', 'cv-board-material-reveal');
    wrap.appendChild(document.createTextNode('Sailcloth Reveal '));
    const input = document.createElement('input');
    input.type = 'number';
    input.step = '0.0625';
    input.min = '0';
    input.className = 'cv-number-input';
    input.value = state.panels[i].revealIn;
    input.dataset.panelIndex = i;
    input.addEventListener('input', () => {
      const n = parseFloat(input.value);
      if (!Number.isNaN(n) && n >= 0) {
        setPanelReveal(i, n);
        syncLinkedDisplays('cv-board-material', i, 'revealIn');
        buildStage();
      }
    });
    wrap.appendChild(input);
    wrap.appendChild(document.createTextNode(' in'));
    return wrap;
  }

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
        buildStage();
      });
      row.appendChild(select);

      row.appendChild(chainButton(p.materialLinked, () => {
        togglePanelMaterialLink(i);
        buildMaterialsPanel();
        buildStage();
      }));

      container.appendChild(row);

      if (p.material === 'woodshop') {
        const revealRow = el('div', 'cv-board-material-reveal-row');
        revealRow.appendChild(el('span', 'cv-board-material-label'));
        revealRow.appendChild(revealInputFor(i));
        container.appendChild(revealRow);
      }
    });

    if (state.panels.every((p) => p.material !== 'woodshop')) {
      const note = el('div', 'cv-board-material-note');
      note.textContent = 'Davey/plastic boards are fully wrapped — no exposed reveal.';
      container.appendChild(note);
    }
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

  // ── Layers panel (visibility + color) ──
  const LAYER_DEFS = [
    { id: 'bleed', label: 'Material Bleed', colorKey: null },
    { id: 'board', label: 'Board Outline', colorKey: 'board' },
    { id: 'insertGuide', label: 'Insert Guides', colorKey: 'insertGuide' },
    { id: 'reveal', label: 'Cover Material Reveal', colorKey: 'reveal' },
    { id: 'spine', label: 'Spine', colorKey: null },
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

  function colorInput(value, title, onInput) {
    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'cv-layer-color-input';
    input.title = title;
    input.value = value;
    input.addEventListener('input', () => onInput(input.value));
    return input;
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

      if (def.colorKey) {
        row.appendChild(colorInput(state.colors[def.colorKey], def.label + ' color', (v) => {
          state.colors[def.colorKey] = v;
          buildStage();
        }));
      } else {
        row.appendChild(el('span', 'cv-layer-swatch', { background: 'transparent' }));
      }

      list.appendChild(row);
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

    const boardsColorRow = el('div', 'cv-var-input-group');
    boardsColorRow.appendChild(colorInput(state.colors.interiorBoard, 'Interior Board color', (v) => {
      state.colors.interiorBoard = v; buildStage();
    }));
    boardsColorRow.appendChild(colorInput(state.colors.corner, 'Corners color', (v) => {
      state.colors.corner = v; buildStage();
    }));
    boardsColorRow.appendChild(colorInput(state.colors.tab, 'Tabs color', (v) => {
      state.colors.tab = v; buildStage();
    }));
    boardsRow.appendChild(boardsColorRow);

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

    wrappedRow.appendChild(colorInput(state.colors.panel, 'Wrapped Panel color', (v) => {
      state.colors.panel = v; buildStage();
    }));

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

    linerRow.appendChild(colorInput(state.colors.liner, 'Liner/Center color', (v) => {
      state.colors.liner = v; buildStage();
    }));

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
  }

  init();
})();
