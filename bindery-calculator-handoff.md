# PL-BC-00 — Bindery Calculator: Dev Handoff

Source: [FigJam wireframe](https://www.figma.com/board/rNvY8OUmZ3JAiQI5jIHBmb/Notebook?node-id=40003003-7797)

## What this tool is for

The calculator configures a menu's construction (panel count, board, exterior,
interior, binding), then calculates how much of each material the job needs
and how it should be cut from the roll. That calculation — material
quantities + cut instructions — is the core output of the tool. It's read by
two audiences: the figuring team and material pullers, via a printable report,
and live on-screen via the preview panel.

It's launched from within Job Maintenance - from the actions row

## Layout

Three-pane panel, full height (100vh):

- **Left rail** — anchor nav: Overs, Construction, Exterior, Board, Interior,
  Binding Type. Clicking an item jumps/scrolls the center panel to that
  section (not separate pages/tabs).
- **Center panel** — "inputs." Scrolls independently. Contains all form
  fields, grouped into the sections above. This is most of the build; see
  field-by-field spec below.
- **Right panel** — live preview + report controls:
  - Tabs: **Construction** / **Material**
  - **Construction tab**: cross-section schematic of the assembled piece
    (front cover / spine+rings / back cover), reflects current Construction
    selections
  - **Material tab**, top half: cut-instruction visualization — the material
    swatch and highlighted cut regions, updates live as the Material section
    is filled in
  - **Material tab**, bottom half: the **Material Table** — add, edit, and
    remove this job's materials here (see Material Table, below)
  - **Cancel** / **Export** buttons

**Export** produces a printable report for the figuring team / material
pullers — it should show the same materials-and-quantities data as the
right-panel preview, plus the cut dimensions computed in the Interior
section.

## Field-by-field spec

### Overs

- Static text: "Job quantity is **[XX]**. How many additional menus would you
  like to calculate for?" — [XX] is the job's quantity, pulled from the mock
  production config (see Mock production data, below).
- One numeric input, **optional**.
  - If filled in: total quantity used for the material calc = job quantity +
    overs entered.
  - If left blank: calc uses job quantity only.

### Construction

- Panel type — single-select button group: **1-Panel / 2-Panel / 3-Panel /
  Gatefold**
- Wrap — measurement input, defaults to **.75"**, with a **Custom** checkbox
  to override with a free value. (This "default value + Custom override"
  control repeats in Board's Center Gap and Interior's Wrapped Panel(s) —
  worth building as one shared component. Each instance is an independent
  value with no relationship to the others — they just share the same .75"
  default.)

### Exterior

- **Exterior Material** — dropdown, default "None Specified." Filtered to
  rows in the Material Table tagged Application = "Exterior Material" (see
  Material Table, below). Two-way synced: adding a row there updates this
  dropdown, and picking a material here is reflected in the table.
- **Viscore Required** — checkbox. Affects the material calculation; exact
  calc logic isn't a concern for this prototype (see Notes on scope).

### Board

- **Board Size** — two numeric inputs separated by "x" (width × height)
- Calculated, read-only: **"Half-Panels: XX" x XX""** — half of Board
  width and only appears when gatefold is selected
- Material — single-select button group: **Davey / Plastic / Woodshop
  Component**. Selecting one reveals its own sub-options — these are real,
  selectable inputs, and should be built as single-select button groups
  (not dropdowns), matching the pattern used elsewhere in this tool:
  - **Davey** — thickness: .120 / .98 / .70 / Padded
  - **Plastic** — thickness: .120 (only one option)
  - **Woodshop Component** — two independent button groups: Sailcloth
    Reveal 1" or Custom (reveal width), and Front Only / Front & Back

### Interior

Four checkboxes; each should reveal its own fields when checked:

- **Wrapped Panel(s)** 
	- size
	- count
	- wrap (.75" or Custom)
	- material
- **Lexide Panel(s)** 
	- size
	- count
- **Pocket** — height (2.5" or Custom), material
- **Liner** — size, material

Each "material" field above (Wrapped Panel(s), Pocket, Liner) works the same
way as Exterior Material: a dropdown filtered to the matching Application in
the Material Table, two-way synced.

Below the checkboxes:

- **Center Gap** — measurement, default .75", Custom checkbox override (same
  pattern as Construction's Wrap)
- **Centers Needed** — single-select button group: **0 / 1 / 2** - max here depends on construction type
	- 1-panel: 0 - hide all center related fields
	- 2-panel: 1
	- 3-panel & Gatefold: 2
- **Center Material** — dropdown filtered to Application = "Center" in the
  Material Table, same two-way sync as Exterior Material, above. If the
  selected material is pattern sensitive, choose the cut direction for this
  application — see "Pattern direction" under Material Table, below.

### Binding Type

No direct inputs in this tool — this section reads existing values off the
job record (from Job Maintenance) and displays them. Per Healey's note on the
wireframe, it needs to surface whether the job uses:

- Corners — if wrapped: size. Material appears in the Material Table
  (Application = "Corners"), seeded from Job Maintenance — see note below.
- Tabs — if wrapped: size. Material likewise appears in the Material Table
  (Application = "Tabs"), seeded from Job Maintenance.
- Slide pocket — opening position (top / side). Material likewise appears in
  the Material Table (Application = "Slide Pocket"), seeded from Job
  Maintenance.
- Rings
- Screwpost — hidden / exposed
- Regular / bookcloth menu
- Cord
	- Tube checkbox

Note the split: *whether* corners/tabs/slide pocket/etc. apply to the job at
all still comes from Job Maintenance and is read-only here. *Which material*
is used for corners, tabs, and slide pocket **defaults to whatever's specced
in Job Maintenance**, but is editable in this tool (e.g. the specced material
is backordered). That edit is scoped to the calculator only — it does not
write back to Job Maintenance. This is intentional: it lets the tool (and
its report) reflect "we're not actually using the specced material" without
touching the job's source-of-truth spec.

In a real build, an **Edit Job Details** button would link out to Job
Maintenance for changing these values. In this prototype, there's nothing to
link out to — see Mock production data, below, for what that button should
do instead.

## Material Table (right panel, Material tab, bottom half)

Replaces the earlier idea of a separate "Add Material" modal — this table
*is* how materials get added, edited, and removed for the job. It's **scoped
to the current job**, not a global/shared table across jobs.

Columns:

- **Application** — dropdown; what this material is used for. Options seen
  on the wireframe: Exterior Material, Wrapped Panel, Pocket, Liner, Center,
  Corners, Tabs, Slide Pocket. The table supports **multiple rows per
  Application** (e.g. two different Wrapped Panel materials) — it's not
  limited to one active material per Application.
- **Material Name** — text input
- **Pattern Sensitive** — checkbox. When checked, the pattern-repeat swatch
  grid should appear in the cut-instruction visualization at the top of the
  Material tab, so cuts account for pattern direction/repeat.
- **Roll Size** — default **54"**, with a **Custom** checkbox override
- Each existing row has a delete (X) control

An **Add** row at the bottom lets you fill in Application / Material Name /
Pattern Sensitive / Roll Size and add it to the table.

**Two-way sync with the center inputs panel:** every material dropdown in
the center panel (Exterior Material, Center Material, and the material
fields under Wrapped Panel(s), Pocket, and Liner) is filtered to rows whose
Application matches that field. Adding a row here makes it selectable in the
matching dropdown; picking a material from a dropdown is reflected back in
this table. Corners, Tabs, and Slide Pocket materials (part of Binding Type)
work the same way, except their initial value is **seeded from Job
Maintenance** rather than added by hand. If edited here, the change is
**local to this tool/job and does not write back to Job Maintenance** — see
Binding Type, above.

**Deleting an in-use material:** if a row is removed (X) while it's selected
in one of the center-panel dropdowns, that field reverts to "None
Specified."

**Pattern direction:** whenever a pattern-sensitive material is applied to a
section (Exterior, Wrapped Panel(s), Pocket, Liner, Center, Corners, Tabs,
Slide Pocket), the user chooses, at that application level, which way the
pattern runs relative to the roll: **"Cut material height from roll width"**
or **"Cut material width from roll width."** This determines how the piece
is oriented against the roll for cutting, and feeds the cut-instruction
visualization and report.

This table — material, quantity needed, and how to cut it — is what
populates both the cut-instruction visualization above it and the exported
report.

## Mock production data (config)

This prototype has no real connection to Job Maintenance, but two parts of
the calculator are specced as reading from the job record: the Overs
section's job quantity, and everything in Binding Type. Both need to be
backed by mocked data instead — a config of "production information" for the
job.

At minimum, this config should define:

- **Job quantity** — feeds the "[XX]" in the Overs section
- **Binding type values** — whatever's needed to drive the Binding Type
  section as specced above: corners (wrapped y/n, size), tabs (wrapped y/n,
  size), slide pocket (present y/n, opening position), rings (y/n),
  screwpost (y/n, hidden/exposed), regular/bookcloth menu, cord (y/n), tube
  (y/n)

For v1, a hardcoded const/object in the file is enough — no need for a real
data source. A flyout in the interface for editing these values live (so
different combinations can be tested without touching code) is a
**nice-to-have, not required**. If it's built, reuse the existing **Edit Job
Details** button as its trigger, since there's no real Job Maintenance for
that button to link out to in this prototype.

## Styling / patterns to reuse

- **Use `shared/css/design-tokens.css` wherever possible.** Don't hand-roll
  colors, spacing, radii, font sizes, etc. — pull from the shared token file
  the same way PL-JM-1.25 and the other prototypes do.
- **Reuse existing patterns rather than inventing new ones:**
  - **Measurement inputs** — the `W" x H"` two-field pattern, and the
    default-value-disabled / Custom-checkbox-enables-it pattern (used for
    Construction's Wrap, Board Size, Center Gap, Interior's Wrapped
    Panel(s) wrap, and Roll Size). Same component everywhere.
  - **Single-select buttons over dropdowns.** Use single-select button
    groups by default (Panel type, Board Material, thickness/finish
    sub-options, Centers Needed, etc.). Only reach for a dropdown when
    there are 5+ options — that's what Exterior Material / Center Material
    / the Material Table's Material Name are, since those lists can grow
    past what buttons can reasonably show.
  - **Checkboxes — whole-row touch target.** The clickable/tappable area
    should be the entire row/label, not just the small checkbox square.
    This pattern is already used in PL-JM-1.25 and the other tools — match
    it here (Viscore Required, Pattern Sensitive, the four Interior
    checkboxes, Custom overrides, etc.).
- **Material Table is the one place that breaks the measurement-input
  pattern**, for the sake of horizontal space — it's a compact table, not a
  stack of labeled fields. Roll Size in the table can just be a plain,
  directly-editable field rather than the default/Custom pair. Since the
  default-disabled/Custom pattern is dropped here, flag any row whose Roll
  Size isn't the standard 54" — visually call out that it's a non-default
  value.

## Notes on scope

- **This is a prototype.** All calculation logic — material quantities, cut
  math, how Viscore Required factors in, etc. — is for illustration
  purposes only and doesn't need to reflect real production formulas. Focus
  on getting the interaction/flow right; the underlying math can be
  placeholder.
- The right-side preview panels (Construction/Material tab diagram, and the
  construction cross-section thumbnail) are **in scope for this build** and
  should be **live** — updating as the form is filled in, not a static mock.
- No special UI treatment is needed for v1 when a Corners/Tabs/Slide Pocket
  material differs from what's specced in Job Maintenance — just store the
  edited value. Explicitly flagging that mismatch (in the table and/or on
  the report) is a candidate future enhancement, not required now.
- **Cancel** just closes/discards the panel — no save-state or draft
  behavior needs to be built for this prototype.
