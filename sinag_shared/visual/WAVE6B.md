# Wave 6B specialized visual authoring contract

All modes use schema version 1, the shared sandbox/nonce protocol, and one persistent WebView per screen. `outcome_grid` uses React Native/SVG alongside that host. No external scripts, network requests, or private grading keys enter a presentation configuration. Every widget requires `accessibility: {alt_text: "…", numeric_fallback: true}`. Givens remain capped at 40. Existing Wave 6A and expression formats remain supported.

## Modes and answers

| Mode | Private `answer_spec.kind` | Structured answer |
| --- | --- | --- |
| circle | arc | `{start_degrees, sweep_degrees, radius, length}`; positive radius, degree sweep 0–360, length in units |
| circle | sector | `{radius, sweep_degrees, area}`; area in square units |
| circle / trig | angle | `{degrees}`; existing default ±1° tolerance; inscribed angles ≤180°, right-triangle angles strictly between 0° and 90° |
| trig | trig_ratio | `{ratio: "sin"/"cos"/"tan", opposite, adjacent, value}`; positive legs; equivalent scaled triangles compare by leg ratio |
| tree | tree_outcomes | `{branches: [{id,parent,label,probability}], outcomes: [{path:[branchIds],probability}]}` |
| venn | venn_regions | `{set_count: 2/3, regions: [integerMasks]}` |
| solid3d | dimension | `{solid, dimensions: {…}}` |
| solid3d | net_match | `{solid, net}` |
| outcome_grid | table_cells | `{rows:[[numbers]]}`; exact configured dimensions |

Other numeric comparisons default to absolute tolerance 0.01 (maximum configured tolerance 0.1). Angle tolerance can be configured up to 5°. An arc's start angle treats 0° and 360° as equivalent, but minor/major sweeps remain distinct. Expected answers remain teacher-reviewed content; the renderer does not certify the mathematical correctness of an author's answer key.

## Public scene fields

- `circle_scene`: `{radius,start_degrees,sweep_degrees,angle_type:"central"/"inscribed"}`. Radius is a measurement; the drawing is normalized to fit the viewport. Optional tools: `drag_vertex`, `chord`, `secant`, `tangent`.
- `trig_scene`: `{opposite,adjacent,scene:"triangle"/"elevation"/"depression"}`. Tools: `drag_vertex`, `special_triangle`. Buttons construct 30°, 45°, or 60° triangles. Ratio values are entered by the learner, not filled in as a correct answer.
- `tree`: `{branches:[…]}`. At most 39 branches plus the root, depth at most 4. Stable lowercase IDs (up to 24 characters) identify outcomes. A parent precedes its child. Labels are literal text (1–40 characters). Probabilities lie between 0 and 1. Leaf paths must follow existing parents; duplicates and cycles are invalid. Missing/wrong probabilities are gradeable wrong answers, not silently normalized. The builder can add branches; “List leaf outcomes” adds unfilled probability entries. Teacher-authored private expectations determine the correct complete sample space.
- `venn`: `{sets:[two or three unique names],operation:"union"/"intersection"/"complement"/"difference"/"conditional"/"exclusive"/"custom"}`. Region masks use one bit per set: 0 is outside all sets, 1 is A only, 3 is A∩B excluding C, 7 is A∩B∩C. Empty selection is valid. Region order is irrelevant; duplicates are rejected. The operation is a prompt label, not an answer generator. Conditional questions should state their conditioning event clearly in the question/alt text.
- `solid`: `{solid,dimensions}`. Supported dimensions: cylinder/cone `{radius,height}`, square pyramid `{width,height}`, rectangular pyramid `{width,depth,height}`, sphere `{radius}`. Public dimensions must be positive and at most 100. The renderer uses rotatable orthographic wireframe projections, not a WebGL scene. The cylinder, cone and pyramid net views use their geometric dimensions. **A sphere has no exact planar net**; its view states that limitation rather than inventing one.
- `outcome_grid`: `{experiment:"coins"/"dice"/"spinner"/"compound",row_labels:[…],column_labels:[…],selection:"event"/"frequency"}`. Up to 6×6 cells; event values are 0 or 1, frequency values are nonnegative integers. Taps toggle selections or record observations; no random trials or confirmed results are fabricated. Accessible controls support removal and numeric entry. Use labels to identify actual spinner sectors or compound outcomes.

Allowed net IDs: `cylinder_rect_circles`, `square_pyramid_cross`, `rectangular_pyramid_cross`, `cone_sector_circle`, `no_planar_net`. Incorrect net selections are valid submissions that grade false. An unknown net ID is an invalid submission.

## Integrity and accessibility

- Loading a diagram, rotating a solid, showing auxiliary lines, or unfolding a net does not submit an answer.
- Invalid numeric drafts clear readiness and remain invalid when other fields change. Saved valid snapshots are removed when an invalid-draft event arrives.
- Both hosts preserve owner/run/step isolation, readonly preview, bounded recovery and nonce validation. Student assessment packs still redact private answer specifications; practice packs use the same TS grader as the authoritative Python implementation.
- All modes have labeled numeric/selection alternatives. The Venn diagram offers exact region buttons; the probability tree offers branch labels, probabilities and explicit leaf paths. The native outcome grid provides accessible controls in addition to SVG taps.
- Grade/term scope is the approved master plan's intended coverage. These rendering features do not themselves publish or certify new MATATAG curriculum items.

Examples and negative fixtures: `sinag_shared/adaptive/widget_vectors.json`. Shared correctness/error vectors: `sinag_shared/adaptive/grader_vectors.json`. Browser/native/teacher/API receipts and physical-device limitations are recorded in the Phase 6B verification report under `output/`.
