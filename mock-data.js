// ── Mock production data ──
// Stands in for the job record this tool would normally read from Job
// Maintenance. See "Mock production data (config)" in the handoff doc.
//
// Three things read from this: the job-title-row header (job number/name),
// the Overs section's job quantity, and the entire Binding Type section.
// Binding Type's material fields (corners/tabs/slide pocket/hidden screwpost
// material) also seed rows into the Material Table on load — see
// bindery-calculator.js's initMaterialsFromMockConfig().

const MOCK_PRODUCTION_CONFIG = {
  jobNumber: '232323',
  jobName: '2018 Standard Menu Single Fold Jan 2018 Ws',
  jobQuantity: 500,

  bindingType: {
    corners: {
      present: true, // does the job use corners at all
      wrapped: true, // sub-option, only relevant when present — size/material only apply when wrapped
      size: '1.5"',
      material: { name: 'Holliston Arrestox Blue Twine', patternSensitive: false },
    },
    tabs: {
      present: true, // does the job use tabs at all
      wrapped: true, // sub-option, only relevant when present — size/material only apply when wrapped
      size: '2"',
      material: { name: 'Holliston Arrestox Navy', patternSensitive: false },
    },
    slidePocket: {
      present: true,
      openingPosition: 'top', // 'top' | 'side'
      material: { name: 'Holliston Arrestox Navy', patternSensitive: false },
    },
    rings: true,
    screwpost: {
      present: false,
      style: 'hidden', // 'hidden' | 'exposed'
      // Sub-option, only relevant when present && style === 'hidden'. The
      // regular/bookcloth choice still affects the calc; either way a
      // material must also be specified — it's an additional Material Table
      // application (Application = "Hidden Screwpost Material"), seeded from
      // Job Maintenance like corners/tabs/slide pocket.
      hiddenScrewpostMaterial: {
        menuStyle: 'bookcloth', // 'regular' | 'bookcloth'
        material: { name: 'Holliston Bookcloth', patternSensitive: false },
      },
    },
    cord: {
      present: true,
      tube: false,
    },
  },
};
