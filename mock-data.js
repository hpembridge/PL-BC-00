// ── Mock production data ──
// Stands in for the job record this tool would normally read from Job
// Maintenance. See "Mock production data (config)" in the handoff doc.
//
// Read from this: the job-title-row header (job number/name), the Overs
// section's job quantity, panel count (drives Interior/Board's panel-type
// reveals — see below), and the entire Binding Type section.
// Binding Type's material fields (interior boards' tab/corner wrap + board
// wrap, slide pocket, hidden screwpost material) also seed rows into the
// Material Table on load — see bindery-calculator.js's initMaterialsFromMockConfig().

const MOCK_PRODUCTION_CONFIG = {
  jobNumber: '401964',
  jobName: 'Highgrass Menu Cover',
  jobQuantity: 30,

  // How many panels this piece is built from — read-only, drives Interior's
  // Centers reveal (via BC's derived state.construction.panelType) and the
  // Board section's whole panel visualization + per-panel board-spec system
  // (see "Board specs" in bindery-calculator.js). The Construction section
  // (a Panel Type button group) was removed — panel count is job data now,
  // not something edited in this tool.
  panelCount: 2,

  // The flat "figure" size being cut from material rolls — fixed for this
  // prototype (real per-application/per-material sizing is out of scope,
  // same as the rest of the illustrative cut math elsewhere in this tool).
  // Width/height are the natural (landscape) dimensions; the Material
  // preview's roll diagram swaps them when a material's orientation is set
  // to "portrait" — see BC.pieceDimsFor()/tileStatsFor() in bindery-calculator.js.
  figureMaterial: {
    width: 13.25,
    height: 10,
  },

  exterior: {
    material: { name: 'Majilite Attache Beaver', patternSensitive: false },
  },

  bindingType: {
    // Interior Boards — a job holds its inserts with either Corners or Tabs,
    // never both, so this is one merged item rather than two separate ones.
    // Insert Details, Held By, Size, and Board Type all come straight from
    // the job record (read-only pills in the tool); only the two Wrap
    // materials are editable here.
    interiorBoards: {
      present: true, // does the job use interior boards at all
      heldBy: 'tabs', // 'corners' | 'tabs'
      size: '3/4"', // Tab/Corner Size
      insertSize: { width: 8.5, height: 11, inserts: 2, carriers: 0 },
      boardType: 'black-lexide', // 'black-lexide' | 'white-board' | 'wrapped-board' — Board Wrap only applies when 'wrapped-board'
      wrapMaterial: { name: 'Allure Mahogany', patternSensitive: false }, // Tab/Corner Wrap
      boardWrapMaterial: { name: '', patternSensitive: false }, // Board Wrap — only relevant when boardType is 'wrapped-board'
    },
    slidePocket: {
      present: false,
      material: { name: '', patternSensitive: false },
      insertSize: { width: 8.5, height: 11},
    },
    rings: {
      present: false,
      spec: '15mm, Gold', // read-only descriptor shown in the Rings pill
      insertSize: { width: 8.5, height: 11},
    },
    screwpost: {
      present: false,
      insertSize: { width: 8.5, height: 11},
      style: 'hidden', // 'hidden' | 'exposed'
      // Sub-option, only relevant when present && style === 'hidden'. The
      // regular/bookcloth choice still affects the calc; either way a
      // material must also be specified — it's an additional Material Table
      // application (Application = "Hidden Screwpost Material"), seeded from
      // Job Maintenance like corners/tabs/slide pocket.
      hiddenScrewpostMaterial: {
        menuStyle: '', // 'regular' | 'bookcloth'
        material: { name: '', patternSensitive: false },
      },
    },
    cord: {
      insertSize: { width: 8.5, height: 11},
      present: false,
      tube: false,
      spec: 'Black Cord, Brass Barb, Brass Eyelets', // read-only descriptor shown in the Cord pill
    },
  },
};
