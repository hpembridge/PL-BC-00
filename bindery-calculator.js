// ── Bindery Calculator — shared state store ──
// No framework here, so this is the one place all sections/preview panels
// read and write shared data. Components subscribe to be re-rendered
// whenever state changes; they never reach into each other's DOM directly.
//
// Load order matters: this file must load before any component script that
// calls BC.* at init. loader.js's SCRIPTS array is ordered accordingly.
// State itself is built at parse time (not deferred to DOMContentLoaded) so
// it's always ready regardless of exactly when a component's own
// DOMContentLoaded handler happens to fire.

const BC = (function () {
  'use strict';

  // Application values a Material Table row can be tagged with, and which
  // center-panel field(s) filter against each one.
  const APPLICATIONS = [
    'Exterior Material',
    'Wrapped Panel',
    'Pocket',
    'Liner',
    'Center',
    'Interior Board Wrap',
    'Board Wrap',
    'Slide Pocket',
    'Hidden Screwpost Material',
  ];

  let nextMaterialId = 1;

  // Panel Type used to be a Construction-section button group the user
  // picked by hand; that section's gone now — panel count is job data (see
  // MOCK_PRODUCTION_CONFIG.panelCount) and this just maps it to the same
  // '1-panel'/'2-panel'/'3-panel' strings Interior's Centers reveal already
  // keys off of.
  function panelTypeFromCount(count) {
    if (count === 1) return '1-panel';
    if (count === 2) return '2-panel';
    if (count === 3) return '3-panel';
    return `${count}-panel`;
  }

  // ── Board specs / panel groups ──
  // A job's Board section used to be one global Board Size + Material; now
  // it's a variable number of "board specs", each covering some subset of
  // the job's panels ("Applies to"), so e.g. a gatefold's Outer Panels can
  // be a different material than its Center Panel. Every panel must always
  // be covered by exactly one spec — see reconcileBoardSpecs() below for how
  // that's kept true automatically as specs are added/narrowed/widened.
  //
  // Panels are just indices 0..panelCount-1; panelGroupsFor() is the fixed
  // list of selectable "Applies to" groupings for a given panel count (each
  // one a set of those indices) — fully spec'd for 1/2/3 panels (matching
  // the handoff wireframe exactly, including the Left/Center/Right/Outer
  // combinations for 3), with a simple "All Panels" + one-per-panel fallback
  // for anything larger.
  function panelGroupsFor(panelCount) {
    if (panelCount <= 1) {
      return [{ id: 'all', label: 'All Panels', panels: [0] }];
    }
    if (panelCount === 2) {
      return [
        { id: 'all', label: 'Front & Back Panels', panels: [0, 1] },
        { id: 'front', label: 'Front Panel', panels: [0] },
        { id: 'back', label: 'Back Panel', panels: [1] },
      ];
    }
    if (panelCount === 3) {
      return [
        { id: 'all', label: 'All Panels', panels: [0, 1, 2] },
        { id: 'outer', label: 'Outer Panels', panels: [0, 2] },
        { id: 'center', label: 'Center Panel', panels: [1] },
        { id: 'left', label: 'Left Panel', panels: [0] },
        { id: 'right', label: 'Right Panel', panels: [2] },
        { id: 'centerRight', label: 'Center & Right Panel', panels: [1, 2] },
        { id: 'centerLeft', label: 'Center & Left Panel', panels: [0, 1] },
      ];
    }
    // 4+ panels — no combination groups, just All Panels + each one alone.
    const groups = [{ id: 'all', label: 'All Panels', panels: Array.from({ length: panelCount }, (_, i) => i) }];
    for (let i = 0; i < panelCount; i++) {
      groups.push({ id: 'panel' + i, label: `Panel ${i + 1}`, panels: [i] });
    }
    return groups;
  }

  // Display name for a single panel (used by the panel visualization), not
  // to be confused with a group label above (which can span multiple panels).
  function panelLabel(panelCount, index) {
    if (panelCount === 2) return index === 0 ? 'Front' : 'Back';
    if (panelCount === 3) return ['Left', 'Center', 'Right'][index];
    return `Panel ${index + 1}`;
  }

  function groupById(panelCount, groupId) {
    return panelGroupsFor(panelCount).find(g => g.id === groupId);
  }

  let nextBoardSpecId = 1;

  function createBoardSpec({ appliesTo, primary = false }) {
    return {
      id: 'board-' + nextBoardSpecId++,
      primary,
      appliesTo,
      // Board Size on the primary spec is freely entered; every other spec
      // mirrors the primary's size by default (useCustomSize false) and only
      // uses its own width/height once the user checks "Custom" for it — see
      // board-section.js.
      width: null,
      height: null,
      useCustomSize: false,
      material: 'davey', // 'davey' | 'plastic' | 'woodshop'
      davey: { thickness: '.120' },
      plastic: { thickness: '.120' },
      woodshop: {
        reveal: { value: 1, custom: false, customValue: null }, // "Sailcloth Reveal 1""
      },
    };
  }

  const state = {
    overs: null, // number | null

    // Vertical/horizontal offsets applied per binding type — edited via the
    // Settings flyout (job header row, next to Edit Job Details), not tied
    // to any particular job's data. Values are in inches.
    settings: {
      offsets: {
        interiorBoards: { vertical: 0.25, horizontal: 0.25 },
        slidePocket: { vertical: 0.25, horizontal: 0.25 },
        // Rings and Screwpost happen to share the same values today, but
        // they're separate settings — one can change without the other.
        rings: { vertical: 0.25, horizontal: 0.375 },
        screwpost: { vertical: 0.25, horizontal: 0.375 },
        cord: { vertical: 0.5, horizontal: 0.25 },
      },
    },

    construction: {
      panelType: panelTypeFromCount(MOCK_PRODUCTION_CONFIG.panelCount), // sourced from job data — see panelTypeFromCount() above
      wrap: { value: 0.75, custom: false, customValue: null },
    },

    exterior: {
      materialId: null,
      viscoreRequired: false,
      patternDirection: null, // 'height-from-width' | 'width-from-width'
    },

    // Keyed by spec id (insertion-ordered, like state.materials would be if
    // it were a map) rather than an array, so each spec's fields are
    // addressable by a stable dot path (e.g. "boardSpecs.board-1.woodshop.reveal")
    // for the generic shared-inputs wiring — see board-section.js.
    boardSpecs: (function () {
      const first = createBoardSpec({ appliesTo: panelGroupsFor(MOCK_PRODUCTION_CONFIG.panelCount)[0].id, primary: true });
      return { [first.id]: first };
    })(),

    interior: {
      wrappedPanels: {
        enabled: false,
        width: null, height: null,
        count: null,
        wrap: { value: 0.75, custom: false, customValue: null },
        materialId: null,
        patternDirection: null,
      },
      lexidePanels: {
        enabled: false,
        width: null, height: null,
        count: null,
      },
      pocket: {
        enabled: false,
        height: { value: 2.5, custom: false, customValue: null },
        materialId: null,
        patternDirection: null,
      },
      liner: {
        enabled: false,
        width: null, height: null,
        materialId: null,
        patternDirection: null,
      },
      centerGap: { value: 0.75, custom: false, customValue: null },
      // Defaults to the max this panel type allows (see maxCentersFor()
      // below) rather than always starting at 0 — most jobs want as many
      // centers as the panel count supports.
      centersNeeded: maxCentersFor(panelTypeFromCount(MOCK_PRODUCTION_CONFIG.panelCount)),
      centerMaterialId: null,
      centerPatternDirection: null,
    },

    bindingType: {
      interiorBoardWrapMaterialId: null, // Tab/Corner Wrap
      interiorBoardWrapPatternDirection: null, // 'height-from-width' | 'width-from-width'
      boardWrapMaterialId: null, // Board Wrap
      boardWrapPatternDirection: null,
      slidePocketMaterialId: null,
      slidePocketPatternDirection: null,
      ringsInsertSize: { width: null, height: null },
      hiddenScrewpostMaterialId: null,
      hiddenScrewpostPatternDirection: null,
      screwpostInsertSize: { width: null, height: null },
      cordFoldedSize: { width: null, height: null },
    },

    // { id, applications: string[], name, patternSensitive, rollSize } — a
    // material can be tagged with more than one Application (e.g. the same
    // "Holliston Arrestox Navy" used for both Slide Pocket and Interior Board
    // Wrap is one row, not two); see resolveMaterial()/materialsFor() below.
    materials: [],

    // UI-only selection state — which Material Table row the Material
    // preview's roll diagram/detail editor is currently showing. Not part of
    // the job data itself, just view state shared between material-tab.js
    // (the diagram/editor) and material-table.js (the row list) so either
    // one can drive the selection.
    ui: {
      selectedMaterialId: null,
      // Which Application tab (beneath the Material preview's detail row)
      // is currently shown — a material tagged with more than one
      // Application (e.g. Slide Pocket + Interior Board Wrap) can have a
      // different calculated cut dimension per Application; this is what the
      // tabs switch between. Falls back to the selected material's first
      // Application whenever this doesn't apply to it — see material-tab.js.
      selectedApplication: null,
    },
  };

  const listeners = [];

  function subscribe(fn) {
    listeners.push(fn);
    return () => {
      const i = listeners.indexOf(fn);
      if (i > -1) listeners.splice(i, 1);
    };
  }

  function notify() {
    listeners.forEach(fn => fn(state));
  }

  // Set a value at a dot path (e.g. "interior.pocket.enabled") and notify.
  function set(path, value) {
    const parts = path.split('.');
    let obj = state;
    for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
    obj[parts[parts.length - 1]] = value;
    notify();
  }

  function get(path) {
    return path.split('.').reduce((obj, key) => (obj == null ? obj : obj[key]), state);
  }

  // ── Materials ──
  // There's no more standalone "add a material" UI — the Material Table is
  // built entirely from what's assigned in bc-inputs. resolveMaterial() is
  // the single entry point every material field (see shared-inputs.js) and
  // the mock-config seed both go through: it reuses an existing material by
  // name (adding this Application to its list) rather than creating a
  // duplicate row when the same material is typed into a second field.

  function addMaterial({ application, applications, name, patternSensitive = false, rollSize, orientation }) {
    const finalRollSize = rollSize || 54;
    const firstApplication = application || (applications && applications[0]);
    const row = {
      id: 'mat-' + nextMaterialId++,
      applications: applications || (application ? [application] : []),
      name,
      patternSensitive,
      rollSize: finalRollSize, // plain number — the Material Table breaks the default/Custom pattern (see handoff)
      orientation: orientation || defaultOrientationFor(finalRollSize, firstApplication), // 'landscape' | 'portrait' — see below
    };
    state.materials.push(row);
    notify();
    return row.id;
  }

  function updateMaterial(id, patch) {
    const row = state.materials.find(m => m.id === id);
    if (!row) return;
    Object.assign(row, patch);
    notify();
  }

  // Find a material by name (case-insensitive, across all Applications) and
  // tag it with this Application if it isn't already; otherwise create a new
  // one scoped to just this Application. Returns the material's id.
  function resolveMaterial(application, name, patternSensitive = false) {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    const existing = state.materials.find(m => m.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!existing.applications.includes(application)) {
        existing.applications.push(application);
        notify();
      }
      return existing.id;
    }
    return addMaterial({ applications: [application], name: trimmed, patternSensitive });
  }

  // The inverse of resolveMaterial: a field no longer points at this
  // material for this Application (its text was cleared or changed to a
  // different material). Drops just that Application tag; if that leaves
  // the material with no Applications at all, it's removed entirely — every
  // Material Table row only exists because some bc-inputs field assigned it.
  function unlinkMaterialApplication(id, application) {
    const row = state.materials.find(m => m.id === id);
    if (!row) return;
    row.applications = row.applications.filter(a => a !== application);
    if (row.applications.length === 0) {
      removeMaterial(id);
    } else {
      notify();
    }
  }

  // All fields in state that hold a materialId, keyed by their dot path.
  function materialRefPaths() {
    return [
      'exterior.materialId',
      'interior.wrappedPanels.materialId',
      'interior.pocket.materialId',
      'interior.liner.materialId',
      'interior.centerMaterialId',
      'bindingType.interiorBoardWrapMaterialId',
      'bindingType.boardWrapMaterialId',
      'bindingType.slidePocketMaterialId',
      'bindingType.hiddenScrewpostMaterialId',
    ];
  }

  function removeMaterial(id) {
    const i = state.materials.findIndex(m => m.id === id);
    if (i === -1) return;
    state.materials.splice(i, 1);
    // Any field currently pointing at the deleted material reverts to "None Specified".
    materialRefPaths().forEach(path => {
      if (get(path) === id) set(path, null);
    });
    notify();
  }

  function materialsFor(application) {
    return state.materials.filter(m => m.applications.includes(application));
  }

  function materialById(id) {
    return state.materials.find(m => m.id === id) || null;
  }

  // Set which Material Table row the Material preview (roll diagram/detail
  // editor) currently shows. Called from material-table.js row clicks; the
  // diagram itself falls back to the first material if nothing is selected
  // (or the selection was deleted) — see getCutEntries()/render() below.
  function selectMaterial(id) {
    set('ui.selectedMaterialId', id);
  }

  // Which Application tab is active in the Material preview — see
  // state.ui.selectedApplication above.
  function selectApplication(application) {
    set('ui.selectedApplication', application);
  }

  // ── Binding Type / mock config helpers ──

  // Binding Type's Interior Boards (Tab/Corner Wrap + Board Wrap)/Slide
  // Pocket/Hidden Screwpost materials are seeded from Job Maintenance (here,
  // the mock config) rather than added by hand. Editing them afterward is
  // local to this tool — it never writes back. Interior Boards' two
  // materials only apply when the job actually uses interior boards at all;
  // Hidden Screwpost Material only applies when screwpost is present and its
  // style is 'hidden'.
  function initMaterialsFromMockConfig() {
    const ext = MOCK_PRODUCTION_CONFIG.exterior;
    if (ext && ext.material && ext.material.name) {
      const id = resolveMaterial('Exterior Material', ext.material.name, ext.material.patternSensitive);
      set('exterior.materialId', id);
    }
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    if (bt.interiorBoards.present) {
      const wrapId = resolveMaterial('Interior Board Wrap', bt.interiorBoards.wrapMaterial.name, bt.interiorBoards.wrapMaterial.patternSensitive);
      set('bindingType.interiorBoardWrapMaterialId', wrapId);
      const boardWrapId = resolveMaterial('Board Wrap', bt.interiorBoards.boardWrapMaterial.name, bt.interiorBoards.boardWrapMaterial.patternSensitive);
      set('bindingType.boardWrapMaterialId', boardWrapId);
    }
    if (bt.slidePocket.present) {
      const id = resolveMaterial('Slide Pocket', bt.slidePocket.material.name, bt.slidePocket.material.patternSensitive);
      set('bindingType.slidePocketMaterialId', id);
    }
    if (bt.screwpost.present && bt.screwpost.style === 'hidden') {
      const id = resolveMaterial(
        'Hidden Screwpost Material',
        bt.screwpost.hiddenScrewpostMaterial.material.name,
        bt.screwpost.hiddenScrewpostMaterial.material.patternSensitive
      );
      set('bindingType.hiddenScrewpostMaterialId', id);
    }
  }

  // Centers Needed's max option depends on panel type (handoff, Interior section).
  function maxCentersFor(panelType) {
    switch (panelType) {
      case '1-panel': return 0;
      case '2-panel': return 1;
      case '3-panel': return 2;
      default: return 0;
    }
  }

  // ── Board specs ──
  // See createBoardSpec()/panelGroupsFor() above for the shape of things.
  // Every panel must always be covered by exactly one spec; these functions
  // keep that true as the user narrows/widens which panels a spec applies to.

  function boardSpecList() {
    return Object.values(state.boardSpecs);
  }

  function primaryBoardSpec() {
    return boardSpecList().find(s => s.primary) || boardSpecList()[0];
  }

  // Which panels every OTHER spec (besides excludeId) currently covers —
  // used both to constrain a spec's own "Applies to" choices (it can only
  // ever offer groups that don't overlap what's covered elsewhere) and to
  // figure out what's left uncovered after a change.
  function coveredPanelsExcluding(excludeId) {
    const covered = new Set();
    boardSpecList().forEach(s => {
      if (s.id === excludeId) return;
      const g = groupById(MOCK_PRODUCTION_CONFIG.panelCount, s.appliesTo);
      if (g) g.panels.forEach(p => covered.add(p));
    });
    return covered;
  }

  // The "Applies to" options a given spec is allowed to offer right now —
  // any group that doesn't step on panels another spec already claims. This
  // is what makes the conditional filtering work (e.g. once one spec claims
  // Left Panel, no other spec can offer Outer Panels or All Panels anymore).
  function availableGroupsForSpec(specId) {
    const covered = coveredPanelsExcluding(specId);
    return panelGroupsFor(MOCK_PRODUCTION_CONFIG.panelCount).filter(g => g.panels.every(p => !covered.has(p)));
  }

  // Keeps "every panel covered by exactly one spec" true after any
  // "Applies to" change:
  //  1. Drops any non-primary spec whose panels are now fully covered by
  //     specs earlier in insertion order (it became redundant — e.g. widening
  //     the primary spec back to "All Panels" absorbs whatever a second spec
  //     used to cover, so that second spec goes away).
  //  2. If anything is still uncovered afterward, adds exactly one new spec
  //     for whatever's left (mirrors DoorDash-style assortment building: the
  //     moment you narrow a spec below 100% coverage, the remainder
  //     auto-appears as its own spec rather than being silently dropped).
  function reconcileBoardSpecs() {
    const panelCount = MOCK_PRODUCTION_CONFIG.panelCount;
    const allPanels = Array.from({ length: panelCount }, (_, i) => i);

    const seen = new Set();
    boardSpecList().forEach(s => {
      const g = groupById(panelCount, s.appliesTo);
      if (!g) return;
      if (!s.primary && g.panels.every(p => seen.has(p))) {
        delete state.boardSpecs[s.id];
      } else {
        g.panels.forEach(p => seen.add(p));
      }
    });

    const covered = coveredPanelsExcluding(null);
    const missing = allPanels.filter(p => !covered.has(p));
    if (missing.length) {
      const missingSet = new Set(missing);
      const matchingGroup = panelGroupsFor(panelCount).find(g =>
        g.panels.length === missingSet.size && g.panels.every(p => missingSet.has(p))
      );
      if (matchingGroup) {
        const spec = createBoardSpec({ appliesTo: matchingGroup.id, primary: false });
        state.boardSpecs[spec.id] = spec;
      }
    }
  }

  function setBoardSpecAppliesTo(id, groupId) {
    const spec = state.boardSpecs[id];
    if (!spec) return;
    spec.appliesTo = groupId;
    reconcileBoardSpecs();
    notify();
  }

  function updateBoardSpec(id, patch) {
    const spec = state.boardSpecs[id];
    if (!spec) return;
    Object.assign(spec, patch);
    notify();
  }

  function removeBoardSpec(id) {
    const spec = state.boardSpecs[id];
    if (!spec || spec.primary) return; // the primary spec can't be removed
    const panelCount = MOCK_PRODUCTION_CONFIG.panelCount;
    const removedGroup = groupById(panelCount, spec.appliesTo);
    delete state.boardSpecs[id];

    // Give the freed panels back to the primary spec rather than leaving
    // them uncovered — otherwise reconcileBoardSpecs() below would just
    // auto-recreate an equivalent replacement spec in its place, making
    // "delete" look like it did nothing.
    if (removedGroup) {
      const primary = primaryBoardSpec();
      const primaryGroup = groupById(panelCount, primary.appliesTo);
      const mergedPanels = new Set([...(primaryGroup ? primaryGroup.panels : []), ...removedGroup.panels]);
      const mergedGroup = panelGroupsFor(panelCount).find(g =>
        g.panels.length === mergedPanels.size && g.panels.every(p => mergedPanels.has(p))
      );
      if (mergedGroup) primary.appliesTo = mergedGroup.id;
    }

    reconcileBoardSpecs();
    notify();
  }

  // ── Cut entries ──
  // One entry per Application that currently has a material assigned, with
  // an illustrative "cut dimension" pulled from whichever field feeds that
  // application (real cut math is out of scope — see handoff's Notes on
  // scope). Shared by the Material preview tab and the Export report so
  // both read the same numbers.

  function numOr(value, fallback) {
    const n = Number(value);
    return value !== null && value !== '' && !Number.isNaN(n) ? n : fallback;
  }

  function measureValue(measure, fallback) {
    const v = measure.custom ? measure.customValue : measure.value;
    return numOr(v, fallback);
  }

  function parseSize(str, fallback) {
    const n = parseFloat(str);
    return Number.isNaN(n) ? fallback : n;
  }

  function getCutEntries() {
    const s = state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const board = primaryBoardSpec();
    return [
      { application: 'Exterior Material', materialId: s.exterior.materialId, dimension: effectiveBoardWidth(board), direction: s.exterior.patternDirection },
      { application: 'Wrapped Panel', materialId: s.interior.wrappedPanels.materialId, dimension: numOr(s.interior.wrappedPanels.width, 6), direction: s.interior.wrappedPanels.patternDirection },
      { application: 'Pocket', materialId: s.interior.pocket.materialId, dimension: measureValue(s.interior.pocket.height, 2.5), direction: s.interior.pocket.patternDirection },
      { application: 'Liner', materialId: s.interior.liner.materialId, dimension: numOr(s.interior.liner.width, 6), direction: s.interior.liner.patternDirection },
      { application: 'Center', materialId: s.interior.centerMaterialId, dimension: effectiveBoardHeight(board), direction: s.interior.centerPatternDirection },
      { application: 'Interior Board Wrap', materialId: s.bindingType.interiorBoardWrapMaterialId, dimension: parseSize(bt.interiorBoards.size, 4), direction: s.bindingType.interiorBoardWrapPatternDirection },
      { application: 'Board Wrap', materialId: s.bindingType.boardWrapMaterialId, dimension: numOr(bt.interiorBoards.insertSize.width, 8.5), direction: s.bindingType.boardWrapPatternDirection },
      { application: 'Slide Pocket', materialId: s.bindingType.slidePocketMaterialId, dimension: 6, direction: s.bindingType.slidePocketPatternDirection },
      { application: 'Hidden Screwpost Material', materialId: s.bindingType.hiddenScrewpostMaterialId, dimension: numOr(s.bindingType.screwpostInsertSize.width, 4), direction: s.bindingType.hiddenScrewpostPatternDirection },
    ];
  }

  // Illustrative total quantity for the job (same figure exportReport() uses)
  // — shared so the Material preview's yardage/waste math and the export
  // report always agree.
  function totalQuantity() {
    return MOCK_PRODUCTION_CONFIG.jobQuantity + (state.overs || 0);
  }

  // The single cut entry (if any) whose Application currently points at this
  // material — i.e. the live "what's this material being used for" figure
  // the roll diagram and Material Table's Total Yardage/Waste columns need.
  function cutEntryForMaterial(materialId) {
    return getCutEntries().find(e => e.materialId === materialId) || null;
  }

  // ── Cut dimensions per Application ──
  // Placeholder formulas from the handoff (Healey, FigJam) for the actual
  // cut width/height each Application needs, replacing the single fixed
  // MOCK_PRODUCTION_CONFIG.figureMaterial size every material used to share
  // regardless of what it was used for. Deliberately kept as one small
  // function per concern so these are easy to find and correct later — none
  // of this is final, real cut math (same caveat as the rest of this
  // prototype's illustrative calculations).
  //
  // "Defined" (per the handoff) means "defined in this job" — i.e. only
  // binding types actually present on the job (MOCK_PRODUCTION_CONFIG.bindingType.*.present)
  // count toward the largest/smallest offset figures below.

  function definedOffsetGroups() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const offsets = state.settings.offsets;
    const groups = [];
    if (bt.interiorBoards.present) groups.push(offsets.interiorBoards);
    if (bt.slidePocket.present) groups.push(offsets.slidePocket);
    if (bt.rings.present) groups.push(offsets.rings);
    if (bt.screwpost.present) groups.push(offsets.screwpost);
    if (bt.cord.present) groups.push(offsets.cord);
    return groups;
  }

  function largestDefinedOffset(dim) {
    const groups = definedOffsetGroups();
    return groups.length ? Math.max(...groups.map(g => g[dim])) : 0;
  }

  function smallestDefinedOffset(dim) {
    const groups = definedOffsetGroups();
    return groups.length ? Math.min(...groups.map(g => g[dim])) : 0;
  }

  // The insert-size-shaped fields of every binding type actually present on
  // the job (Interior Boards' insert size, Rings'/Screwpost's own Insert
  // Size, Cord's Folded Size) — Slide Pocket has no dedicated field of its
  // own (see cutDimensionsFor), so it doesn't contribute one here either.
  function definedInsertSizes() {
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const sizes = [];
    if (bt.interiorBoards.present) sizes.push(bt.interiorBoards.insertSize);
    if (bt.rings.present) sizes.push(state.bindingType.ringsInsertSize);
    if (bt.screwpost.present) sizes.push(state.bindingType.screwpostInsertSize);
    if (bt.cord.present) sizes.push(state.bindingType.cordFoldedSize);
    return sizes;
  }

  function largestDefinedInsertWidth() {
    const sizes = definedInsertSizes().map(sz => numOr(sz.width, 0));
    return sizes.length ? Math.max(...sizes) : 0;
  }

  function largestDefinedInsertHeight() {
    const sizes = definedInsertSizes().map(sz => numOr(sz.height, 0));
    return sizes.length ? Math.max(...sizes) : 0;
  }

  // Board Size's computed default (per the handoff): the largest defined
  // insert width/height across the job's binding types, plus the largest
  // defined horizontal/vertical offset. Offsets are defined per side, so the
  // board grows by 2x the offset in each dimension (one offset's worth on
  // each edge). This is what the primary board spec shows until the user
  // checks "Custom" on it — see effectiveBoardWidth/effectiveBoardHeight
  // below and board-section.js.
  function defaultBoardSize() {
    return {
      width: largestDefinedInsertWidth() + 2 * largestDefinedOffset('horizontal'),
      height: largestDefinedInsertHeight() + 2 * largestDefinedOffset('vertical'),
    };
  }

  // A board spec's actual width/height right now: its own stored value once
  // "Custom" is checked, otherwise the computed default (primary spec) or
  // whatever the primary spec currently resolves to (every other spec —
  // cascades through primary's own custom-or-default resolution, same as
  // before, just generalized to also cover primary itself).
  function effectiveBoardWidth(spec) {
    if (spec.useCustomSize && spec.width != null) return spec.width;
    return spec.primary ? defaultBoardSize().width : effectiveBoardWidth(primaryBoardSpec());
  }

  function effectiveBoardHeight(spec) {
    if (spec.useCustomSize && spec.height != null) return spec.height;
    return spec.primary ? defaultBoardSize().height : effectiveBoardHeight(primaryBoardSpec());
  }

  // Total width of every physical panel side by side (each panel's
  // "effective" width being whichever board spec currently governs it) —
  // what Exterior Material wraps around.
  function sumAllBoardWidths() {
    const panelCount = MOCK_PRODUCTION_CONFIG.panelCount;
    let sum = 0;
    for (let i = 0; i < panelCount; i++) {
      const spec = boardSpecList().find(s => {
        const g = groupById(panelCount, s.appliesTo);
        return g && g.panels.includes(i);
      });
      sum += spec ? effectiveBoardWidth(spec) : 0;
    }
    return sum;
  }

  function cutDimensionsFor(application) {
    const s = state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const board = primaryBoardSpec();
    const offsets = s.settings.offsets;

    switch (application) {
      case 'Exterior Material': {
        const panelCount = MOCK_PRODUCTION_CONFIG.panelCount;
        const wrap = measureValue(s.construction.wrap, 0.75);
        const width = sumAllBoardWidths() + Math.max(panelCount - 1, 0) * measureValue(s.interior.centerGap, 0.75) + wrap;
        const height = effectiveBoardHeight(board) + 2 * largestDefinedOffset('vertical') + wrap;
        return { width, height };
      }
      case 'Wrapped Panel': {
        const wp = s.interior.wrappedPanels;
        const wrap = measureValue(wp.wrap, 0.75);
        return { width: numOr(wp.width, 0) + wrap, height: numOr(wp.height, 0) + wrap };
      }
      case 'Pocket': {
        // No dedicated width field for Pocket in this tool — falls back to
        // the primary board spec's width (a pocket typically spans close to
        // the full board width) until a real one exists.
        const wrap = measureValue(s.construction.wrap, 0.75);
        return { width: effectiveBoardWidth(board) + wrap, height: measureValue(s.interior.pocket.height, 2.5) + wrap };
      }
      case 'Liner': {
        const wrap = measureValue(s.construction.wrap, 0.75);
        return { width: numOr(s.interior.liner.width, 0) + wrap, height: numOr(s.interior.liner.height, 0) + wrap };
      }
      case 'Center': {
        return {
          width: measureValue(s.interior.centerGap, 0.75) + 1,
          height: effectiveBoardHeight(board) - 2 * smallestDefinedOffset('vertical'),
        };
      }
      case 'Interior Board Wrap': {
        // Corners and Tabs cut very differently in practice — Corner Wrap is
        // a fixed small piece regardless of insert size; Tab Wrap scales
        // with the insert's width but its height is the tab's own defined
        // size (Interior Boards' "Size" field, e.g. 3/4").
        const insert = bt.interiorBoards.insertSize;
        const off = offsets.interiorBoards;
        if (bt.interiorBoards.heldBy === 'corners') {
          return { width: 4, height: 4 }; // Corner Wrap — fixed, doesn't scale with the insert
        }
        if (bt.interiorBoards.heldBy === 'tabs') {
          return { width: numOr(insert.width, 0) + 2 * off.horizontal, height: parseSize(bt.interiorBoards.size, 0) + 2 * off.vertical };
        }
        return { width: numOr(insert.width, 0) + 2 * off.horizontal, height: numOr(insert.height, 0) + 2 * off.vertical };
      }
      case 'Board Wrap': {
        const insert = bt.interiorBoards.insertSize;
        const off = offsets.interiorBoards;
        return { width: numOr(insert.width, 0) + 2 * off.horizontal, height: numOr(insert.height, 0) + 2 * off.vertical };
      }
      case 'Slide Pocket': {
        // No dedicated insert size for Slide Pocket — shares Interior
        // Boards' insert size (the same physical insert the pocket holds).
        const insert = bt.interiorBoards.insertSize;
        const off = offsets.slidePocket;
        return { width: numOr(insert.width, 0) + 2 * off.horizontal, height: numOr(insert.height, 0) + 2 * off.vertical };
      }
      case 'Hidden Screwpost Material': {
        const off = offsets.screwpost;
        return { width: 3, height: numOr(s.bindingType.screwpostInsertSize.height, 0) + 2 * off.vertical };
      }
      default: {
        const fig = MOCK_PRODUCTION_CONFIG.figureMaterial;
        return { width: fig.width, height: fig.height };
      }
    }
  }

  // ── Roll tiling ──
  // The Material preview's roll diagram tiles a "piece" size across a
  // material's roll width, in whichever orientation that material is set
  // to. The piece size comes from cutDimensionsFor(application) — the
  // Application whichever tab is active in the Material preview (falling
  // back to MOCK_PRODUCTION_CONFIG.figureMaterial if no application is
  // known, e.g. from an older/direct call site). Shared by material-tab.js
  // (the diagram) and material-table.js (the Total Yardage/Waste columns)
  // so both agree.

  // The application's raw width/height ARE the "landscape" orientation;
  // "portrait" is just the transposed swap.
  function pieceDimsFor(orientation, application) {
    const dims = application ? cutDimensionsFor(application) : MOCK_PRODUCTION_CONFIG.figureMaterial;
    return orientation === 'portrait'
      ? { width: dims.height, height: dims.width }
      : { width: dims.width, height: dims.height };
  }

  // Tiles as many whole pieces as fit across the roll width (floor — width
  // can never overflow, the remainder becomes waste), and as many whole rows
  // as fit down a 1-yard (36") reference length, rounding UP so a
  // non-evenly-dividing piece height overflows past that line rather than
  // being clipped (height CAN overflow).
  function tileStatsFor(rollWidth, orientation, application) {
    const { width: pieceWidth, height: pieceHeight } = pieceDimsFor(orientation, application);
    const columns = pieceWidth > 0 ? Math.floor(rollWidth / pieceWidth) : 0;
    const wasteWidth = Math.max(0, rollWidth - columns * pieceWidth);
    const rows = pieceHeight > 0 ? Math.max(1, Math.ceil(36 / pieceHeight)) : 1;
    return { pieceWidth, pieceHeight, columns, wasteWidth, rows };
  }

  // application defaults to the material's first Application when omitted
  // (e.g. material-table.js, which shows one row per material rather than
  // per Application).
  function tileStatsForMaterial(material, application) {
    const app = application || (material.applications && material.applications[0]);
    return tileStatsFor(material.rollSize || 54, material.orientation || 'landscape', app);
  }

  // tileStatsForMaterial() plus the job-quantity math (how many rows of
  // tiles the full job needs, and the resulting total yardage) — the single
  // source both the roll diagram (material-tab.js) and the Material Table's
  // Total Yardage/Waste columns (material-table.js) read, so they can never
  // disagree.
  function yardageStatsForMaterial(material, application) {
    const stats = tileStatsForMaterial(material, application);
    const totalQty = totalQuantity();
    const rowsForJob = stats.columns > 0 ? Math.ceil(totalQty / stats.columns) : 0;
    const totalYards = stats.columns > 0 ? Math.round(((rowsForJob * stats.pieceHeight) / 36) * 100) / 100 : 0;
    return Object.assign({}, stats, { totalQty, rowsForJob, totalYards });
  }

  // Whichever orientation wastes less roll width for this roll size — the
  // default a newly-created material starts in (see addMaterial); the user
  // can toggle it afterward via the Material preview's detail editor.
  function defaultOrientationFor(rollWidth, application) {
    const landscape = tileStatsFor(rollWidth, 'landscape', application);
    const portrait = tileStatsFor(rollWidth, 'portrait', application);
    return portrait.wasteWidth < landscape.wasteWidth ? 'portrait' : 'landscape';
  }

  initMaterialsFromMockConfig();

  // ── Job header row (job number/name + breadcrumb) ──
  // Static markup lives in bindery-calculator.html / components/topbar —
  // this just feeds them from the mock config, same source as everything
  // else in Binding Type. Subscribed defensively in case a future edit path
  // ever changes job number/name; today nothing writes to these fields.
  function renderJobHeader() {
    const jobNumberEl = document.getElementById('bc-job-number');
    const jobNameEl = document.getElementById('bc-job-name');
    const breadcrumbEl = document.getElementById('bc-breadcrumb-job');
    if (jobNumberEl) jobNumberEl.textContent = MOCK_PRODUCTION_CONFIG.jobNumber;
    if (jobNameEl) jobNameEl.textContent = MOCK_PRODUCTION_CONFIG.jobName;
    if (breadcrumbEl) breadcrumbEl.textContent = `(${MOCK_PRODUCTION_CONFIG.jobNumber}) ${MOCK_PRODUCTION_CONFIG.jobName}`;
  }
  renderJobHeader();
  subscribe(renderJobHeader);

  // ── Shell chrome: preview tabs, Cancel / Export ──
  // Cancel/Export are placeholders for now — see Task #9 (Wire Cancel/Export
  // buttons and final review pass) for the real report-building behavior.

  function cancel() {
    if (confirm('Discard this calculation and close?')) {
      window.location.href = 'index.html';
    }
  }

  // Printable report for the figuring team / material pullers — same
  // materials-and-quantities data as the right-panel preview, plus the cut
  // dimensions computed in the Interior section (handoff, "Layout" and
  // "Material Table"). Self-contained inline styles since this opens in a
  // fresh window with no access to the app's own stylesheet.
  function exportReport() {
    const s = state;
    const bt = MOCK_PRODUCTION_CONFIG.bindingType;
    const totalQty = MOCK_PRODUCTION_CONFIG.jobQuantity + (s.overs || 0);

    // One clause per board spec (a job with per-panel board materials — e.g.
    // a gatefold's Outer Panels in Woodshop, Center Panel in Davey — reports
    // as one summary per spec rather than a single global material).
    function boardSpecSummary(spec) {
      if (spec.material === 'davey') return `Davey ${spec.davey.thickness}`;
      if (spec.material === 'plastic') return `Plastic ${spec.plastic.thickness}`;
      if (spec.material === 'woodshop') return 'Woodshop Component';
      return 'Not specified';
    }
    function boardSummary() {
      const specs = boardSpecList();
      if (!specs.length) return 'Not specified';
      return specs.map(spec => {
        const g = groupById(MOCK_PRODUCTION_CONFIG.panelCount, spec.appliesTo);
        const label = g ? g.label : 'Panel';
        return `${label}: ${boardSpecSummary(spec)}`;
      }).join('; ');
    }

    const materialRows = getCutEntries()
      .filter(e => e.materialId && materialById(e.materialId))
      .map(e => {
        const m = materialById(e.materialId);
        return `<tr>
          <td>${esc(e.application)}</td>
          <td>${esc(m.name)}</td>
          <td>${m.patternSensitive ? 'Yes' : 'No'}</td>
          <td>${m.rollSize}"</td>
          <td>${e.dimension}"</td>
          <td>${totalQty}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="6">No materials applied.</td></tr>';

    const interiorRows = [];
    if (s.interior.wrappedPanels.enabled) {
      const w = s.interior.wrappedPanels;
      const wrapVal = w.wrap.custom ? w.wrap.customValue : w.wrap.value;
      interiorRows.push(`<tr><td>Wrapped Panel(s)</td><td>${esc(w.width || '—')}" x ${esc(w.height || '—')}"</td><td>${esc(w.count ?? '—')}</td><td>Wrap ${esc(wrapVal ?? '—')}"</td></tr>`);
    }
    if (s.interior.lexidePanels.enabled) {
      const l = s.interior.lexidePanels;
      interiorRows.push(`<tr><td>Lexide Panel(s)</td><td>${esc(l.width || '—')}" x ${esc(l.height || '—')}"</td><td>${esc(l.count ?? '—')}</td><td>—</td></tr>`);
    }
    if (s.interior.pocket.enabled) {
      const p = s.interior.pocket;
      const h = p.height.custom ? p.height.customValue : p.height.value;
      interiorRows.push(`<tr><td>Pocket</td><td>—</td><td>—</td><td>Height ${esc(h ?? '—')}"</td></tr>`);
    }
    if (s.interior.liner.enabled) {
      const l = s.interior.liner;
      interiorRows.push(`<tr><td>Liner</td><td>${esc(l.width || '—')}" x ${esc(l.height || '—')}"</td><td>—</td><td>—</td></tr>`);
    }
    const interiorHtml = interiorRows.length
      ? interiorRows.join('')
      : '<tr><td colspan="4">No interior panels/pocket/liner specified.</td></tr>';

    function esc(v) {
      return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    const html = `<!doctype html>
<html>
<head>
<meta charset="UTF-8" />
<title>Bindery Calculator — Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1a1d23; margin: 32px; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  h2 { font-size: 14px; margin: 24px 0 8px; border-bottom: 1px solid #dde2ea; padding-bottom: 4px; }
  .sub { color: #6b7280; font-size: 13px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 8px; }
  th, td { border: 1px solid #dde2ea; padding: 6px 8px; text-align: left; }
  th { background: #f3f4f6; }
  .pills span { display: inline-block; background: #f3f4f6; border: 1px solid #dde2ea; border-radius: 999px; padding: 3px 10px; margin: 2px; font-size: 12px; }
  .note { color: #9aa3b0; font-size: 11px; margin-top: 4px; }
  button { font-size: 13px; padding: 8px 16px; margin-bottom: 20px; cursor: pointer; }
  @media print { button { display: none; } }
</style>
</head>
<body>
  <button onclick="window.print()">Print</button>
  <h1>Bindery Calculator — Report</h1>
  <div class="sub">Job quantity: ${totalQty} (job ${MOCK_PRODUCTION_CONFIG.jobQuantity} + overs ${s.overs || 0}) · Panel type: ${esc(s.construction.panelType)} · Board: ${esc(boardSummary())}</div>

  <h2>Construction &amp; Binding</h2>
  <div class="pills">
    ${bt.rings.present ? `<span>Rings — ${esc(bt.rings.spec)}</span>` : ''}
    ${bt.interiorBoards.present ? `<span>Interior Boards — ${bt.interiorBoards.heldBy === 'corners' ? 'Corners' : 'Tabs'} ${esc(bt.interiorBoards.size)}</span>` : ''}
    ${bt.slidePocket.present ? `<span>Slide Pocket — ${bt.slidePocket.openingPosition === 'top' ? 'Top' : 'Side'}</span>` : ''}
    ${bt.screwpost.present ? `<span>Screwpost — ${bt.screwpost.style === 'hidden' ? 'Hidden' : 'Exposed'}</span>` : ''}
    ${bt.screwpost.present && bt.screwpost.style === 'hidden' ? `<span>Hidden Screwpost — ${bt.screwpost.hiddenScrewpostMaterial.menuStyle === 'bookcloth' ? 'Bookcloth' : 'Regular'}</span>` : ''}
    ${bt.cord.present ? `<span>Cord${bt.cord.tube ? ' (Tube)' : ''}</span>` : ''}
    ${s.exterior.viscoreRequired ? '<span>Viscore Required</span>' : ''}
  </div>

  <h2>Materials &amp; Quantities</h2>
  <table>
    <thead><tr><th>Application</th><th>Material</th><th>Pattern Sensitive</th><th>Roll Size</th><th>Cut Dimension</th><th>Quantity Needed</th></tr></thead>
    <tbody>${materialRows}</tbody>
  </table>
  <div class="note">Cut dimensions and quantities are illustrative placeholders — see prototype scope notes.</div>

  <h2>Interior — Cut Dimensions</h2>
  <table>
    <thead><tr><th>Item</th><th>Size</th><th>Count</th><th>Notes</th></tr></thead>
    <tbody>${interiorHtml}</tbody>
  </table>
</body>
</html>`;

    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
      alert('Could not open the report — check your browser\'s popup blocker.');
      return;
    }
    reportWindow.document.write(html);
    reportWindow.document.close();
  }

  return {
    APPLICATIONS,
    state,
    subscribe,
    notify,
    set,
    get,
    addMaterial,
    updateMaterial,
    resolveMaterial,
    unlinkMaterialApplication,
    removeMaterial,
    materialsFor,
    materialById,
    selectMaterial,
    selectApplication,
    maxCentersFor,
    panelGroupsFor,
    panelLabel,
    groupById,
    boardSpecList,
    primaryBoardSpec,
    defaultBoardSize,
    effectiveBoardWidth,
    effectiveBoardHeight,
    availableGroupsForSpec,
    setBoardSpecAppliesTo,
    updateBoardSpec,
    removeBoardSpec,
    getCutEntries,
    cutEntryForMaterial,
    cutDimensionsFor,
    totalQuantity,
    pieceDimsFor,
    tileStatsFor,
    tileStatsForMaterial,
    yardageStatsForMaterial,
    defaultOrientationFor,
    cancel,
    exportReport,
  };
})();
