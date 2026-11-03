# Wave 6A visual authoring and grading contract

Scope: cartesian, geometry, chart/stem_leaf and number_line only. The separate
circle, trig, tree, venn, solid3d and outcome_grid modes remain Wave 6B.
Cartesian circle plotting is included in Wave 6A.

## Authoring

Use schema version 1 with `mode`, `response_kind` and
`accessibility: {alt_text: "Describe the activity", numeric_fallback: true}`.
An optional `initial` is a public starting state, never a hidden answer. Keep the
answer in the step's private `answer_spec`. The step type is `widget`.

`sinag_shared/adaptive/widget_vectors.json` contains examples for every mode/kind
and each chart style. These are source/test examples, not published curriculum.
Existing questions are not automatically converted and no shared data is seeded.

Example problem and step:

```json
{
  "visual_widget_config": {
    "schema_version": 1,
    "mode": "cartesian",
    "response_kind": "line",
    "board": {"bbox": [-6, 6, 6, -6], "grid": true, "axis": true},
    "student_tools": ["line", "drag_vertex"],
    "accessibility": {"alt_text": "Draw a line with slope 2 through (0, 1).", "numeric_fallback": true}
  },
  "steps": [{
    "step_type": "widget",
    "instruction": "Draw the line or enter two coordinates.",
    "answer_spec": {"kind": "line", "expected": {"slope": 2, "intercept": 1}}
  }]
}
```

Board bounds use `[left, top, right, bottom]`; ordering and finite bounds are
validated. Optional snap/grid/axis settings are supported. At most 40 givens may
be supplied; IDs are unique and references must point to earlier point givens.
Supported givens: point, label, line, segment, ray, circle, polygon, angle, arc,
function_graph. Public labels use SVG internal text or DOM textContent, never HTML.
Function graphs accept explicit `+ - * / ^`, numbers, x and parentheses only.
Integer powers are bounded to -8..8. No JavaScript, property access, implicit
multiplication or arbitrary function calls are accepted. Parsed functions are
interpreted without eval; undefined graph samples are omitted.

## Structured answer shapes

The existing answer transport stays a string: structured values are JSON encoded.
The private spec has `{kind, expected, tolerance?}`. Ordinary text/expression
limits remain unchanged; structured answers are bounded to 8192 characters and
bounded numeric arrays. Migration 0047 widens Interaction.normalized_answer to
8192 characters; it does not change mastery or add fake completion records.

| Kind | Answer / expected data | Comparison |
|---|---|---|
| point, intersection | `{point:[x,y]}` | Coordinate tolerance |
| line | `{points:[[x1,y1],[x2,y2]]}` or `{slope:m,intercept:b}` | Canonical normalized line coefficients; reversed/alternative collinear points accepted, including vertical lines |
| parabola | `{vertex:[h,k],point:[x,y]}` or `{coefficients:[a,b,c]}` | Coefficients of y=ax²+bx+c; degenerate/vertical-handle cases rejected |
| circle | `{center:[h,k],radius:r}` | Centre and positive radius |
| region | `{line:...,side:1,closed:true}` | Same boundary, side and open/closed boundary; -1 chooses other side |
| transform | `{points:[[x,y],...]}` | Ordered corresponding final vertices |
| angle | `{degrees:n}` | Absolute degree difference; default ±1°, no wrap equivalence between 0° and 360° |
| polygon | `{vertices:[[x,y],...]}` | Same geometric vertices under cyclic/reversed ordering; degenerate/self-crossing shapes rejected |
| construction | `{tool:"parallel",line:...}` | Correct named construction and resulting line |
| congruence | `{criterion:"SAS",pairs:[["a","d"],...],scale:1}` | Criterion, unique labeled correspondences and positive scale; pair row order irrelevant |
| value_read, point1d | `{value:n}` | Numeric tolerance |
| chart_complete | `{values:[...]}` | Ordered plotted values |
| table_cells | `{rows:[[...],...]}` | Ordered cells, including duplicate leaves and empty rows |
| interval | `{intervals:[{low:-2,high:2,low_closed:false,high_closed:true}]}` | Canonical interval union, endpoints and closure; null is infinity and cannot be closed |

Other numeric tolerances default to 0.01 and cannot exceed 0.1. Angle tolerance
cannot exceed 5 degrees. Non-finite values, booleans masquerading as numbers,
unknown keys and out-of-range coordinates are rejected. Bad input never awards
credit. Interval unions merge overlapping/touching connected ranges; open gaps
remain distinct. Region side is relative to canonical `A*x+B*y+C`: the first
nonzero coefficient of A/B is positive, side +1 means that expression is positive.

Polygon grading currently matches authored vertices; it does not automatically
infer a teacher's intended classification or interior-angle-sum question. Use
math_input for a numeric angle-sum response. Construction grading checks the
selected tool and final geometry, not a proof or history of compass operations.
Transform grading checks final corresponding points, not gesture history.

## Interaction and accessibility

- Cartesian: point/line handles, slope/intercept fields, vertex-plus-point parabola,
  centre/radius circle, clipped half-plane with boundary/side toggles, two-given-line
  intersection, translation and rotation drag handles, reflection buttons and degree
  rotation controls.
- Geometry: draggable vertices, regular 5/6/8/10-sided and irregular builders,
  interior/exterior angle arcs, movable/rotatable protractor, compass radius and
  construction actions, adjustable right-triangle legs, congruence/similarity marks.
  Similar figures with scale other than 1 do not display equal-side tick marks.
- Number line: rational/integer point positioning, root approximation control,
  bounded or infinite intervals, endpoint toggles and disjoint intervals.
- Native charts: Gifted Charts bar/line/pie and cumulative histogram/ogive; SVG
  five-number-summary box plot; native stem/leaf table with a displayed key.
  Chart labels and values are also available as accessible text. Histogram and
  ogive authored cumulative values must be nondecreasing.
- Numeric fields accept decimal, rational `1/2`, and `sqrt(2)` input. Invalid drafts
  clear submit readiness until corrected. Chart tables offer cell fields; number
  lines offer endpoint fields, infinity/closure controls and interval addition.
  Starting handles/default fields do not automatically record an answer.

Confirmed answers remain server-authoritative. Assessment packs omit private
widget specifications and offline grading stays pending. Practice packs can grade
provisionally using the mirrored TS grader. Bridge snapshots retain owner/run/step
identity, kind validation and nonce/replay guards. One WebView remains outside list
renderers; charts are native and do not add another WebView. Teacher Review Queue
previews use the same host in one detail sheet and preserve structured expected
answers when ordinary/remediation drafts are edited.

## Verification and references

Run `npm run test:visual`, `node scripts/test-wave6-browser.cjs` with CHROME_EXE,
student/teacher TypeScript, and the isolated backend runners. Native component
mocks are not physical-device sign-off. See the Phase 6A report for receipts and
remaining device/size measurements.

Library behavior was checked against the installed pinned sources and official
[JSXGraph documentation](https://jsxgraph.org/docs/) and
[Gifted Charts documentation](https://github.com/Abhinandan-Kushwaha/react-native-gifted-charts).
