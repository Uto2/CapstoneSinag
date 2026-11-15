"""Full DepEd Self-Learning Module (SLM) Lesson Enricher & Offline SVG Visual Aid Generator.

Upgrades every starter, 5/5 expansion, and Trimester BOW LessonModule note across Grades 7-10
(115 modules total across 59 DepEd codes) with:
- Structured DepEd SLM learning progression (Objectives & Real-Life Connection, Visual Concept Guide
  with embedded offline-first SVG diagrams, Core Concepts & Reference Table, 3 Step-by-Step Worked
  Examples, and Common Mistakes & Pre-Quiz Checklist).
- Topic-specific vector SVG diagrams (<svg viewBox="0 0 320 220">) compatible with Student App's
  MarkdownRenderer & SinagDiagram tap-to-zoom viewer.
- Zero external URLs (`http://` / `https://`) anywhere in generated markdown or SVG strings so offline
  preloading and `tests_demo_seed` checks always pass.
"""
from __future__ import annotations


def _svg_wrap(title: str, body: str, subtitle: str = "") -> str:
    """Wrap SVG primitives in a clean responsive viewBox panel with zero external URLs."""
    sub = (
        f'<text x="160" y="207" text-anchor="middle" fill="#475569" '
        f'font-family="sans-serif" font-size="10.5">{subtitle}</text>'
        if subtitle
        else ""
    )
    parts = [
        '<svg viewBox="0 0 320 220">',
        '<rect x="0" y="0" width="320" height="220" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2" />',
        '<rect x="8" y="8" width="304" height="24" rx="6" fill="#f1e7ea" />',
        f'<text x="160" y="24" text-anchor="middle" fill="#7A304A" font-family="sans-serif" font-weight="bold" font-size="11.5">{title}</text>',
        body,
        sub,
        "</svg>",
    ]
    return "\n".join(p for p in parts if p)


def _svg_parallel_lines() -> str:
    body = (
        '<line x1="35" y1="80" x2="285" y2="80" stroke="#0061a5" stroke-width="3" />'
        '<line x1="35" y1="145" x2="285" y2="145" stroke="#0061a5" stroke-width="3" />'
        '<polygon points="35,80 44,75 44,85" fill="#0061a5" />'
        '<polygon points="285,80 276,75 276,85" fill="#0061a5" />'
        '<polygon points="35,145 44,140 44,150" fill="#0061a5" />'
        '<polygon points="285,145 276,140 276,150" fill="#0061a5" />'
        '<text x="48" y="72" fill="#0061a5" font-weight="bold" font-size="11">m</text>'
        '<text x="48" y="137" fill="#0061a5" font-weight="bold" font-size="11">n</text>'
        '<line x1="115" y1="40" x2="205" y2="190" stroke="#7A304A" stroke-width="3" />'
        '<text x="126" y="48" fill="#7A304A" font-weight="bold" font-size="11">t (transversal)</text>'
        '<path d="M 164 80 A 22 22 0 0 0 150 56" fill="#0061a5" fill-opacity="0.16" stroke="#0061a5" stroke-width="2" />'
        '<path d="M 203 145 A 22 22 0 0 0 189 121" fill="#0061a5" fill-opacity="0.16" stroke="#0061a5" stroke-width="2" />'
        '<path d="M 118 80 A 20 20 0 0 1 130 98" fill="#d97706" fill-opacity="0.18" stroke="#d97706" stroke-width="2" />'
        '<text x="166" y="68" fill="#0f172a" font-weight="bold" font-size="11">∠1 (110°)</text>'
        '<text x="204" y="134" fill="#0f172a" font-weight="bold" font-size="11">∠2 (110°)</text>'
        '<text x="90" y="98" fill="#b45309" font-weight="bold" font-size="11">∠3 (70°)</text>'
    )
    return _svg_wrap("Parallel Lines (m || n) Cut by a Transversal", body, "Corresponding ∠1 = ∠2; Linear pair ∠1 + ∠3 = 180°")


def _svg_polygons(with_angles: bool = False) -> str:
    # Regular Pentagon + Regular Hexagon
    if not with_angles:
        body = (
            '<polygon points="88,65 130,96 114,148 62,148 46,96" fill="#e0f2fe" stroke="#0061a5" stroke-width="2.5" />'
            '<text x="88" y="114" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">Pentagon</text>'
            '<text x="88" y="168" text-anchor="middle" fill="#334155" font-size="10.5">5 equal sides</text>'
            '<polygon points="225,62 268,85 268,132 225,155 182,132 182,85" fill="#fce7f3" stroke="#7A304A" stroke-width="2.5" />'
            '<text x="225" y="112" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">Hexagon</text>'
            '<text x="225" y="168" text-anchor="middle" fill="#334155" font-size="10.5">6 equal sides</text>'
        )
        return _svg_wrap("Convex Regular Polygons (Equal Sides & Angles)", body, "Pentagon (n=5), Hexagon (n=6), Octagon (n=8), Decagon (n=10)")
    body = (
        '<polygon points="105,65 185,65 215,135 145,175 75,135" fill="#f1f5f9" stroke="#0061a5" stroke-width="2.5" />'
        '<line x1="215" y1="135" x2="270" y2="135" stroke="#7A304A" stroke-width="2.5" stroke-dasharray="4,3" />'
        '<path d="M 192 135 A 22 22 0 0 1 203 116" fill="#0061a5" fill-opacity="0.2" stroke="#0061a5" stroke-width="2" />'
        '<path d="M 237 135 A 22 22 0 0 0 225 116" fill="#d97706" fill-opacity="0.2" stroke="#d97706" stroke-width="2" />'
        '<text x="150" y="128" fill="#0061a5" font-weight="bold" font-size="11">Interior 108°</text>'
        '<text x="234" y="120" fill="#b45309" font-weight="bold" font-size="11">Exterior 72°</text>'
        '<text x="145" y="96" text-anchor="middle" fill="#334155" font-weight="bold" font-size="11">Sum = (n - 2) × 180°</text>'
    )
    return _svg_wrap("Interior & Exterior Polygon Angles", body, "At any vertex: Interior + Exterior = 180°; Exterior Sum = 360°")


def _svg_number_line(title: str, pts: list[tuple[float, str, str]], sub: str) -> str:
    # pts = list of (x_coord_between_40_and_280, label_top, color)
    body = [
        '<line x1="30" y1="118" x2="290" y2="118" stroke="#334155" stroke-width="2.5" />',
        '<polygon points="30,118 40,113 40,123" fill="#334155" />',
        '<polygon points="290,118 280,113 280,123" fill="#334155" />',
    ]
    for i, val in enumerate([-4, -3, -2, -1, 0, 1, 2, 3, 4]):
        x = 52 + i * 27
        body.append(f'<line x1="{x}" y1="112" x2="{x}" y2="124" stroke="#64748b" stroke-width="1.5" />')
        body.append(f'<text x="{x}" y="139" text-anchor="middle" fill="#475569" font-size="10.5">{val}</text>')
    for x_pos, lbl, col in pts:
        body.append(f'<circle cx="{x_pos}" cy="118" r="5" fill="{col}" />')
        body.append(f'<text x="{x_pos}" y="95" text-anchor="middle" fill="{col}" font-weight="bold" font-size="11">{lbl}</text>')
        body.append(f'<line x1="{x_pos}" y1="100" x2="{x_pos}" y2="112" stroke="{col}" stroke-width="1.5" stroke-dasharray="2,2" />')
    return _svg_wrap(title, "".join(body), sub)


def _svg_percent_bar(title: str, part_lbl: str, whole_lbl: str, pct_lbl: str, sub: str) -> str:
    body = (
        '<rect x="35" y="74" width="250" height="40" rx="6" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5" />'
        '<rect x="35" y="74" width="165" height="40" rx="6" fill="#7A304A" fill-opacity="0.85" />'
        f'<text x="117" y="99" text-anchor="middle" fill="#ffffff" font-weight="bold" font-size="12">{part_lbl} ({pct_lbl})</text>'
        '<rect x="35" y="132" width="250" height="32" rx="6" fill="#e0f2fe" stroke="#0061a5" stroke-width="1.5" />'
        f'<text x="160" y="152" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11.5">100% Whole Base = {whole_lbl}</text>'
    )
    return _svg_wrap(title, body, sub)


def _svg_unit_staircase() -> str:
    steps = ["km", "hm", "dam", "m", "dm", "cm", "mm"]
    body = []
    for i, unit in enumerate(steps):
        x = 34 + i * 36
        y = 56 + i * 18
        col = "#7A304A" if unit == "m" else "#0061a5"
        bg = "#fce7f3" if unit == "m" else "#e0f2fe"
        body.append(f'<rect x="{x}" y="{y}" width="38" height="20" rx="4" fill="{bg}" stroke="{col}" stroke-width="1.5" />')
        body.append(f'<text x="{x + 19}" y="{y + 14}" text-anchor="middle" fill="{col}" font-weight="bold" font-size="11">{unit}</text>')
    body.append('<text x="235" y="74" fill="#0d9488" font-weight="bold" font-size="11">Down step: × 10</text>')
    body.append('<text x="42" y="182" fill="#b45309" font-weight="bold" font-size="11">Up step: ÷ 10</text>')
    return _svg_wrap("Metric Conversion Staircase", "".join(body), "Example: 2.5 km → 2,500 m (3 steps down = × 1,000)")


def _svg_3d_solids(mode: str) -> str:
    if mode == "cylinder_pyramid":
        body = (
            '<ellipse cx="88" cy="70" rx="36" ry="11" fill="#bae6fd" stroke="#0061a5" stroke-width="2" />'
            '<line x1="52" y1="70" x2="52" y2="150" stroke="#0061a5" stroke-width="2" />'
            '<line x1="124" y1="70" x2="124" y2="150" stroke="#0061a5" stroke-width="2" />'
            '<path d="M 52 150 A 36 11 0 0 0 124 150" fill="none" stroke="#0061a5" stroke-width="2" />'
            '<line x1="88" y1="70" x2="124" y2="70" stroke="#7A304A" stroke-width="2" />'
            '<text x="106" y="66" fill="#7A304A" font-weight="bold" font-size="10.5">r</text>'
            '<text x="132" y="114" fill="#0061a5" font-weight="bold" font-size="10.5">h</text>'
            '<text x="88" y="180" text-anchor="middle" fill="#334155" font-weight="bold" font-size="10.5">V = πr²h</text>'
            '<polygon points="228,58 182,155 258,155" fill="#fce7f3" fill-opacity="0.7" stroke="#7A304A" stroke-width="2" />'
            '<polygon points="228,58 258,155 280,136" fill="#fbcfe8" fill-opacity="0.5" stroke="#7A304A" stroke-width="2" />'
            '<line x1="228" y1="58" x2="228" y2="146" stroke="#0d9488" stroke-width="2" stroke-dasharray="3,3" />'
            '<text x="234" y="112" fill="#0d9488" font-weight="bold" font-size="10.5">h</text>'
            '<text x="230" y="180" text-anchor="middle" fill="#334155" font-weight="bold" font-size="10.5">V = (1/3)Bh</text>'
        )
        return _svg_wrap("Volume of Cylinders & Square Pyramids", body, "Cylinder: V = πr²h  |  Pyramid: V = (1/3) × Area(base) × h")
    body = (
        '<polygon points="75,65 40,152 110,152" fill="#e0f2fe" stroke="#0061a5" stroke-width="2" />'
        '<ellipse cx="75" cy="152" rx="35" ry="9" fill="#bae6fd" stroke="#0061a5" stroke-width="2" />'
        '<line x1="75" y1="65" x2="75" y2="152" stroke="#7A304A" stroke-width="2" stroke-dasharray="3,3" />'
        '<text x="80" y="112" fill="#7A304A" font-weight="bold" font-size="10">h</text>'
        '<text x="75" y="180" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10.5">Cone: ⅓πr²h</text>'
        '<circle cx="235" cy="112" r="44" fill="#fce7f3" stroke="#7A304A" stroke-width="2" />'
        '<ellipse cx="235" cy="112" rx="44" ry="12" fill="none" stroke="#7A304A" stroke-width="1.5" stroke-dasharray="3,3" />'
        '<line x1="235" y1="112" x2="279" y2="112" stroke="#0061a5" stroke-width="2.5" />'
        '<text x="255" y="106" fill="#0061a5" font-weight="bold" font-size="11">r</text>'
        '<text x="235" y="180" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">Sphere: (4/3)πr³</text>'
    )
    return _svg_wrap("Volumes of Cones & Spheres", body, "Cone has 1/3 the volume of a cylinder with same r and h")


def _svg_venn(title: str, left_lbl: str, mid_lbl: str, right_lbl: str, sub: str, disjoint: bool = False) -> str:
    if disjoint:
        body = (
            '<rect x="30" y="45" width="260" height="140" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5" />'
            '<circle cx="105" cy="115" r="46" fill="#bae6fd" fill-opacity="0.65" stroke="#0061a5" stroke-width="2.5" />'
            '<circle cx="215" cy="115" r="46" fill="#fbcfe8" fill-opacity="0.65" stroke="#7A304A" stroke-width="2.5" />'
            f'<text x="105" y="118" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="12">{left_lbl}</text>'
            f'<text x="215" y="118" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="12">{right_lbl}</text>'
        )
        return _svg_wrap(title, body, sub)
    body = (
        '<rect x="30" y="45" width="260" height="140" rx="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5" />'
        '<text x="42" y="62" fill="#475569" font-weight="bold" font-size="11">U</text>'
        '<circle cx="130" cy="116" r="48" fill="#bae6fd" fill-opacity="0.55" stroke="#0061a5" stroke-width="2.5" />'
        '<circle cx="190" cy="116" r="48" fill="#fbcfe8" fill-opacity="0.55" stroke="#7A304A" stroke-width="2.5" />'
        f'<text x="104" y="118" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">{left_lbl}</text>'
        f'<text x="160" y="118" text-anchor="middle" fill="#0f172a" font-weight="bold" font-size="11">{mid_lbl}</text>'
        f'<text x="216" y="118" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">{right_lbl}</text>'
    )
    return _svg_wrap(title, body, sub)


def _svg_cartesian(mode: str) -> str:
    axes = (
        '<line x1="40" y1="115" x2="280" y2="115" stroke="#94a3b8" stroke-width="1.5" />'
        '<line x1="160" y1="44" x2="160" y2="188" stroke="#94a3b8" stroke-width="1.5" />'
        '<text x="275" y="110" fill="#64748b" font-size="10">x</text>'
        '<text x="165" y="52" fill="#64748b" font-size="10">y</text>'
    )
    if mode == "slope":
        body = axes + (
            '<line x1="75" y1="165" x2="255" y2="62" stroke="#0061a5" stroke-width="3" />'
            '<line x1="125" y1="136" x2="205" y2="136" stroke="#0d9488" stroke-width="2" stroke-dasharray="4,3" />'
            '<line x1="205" y1="136" x2="205" y2="91" stroke="#7A304A" stroke-width="2" stroke-dasharray="4,3" />'
            '<circle cx="125" cy="136" r="4" fill="#0061a5" />'
            '<circle cx="205" cy="91" r="4" fill="#0061a5" />'
            '<text x="165" y="150" text-anchor="middle" fill="#0d9488" font-weight="bold" font-size="10.5">Run = Δx</text>'
            '<text x="212" y="116" fill="#7A304A" font-weight="bold" font-size="10.5">Rise = Δy</text>'
            '<text x="220" y="64" fill="#0061a5" font-weight="bold" font-size="11">y = mx + b</text>'
        )
        return _svg_wrap("Slope & Linear Equation (y = mx + b)", body, "Slope m = (y₂ - y₁) / (x₂ - x₁) = Rise / Run")
    if mode == "system":
        body = axes + (
            '<line x1="70" y1="165" x2="250" y2="65" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="80" y1="55" x2="245" y2="170" stroke="#7A304A" stroke-width="2.5" />'
            '<circle cx="182" cy="103" r="5" fill="#d97706" stroke="#ffffff" stroke-width="1.5" />'
            '<text x="190" y="96" fill="#b45309" font-weight="bold" font-size="11">Solution (x, y)</text>'
        )
        return _svg_wrap("System of Linear Equations (Intersection)", body, "The point (x, y) satisfies BOTH equations at once")
    if mode == "inequality":
        body = axes + (
            '<polygon points="75,175 250,58 275,58 275,175" fill="#bae6fd" fill-opacity="0.45" />'
            '<line x1="75" y1="175" x2="250" y2="58" stroke="#0061a5" stroke-width="2.5" stroke-dasharray="6,4" />'
            '<text x="208" y="146" fill="#0061a5" font-weight="bold" font-size="11">True Half-Plane</text>'
            '<text x="92" y="75" fill="#7A304A" font-weight="bold" font-size="10.5">Dashed: &lt; or &gt; | Solid: ≤ or ≥</text>'
        )
        return _svg_wrap("Linear Inequality in Two Variables", body, "Test (0, 0) to pick which side of the boundary to shade")
    if mode == "parabola":
        body = axes + (
            '<path d="M 92 58 Q 160 220 228 58" fill="none" stroke="#7A304A" stroke-width="3" />'
            '<circle cx="160" cy="139" r="4.5" fill="#d97706" />'
            '<circle cx="122" cy="115" r="4" fill="#0061a5" />'
            '<circle cx="198" cy="115" r="4" fill="#0061a5" />'
            '<text x="160" y="156" text-anchor="middle" fill="#b45309" font-weight="bold" font-size="10.5">Vertex (h, k)</text>'
            '<text x="95" y="108" fill="#0061a5" font-weight="bold" font-size="10">Root r₁</text>'
            '<text x="206" y="108" fill="#0061a5" font-weight="bold" font-size="10">Root r₂</text>'
        )
        return _svg_wrap("Quadratic Parabola: y = a(x - h)² + k", body, "x-intercepts are real roots; axis of symmetry x = -b / 2a")
    if mode == "discriminant":
        body = (
            '<line x1="30" y1="138" x2="290" y2="138" stroke="#64748b" stroke-width="1.5" />'
            '<path d="M 42 75 Q 75 182 108 75" fill="none" stroke="#0d9488" stroke-width="2.5" />'
            '<path d="M 128 65 Q 160 211 192 65" fill="none" stroke="#0061a5" stroke-width="2.5" />'
            '<path d="M 212 52 Q 245 162 278 52" fill="none" stroke="#7A304A" stroke-width="2.5" />'
            '<text x="75" y="164" text-anchor="middle" fill="#0d9488" font-weight="bold" font-size="10.5">D &gt; 0 (2 roots)</text>'
            '<text x="160" y="164" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10.5">D = 0 (1 root)</text>'
            '<text x="245" y="164" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">D &lt; 0 (0 real)</text>'
        )
        return _svg_wrap("Discriminant (D = b² - 4ac) & Real Roots", body, "D tells how many times the parabola crosses the x-axis")
    if mode == "circle_grid":
        body = axes + (
            '<circle cx="192" cy="95" r="38" fill="#e0f2fe" fill-opacity="0.45" stroke="#0061a5" stroke-width="2.5" />'
            '<circle cx="192" cy="95" r="3.5" fill="#7A304A" />'
            '<line x1="192" y1="95" x2="230" y2="95" stroke="#7A304A" stroke-width="2" />'
            '<text x="210" y="89" fill="#7A304A" font-weight="bold" font-size="11">r</text>'
            '<text x="192" y="112" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">C(h, k)</text>'
        )
        return _svg_wrap("Circle on Coordinate Plane: (x - h)² + (y - k)² = r²", body, "Center at (h, k), distance from center to any point = r")
    if mode == "variation":
        body = (
            '<line x1="45" y1="168" x2="145" y2="168" stroke="#64748b" stroke-width="1.5" />'
            '<line x1="45" y1="62" x2="45" y2="168" stroke="#64748b" stroke-width="1.5" />'
            '<line x1="45" y1="168" x2="135" y2="70" stroke="#0061a5" stroke-width="2.5" />'
            '<text x="95" y="184" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10.5">Direct: y = kx</text>'
            '<line x1="175" y1="168" x2="280" y2="168" stroke="#64748b" stroke-width="1.5" />'
            '<line x1="175" y1="62" x2="175" y2="168" stroke="#64748b" stroke-width="1.5" />'
            '<path d="M 188 70 Q 205 142 272 155" fill="none" stroke="#7A304A" stroke-width="2.5" />'
            '<text x="228" y="184" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">Inverse: y = k/x</text>'
        )
        return _svg_wrap("Direct vs. Inverse Variation", body, "Direct: y/x = k (constant ratio)  |  Inverse: xy = k (constant product)")
    if mode == "abs":
        body = axes + (
            '<polyline points="90,56 160,115 230,56" fill="none" stroke="#7A304A" stroke-width="3" />'
            '<circle cx="160" cy="115" r="4" fill="#0061a5" />'
            '<text x="200" y="75" fill="#7A304A" font-weight="bold" font-size="11">y = |x|</text>'
        )
        return _svg_wrap("Absolute Value Function & Distance from Zero", body, "|x - a| = d yields two cases: x - a = d or x - a = -d")
    body = axes + (
        '<circle cx="195" cy="82" r="4" fill="#0061a5" />'
        '<circle cx="115" cy="145" r="4" fill="#7A304A" />'
        '<text x="203" y="80" fill="#0061a5" font-weight="bold" font-size="10.5">Q1 (+,+)</text>'
        '<text x="72" y="74" fill="#475569" font-size="10.5">Q2 (-,+)</text>'
        '<text x="70" y="156" fill="#7A304A" font-weight="bold" font-size="10.5">Q3 (-,-)</text>'
        '<text x="210" y="156" fill="#475569" font-size="10.5">Q4 (+,-)</text>'
    )
    return _svg_wrap("Cartesian Coordinate Plane & Ordered Pairs", body, "Plot points as (x, y): horizontal x first, vertical y second")


def _svg_triangles(mode: str) -> str:
    if mode == "pythagorean":
        body = (
            '<polygon points="95,62 95,152 215,152" fill="#e0f2fe" stroke="#0061a5" stroke-width="2.5" />'
            '<rect x="95" y="140" width="12" height="12" fill="none" stroke="#0061a5" stroke-width="1.5" />'
            '<text x="80" y="112" fill="#0061a5" font-weight="bold" font-size="12">a = 3</text>'
            '<text x="155" y="170" text-anchor="middle" fill="#0d9488" font-weight="bold" font-size="12">b = 4</text>'
            '<text x="168" y="98" fill="#7A304A" font-weight="bold" font-size="12">c = 5 (hypotenuse)</text>'
        )
        return _svg_wrap("Pythagorean Theorem: a² + b² = c²", body, "3² + 4² = 9 + 16 = 25 = 5² (Right angle is opposite c)")
    if mode == "trig":
        body = (
            '<polygon points="75,160 235,160 235,68" fill="#fce7f3" fill-opacity="0.55" stroke="#7A304A" stroke-width="2.5" />'
            '<rect x="223" y="148" width="12" height="12" fill="none" stroke="#7A304A" stroke-width="1.5" />'
            '<path d="M 105 160 A 30 30 0 0 0 101 145" fill="none" stroke="#0061a5" stroke-width="2" />'
            '<text x="112" y="152" fill="#0061a5" font-weight="bold" font-size="12">θ</text>'
            '<text x="148" y="102" fill="#7A304A" font-weight="bold" font-size="11">Hypotenuse (H)</text>'
            '<text x="242" y="116" fill="#0d9488" font-weight="bold" font-size="11">Opp (O)</text>'
            '<text x="155" y="176" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">Adjacent (A)</text>'
        )
        return _svg_wrap("Right-Triangle SOH-CAH-TOA", body, "sin θ = O/H  |  cos θ = A/H  |  tan θ = O/A")
    if mode == "similarity":
        body = (
            '<polygon points="45,155 115,155 115,98" fill="#e0f2fe" stroke="#0061a5" stroke-width="2" />'
            '<polygon points="155,155 265,155 265,65" fill="#fce7f3" stroke="#7A304A" stroke-width="2" />'
            '<text x="80" y="172" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10.5">4 cm</text>'
            '<text x="122" y="130" fill="#0061a5" font-weight="bold" font-size="10.5">3</text>'
            '<text x="210" y="172" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">8 cm (×2)</text>'
            '<text x="272" y="114" fill="#7A304A" font-weight="bold" font-size="10.5">6</text>'
        )
        return _svg_wrap("Similar Triangles (Equal Angles, Proportional Sides)", body, "Scale factor k = 8 / 4 = 6 / 3 = 2")
    if mode == "congruence":
        body = (
            '<polygon points="50,152 135,152 95,72" fill="#e0f2fe" stroke="#0061a5" stroke-width="2.5" />'
            '<polygon points="180,152 265,152 225,72" fill="#e0f2fe" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="68" y1="108" x2="77" y2="114" stroke="#7A304A" stroke-width="2.5" />'
            '<line x1="198" y1="108" x2="207" y2="114" stroke="#7A304A" stroke-width="2.5" />'
            '<text x="92" y="172" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">△ABC</text>'
            '<text x="222" y="172" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">△DEF</text>'
            '<text x="158" y="115" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="14">≅</text>'
        )
        return _svg_wrap("Congruent Triangles (SSS, SAS, ASA, AAS, HL)", body, "Matching tick marks & angle arcs show exact congruence")
    if mode == "midline":
        body = (
            '<polygon points="160,55 75,165 245,165" fill="#f8fafc" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="118" y1="110" x2="202" y2="110" stroke="#7A304A" stroke-width="2.5" />'
            '<circle cx="118" cy="110" r="3.5" fill="#7A304A" />'
            '<circle cx="202" cy="110" r="3.5" fill="#7A304A" />'
            '<text x="160" y="103" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">Midsegment MN = 6</text>'
            '<text x="160" y="180" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">Base AC = 12 (MN || AC)</text>'
        )
        return _svg_wrap("Triangle Midline Theorem", body, "Midsegment connects two midpoints, is || to base, and equals ½ base")
    if mode == "oblique":
        body = (
            '<polygon points="65,155 245,155 185,62" fill="#e0f2fe" fill-opacity="0.6" stroke="#0061a5" stroke-width="2.5" />'
            '<text x="55" y="160" fill="#7A304A" font-weight="bold" font-size="12">A</text>'
            '<text x="250" y="160" fill="#7A304A" font-weight="bold" font-size="12">B</text>'
            '<text x="184" y="54" fill="#7A304A" font-weight="bold" font-size="12">C</text>'
            '<text x="223" y="110" fill="#0061a5" font-weight="bold" font-size="11">a</text>'
            '<text x="115" y="106" fill="#0061a5" font-weight="bold" font-size="11">b</text>'
            '<text x="155" y="170" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">c</text>'
        )
        return _svg_wrap("Oblique Triangles: Law of Sines & Cosines", body, "a / sin A = b / sin B = c / sin C  |  c² = a² + b² - 2ab cos C")
    # Triangle inequalities
    body = (
        '<polygon points="75,152 245,152 175,68" fill="#fef3c7" stroke="#d97706" stroke-width="2.5" />'
        '<text x="116" y="106" fill="#b45309" font-weight="bold" font-size="11">a = 5</text>'
        '<text x="218" y="106" fill="#b45309" font-weight="bold" font-size="11">b = 7</text>'
        '<text x="160" y="170" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">c = 9  (Check: 5 + 7 &gt; 9 ✓)</text>'
    )
    return _svg_wrap("Triangle Inequality Theorem (a + b > c)", body, "The sum of any two side lengths must exceed the third side")


def _svg_quadrilaterals(mode: str) -> str:
    if mode == "parallelogram":
        body = (
            '<polygon points="85,72 245,72 215,152 55,152" fill="#e0f2fe" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="85" y1="72" x2="215" y2="152" stroke="#7A304A" stroke-width="1.5" stroke-dasharray="4,3" />'
            '<line x1="245" y1="72" x2="55" y2="152" stroke="#7A304A" stroke-width="1.5" stroke-dasharray="4,3" />'
            '<text x="165" y="64" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">AB = DC (Parallel &amp; Congruent)</text>'
            '<text x="150" y="172" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">Diagonals bisect each other</text>'
        )
        return _svg_wrap("Parallelogram Properties", body, "Opposite sides & angles congruent; consecutive angles sum to 180°")
    body = (
        '<polygon points="52,72 128,72 146,148 34,148" fill="#e0f2fe" stroke="#0061a5" stroke-width="2" />'
        '<line x1="43" y1="110" x2="137" y2="110" stroke="#7A304A" stroke-width="2.5" />'
        '<text x="90" y="170" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10.5">Median = (b₁ + b₂)/2</text>'
        '<polygon points="235,55 275,98 235,155 195,98" fill="#fce7f3" stroke="#7A304A" stroke-width="2" />'
        '<line x1="235" y1="55" x2="235" y2="155" stroke="#0061a5" stroke-width="1.5" stroke-dasharray="3,3" />'
        '<line x1="195" y1="98" x2="275" y2="98" stroke="#0061a5" stroke-width="1.5" stroke-dasharray="3,3" />'
        '<text x="235" y="170" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">Kite Area = ½ d₁ d₂</text>'
    )
    return _svg_wrap("Trapezoids & Kites", body, "Trapezoid has 1 pair parallel bases; Kite diagonals meet at 90°")


def _svg_circle(mode: str) -> str:
    if mode == "theorems":
        body = (
            '<circle cx="160" cy="112" r="60" fill="#f8fafc" stroke="#0061a5" stroke-width="2.5" />'
            '<circle cx="160" cy="112" r="3" fill="#0061a5" />'
            '<line x1="160" y1="112" x2="112" y2="148" stroke="#0061a5" stroke-width="2" />'
            '<line x1="160" y1="112" x2="208" y2="148" stroke="#0061a5" stroke-width="2" />'
            '<line x1="160" y1="52" x2="112" y2="148" stroke="#7A304A" stroke-width="2" />'
            '<line x1="160" y1="52" x2="208" y2="148" stroke="#7A304A" stroke-width="2" />'
            '<text x="160" y="90" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">40° (inscribed)</text>'
            '<text x="160" y="140" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10.5">80° (central)</text>'
        )
        return _svg_wrap("Central Angle & Inscribed Angle Theorem", body, "Inscribed Angle = ½ Intercepted Arc = ½ Central Angle")
    if mode == "secant":
        body = (
            '<circle cx="120" cy="112" r="52" fill="#e0f2fe" fill-opacity="0.4" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="120" y1="60" x2="275" y2="60" stroke="#7A304A" stroke-width="2.5" />'
            '<line x1="275" y1="60" x2="82" y2="152" stroke="#0d9488" stroke-width="2.5" />'
            '<circle cx="275" cy="60" r="4" fill="#7A304A" />'
            '<text x="275" y="50" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">P</text>'
            '<text x="195" y="54" fill="#7A304A" font-weight="bold" font-size="10.5">Tangent PT</text>'
            '<text x="180" y="128" fill="#0d9488" font-weight="bold" font-size="10.5">Secant PBA</text>'
        )
        return _svg_wrap("Tangents, Secants & External Point Power Theorem", body, "PT² = PB · PA  |  Exterior angle = ½(Far Arc - Near Arc)")
    body = (
        '<circle cx="110" cy="112" r="55" fill="#f8fafc" stroke="#0061a5" stroke-width="2" />'
        '<path d="M 110 112 L 165 112 A 55 55 0 0 0 137 64 Z" fill="#fbcfe8" stroke="#7A304A" stroke-width="2" />'
        '<text x="115" y="182" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10.5">Sector (Pizza Slice)</text>'
        '<circle cx="228" cy="112" r="55" fill="#f8fafc" stroke="#0061a5" stroke-width="2" />'
        '<path d="M 192 70 A 55 55 0 0 1 264 70 Z" fill="#bae6fd" stroke="#0061a5" stroke-width="2" />'
        '<text x="228" y="182" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10.5">Segment = Sector - Triangle</text>'
    )
    return _svg_wrap("Sectors & Segments of a Circle", body, "Sector Area = (θ / 360) × πr²")


def _svg_stats(mode: str) -> str:
    if mode == "boxplot":
        body = (
            '<line x1="40" y1="158" x2="280" y2="158" stroke="#64748b" stroke-width="1.5" />'
            '<line x1="58" y1="108" x2="108" y2="108" stroke="#0061a5" stroke-width="2.5" />'
            '<rect x="108" y="85" width="112" height="46" fill="#bae6fd" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="162" y1="85" x2="162" y2="131" stroke="#7A304A" stroke-width="3" />'
            '<line x1="220" y1="108" x2="262" y2="108" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="58" y1="96" x2="58" y2="120" stroke="#0061a5" stroke-width="2.5" />'
            '<line x1="262" y1="96" x2="262" y2="120" stroke="#0061a5" stroke-width="2.5" />'
            '<text x="58" y="146" text-anchor="middle" fill="#334155" font-size="10">Min</text>'
            '<text x="108" y="146" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10">Q1</text>'
            '<text x="162" y="146" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="10">Q2 (Med)</text>'
            '<text x="220" y="146" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="10">Q3</text>'
            '<text x="262" y="146" text-anchor="middle" fill="#334155" font-size="10">Max</text>'
        )
        return _svg_wrap("Measures of Position: Box-and-Whisker Plot", body, "IQR = Q3 - Q1 holds the middle 50% of sorted data")
    if mode == "scatter":
        body = (
            '<line x1="52" y1="165" x2="268" y2="165" stroke="#64748b" stroke-width="1.5" />'
            '<line x1="52" y1="55" x2="52" y2="165" stroke="#64748b" stroke-width="1.5" />'
            '<line x1="65" y1="152" x2="255" y2="68" stroke="#7A304A" stroke-width="2" stroke-dasharray="4,3" />'
            '<circle cx="80" cy="144" r="4" fill="#0061a5" /><circle cx="105" cy="130" r="4" fill="#0061a5" />'
            '<circle cx="132" cy="122" r="4" fill="#0061a5" /><circle cx="165" cy="108" r="4" fill="#0061a5" />'
            '<circle cx="195" cy="95" r="4" fill="#0061a5" /><circle cx="228" cy="78" r="4" fill="#0061a5" />'
            '<text x="200" y="146" fill="#7A304A" font-weight="bold" font-size="11">Positive Trend</text>'
        )
        return _svg_wrap("Scatter Plot & Positive Linear Correlation", body, "Points rise left-to-right showing y increases as x increases")
    # Bar / Frequency distribution
    body = (
        '<line x1="48" y1="162" x2="275" y2="162" stroke="#64748b" stroke-width="1.5" />'
        '<line x1="48" y1="55" x2="48" y2="162" stroke="#64748b" stroke-width="1.5" />'
        '<rect x="65" y="118" width="38" height="44" fill="#bae6fd" stroke="#0061a5" stroke-width="1.5" />'
        '<rect x="115" y="84" width="38" height="78" fill="#7A304A" stroke="#7A304A" stroke-width="1.5" />'
        '<rect x="165" y="68" width="38" height="94" fill="#0d9488" stroke="#0d9488" stroke-width="1.5" />'
        '<rect x="215" y="102" width="38" height="60" fill="#bae6fd" stroke="#0061a5" stroke-width="1.5" />'
        '<text x="84" y="177" text-anchor="middle" fill="#475569" font-size="10">70-74</text>'
        '<text x="134" y="177" text-anchor="middle" fill="#475569" font-size="10">75-79</text>'
        '<text x="184" y="177" text-anchor="middle" fill="#475569" font-size="10">80-84</text>'
        '<text x="234" y="177" text-anchor="middle" fill="#475569" font-size="10">85-89</text>'
    )
    return _svg_wrap("Frequency Distribution & Central Tendency", body, "Bar height shows frequency per class interval; tallest bar = modal class")


def _svg_algebra_factor() -> str:
    body = (
        '<rect x="85" y="65" width="85" height="65" fill="#bae6fd" stroke="#0061a5" stroke-width="2" />'
        '<rect x="170" y="65" width="65" height="65" fill="#fce7f3" stroke="#7A304A" stroke-width="2" />'
        '<rect x="85" y="130" width="85" height="45" fill="#d1fae5" stroke="#0d9488" stroke-width="2" />'
        '<rect x="170" y="130" width="65" height="45" fill="#fef3c7" stroke="#d97706" stroke-width="2" />'
        '<text x="127" y="56" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">x</text>'
        '<text x="202" y="56" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">+ 3</text>'
        '<text x="72" y="100" text-anchor="end" fill="#0061a5" font-weight="bold" font-size="11">x</text>'
        '<text x="72" y="156" text-anchor="end" fill="#0d9488" font-weight="bold" font-size="11">+ 2</text>'
        '<text x="127" y="102" text-anchor="middle" fill="#0f172a" font-weight="bold" font-size="11">x²</text>'
        '<text x="202" y="102" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="11">3x</text>'
        '<text x="127" y="156" text-anchor="middle" fill="#0d9488" font-weight="bold" font-size="11">2x</text>'
        '<text x="202" y="156" text-anchor="middle" fill="#b45309" font-weight="bold" font-size="11">6</text>'
    )
    return _svg_wrap("Area Model: (x + 3)(x + 2) = x² + 5x + 6", body, "Sum the 4 area regions and combine like terms 3x + 2x = 5x")


def _svg_balance_equation() -> str:
    body = (
        '<line x1="55" y1="108" x2="265" y2="108" stroke="#334155" stroke-width="4" />'
        '<polygon points="160,112 140,162 180,162" fill="#7A304A" />'
        '<rect x="65" y="74" width="66" height="32" rx="6" fill="#bae6fd" stroke="#0061a5" stroke-width="2" />'
        '<text x="98" y="95" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="12">2x + 3</text>'
        '<rect x="190" y="74" width="66" height="32" rx="6" fill="#fce7f3" stroke="#7A304A" stroke-width="2" />'
        '<text x="223" y="95" text-anchor="middle" fill="#7A304A" font-weight="bold" font-size="12">11</text>'
        '<text x="160" y="96" text-anchor="middle" fill="#0f172a" font-weight="bold" font-size="14">=</text>'
    )
    return _svg_wrap("Balance Scale Model for Equations", body, "Whatever you subtract or divide on one side, do equally to the other")


def _svg_tree_probability() -> str:
    body = (
        '<circle cx="48" cy="115" r="14" fill="#7A304A" />'
        '<text x="48" y="119" text-anchor="middle" fill="#ffffff" font-weight="bold" font-size="10">Start</text>'
        '<line x1="62" y1="110" x2="132" y2="75" stroke="#0061a5" stroke-width="2" />'
        '<line x1="62" y1="120" x2="132" y2="155" stroke="#0061a5" stroke-width="2" />'
        '<circle cx="145" cy="75" r="14" fill="#e0f2fe" stroke="#0061a5" stroke-width="2" />'
        '<circle cx="145" cy="155" r="14" fill="#e0f2fe" stroke="#0061a5" stroke-width="2" />'
        '<text x="145" y="79" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">H</text>'
        '<text x="145" y="159" text-anchor="middle" fill="#0061a5" font-weight="bold" font-size="11">T</text>'
        '<line x1="159" y1="70" x2="218" y2="55" stroke="#0d9488" stroke-width="1.8" />'
        '<line x1="159" y1="80" x2="218" y2="95" stroke="#0d9488" stroke-width="1.8" />'
        '<line x1="159" y1="150" x2="218" y2="135" stroke="#0d9488" stroke-width="1.8" />'
        '<line x1="159" y1="160" x2="218" y2="175" stroke="#0d9488" stroke-width="1.8" />'
        '<text x="250" y="59" fill="#0f172a" font-weight="bold" font-size="10.5">HH (¼)</text>'
        '<text x="250" y="99" fill="#0f172a" font-weight="bold" font-size="10.5">HT (¼)</text>'
        '<text x="250" y="139" fill="#0f172a" font-weight="bold" font-size="10.5">TH (¼)</text>'
        '<text x="250" y="179" fill="#0f172a" font-weight="bold" font-size="10.5">TT (¼)</text>'
    )
    return _svg_wrap("Counting Tree Diagram & Sample Space", body, "Multiply along branches; Total Outcomes = n₁ × n₂")


def _svg_finance() -> str:
    body = (
        '<line x1="50" y1="165" x2="270" y2="165" stroke="#64748b" stroke-width="1.5" />'
        '<line x1="50" y1="55" x2="50" y2="165" stroke="#64748b" stroke-width="1.5" />'
        '<line x1="50" y1="152" x2="255" y2="108" stroke="#0061a5" stroke-width="2.5" stroke-dasharray="5,3" />'
        '<path d="M 50 152 Q 165 136 255 62" fill="none" stroke="#7A304A" stroke-width="3" />'
        '<text x="218" y="128" fill="#0061a5" font-weight="bold" font-size="10.5">Simple (Linear)</text>'
        '<text x="195" y="75" fill="#7A304A" font-weight="bold" font-size="10.5">Compound (Exp.)</text>'
    )
    return _svg_wrap("Simple Interest (I = Prt) vs. Compound Growth A = P(1+r)^t", body, "Compound interest grows faster because interest earns interest")


def build_visual_svg_for_spec(spec: dict) -> tuple[str, str]:
    """Return `(svg_xml, diagram_caption)` tailored to any of the 59 DepEd codes."""
    code = spec.get("deped_code", "")
    # Grade 7
    if code == "MAT7-T1-MG-W1":
        return _svg_polygons(with_angles=False), "Regular convex polygons have equal sides and equal interior angles."
    if code in ("MAT7-T1-MG-W2", "MAT9-T1-MG-W2"):
        if code == "MAT9-T1-MG-W2":
            return _svg_quadrilaterals("parallelogram"), "Opposite sides and opposite angles of a parallelogram are congruent, and its diagonals bisect each other."
        return _svg_parallel_lines(), "Corresponding and alternate angles between parallel lines are congruent; linear pairs total 180 degrees."
    if code == "MAT7-T1-MG-W4":
        return _svg_polygons(with_angles=True), "Interior and exterior angles at any polygon vertex form a 180-degree linear pair."
    if code in ("MAT7-T1-NA-W5", "MAT7-T1-NA-W6B", "MAT8-T2-NA-W6"):
        if code == "MAT7-T1-NA-W6B":
            return _svg_percent_bar("Budget & Financial Allocation Model", "₱500 Needs", "₱1,000 Income", "50%", "Compare Needs, Wants, and Savings against 100% total income"), "Break any budget into clean percentage parts against the 100% income bar."
        if code == "MAT8-T2-NA-W6":
            return _svg_percent_bar("Consumer Discount & Commission Bar Model", "₱800 Sale Price", "₱1,000 Tag Price", "80% Paid", "20% Discount saved = ₱200; Pay 80% of Original Price"), "Discount = Original × Rate; Sale Price = Original × (1 - Rate)."
        return _svg_percent_bar("Percentage Bar Model (Part / Whole)", "Part = 32", "Base = 50", "64%", "Formula: Part = Rate × Base  |  Rate = Part / Base"), "Visualize Percentage as the shaded fraction out of 100% Whole Base."
    if code == "MAT7-T1-NA-W7":
        return _svg_number_line("Rational Numbers on a Number Line", [(133, "-1", "#0061a5"), (160, "0", "#334155"), (174, "1/2", "#7A304A"), (228, "2.5", "#0d9488")], "Every rational number p/q (q ≠ 0) has a unique point on the number line"), "Negative numbers sit left of 0 and positive fractions/decimals sit right of 0."
    if code == "MAT7-T1-NA-W8":
        return _svg_cartesian("slope"), "Speed/Rate behaves like slope: Rate = Distance / Time (rise over run)."
    if code == "MAT7-T1-NA-W9":
        return _svg_number_line("Placing Square & Cube Roots on the Number Line", [(160, "0", "#334155"), (198, "√2 ≈ 1.4", "#7A304A"), (214, "√4 = 2", "#0061a5"), (241, "√9 = 3", "#0d9488")], "Bracket irrational roots between nearby perfect squares"), "Estimate irrational roots like √2 ≈ 1.41 between consecutive integers 1 and 2."
    if code in ("MAT7-T2-DP-W7", "MAT8-T1-DP-W1", "MAT8-T3-DP-W6", "MAT9-T3-DP-W8"):
        return _svg_stats("bar"), "Grouped bar heights show how many observations fall into each interval."
    if code == "MAT7-T2-MG-W3":
        return _svg_unit_staircase(), "Multiply by 10 for each step down to smaller units; divide by 10 for each step up."
    if code == "MAT7-T2-MG-W4":
        return _svg_3d_solids("cylinder_pyramid"), "Volume compares a full prism/cylinder (Bh) to a pointed pyramid/cone (⅓Bh)."
    if code in ("MAT7-T2-NA-W5", "MAT10-T3-DP-W2"):
        if code == "MAT10-T3-DP-W2":
            return _svg_venn("Mutually Exclusive vs. Overlapping Events", "P(A)", "P(A ∩ B)", "P(B)", "P(A ∪ B) = P(A) + P(B) - P(A ∩ B)"), "Subtract the overlap once so shared outcomes are never double-counted."
        return _svg_venn("Two-Set Venn Diagram (A ∪ B & A ∩ B)", "A only", "A ∩ B", "B only", "Intersection A ∩ B holds elements in BOTH sets"), "Union combines both circles; Intersection is the overlapping middle lens."
    if code in ("MAT7-T2-NA-W6", "MAT7-T3-NA-W1"):
        return _svg_number_line("Integers, Opposites & Signed Operations", [(79, "-3", "#7A304A"), (160, "0", "#334155"), (241, "+3", "#0061a5")], "Opposite integers sit equal distance from 0; add right (+), subtract left (-)"), "Moving right adds positive units; moving left adds negative units."
    if code in ("MAT7-T3-NA-W2", "MAT7-T3-NA-W3", "MAT8-T1-NA-W2"):
        return _svg_balance_equation(), "An equation stays balanced only when the exact same operation is applied to both sides."
    if code in ("MAT7-T3-DP-W8", "MAT8-T3-DP-W8", "MAT9-T3-DP-W9"):
        return _svg_tree_probability(), "Count every distinct path from left to right; multiply probabilities along branches."

    # Grade 8
    if code in ("MAT8-T1-NA-W3", "MAT8-T1-NA-W5"):
        return _svg_algebra_factor(), "Factoring reverses the area model: find two numbers multiplying to ac and adding to b."
    if code == "MAT8-T1-NA-W7":
        return _svg_cartesian("plane"), "Coordinates locate each point (x, y) across Quadrants I through IV."
    if code == "MAT8-T2-MG-W1":
        return _svg_3d_solids("cone_sphere"), "A cone holds 1/3 of a matching cylinder; a sphere volume uses r³."
    if code == "MAT8-T2-MG-W3":
        return _svg_triangles("pythagorean"), "The hypotenuse c always sits opposite the 90-degree angle."
    if code == "MAT8-T2-MG-W5":
        return _svg_triangles("inequality"), "Three segments form a triangle only if the two shorter sides sum to more than the longest."
    if code == "MAT8-T2-NA-W8":
        return _svg_cartesian("slope"), "Positive slope rises left-to-right; y-intercept b crosses the vertical y-axis."
    if code == "MAT8-T3-NA-W2":
        return _svg_cartesian("system"), "The point where two graphed lines cross satisfies both equations simultaneously."
    if code == "MAT8-T3-NA-W4":
        return _svg_cartesian("inequality"), "Strict inequalities (<, >) use dashed lines; inclusive (≤, ≥) use solid lines."

    # Grade 9
    if code == "MAT9-T1-MG-W1":
        return _svg_triangles("congruence"), "Compass arcs construct congruent segments, bisectors, and triangle copies accurately."
    if code in ("MAT9-T1-NA-W5", "MAT9-T1-NA-W7"):
        return _svg_cartesian("slope"), "Functions map every domain input x to exactly one output y = f(x)."
    if code == "MAT9-T2-MG-W3":
        return _svg_quadrilaterals("trapezoid_kite"), "Trapezoid median equals the average of bases; kite diagonals intersect at 90 degrees."
    if code == "MAT9-T2-MG-W5":
        return _svg_triangles("congruence"), "Tick marks on sides and arcs on angles prove congruence by SSS, SAS, ASA, or AAS."
    if code in ("MAT9-T2-NA-W9", "MAT10-T2-NA-W1", "MAT10-T2-NA-W5"):
        return _svg_cartesian("parabola"), "Every quadratic graphs as a symmetric U-shaped parabola around vertex (h, k)."
    if code == "MAT9-T3-MG-W1":
        return _svg_triangles("similarity"), "Corresponding angles match and corresponding side ratios all equal the same scale factor k."
    if code == "MAT9-T3-NA-W3":
        return _svg_cartesian("variation"), "Direct variation rises linearly (y = kx); inverse variation bends downward (y = k/x)."
    if code == "MAT9-T3-MG-W4":
        return _svg_triangles("midline"), "Joining two triangle midpoints produces a segment parallel to and half the third side."
    if code == "MAT9-T3-MG-W6":
        return _svg_triangles("trig"), "Label Opposite, Adjacent, and Hypotenuse relative to angle θ before picking sin, cos, or tan."

    # Grade 10
    if code == "MAT10-T1-MG-W1":
        return _svg_triangles("oblique"), "Lowercase side letters (a, b, c) sit directly across from uppercase vertex angles (A, B, C)."
    if code == "MAT10-T1-MG-W3":
        return _svg_cartesian("plane"), "Translations shift (x + a, y + b), reflections flip across an axis, rotations turn about (0, 0)."
    if code in ("MAT10-T1-NA-W5", "MAT10-T2-NA-W3"):
        return _svg_cartesian("discriminant"), "The discriminant b² - 4ac determines whether real roots exist (2, 1, or 0 x-intercepts)."
    if code == "MAT10-T1-NA-W6":
        return _svg_cartesian("abs"), "Absolute value |x| measures non-negative distance from 0, forming a symmetric V-shape."
    if code == "MAT10-T1-DP-W8":
        return _svg_stats("boxplot"), "Quartiles Q1, Q2, and Q3 split sorted data into four equal 25% quarters."
    if code == "MAT10-T1-DP-W9":
        return _svg_stats("scatter"), "Scatter plots reveal whether two variables have a positive, negative, or zero correlation."
    if code == "MAT10-T2-MG-W8":
        return _svg_cartesian("circle_grid"), "Every point on the circle sits exact distance r from center (h, k)."
    if code == "MAT10-T3-NA-W1":
        return _svg_finance(), "Simple interest adds equal amounts yearly; compound interest multiplies balance each period."
    if code == "MAT10-T3-MG-W4":
        return _svg_circle("theorems"), "Inscribed angle measure is half its intercepted arc and half the central angle."
    if code == "MAT10-T3-MG-W6":
        return _svg_circle("secant"), "Tangent-Secant Theorem: (Tangent)² = (Outer Secant) × (Whole Secant)."
    if code == "MAT10-T3-MG-W8":
        return _svg_circle("sector"), "A sector includes the center between two radii; a segment sits between a chord and arc."

    return _svg_cartesian("plane"), "Use visual coordinate models and structured formulas to check every calculation."


# Topic-specific reference tables, worked examples, real-life context & common pitfalls by deped_code
TOPIC_DEEP_GUIDES: dict[str, dict] = {
    "MAT7-T1-MG-W1": {
        "hook": "Street signs, honeycomb cells, tiled floors, and octagonal pavilions all rely on regular polygons for strength and symmetry.",
        "table": [
            ("Pentagon", "5 sides", "5 equal sides & 5 equal angles when regular"),
            ("Hexagon", "6 sides", "Look like honeycomb cells"),
            ("Octagon", "8 sides", "Classic stop-sign shape"),
            ("Decagon", "10 sides", "Perimeter = 10 × side length"),
        ],
        "examples": [
            ("Classifying by Sides & Regularity", "A stop sign has 8 equal edges and 8 equal interior corners.", "Identify side count (8) and check if sides/angles are equal.", "8 sides -> Octagon; all equal -> Regular octagon."),
            ("Convex vs. Non-Convex Check", "A hexagon has interior angles 110°, 120°, 105°, 115°, 60°, and 210°.", "A convex polygon has every interior angle < 180°.", "Since 210° > 180°, one vertex caves inward -> Non-convex polygon."),
            ("Finding Side Length from Perimeter", "A regular decagon garden border has perimeter 90 meters.", "Perimeter P = n × s, so s = P ÷ n.", "90 ÷ 10 = 9 meters per side."),
        ],
        "pitfalls": [
            "Forgetting that a regular polygon needs BOTH all sides equal AND all interior angles equal (a rhombus has equal sides, yet is not regular unless angles are 90°).",
            "Confusing concave/non-convex polygons (at least one interior angle > 180°) with convex polygons.",
        ],
    },
    "MAT7-T1-MG-W4": {
        "hook": "Architects calculate exact corner angles before cutting tiles or timber frames so pieces fit seamlessly around a point.",
        "table": [
            ("Sum of Interior Angles", "(n - 2) × 180°", "Pentagon (n=5): (5-2)×180° = 540°"),
            ("One Interior Angle (Regular)", "((n - 2) × 180°) ÷ n", "Regular hexagon: 720° ÷ 6 = 120°"),
            ("Sum of Exterior Angles", "Always 360°", "True for ANY convex polygon"),
            ("One Exterior Angle (Regular)", "360° ÷ n", "Regular octagon: 360° ÷ 8 = 45°"),
        ],
        "examples": [
            ("Sum of Interior Angles", "Find the sum of interior angles of an octagon (n = 8).", "Use S = (n - 2) × 180°.", "S = (8 - 2) × 180° = 6 × 180° = 1,080°."),
            ("Finding Number of Sides from Exterior Angle", "Each exterior angle of a regular polygon measures 30°.", "Set 360° ÷ n = 30°, so n = 360° ÷ 30°.", "n = 12 sides (regular dodecagon)."),
            ("Using Interior + Exterior = 180°", "An interior angle of a polygon measures 138°.", "Exterior angle = 180° - Interior angle.", "180° - 138° = 42°."),
        ],
        "pitfalls": [
            "Using n × 180° instead of (n - 2) × 180° for interior angle sum.",
            "Forgetting that the exterior angle sum is always 360° regardless of how many sides a convex polygon has.",
        ],
    },
    "MAT7-T1-NA-W5": {
        "hook": "Store discounts, Value Added Tax (12% VAT), quiz scores, and battery gauges all express parts per 100.",
        "table": [
            ("Percentage (Part)", "P = R × B", "25% of 80 = 0.25 × 80 = 20"),
            ("Rate (Decimal/%)", "R = P ÷ B", "18 out of 45 = 0.40 = 40%"),
            ("Base (Original Whole)", "B = P ÷ R", "30% is 15 -> 15 ÷ 0.30 = 50"),
            ("Percent Change", "|New - Old| ÷ Old × 100%", "₱200 -> ₱250 is +25%"),
        ],
        "examples": [
            ("Finding Percentage (Discount)", "A backpack tagged ₱1,200 is 15% off.", "Multiply Rate × Base: 0.15 × 1,200.", "Discount = ₱180; Sale Price = ₱1,200 - ₱180 = ₱1,020."),
            ("Finding Original Base", "40% of a class equals 16 students.", "Divide Part by Rate: Base = 16 ÷ 0.40.", "16 ÷ 0.40 = 40 total students."),
            ("Percent Increase in Sales", "Daily sales grew from ₱400 to ₱500.", "Change = 500 - 400 = 100; divide by original 400.", "(100 ÷ 400) × 100% = 25% increase."),
        ],
        "pitfalls": [
            "Dividing Percent Change by the NEW value instead of the ORIGINAL (Old) value.",
            "Writing 5% as 0.5 instead of 0.05 when multiplying.",
        ],
    },
    "MAT7-T1-NA-W6B": {
        "hook": "Personal budgeting helps students manage weekly allowances, save for school projects, and avoid overspending.",
        "table": [
            ("Total Income", "Allowance + Earnings", "Base 100% available to allocate"),
            ("Needs vs. Wants", "Essential vs. Optional", "Food/fare come before gadgets"),
            ("Net Savings", "Income - Total Expenses", "Positive -> surplus; Negative -> deficit"),
            ("Target Saving Time", "Goal ÷ Savings per Period", "₱600 ÷ ₱150/week = 4 weeks"),
        ],
        "examples": [
            ("Weekly Budget Surplus", "Weekly allowance is ₱750; needs cost ₱480 and wants cost ₱120.", "Add expenses (480 + 120 = ₱600) and subtract from income.", "Savings = ₱750 - ₱600 = ₱150 saved per week."),
            ("Reaching a Savings Goal", "Save ₱120/week for a ₱840 calculator.", "Divide Goal ÷ Weekly Savings: 840 ÷ 120.", "Exactly 7 weeks to save ₱840."),
            ("Comparing Best Unit Value", "Pack A sells 6 pens for ₱72; Pack B sells 4 pens for ₱52.", "Unit price = Price ÷ Quantity.", "Pack A: ₱12/pen vs. Pack B: ₱13/pen -> Pack A saves ₱1 per pen."),
        ],
        "pitfalls": [
            "Forgetting to include every recurring expense before calculating net savings.",
            "Comparing sticker prices of multi-packs without finding unit cost first.",
        ],
    },
    "MAT7-T1-NA-W8": {
        "hook": "Jeepney travel times, typhoon tracking (km/h), typing speeds, and hourly wages all depend on unit rates and speed.",
        "table": [
            ("Unit Rate", "Quantity ÷ 1 Unit", "₱180 ÷ 3 kg = ₱60 per kg"),
            ("Speed", "s = Distance ÷ Time", "120 km ÷ 2 h = 60 km/h"),
            ("Distance", "d = Speed × Time", "50 km/h × 3 h = 150 km"),
            ("Time", "t = Distance ÷ Speed", "240 km ÷ 60 km/h = 4 h"),
        ],
        "examples": [
            ("Finding Average Speed", "A bus travels 195 km in 3 hours.", "Divide Distance by Time: s = 195 ÷ 3.", "Average speed = 65 km/h."),
            ("Finding Travel Distance", "Walk at 4.5 km/h for 2 hours.", "Multiply Speed × Time: d = 4.5 × 2.", "Distance = 9 km."),
            ("Converting Units in Rates", "Convert 30 km in 30 minutes to km/h.", "30 minutes = 0.5 hour; divide 30 ÷ 0.5.", "Speed = 60 km/h."),
        ],
        "pitfalls": [
            "Dividing km by minutes and labeling the answer km/h instead of converting minutes to hours first.",
            "Multiplying instead of dividing when solving for Time (t = d ÷ s).",
        ],
    },
    "MAT7-T1-NA-W9": {
        "hook": "Square and cube roots let us find exact side lengths from areas and volumes, even when roots fall between whole numbers.",
        "table": [
            ("Perfect Squares", "1, 4, 9, 16, 25, 36, 49, 64, 81, 100", "√64 = 8 because 8² = 64"),
            ("Cube Roots", "³√8 = 2, ³√27 = 3, ³√64 = 4, ³√125 = 5", "Side of a cube = ³√Volume"),
            ("Rational Number", "Exact fraction p/q or repeating decimal", "5, -3/4, 0.25, √49"),
            ("Irrational Number", "Non-terminating, non-repeating decimal", "√2, √10, π"),
        ],
        "examples": [
            ("Square Root from Area", "A square tile has area 144 cm².", "Side s = √Area = √144.", "Since 12 × 12 = 144, side = 12 cm."),
            ("Estimating an Irrational Root", "Between which two integers does √30 lie?", "Compare with perfect squares: 25 < 30 < 36.", "√25 < √30 < √36 -> lies between 5 and 6."),
            ("Cube Side Length", "A cube holds 64 cm³ of water.", "Side s = ³√64.", "Since 4³ = 64, each edge is 4 cm."),
        ],
        "pitfalls": [
            "Dividing by 2 instead of taking the square root (writing √16 = 8 instead of 4).",
            "Assuming √9 is irrational — any root of a perfect square simplifies to an exact integer, making it rational.",
        ],
    },
    "MAT7-T2-MG-W4": {
        "hook": "Water tanks, canned goods, and pyramid roofs use 3D volume formulas to measure exact capacity in cm³ or liters.",
        "table": [
            ("Cylinder Volume", "V = πr²h", "Radius r, vertical height h"),
            ("Square Pyramid Volume", "V = (1/3) × s² × h", "1/3 of a prism with same base & h"),
            ("Rectangular Pyramid", "V = (1/3) × l × w × h", "Area of base B = l × w"),
            ("Diameter -> Radius", "r = d ÷ 2", "Always halve diameter before squaring"),
        ],
        "examples": [
            ("Cylinder Volume (Using π ≈ 3.14)", "A cylindrical can has radius 5 cm and height 10 cm.", "Compute V = 3.14 × 5² × 10 = 3.14 × 25 × 10.", "V = 785 cm³."),
            ("Square Pyramid Volume", "A pyramid has base side 6 cm and height 8 cm.", "Base area = 6² = 36; multiply by 1/3 × 8.", "V = (1/3) × 36 × 8 = 12 × 8 = 96 cm³."),
            ("Halving Diameter First", "A cylinder has diameter 8 cm and height 5 cm.", "First find r = 8 ÷ 2 = 4 cm; then V = π(4²)(5).", "V = π × 16 × 5 = 80π cm³."),
        ],
        "pitfalls": [
            "Plugging diameter d directly into πr²h without dividing by 2 first.",
            "Forgetting the (1/3) factor on pyramids, which gives a prism's volume (3× too big).",
        ],
    },
    "MAT7-T2-NA-W5": {
        "hook": "School clubs, survey overlaps, and database filters organize overlapping groups clearly using sets and Venn diagrams.",
        "table": [
            ("Union (A ∪ B)", "In A OR B (or both)", "Combine all elements without duplicates"),
            ("Intersection (A ∩ B)", "In BOTH A AND B", "Middle overlapping region of Venn"),
            ("Complement (A')", "In U, NOT in A", "Elements outside circle A"),
            ("Inclusion-Exclusion", "n(A ∪ B) = n(A) + n(B) - n(A ∩ B)", "Avoids counting overlap twice"),
        ],
        "examples": [
            ("Set Intersection & Union", "A = {1, 2, 3, 4} and B = {3, 4, 5, 6}.", "Find shared items for A ∩ B and combined unique items for A ∪ B.", "A ∩ B = {3, 4}; A ∪ B = {1, 2, 3, 4, 5, 6}."),
            ("Two-Circle Venn Survey", "In 40 students, 22 like Math, 18 like Science, and 6 like both.", "Total liking at least one = 22 + 18 - 6 = 34.", "Students liking neither = 40 - 34 = 6."),
            ("Subset Count Rule", "Set C = {a, b, c} has 3 elements.", "Number of subsets = 2^n.", "2³ = 8 subsets (including {} and {a, b, c})."),
        ],
        "pitfalls": [
            "Adding A + B without subtracting the middle overlap (A ∩ B), which double-counts shared members.",
            "Treating A - B (in A only) as identical to B - A (in B only).",
        ],
    },
    "MAT7-T2-NA-W6": {
        "hook": "Elevators below ground level (-2), Baguio freezing temperatures, sea depth, and bank withdrawals all require integers.",
        "table": [
            ("Opposite of a", "-a", "Opposite of -9 is +9; sum = 0"),
            ("Absolute Value |a|", "Distance from 0 (>= 0)", "|-12| = 12 and |12| = 12"),
            ("Ordering Left to Right", "Left < Right on line", "-8 < -3 < 0 < 5"),
            ("Elevation / Debt", "Below / loss -> negative", "30 m below sea level = -30"),
        ],
        "examples": [
            ("Comparing Negative Integers", "Which is warmer: -4°C or -11°C?", "Farther right on the number line is greater.", "-4 is right of -11, so -4°C > -11°C."),
            ("Real-World Signed Value", "A submarine descends 250 m below sea level, then rises 90 m.", "Start at -250 and move +90 toward 0.", "-250 + 90 = -160 meters (160 m below sea level)."),
            ("Absolute Value Distance", "Find the distance between -7 and +5.", "Subtract coordinates or add distances to 0: |5 - (-7)|.", "7 + 5 = 12 units apart."),
        ],
        "pitfalls": [
            "Thinking -12 > -3 because 12 > 3 (on the negative side, larger magnitude means smaller value).",
            "Giving a negative result for absolute value |-n| (distance is never negative).",
        ],
    },
    "MAT7-T3-NA-W1": {
        "hook": "Balancing bank ledgers and programming formulas correctly demands exact signed integer and GEMDAS precedence rules.",
        "table": [
            ("Add Same Signs", "Add magnitudes, keep sign", "(-6) + (-4) = -10"),
            ("Add Different Signs", "Subtract magnitudes, keep larger", "(-12) + 5 = -7"),
            ("Subtract a - b", "Rewrite as a + (-b)", "8 - (-5) = 8 + 5 = 13"),
            ("Multiply / Divide Signs", "Same -> (+), Different -> (-)", "(-4)(-3) = +12; (-15)÷3 = -5"),
        ],
        "examples": [
            ("Integer Subtraction Rewrite", "Evaluate -7 - (-10).", "Change subtraction of a negative into addition: -7 + 10.", "-7 + 10 = +3."),
            ("GEMDAS Order of Operations", "Evaluate 3 + 4 × (6 - 2)² ÷ 8.", "Grouping (4) -> Exponent (4² = 16) -> Multiply/Divide left-to-right.", "3 + (4 × 16) ÷ 8 = 3 + 64 ÷ 8 = 3 + 8 = 11."),
            ("Product & Quotient Signs", "Evaluate (-24) ÷ 6 × (-2).", "Divide left-to-right first: -24 ÷ 6 = -4; then (-4)(-2).", "+8 (same negative signs multiply to positive)."),
        ],
        "pitfalls": [
            "Doing Addition before Multiplication in 2 + 3 × 4 (must multiply 3 × 4 = 12 first -> 14).",
            "Multiplying two negatives and keeping a negative sign instead of turning it positive.",
        ],
    },
    "MAT7-T3-NA-W2": {
        "hook": "Translating everyday Tagalog/English shopping rules into algebra formulas lets spreadsheets calculate prices automatically.",
        "table": [
            ("Coefficient", "Number multiplying variable", "In -7x², coefficient is -7"),
            ("Constant Term", "Term with no variable", "In 4x + 9, constant is 9"),
            ("Like Terms", "Same variables & exponents", "5x² and -2x² are like terms"),
            ("Evaluate Expression", "Substitute value, apply GEMDAS", "2x + 3 at x=4 -> 2(4)+3 = 11"),
        ],
        "examples": [
            ("Combining Like Terms", "Simplify (5x + 7) + (3x - 2).", "Group x-terms together and constants together.", "(5x + 3x) + (7 - 2) = 8x + 5."),
            ("Translating Word Phrases", "Write 'five less than twice a number n'.", "'Twice n' is 2n; '5 less than' subtracts 5 at the end.", "2n - 5 (NOT 5 - 2n!)."),
            ("Evaluating with Parentheses", "Evaluate 3a² - b when a = 2 and b = 5.", "Substitute cleanly: 3(2)² - 5 = 3(4) - 5.", "12 - 5 = 7."),
        ],
        "pitfalls": [
            "Translating '5 less than x' as 5 - x instead of x - 5.",
            "Combining unlike terms like 3x + 4 into 7x.",
        ],
    },
    "MAT7-T3-DP-W8": {
        "hook": "Scientists express microscopic sizes and cosmic distances cleanly using scientific notation, while weather forecasters report event probabilities.",
        "table": [
            ("Scientific Notation", "a × 10^n where 1 ≤ |a| < 10", "45,000 = 4.5 × 10⁴"),
            ("Small Numbers (< 1)", "Negative exponent 10^-n", "0.0032 = 3.2 × 10⁻³"),
            ("Experimental Probability", "P(E) = Successes ÷ Total Trials", "14 heads in 20 flips = 7/10 = 0.7"),
            ("Formula Rearrangement", "Isolate target letter", "A = lw -> w = A / l"),
        ],
        "examples": [
            ("Large Number to Scientific Notation", "Convert 7,200,000 to scientific notation.", "Move decimal left 6 places so 1 ≤ 7.2 < 10.", "7.2 × 10⁶."),
            ("Small Decimal to Standard Form", "Write 5.4 × 10⁻³ as a decimal.", "Move decimal left 3 places past leading zeros.", "0.0054."),
            ("Experimental Probability Fraction", "A spinner landed on Red 15 times out of 50 spins.", "Divide favorable count by total trials and simplify: 15/50.", "15 ÷ 5 / 50 ÷ 5 = 3/10 (or 30%)."),
        ],
        "pitfalls": [
            "Leaving the front coefficient outside [1, 10), such as 45 × 10³ instead of 4.5 × 10⁴.",
            "Using positive exponents for tiny decimals like 0.002 (must be 2 × 10⁻³).",
        ],
    },
    "MAT8-T1-DP-W1": {
        "hook": "Teachers summarize class quiz performance and households analyze monthly expenses using mean, median, and mode.",
        "table": [
            ("Mean (Average)", "Sum of values ÷ Count", "(10 + 12 + 14) ÷ 3 = 12"),
            ("Median (Middle)", "Center value AFTER sorting", "In 2, 5, 9 -> Median = 5"),
            ("Even Count Median", "Average of two middle values", "In 4, 6, 10, 12 -> (6+10)/2 = 8"),
            ("Mode", "Most frequent value", "Can be none, 1, or bimodal"),
        ],
        "examples": [
            ("Mean with Missing Value", "Four quizzes have scores 80, 85, 90, and x; the mean is 86.", "Total needed = 4 × 86 = 344; sum known = 255.", "x = 344 - 255 = 89."),
            ("Median from Unsorted Data", "Find the median of {18, 7, 25, 10, 12}.", "Sort first: {7, 10, 12, 18, 25}.", "Middle (3rd) value = 12."),
            ("Why Outliers Affect Mean More", "{10, 11, 12, 12, 100} has an extreme outlier 100.", "Mean jumps to 29, whereas median stays 12.", "Median best represents typical skewed values."),
        ],
        "pitfalls": [
            "Picking the middle number of an UNSORTED list as the median.",
            "Assuming the mode is how many times a number repeats instead of the value itself.",
        ],
    },
    "MAT8-T1-NA-W2": {
        "hook": "Combining rectangular floor areas and modeling physics trajectories rely on adding, subtracting, and multiplying polynomials.",
        "table": [
            ("Add / Subtract", "Combine ONLY like terms", "Distribute minus sign to all second terms"),
            ("Product Rule", "x^a · x^b = x^(a+b)", "3x² · 4x³ = 12x⁵"),
            ("FOIL Binomials", "(a+b)(c+d) = ac + ad + bc + bd", "(x+3)(x+5) = x² + 8x + 15"),
            ("Divide by Monomial", "Divide EACH numerator term", "(6x² + 9x) / 3x = 2x + 3"),
        ],
        "examples": [
            ("Subtracting Polynomials", "Simplify (6x² + 4x - 3) - (2x² - 5x + 1).", "Flip all signs in second parentheses: 6x² + 4x - 3 - 2x² + 5x - 1.", "4x² + 9x - 4."),
            ("Multiplying Two Binomials", "Expand (2x - 3)(x + 4).", "2x(x) + 2x(4) - 3(x) - 3(4) = 2x² + 8x - 3x - 12.", "2x² + 5x - 12."),
            ("Monomial Quotient", "Divide (15x⁴ - 10x³ + 5x²) by 5x².", "Divide each term's coefficient and subtract exponent 2.", "3x² - 2x + 1."),
        ],
        "pitfalls": [
            "Forgetting to distribute the minus sign to the 2nd and 3rd terms inside parentheses.",
            "Writing (x + 5)² = x² + 25 and forgetting the middle term +10x.",
        ],
    },
    "MAT8-T1-NA-W5": {
        "hook": "Engineering resistance, work-rate problems, and chemical dilution ratios involve fractions with variables in the denominator.",
        "table": [
            ("Excluded Values", "Set denominator = 0", "In 5/(x - 4), x ≠ 4"),
            ("Simplify", "Factor TOP & BOTTOM first", "Cancel ONLY whole common factors"),
            ("Multiply", "Factor all parts, cancel, multiply", "No common denominator needed"),
            ("Divide (A/B) ÷ (C/D)", "(A/B) × (D/C)", "Multiply by reciprocal of divisor"),
        ],
        "examples": [
            ("Finding Restricted Value", "For what x is (x + 2) / (x² - 9) undefined?", "Factor denominator: (x - 3)(x + 3) = 0.", "Undefined when x = 3 or x = -3."),
            ("Simplifying by Factoring", "Simplify (x² - 16) / (x² + 8x + 16).", "Factor: (x - 4)(x + 4) / (x + 4)²; cancel one (x + 4).", "(x - 4) / (x + 4), x ≠ -4."),
            ("Adding Fractions with Same Bottom", "Compute 3/(x + 2) + 5/(x + 2).", "Keep denominator (x + 2) and add numerators.", "(3 + 5)/(x + 2) = 8/(x + 2)."),
        ],
        "pitfalls": [
            "Canceling single added terms like turning (x + 3)/x into 3 (you can ONLY cancel multiplied factors!).",
            "Flipping the FIRST fraction instead of the SECOND fraction during division.",
        ],
    },
    "MAT8-T1-NA-W7": {
        "hook": "Salary step raises, seating rows in theaters, and GPS grid coordinates combine linear number sequences with the xy-plane.",
        "table": [
            ("Arithmetic nth Term", "a_n = a_1 + (n - 1)d", "Common difference d = a_2 - a_1"),
            ("Quadrant Signs", "Q1(+,+) Q2(-,+) Q3(-,-) Q4(+,-)", "Points on axis belong to NO quadrant"),
            ("Distance Formula", "d = √[(x₂ - x₁)² + (y₂ - y₁)²]", "Derived from Pythagorean Theorem"),
            ("Midpoint Formula", "M = ((x₁ + x₂)/2 , (y₁ + y₂)/2)", "Average of x's, average of y's"),
        ],
        "examples": [
            ("Finding 10th Arithmetic Term", "Find the 10th term of 4, 9, 14, 19, ...", "a_1 = 4, d = 5; substitute n = 10: 4 + (10 - 1)(5).", "4 + 45 = 49."),
            ("Midpoint Between Two Grid Points", "Find the midpoint of A(-2, 5) and B(6, -1).", "Average x's: (-2+6)/2 = 2; average y's: (5-1)/2 = 2.", "Midpoint M = (2, 2)."),
            ("Distance Between Points", "Find distance from P(1, 2) to Q(4, 6).", "dx = 4 - 1 = 3, dy = 6 - 2 = 4 -> √(3² + 4²).", "√(9 + 16) = √25 = 5 units."),
        ],
        "pitfalls": [
            "Using (n)d instead of (n - 1)d when jumping from a_1 to a_n.",
            "Plotting (y, x) backwards instead of horizontal x first, vertical y second.",
        ],
    },
    "MAT8-T2-MG-W1": {
        "hook": "Traffic cones, ice cream cones, spherical water towers, and roof pyramids rely on exact 3D volume ratios.",
        "table": [
            ("Square Pyramid", "V = (1/3)Bh = (1/3)s²h", "Equals 1/3 of a matching prism"),
            ("Cone", "V = (1/3)πr²h", "Equals 1/3 of a matching cylinder"),
            ("Sphere", "V = (4/3)πr³", "Uses radius CUBED (r³)"),
            ("Hemisphere", "V = (2/3)πr³", "Exactly half of a full sphere"),
        ],
        "examples": [
            ("Cone Volume", "A cone has radius 3 cm and height 7 cm.", "Substitute r = 3, h = 7 into (1/3)πr²h -> (1/3)π(9)(7).", "21π cm³ (≈ 65.94 cm³)."),
            ("Sphere Volume", "Find the volume of a sphere with radius 3 cm.", "Use V = (4/3)πr³ = (4/3)π(27).", "36π cm³ (≈ 113.04 cm³)."),
            ("Matching Cylinder vs. Cone", "A cylinder holds 150 cm³. How much does a cone of the same radius and height hold?", "Cone volume = 1/3 × Cylinder volume.", "150 ÷ 3 = 50 cm³."),
        ],
        "pitfalls": [
            "Using r² instead of r³ in the sphere volume formula.",
            "Forgetting to divide by 3 on cones and pyramids.",
        ],
    },
    "MAT8-T2-MG-W3": {
        "hook": "Carpenters check square 90° house corners with 3-4-5 tape measurements, and ladders use right triangles to reach safely.",
        "table": [
            ("Pythagorean Theorem", "a² + b² = c²", "c is ALWAYS the longest hypotenuse"),
            ("Solving for a Leg", "a = √(c² - b²)", "Subtract smaller square from c²"),
            ("Classic Triples", "(3,4,5), (5,12,13), (8,15,17)", "Multiples like (6,8,10) also work"),
            ("Triangle Test", "Compare a² + b² vs. c²", "Equal -> Right; > c² Acute; < c² Obtuse"),
        ],
        "examples": [
            ("Finding Hypotenuse", "Right triangle legs measure 6 cm and 8 cm.", "c² = 6² + 8² = 36 + 64 = 100.", "c = √100 = 10 cm."),
            ("Finding Missing Leg", "A 13 m ladder leans 5 m away from a wall.", "Leg a² = 13² - 5² = 169 - 25 = 144.", "Wall height a = √144 = 12 m."),
            ("Right-Triangle Verification", "Do sides 7, 24, 25 form a right triangle?", "Check 7² + 24² = 49 + 576 = 625 vs 25² = 625.", "625 = 625 -> Yes, right triangle."),
        ],
        "pitfalls": [
            "Adding when looking for a leg (always subtract when c is given: a² = c² - b²).",
            "Forgetting to take the square root at the final step.",
        ],
    },
    "MAT8-T2-MG-W5": {
        "hook": "Bridge truss builders use triangle inequality rules to ensure beams connect cleanly and remain rigid.",
        "table": [
            ("Triangle Side Check", "Short + Medium > Longest", "3, 4, 8 fails because 3 + 4 < 8"),
            ("Range for 3rd Side x", "|a - b| < x < a + b", "Between difference and sum"),
            ("Side-Angle Ordering", "Longest side ↔ Largest angle", "Shortest side ↔ Smallest angle"),
            ("Exterior Angle Rule", "Ext ∠ = Sum of 2 remote interior ∠s", "Exterior ∠ is always > either remote"),
        ],
        "examples": [
            ("Testing Side Triples", "Can lengths 4 cm, 5 cm, and 10 cm form a triangle?", "Add two shorter sides: 4 + 5 = 9.", "Since 9 < 10, they CANNOT close into a triangle."),
            ("Valid Range of Unknown Side", "Two sides are 6 cm and 11 cm. Find the range of side x.", "Lower = 11 - 6 = 5; Upper = 11 + 6 = 17.", "5 cm < x < 17 cm."),
            ("Ordering Angles from Sides", "In △PQR, PQ = 9, QR = 5, PR = 7.", "Order sides: QR(5) < PR(7) < PQ(9); pick opposite vertices.", "Smallest angle is ∠P (opposite QR); largest is ∠R (opposite PQ)."),
        ],
        "pitfalls": [
            "Allowing Short + Medium = Longest (if 3 + 4 = 7, the segments lie completely flat on top of each other).",
            "Confusing opposite angle names (side AB is opposite vertex C, not A or B).",
        ],
    },
    "MAT8-T2-NA-W6": {
        "hook": "Understanding bank interest, sales commissions, and discount markups protects consumers when borrowing or shopping.",
        "table": [
            ("Discount", "Discount = Original × Rate", "Sale = Original - Discount"),
            ("Commission", "Commission = Total Sales × Rate", "Total Pay = Base Salary + Commission"),
            ("Simple Interest", "I = P × r × t", "Final Amount A = P + I"),
            ("Percent Rate Decimal", "r = % ÷ 100; t in years", "6 months = 0.5 years"),
        ],
        "examples": [
            ("Simple Interest Calculation", "Deposit ₱10,000 at 6% simple annual interest for 2 years.", "I = P × r × t = 10,000 × 0.06 × 2.", "Interest = ₱1,200; Total balance = ₱11,200."),
            ("Agent Commission Earnings", "Base salary ₱12,000 + 5% commission on ₱40,000 sales.", "Commission = 0.05 × 40,000 = ₱2,000.", "Total Earnings = ₱12,000 + ₱2,000 = ₱14,000."),
            ("Working Backwards from Sale Price", "A jacket is ₱850 after a 15% discount.", "You paid 85% (100% - 15%): 0.85 × Original = 850.", "Original Price = 850 ÷ 0.85 = ₱1,000."),
        ],
        "pitfalls": [
            "Multiplying interest rate for months directly without dividing months by 12.",
            "Adding 15% of the discounted price instead of dividing by (1 - 0.15) to restore the original price.",
        ],
    },
    "MAT8-T3-NA-W4": {
        "hook": "School canteen budgeting and factory capacity constraints use two-variable inequalities to map all affordable combinations.",
        "table": [
            ("Boundary Line (< or >)", "Dashed line", "Points on line are NOT solutions"),
            ("Boundary Line (≤ or ≥)", "Solid line", "Points on line ARE solutions"),
            ("Solution Check (x, y)", "Plug x & y into inequality", "True statement -> valid solution"),
            ("Shading Side", "Test origin (0, 0) if not on line", "Shade side giving a TRUE test"),
        ],
        "examples": [
            ("Testing an Ordered Pair", "Does (3, 4) satisfy 2x + y > 8?", "Substitute x = 3, y = 4: 2(3) + 4 = 10.", "10 > 8 is True -> Yes, (3, 4) is a solution."),
            ("Choosing Solid vs. Dashed Line", "How do you draw the boundary for y ≤ 3x - 2?", "Check symbol ≤ (includes equality).", "Draw a SOLID line and shade below (y ≤ ...)."),
            ("Budget Constraint Model", "Notebooks cost ₱20 (x) and pens ₱10 (y) with ₱100 budget.", "20x + 10y ≤ 100. Can you buy 4 notebooks and 2 pens?", "20(4) + 10(2) = 100 ≤ 100 -> Yes, exact budget limit."),
        ],
        "pitfalls": [
            "Shading ABOVE instead of flipping the inequality sign when dividing both sides by a negative number.",
            "Using a solid line for strict < or > inequalities.",
        ],
    },
    "MAT8-T3-DP-W6": {
        "hook": "Weather agencies and quality inspectors check variability to tell whether daily rainfall or factory parts stay consistent or swing wildly.",
        "table": [
            ("Range", "Max - Min", "Fastest measure of total spread"),
            ("Mean Absolute Deviation", "Average of |x - Mean|", "Shows average distance from mean"),
            ("Variance (s²)", "Average squared deviations", "Always non-negative"),
            ("Standard Deviation (s)", "√Variance", "0 when ALL data values are identical"),
        ],
        "examples": [
            ("Range of a Data Set", "Temperatures (°C): 24, 31, 27, 19, 33.", "Max = 33, Min = 19.", "Range = 33 - 19 = 14°C."),
            ("Mean Absolute Deviation (MAD)", "Scores: 8, 10, 12, 10 (Mean = 10).", "Deviations from 10: |8-10|=2, |10-10|=0, |12-10|=2, |10-10|=0.", "MAD = (2 + 0 + 2 + 0) ÷ 4 = 1.0."),
            ("Zero Variability Principle", "Five tests all score 90.", "Difference from mean 90 is 0 for every score.", "Range = 0 and Standard Deviation = 0."),
        ],
        "pitfalls": [
            "Leaving signed deviations positive and negative so they cancel out to 0 before averaging (must use |x - Mean| or square them).",
            "Forgetting to take the square root of variance to return to standard deviation.",
        ],
    },
    "MAT8-T3-DP-W8": {
        "hook": "Menu combos, plate numbers, PIN codes, and card draws depend on counting every valid outcome systematically.",
        "table": [
            ("Counting Principle (FCP)", "Total = n₁ × n₂ × ... × n_k", "3 drinks × 4 meals = 12 combos"),
            ("Theoretical Probability", "P(E) = Favorable ÷ Total", "0 ≤ P(E) ≤ 1 always"),
            ("Complement P(not E)", "1 - P(E)", "If P(rain) = 0.3, P(no rain) = 0.7"),
            ("Certain vs. Impossible", "1 vs. 0", "Rolling 7 on 6-die = 0"),
        ],
        "examples": [
            ("Uniform Outfit Combinations", "Choose from 4 shirts, 3 pants, and 2 pairs of shoes.", "Multiply independent choice counts: 4 × 3 × 2.", "24 possible outfit combinations."),
            ("Single Die & Even Outcomes", "Roll a fair 6-sided die. Find P(number ≥ 5).", "Favorable outcomes: {5, 6} (2); Total outcomes: 6.", "P = 2/6 = 1/3."),
            ("Two-Digit PINs Without Repetition", "Form 2-digit codes using digits {1, 2, 3, 4} without repeats.", "4 choices for 1st digit × 3 remaining choices for 2nd.", "4 × 3 = 12 codes."),
        ],
        "pitfalls": [
            "Adding choices (4 + 3 = 7) instead of multiplying (4 × 3 = 12) in sequential stages.",
            "Reporting a probability > 1 or < 0.",
        ],
    },
    "MAT9-T1-MG-W1": {
        "hook": "Architects and surveyors bisect angles and construct exact 90° corners on the ground using only ropes/compasses and straightedges.",
        "table": [
            ("Midpoint / Bisector", "Equal halves: AM = MB", "Total AB = 2 × AM"),
            ("Perpendicular Bisector", "90° angle + passes midpoint", "Equidistant to both endpoints"),
            ("Angle Bisector", "Splits ∠ABC into two equal ∠s", "Set m∠1 = m∠2"),
            ("Compass Only Rule", "Keep compass radius fixed", "Arcs transfer equal lengths"),
        ],
        "examples": [
            ("Segment Bisector Equation", "M is the midpoint of AB. AM = 3x + 2 and MB = 17.", "Set equal: 3x + 2 = 17 -> 3x = 15.", "x = 5; Total length AB = 17 + 17 = 34."),
            ("Angle Bisector Solve", "Ray BD bisects ∠ABC. If m∠ABD = 28°, find m∠ABC.", "Both halves measure 28°.", "m∠ABC = 2 × 28° = 56°."),
            ("Equidistant Property", "Point P sits on the perpendicular bisector of XY. PX = 14 cm.", "All points on a perpendicular bisector are equidistant from endpoints.", "PY = 14 cm."),
        ],
        "pitfalls": [
            "Treating a segment bisector as always perpendicular (only a PERPENDICULAR bisector guarantees 90°).",
            "Changing the compass width mid-construction when copying a segment or bisecting an angle.",
        ],
    },
    "MAT9-T1-NA-W5": {
        "hook": "Jeepney fare tables, Vending Machine item codes, and Sensor Readings depend on clean one-output-per-input function mappings.",
        "table": [
            ("Domain vs. Range", "Domain = {x inputs}, Range = {y outputs}", "List unique values cleanly"),
            ("Function Rule", "Every input x maps to ONE output y", "No repeated x with different y's"),
            ("Vertical Line Test", "Any vertical line hits graph ≤ 1 time", "2+ hits -> NOT a function"),
            ("Evaluating f(a)", "Replace every x with a", "f(x) = 3x - 2 -> f(4) = 10"),
        ],
        "examples": [
            ("Testing Relation Sets", "Is {(1, 4), (2, 5), (1, 7)} a function?", "Check x-values: input x = 1 outputs BOTH 4 and 7.", "Not a function because input 1 has two different outputs."),
            ("Domain from Fraction Denominator", "Find the domain restriction of f(x) = 1 / (x - 6).", "Denominator cannot equal zero: x - 6 = 0 -> x = 6.", "Domain: all real numbers except x = 6."),
            ("Function Composition / Evaluation", "Given f(x) = x² - 3x, find f(-2).", "Substitute carefully: (-2)² - 3(-2) = 4 + 6.", "f(-2) = 10."),
        ],
        "pitfalls": [
            "Rejecting a relation just because two different x's share the SAME y (like (-2, 4) and (2, 4)) — that IS still a function!",
            "Forgetting parentheses when squaring negative inputs like (-2)² = +4.",
        ],
    },
    "MAT9-T1-NA-W7": {
        "hook": "Jeepney fares, electricity tiers (lifeline vs. regular kWh rates), and mobile data promos are real-world piecewise linear functions.",
        "table": [
            ("Linear Function Form", "f(x) = mx + b", "Slope m = rate per unit; b = base fee"),
            ("Slope from Two Points", "m = (y₂ - y₁)/(x₂ - x₁)", "Constant rate across domain"),
            ("Piecewise Rule", "Check WHICH interval holds x", "Apply ONLY that branch's formula"),
            ("Zero of Function", "Solve f(x) = 0", "x-intercept where output hits 0"),
        ],
        "examples": [
            ("Jeepney Piecewise Fare", "Fare is ₱13 for first 4 km, plus ₱2 per km beyond 4 km. Find fare for 7 km.", "7 > 4 -> use branch 13 + 2(x - 4) = 13 + 2(3).", "₱13 + ₱6 = ₱19."),
            ("Linear Function from Rate & Fee", "Tutor charges ₱200 setup + ₱150/hour. Find cost for 3 hours.", "C(x) = 150x + 200 -> C(3) = 150(3) + 200.", "₱650."),
            ("Finding Function Zero", "Find the zero of f(x) = 4x - 20.", "Set 4x - 20 = 0 -> 4x = 20.", "x = 5."),
        ],
        "pitfalls": [
            "Evaluating ALL branches of a piecewise function instead of only the branch whose domain matches x.",
            "Multiplying the extra-km rate by total km x instead of excess km (x - 4).",
        ],
    },
    "MAT9-T2-MG-W3": {
        "hook": "Kite flyers, roof gables, and tapered bridge trusses depend on exact trapezoid median and kite diagonal symmetry.",
        "table": [
            ("Trapezoid Midsegment", "Median = (b₁ + b₂) ÷ 2", "Parallel to both bases"),
            ("Isosceles Trapezoid", "Legs equal; base angles equal; diagonals equal", "Opposite angles supplementary (180°)"),
            ("Kite Angles", "ONE pair of opposite angles congruent", "Angles between unequal sides match"),
            ("Kite Area & Diagonals", "Diagonals are perpendicular (90°); Area = ½ d₁ d₂", "Main diagonal bisects cross diagonal"),
        ],
        "examples": [
            ("Trapezoid Median Length", "Bases measure 14 cm and 22 cm. Find the midsegment.", "Average the bases: (14 + 22) ÷ 2 = 36 ÷ 2.", "Median = 18 cm."),
            ("Missing Base from Median", "One base is 10 cm and the median is 15 cm. Find the other base.", "Set (10 + b₂)/2 = 15 -> 10 + b₂ = 30.", "b₂ = 20 cm."),
            ("Kite Area from Diagonals", "A kite has diagonals 12 cm and 18 cm.", "Area = ½ × 12 × 18 = 6 × 18.", "108 cm²."),
        ],
        "pitfalls": [
            "Assuming BOTH pairs of opposite angles in a kite are equal (only the vertex angles between unequal sides are equal).",
            "Forgetting to multiply median × 2 when solving for a missing trapezoid base.",
        ],
    },
    "MAT9-T2-MG-W5": {
        "hook": "Bridge engineers stamp identical steel triangles so loads distribute evenly—verified without measuring all six parts.",
        "table": [
            ("SSS / SAS", "3 sides / 2 sides + INCLUDED angle", "Angle must sit BETWEEN the two sides"),
            ("ASA / AAS", "2 angles + included or non-included side", "Side order determines ASA vs AAS"),
            ("HL (Right Triangles Only)", "Hypotenuse + 1 Leg", "Requires a confirmed 90° angle"),
            ("Invalid Patterns", "AAA and SSA NEVER prove congruence", "AAA gives similarity only"),
        ],
        "examples": [
            ("CPCTC Corresponding Parts", "Given △ABC ≅ △XYZ, AB = 8, BC = 6, ∠B = 50°.", "Match letter order: 1st-2nd AB=XY, 2nd-3rd BC=YZ, middle ∠B=∠Y.", "XY = 8, YZ = 6, ∠Y = 50°."),
            ("Identifying Included Angle for SAS", "Triangle shows side PQ, side QR, and angle ∠Q.", "Vertex Q joins sides PQ and QR, so ∠Q is included.", "SAS congruence holds."),
            ("Why SSA Fails", "Two sides and a non-included angle match.", "Swinging the opposite side can create two different triangles.", "Insufficient — cannot prove congruence."),
        ],
        "pitfalls": [
            "Mismatching vertex order in △ABC ≅ △DEF (order determines which corners correspond!).",
            "Claiming SSA or AAA as congruence postulates.",
        ],
    },
    "MAT9-T3-MG-W1": {
        "hook": "Map scales, camera zoom, blueprints, and shadow-height surveying rely on similar triangles.",
        "table": [
            ("Similarity Criteria", "AA~, SAS~, SSS~", "AA~ needs ONLY two matching angles"),
            ("Scale Factor k", "k = New Side ÷ Original Side", "All matching side ratios equal k"),
            ("Perimeter Ratio", "Same as scale factor k", "k = 3 -> Perimeter × 3"),
            ("Area Ratio", "Equals k²", "k = 3 -> Area × 9"),
        ],
        "examples": [
            ("Shadow-Height Proportion", "A 1.5 m student casts a 2 m shadow; a tree casts a 12 m shadow.", "Set proportion: Tree / 12 = 1.5 / 2.", "Tree = 12 × 0.75 = 9 meters tall."),
            ("Solving Missing Side with Scale k", "△ABC ~ △DEF with AB = 6, DE = 15, and BC = 8. Find EF.", "Scale factor k = 15/6 = 2.5 -> EF = 8 × 2.5.", "EF = 20."),
            ("Area Scaling Trap", "Similar triangles have side ratio 1 : 4.", "Square side ratio for area: (1/4)² = 1/16.", "Larger triangle area is 16× the smaller."),
        ],
        "pitfalls": [
            "Adding side difference (+9) instead of multiplying by scale factor (×2.5) on similar figures.",
            "Setting Area ratio equal to k instead of k².",
        ],
    },
    "MAT9-T3-NA-W3": {
        "hook": "Travel speed vs. time (inverse), earnings vs. hours worked (direct), and cylinder volume vs. radius² & height (joint) follow variation laws.",
        "table": [
            ("Direct Variation", "y = kx", "Both rise together; k = y ÷ x"),
            ("Inverse Variation", "y = k / x", "One rises as other falls; k = x · y"),
            ("Joint Variation", "z = kxy", "Varies directly with product xy"),
            ("Combined Variation", "z = kx / y", "Direct numerator, inverse denominator"),
        ],
        "examples": [
            ("Direct Variation Formula", "y varies directly as x. When x = 4, y = 24. Find y when x = 7.", "Find k = 24 ÷ 4 = 6; then y = 6(7).", "y = 42."),
            ("Inverse Work-Time Model", "4 painters finish a wall in 6 hours. How long for 8 painters?", "Constant k = 4 × 6 = 24 worker-hours; divide by 8.", "24 ÷ 8 = 3 hours."),
            ("Joint Variation Solve", "z varies jointly as x and y. If z = 30 when x = 2, y = 3, find z when x = 4, y = 5.", "k = 30 ÷ (2 × 3) = 5 -> z = 5(4)(5).", "z = 100."),
        ],
        "pitfalls": [
            "Treating an inverse worker problem directly (saying 8 painters take 12 hours instead of 3 hours).",
            "Forgetting to compute the constant k before substituting new values.",
        ],
    },
    "MAT9-T3-MG-W4": {
        "hook": "A-frame roof horizontal braces and slanted street parallels rely on the Triangle Midline Theorem and Triangle Proportionality Theorem.",
        "table": [
            ("Midline Theorem", "Midsegment MN = ½ AC and MN || AC", "Joins midpoints of two sides"),
            ("Basic Proportionality", "Line || to base splits sides proportionally", "AD / DB = AE / EC"),
            ("Pythagorean Converse", "Compare a² + b² vs. c²", "Equal confirms 90° right triangle"),
            ("Right-Triangle Altitude", "h² = p · q on hypotenuse", "Geometric mean theorem"),
        ],
        "examples": [
            ("Midsegment Length", "Points M and N bisect two sides of a triangle whose 3rd base measures 26 cm.", "Midsegment = ½ Base.", "MN = ½(26) = 13 cm."),
            ("Solving Algebraic Midsegment", "MN = 2x + 3 and base AC = 22. Find x.", "Set 2x + 3 = ½(22) = 11 -> 2x = 8.", "x = 4."),
            ("Side-Splitter Proportion", "A line parallel to base splits left side into 4 and 6, and right side into 6 and y.", "4 / 6 = 6 / y -> 4y = 36.", "y = 9."),
        ],
        "pitfalls": [
            "Setting Midsegment = Base instead of Midsegment = ½ Base.",
            "Comparing a short top piece directly to the WHOLE side on only one side of the proportion.",
        ],
    },
    "MAT9-T3-DP-W8": {
        "hook": "Quality control analysts and census reports compare spread, percentiles, and normal vs. skewed distributions to interpret real populations.",
        "table": [
            ("Normal Distribution", "Symmetric bell curve: Mean = Median = Mode", "68% within ±1 SD"),
            ("Skewed Right", "Tail pulls Mean > Median", "Caused by a few very high outliers"),
            ("Standard Deviation (SD)", "Measures consistency around Mean", "Smaller SD = tighter cluster"),
            ("Comparing Classes", "Higher Mean + Lower SD = stronger & steadier", "Check BOTH center & spread"),
        ],
        "examples": [
            ("Comparing Two Class Sections", "Section A: Mean 82, SD 3. Section B: Mean 82, SD 11.", "Means match, so compare SD.", "Section A is much more consistent (tighter around 82)."),
            ("Effect of Shifting Every Score", "Add +5 bonus points to every student's score.", "Mean & Median both increase by +5; Range & SD stay unchanged.", "Spread does NOT change under uniform addition."),
            ("Identifying Outlier Impact", "Dataset {10, 12, 13, 14, 95}. Which center metric resists 95?", "Median (13) stays accurate; Mean jumps to 28.8.", "Use Median for skewed data."),
        ],
        "pitfalls": [
            "Assuming a higher Range always means a higher Mean.",
            "Thinking adding +5 to every value increases Standard Deviation (distance between points stays identical).",
        ],
    },
    "MAT9-T3-DP-W9": {
        "hook": "Board games, weather forecasts, and medical screening accuracy calculate combined probabilities across two or more events.",
        "table": [
            ("Mutually Exclusive (Disjoint)", "P(A ∩ B) = 0", "P(A ∪ B) = P(A) + P(B)"),
            ("Overlapping Events", "P(A ∩ B) > 0", "P(A ∪ B) = P(A) + P(B) - P(A ∩ B)"),
            ("Independent Events", "1st does NOT affect 2nd (with replacement)", "P(A and B) = P(A) × P(B)"),
            ("Dependent Events", "Without replacement changes denominator", "P(A and B) = P(A) × P(B | A)"),
        ],
        "examples": [
            ("Independent Coin + Die", "Flip Heads AND roll a 6.", "P(H) = 1/2, P(6) = 1/6; multiply.", "1/2 × 1/6 = 1/12."),
            ("Dependent Marbles (No Replacement)", "Bag has 3 red and 5 blue marbles (8 total). Draw 2 red without replacement.", "1st red: 3/8; 2nd red (7 left, 2 red): 2/7.", "3/8 × 2/7 = 6/56 = 3/28."),
            ("Overlapping Card Event", "Draw a Red card (26/52) OR a King (4/52) from 52 cards.", "2 Red Kings overlap (2/52) -> (26 + 4 - 2)/52.", "28/52 = 7/13."),
        ],
        "pitfalls": [
            "Keeping the denominator 8 on the second draw when a marble was NOT put back.",
            "Adding independent probabilities instead of multiplying them for 'A AND B'.",
        ],
    },
    "MAT10-T1-MG-W1": {
        "hook": "Land surveyors measure irregular triangle lots across rivers and hills using the Laws of Sines and Cosines without needing a 90° corner.",
        "table": [
            ("Law of Sines", "a/sin A = b/sin B = c/sin C", "Best for AAS, ASA, or SSA"),
            ("Law of Cosines (Side)", "c² = a² + b² - 2ab cos C", "Best for SAS (2 sides + included ∠)"),
            ("Law of Cosines (Angle)", "cos C = (a² + b² - c²)/(2ab)", "Best for SSS (all 3 sides given)"),
            ("Triangle Area (SAS)", "Area = ½ ab sin C", "Works for ANY triangle"),
        ],
        "examples": [
            ("Law of Sines (ASA)", "In △ABC, ∠A = 30°, ∠B = 45°, and a = 10. Find b.", "10 / sin 30° = b / sin 45°; sin 30° = 0.5 -> ratio = 20.", "b = 20 × (√2/2) = 10√2 ≈ 14.14."),
            ("Law of Cosines (SAS)", "Sides a = 5, b = 8, and included ∠C = 60°. Find c.", "c² = 5² + 8² - 2(5)(8) cos 60° = 25 + 64 - 80(0.5) = 49.", "c = √49 = 7."),
            ("SAS Area Shortcut", "Sides 6 cm and 10 cm enclose a 30° angle.", "Area = ½(6)(10) sin 30° = 30 × 0.5.", "15 cm²."),
        ],
        "pitfalls": [
            "Using SOH-CAH-TOA (sin = Opp/Hyp) on a non-right oblique triangle.",
            "Forgetting that cos 120° is NEGATIVE (obtuse angles increase c² in Law of Cosines!).",
        ],
    },
    "MAT10-T1-MG-W3": {
        "hook": "Video game sprites, animation loops, and architectural symmetry use rigid coordinate transformations that preserve exact size and shape.",
        "table": [
            ("Translation (+a, +b)", "(x, y) → (x + a, y + b)", "Slides shape; keeps size & orientation"),
            ("Reflect Across x-axis", "(x, y) → (x, -y)", "Flips vertically (negates y)"),
            ("Reflect Across y-axis", "(x, y) → (-x, y)", "Flips horizontally (negates x)"),
            ("Rotate 90° CCW / 180°", "(-y, x) / (-x, -y)", "Turns around origin (0, 0)"),
        ],
        "examples": [
            ("Translation Shift", "Translate P(3, -2) right 4 units and up 5 units.", "(3 + 4, -2 + 5).", "P'(7, 3)."),
            ("Reflection Across x-axis", "Reflect Q(-4, 6) across the x-axis.", "Keep x = -4, negate y -> -6.", "Q'(-4, -6)."),
            ("180° Origin Rotation", "Rotate R(2, 5) by 180° about the origin.", "Negate both coordinates: (-2, -5).", "R'(-2, -5)."),
        ],
        "pitfalls": [
            "Negating x instead of y when reflecting across the x-axis.",
            "Confusing clockwise and counterclockwise signs on 90° rotations.",
        ],
    },
    "MAT10-T1-NA-W5": {
        "hook": "Business profit thresholds ('revenue > break-even cost') and safe projectile height ranges solve quadratic inequalities.",
        "table": [
            ("Find Critical Roots", "Factor or use Quadratic Formula", "(x - 2)(x - 5) = 0 -> x = 2, 5"),
            ("< 0 (Below Axis)", "Inside interval (for a > 0)", "2 < x < 5"),
            ("> 0 (Above Axis)", "Outside outer rays (for a > 0)", "x < 2 OR x > 5"),
            ("≤ / ≥ vs. < / >", "Closed brackets [ ] vs. Open ( )", "Boundary roots included or excluded"),
        ],
        "examples": [
            ("Solve Inside Interval", "Solve x² - 5x + 6 < 0.", "Factor: (x - 2)(x - 3) < 0; roots 2 and 3. Test x = 2.5 -> (+)(-) < 0.", "Solution: 2 < x < 3 (open interval (2, 3))."),
            ("Solve Outside Rays", "Solve x² - 9 ≥ 0.", "Roots x = -3 and x = 3; upward parabola is ≥ 0 outside.", "x ≤ -3 or x ≥ 3."),
            ("Projectile Height Duration", "Ball height h = -t² + 6t. When is h > 5?", "-t² + 6t > 5 -> t² - 6t + 5 < 0 -> (t - 1)(t - 5) < 0.", "Between 1 s and 5 s (for 4 seconds total)."),
        ],
        "pitfalls": [
            "Writing 'x < 2 AND x < 3' instead of checking signs across all three intervals.",
            "Forgetting to reverse the inequality sign if multiplying through by -1.",
        ],
    },
    "MAT10-T1-NA-W6": {
        "hook": "Quality control tolerances ('weight within ±2 grams of 500 g') express acceptable error ranges with absolute value inequalities.",
        "table": [
            ("|X| = c (c ≥ 0)", "Two branches: X = c OR X = -c", "|x - 3| = 5 -> x = 8 or -2"),
            ("|X| = negative", "No real solution", "Distance is never < 0"),
            ("|X| < c (Less ThAND)", "-c < X < c (between)", "Within c units of zero"),
            ("|X| > c (GreatOR)", "X < -c OR X > c (outside)", "Farther than c units from zero"),
        ],
        "examples": [
            ("Two-Case Equation", "Solve |2x - 1| = 7.", "Case 1: 2x - 1 = 7 -> x = 4; Case 2: 2x - 1 = -7 -> x = -3.", "Solutions: x = 4 and x = -3."),
            ("Isolate Bars First!", "Solve |x + 2| + 5 = 9.", "Subtract 5 first: |x + 2| = 4 -> x + 2 = ±4.", "x = 2 or x = -6."),
            ("Less-Than Tolerance Band", "Solve |x - 5| ≤ 3.", "Write compound band: -3 ≤ x - 5 ≤ 3; add 5 everywhere.", "2 ≤ x ≤ 8."),
        ],
        "pitfalls": [
            "Dropping the bars to only solve +c and missing the second negative solution -c.",
            "Splitting |x| + 5 = 9 BEFORE isolating |x| = 4.",
        ],
    },
    "MAT10-T1-DP-W9": {
        "hook": "Medical researchers and economists plot scatter data with trend lines to check whether two variables rise together or move apart.",
        "table": [
            ("Positive Correlation", "Slope > 0 (r close to +1)", "Hours studied ↑ as quiz score ↑"),
            ("Negative Correlation", "Slope < 0 (r close to -1)", "Speed ↑ as travel time ↓"),
            ("No Correlation", "Random cloud (r ≈ 0)", "Shoe size vs. Math grade"),
            ("Line of Best Fit", "y = mx + b estimates values", "Correlation ≠ automatic causation"),
        ],
        "examples": [
            ("Reading Correlation Direction", "Absences go up while test scores drop steadily.", "One rises as the other falls.", "Negative linear correlation."),
            ("Trend Line Prediction", "A study-time trend line follows y = 8x + 52 (x = hours). Predict score at x = 4.", "Substitute x = 4: y = 8(4) + 52.", "Predicted score = 84."),
            ("Spotting an Outlier", "Most points cluster tightly near y = 2x, except (5, 35).", "Point (5, 35) lies far above the line pattern.", "Identified as a scatter outlier."),
        ],
        "pitfalls": [
            "Claiming strong correlation proves direct cause-and-effect without controlled testing.",
            "Drawing a trend line through only the first and last points instead of balancing all points.",
        ],
    },
    "MAT10-T2-NA-W1": {
        "hook": "Power equations (x⁴) and fractional expressions frequently disguise themselves as ordinary quadratics once you apply a clean u-substitution.",
        "table": [
            ("Biquadratic Substitution", "Let u = x² -> au² + bu + c = 0", "Then solve x² = u -> x = ±√u"),
            ("Rational Fraction -> Quad", "Multiply both sides by LCD", "Always check LCD ≠ 0!"),
            ("Extraneous Root Check", "Plug back into ORIGINAL equation", "Reject roots giving 0 denominator"),
            ("Radical / Square-Root Form", "Let u = √x (requires u ≥ 0)", "x = u²"),
        ],
        "examples": [
            ("u-Substitution on x⁴", "Solve x⁴ - 13x² + 36 = 0.", "Let u = x² -> u² - 13u + 36 = 0 -> (u - 4)(u - 9) = 0 -> u = 4, 9.", "x² = 4 or 9 -> x = ±2, ±3 (4 real roots)."),
            ("Clearing Fractions to Quadratic", "Solve x + 6/x = 5 (x ≠ 0).", "Multiply by x: x² + 6 = 5x -> x² - 5x + 6 = 0 -> (x-2)(x-3)=0.", "x = 2 or x = 3 (both nonzero -> valid)."),
            ("Discarding Negative u for x²", "u² + u - 6 = 0 gives u = 2 or u = -3 (where u = x²).", "x² = 2 -> ±√2; x² = -3 has NO real roots.", "Only ±√2 are real solutions."),
        ],
        "pitfalls": [
            "Stopping at u = 4 and forgetting to solve x² = 4 for x = ±2!",
            "Keeping an extraneous root that causes division by zero in the original equation.",
        ],
    },
    "MAT10-T2-NA-W5": {
        "hook": "Fountains, parabolic satellite dishes, and basketball arcs are reconstructed mathematically once you know their vertex or roots.",
        "table": [
            ("Vertex Form", "y = a(x - h)² + k", "Vertex at (h, k); solve for a via 2nd point"),
            ("Factored / Root Form", "y = a(x - r₁)(x - r₂)", "Use when x-intercepts r₁, r₂ are given"),
            ("2nd Differences Test", "Constant Δ²y implies quadratic", "Constant Δ¹y would be linear"),
            ("Sign Flip in (x - h)", "Vertex (3, 4) -> (x - 3)² + 4", "Vertex (-3, 4) -> (x + 3)² + 4"),
        ],
        "examples": [
            ("From Vertex + Point", "Vertex is (2, 3) and parabola passes through (4, 11). Find equation.", "y = a(x - 2)² + 3 -> 11 = a(4 - 2)² + 3 -> 8 = 4a -> a = 2.", "y = 2(x - 2)² + 3."),
            ("From Two Roots + y-Intercept", "Roots at x = 1 and x = 5, passing through (0, 10).", "10 = a(0 - 1)(0 - 5) = 5a -> a = 2.", "y = 2(x - 1)(x - 5) = 2x² - 12x + 10."),
            ("Table 2nd Differences Check", "y values for x=0,1,2,3 are 1, 4, 9, 16.", "1st diffs: 3, 5, 7. 2nd diffs: +2, +2 (constant!).", "Constant 2nd difference confirms quadratic y = (x+1)²."),
        ],
        "pitfalls": [
            "Assuming a = 1 automatically instead of plugging in the extra point to solve for a.",
            "Writing (x + h)² when h is positive.",
        ],
    },
    "MAT10-T2-MG-W8": {
        "hook": "Wi-Fi router range maps, cell-tower coverage zones, and storm-signal radius rings use circle equations on coordinate grids.",
        "table": [
            ("Standard Circle Form", "(x - h)² + (y - k)² = r²", "Center (h, k), Radius r"),
            ("Centered at Origin", "x² + y² = r²", "Center (0, 0)"),
            ("Complete the Square", "Group x's & y's; add (b/2)² to both sides", "Converts General → Standard Form"),
            ("Point Inside / On / Outside", "Compare d² vs. r²", "< Inside, = On, > Outside"),
        ],
        "examples": [
            ("Reading Center & Radius", "Find center and radius of (x + 4)² + (y - 3)² = 25.", "Rewrite (x - (-4))² + (y - 3)² = 5².", "Center (-4, 3), Radius r = 5."),
            ("Converting by Completing the Square", "Find radius of x² - 6x + y² + 4y = 12.", "(x² - 6x + 9) + (y² + 4y + 4) = 12 + 9 + 4 = 25.", "(x - 3)² + (y + 2)² = 25 -> Center (3, -2), r = 5."),
            ("Wi-Fi Coverage Check", "Router at (0, 0) has radius 10. Is desk (6, 8) in range?", "6² + 8² = 36 + 64 = 100 = 10².", "Yes, right on the 10-unit boundary!"),
        ],
        "pitfalls": [
            "Forgetting to flip signs of h and k when reading center from (x + 4)² + (y - 3)².",
            "Reading r² directly as the radius (writing r = 25 instead of r = √25 = 5).",
        ],
    },
    "MAT10-T3-NA-W1": {
        "hook": "Savings accounts, cooperative dividends, loans, and car depreciation grow or decay exponentially under compounding.",
        "table": [
            ("Simple Growth", "A = P(1 + rt)", "Interest only on original P"),
            ("Compound Annual", "A = P(1 + r)^t", "Interest reinvested yearly"),
            ("Compound n Times/Yr", "A = P(1 + r/n)^(nt)", "Quarterly: n = 4; Monthly: n = 12"),
            ("Compound Interest Earned", "CI = A - P", "Total future value minus principal"),
        ],
        "examples": [
            ("Annual Compound Growth", "Invest ₱1,000 at 10% compounded annually for 2 years.", "A = 1,000(1 + 0.10)² = 1,000(1.21).", "A = ₱1,210 (Interest = ₱210 vs. ₱200 simple)."),
            ("Semi-Annual Compounding", "P = ₱5,000, r = 8% compounded semi-annually (n=2) for 1 year.", "Rate/period = 8%/2 = 4% (0.04); periods = 2.", "A = 5,000(1.04)² = 5,000(1.0816) = ₱5,408."),
            ("Effective Time Doubling", "Rule of 72 estimate at 6% compound interest.", "72 ÷ 6.", "Roughly 12 years to double principal."),
        ],
        "pitfalls": [
            "Forgetting to divide r by n when multiplying t by n for semi-annual/quarterly compounding.",
            "Confusing total maturity amount A with interest earned (I = A - P).",
        ],
    },
    "MAT10-T3-MG-W4": {
        "hook": "Bridge arches, Ferris wheel spoke angles, and optical lenses apply central and inscribed angle theorems on circles.",
        "table": [
            ("Central Angle", "∠AOB = Intercepted Arc AB", "Vertex sits at circle center O"),
            ("Inscribed Angle", "∠ACB = ½ Intercepted Arc AB", "Vertex sits ON the circle edge"),
            ("Thales' Semicircle Rule", "Inscribed ∠ facing diameter = 90°", "Intercepts a 180° semicircle"),
            ("Inscribed Quadrilateral", "Opposite angles sum to 180°", "∠A + ∠C = 180°"),
        ],
        "examples": [
            ("Central vs. Inscribed Angle", "Arc PQ measures 110°. Find the inscribed angle ∠PRQ facing PQ.", "Inscribed angle = ½ × 110°.", "55°."),
            ("Finding Arc from Inscribed Angle", "Inscribed angle ∠XYZ = 42°. Find intercepted arc XZ.", "Arc = 2 × Inscribed Angle = 2 × 42°.", "84°."),
            ("Right Angle in Semicircle", "Triangle ABC has vertices on circle with side AC as diameter.", "Diameter cuts 180° semicircle -> ∠B = ½(180°).", "m∠B = 90°."),
        ],
        "pitfalls": [
            "Multiplying by 2 instead of dividing by 2 when going from Arc → Inscribed Angle.",
            "Confusing central angles (equal to arc) with inscribed angles (half of arc).",
        ],
    },
    "MAT10-T3-MG-W6": {
        "hook": "Satellites viewing Earth's horizon, bicycle chain tangents, and circular tunnel spans solve chord-secant-tangent segment equations.",
        "table": [
            ("Two Intersecting Chords", "AE · EB = CE · ED", "Inside-circle segment products match"),
            ("Congruent Tangents", "PA = PB from external P", "Tangent ⊥ radius at contact point"),
            ("Two Secants Power Rule", "PB · PA = PD · PC", "Outer segment × WHOLE secant"),
            ("Tangent-Secant Rule", "PT² = PB · PA", "(Tangent)² = Outer × Whole"),
        ],
        "examples": [
            ("Intersecting Chords", "Chords AB & CD cross at E. AE = 4, EB = 9, CE = 6. Find ED.", "4 × 9 = 6 × ED -> 36 = 6 ED.", "ED = 6."),
            ("Tangent-Secant Length", "Tangent PT meets secant PBA outside. PB = 4, BA = 12 (whole PA = 16). Find PT.", "PT² = 4 × 16 = 64.", "PT = √64 = 8."),
            ("Exterior Secant Angle", "Two secants intercept far arc 140° and near arc 50°.", "Exterior angle = ½(Far - Near) = ½(140° - 50°).", "45°."),
        ],
        "pitfalls": [
            "Multiplying Outer × Inner Chord instead of Outer × WHOLE Secant (Outer + Inner).",
            "Forgetting to take the square root of PT².",
        ],
    },
    "MAT10-T3-MG-W8": {
        "hook": "Pizza slice sizing, windshield wiper sweep areas, and curved garden borders calculate exact areas of circular sectors and segments.",
        "table": [
            ("Sector Area", "A_sector = (θ / 360°) × πr²", "Slice bounded by 2 radii & arc"),
            ("Arc Length", "L = (θ / 360°) × 2πr", "Fraction of full circumference"),
            ("Circular Segment", "A_segment = A_sector - A_triangle", "Region cut off by a chord"),
            ("Triangle inside 90° Sector", "A_triangle = ½ r²", "Right legs are both radius r"),
        ],
        "examples": [
            ("Pizza Sector Area", "Radius r = 6 cm, central angle θ = 60°. Find sector area.", "(60/360) × π(6²) = (1/6) × 36π.", "6π cm² (≈ 18.84 cm²)."),
            ("Circular Segment Area", "90° sector of radius 10 cm (π ≈ 3.14). Find chord segment area.", "Sector = ¼(3.14)(100) = 78.5; Triangle = ½(10)(10) = 50.", "Segment = 78.5 - 50 = 28.5 cm²."),
            ("Quarter-Circle Shortcut", "θ = 90° and r = 8 cm.", "90/360 = ¼ -> ¼ × 64π.", "16π cm²."),
        ],
        "pitfalls": [
            "Confusing sector (wedge to center) with segment (slice cut off by chord).",
            "Using diameter instead of radius in πr².",
        ],
    },
}

# Fallback rich guides for the 14 core showcase codes (mainly used by Expansion Slots 2-5)
SHOWCASE_TOPIC_GUIDES: dict[str, dict] = {
    "MAT7-T1-MG-W2": {
        "hook": "Road intersections, window grilles, and railway tracks illustrate complementary, supplementary, vertical, and transversal angle pairs every day.",
        "table": [
            ("Complementary / Supplementary", "Sum = 90° / Sum = 180°", "Linear pairs always sum to 180°"),
            ("Vertical Angles", "Congruent (equal)", "Opposite corners at any X intersection"),
            ("Corresponding / Alt. Int. / Alt. Ext.", "Congruent when m || n", "Use = to set up algebraic equations"),
            ("Same-Side Int. / Same-Side Ext.", "Supplementary (Sum = 180°)", "Use + ... = 180 to solve"),
        ],
        "examples": [
            ("Linear Pair & Vertical Angles", "At an intersection, ∠1 = 68°. Find adjacent linear pair ∠2 and vertical ∠3.", "∠2 = 180° - 68°; ∠3 = ∠1.", "∠2 = 112°, ∠3 = 68°."),
            ("Algebra on Congruent Alternate Interior Angles", "Parallel lines give alternate interior angles (3x - 5)° and 85°.", "Set equal: 3x - 5 = 85 -> 3x = 90.", "x = 30."),
            ("Same-Side Interior Equation", "Co-interior angles measure 2x° and (x + 30)°.", "Sum to 180°: 2x + x + 30 = 180 -> 3x = 150.", "x = 50 -> angles 100° and 80°."),
        ],
        "pitfalls": [
            "Setting same-side interior angles equal instead of summing them to 180°.",
            "Solving for x cleanly, then forgetting to plug x back in when the question asks for the angle measure itself.",
        ],
    },
    "MAT7-T1-NA-W7": {
        "hook": "Cooking recipes, carpentry fractions, and peso change calculations all rely on operations across rational numbers.",
        "table": [
            ("Add / Subtract Fractions", "Convert to LCD first", "1/3 + 1/4 = 4/12 + 3/12 = 7/12"),
            ("Multiply Fractions", "Top × Top, Bottom × Bottom", "(2/3)(9/4) = 18/12 = 3/2"),
            ("Divide Fractions", "Keep-Change-Flip", "(3/4) ÷ (1/2) = (3/4)(2/1) = 3/2"),
            ("Fraction ↔ Decimal", "Divide numerator by denominator", "3/8 = 0.375; 0.25 = 1/4"),
        ],
        "examples": [
            ("Unlike Denominators", "Add 2/5 + 1/3.", "LCD is 15: 6/15 + 5/15.", "11/15."),
            ("Mixed Operations", "Simplify (3/4) × (8/9).", "Cross-cancel 3 with 9, 4 with 8: (1/1) × (2/3).", "2/3."),
            ("Word Application", "2½ meters of ribbon cut into ½ m strips.", "Convert 2½ = 5/2; compute (5/2) ÷ (1/2) = 5/2 × 2/1.", "5 strips."),
        ],
        "pitfalls": [
            "Adding denominators directly (writing 1/2 + 1/3 = 2/5 instead of 5/6).",
            "Forgetting to flip the second fraction when dividing.",
        ],
    },
    "MAT7-T2-MG-W3": {
        "hook": "Medicine dosages (mL to L), construction lengths (m to cm), and travel distances depend on accurate metric & unit conversions.",
        "table": [
            ("Length Metric", "1 km = 1,000 m; 1 m = 100 cm = 1,000 mm", "Move decimal right for smaller units"),
            ("Mass / Capacity", "1 kg = 1,000 g; 1 L = 1,000 mL", "Multiply by 1,000 going big → small"),
            ("Metric ↔ Imperial", "1 in = 2.54 cm; 1 ft = 12 in", "Convert step-by-step using ratios"),
            ("Temperature", "°F = 1.8(°C) + 32", "Water boils at 100°C = 212°F"),
        ],
        "examples": [
            ("Meters to Centimeters", "Convert 3.45 meters to cm.", "Multiply by 100 (2 steps down): 3.45 × 100.", "345 cm."),
            ("Grams to Kilograms", "Convert 4,250 grams to kg.", "Divide by 1,000: 4,250 ÷ 1,000.", "4.25 kg."),
            ("Celsius to Fahrenheit", "Normal room temperature is 25°C. Find °F.", "°F = 1.8(25) + 32 = 45 + 32.", "77°F."),
        ],
        "pitfalls": [
            "Dividing when moving from a larger unit to a smaller unit (must MULTIPLY because smaller units pack more count).",
            "Confusing 1 m = 100 cm with 1 m = 1,000 mm.",
        ],
    },
    "MAT7-T2-DP-W7": {
        "hook": "School surveys, sports stats, and barangay demographic charts use frequency tables and graphs to summarize large datasets at a glance.",
        "table": [
            ("Frequency (f)", "Tally count per category/interval", "Sum of f equals total sample n"),
            ("Class Width", "Upper limit - Lower limit + 1 (or step)", "Keep all intervals equal width"),
            ("Pie Chart Sector", "(f ÷ n) × 360°", "Full circle always equals 360°"),
            ("Best Chart Choice", "Pie (parts of 100%), Line (over time), Bar (compare)", "Stem-and-leaf keeps exact raw digits"),
        ],
        "examples": [
            ("Computing Relative Percentage", "12 out of 40 students commute by jeepney.", "Divide 12 ÷ 40 = 0.30.", "30% of students (0.30 × 360° = 108° pie slice)."),
            ("Reading Stem-and-Leaf", "Stem 7 | Leaf 2, 5, 8 represents scores.", "Combine tens stem 7 with each leaf digit.", "72, 75, and 78."),
            ("Grouped Tally Interval", "Scores 60–69, 70–79, 80–89 have class width.", "80 - 70 = 10 integers per class (80..89).", "Width = 10."),
        ],
        "pitfalls": [
            "Using gaps between histogram bars (histograms touch for continuous intervals; bar charts have gaps).",
            "Rounding pie chart percentages so they no longer sum to 100%.",
        ],
    },
    "MAT7-T3-NA-W3": {
        "hook": "Finding unknown prices, solving perimeter limits, and isolating variables in science formulas rely on linear equations.",
        "table": [
            ("Inverse Operations", "+ ↔ -   |   × ↔ ÷", "Undo additions/subtractions first"),
            ("Variables Both Sides", "Collect variable terms on one side", "Subtract smaller x-term from both sides"),
            ("Inequality Sign Flip", "Flip < to > when ×/÷ by NEGATIVE", "Adding/subtracting negatives does NOT flip"),
            ("Literal Formulas", "Treat other letters like constants", "I = Prt -> t = I / (Pr)"),
        ],
        "examples": [
            ("Multi-Step Equation", "Solve 4x - 7 = 21.", "Add 7 -> 4x = 28; divide by 4.", "x = 7 (Check: 4(7) - 7 = 21 ✓)."),
            ("Variables Both Sides", "Solve 5x - 3 = 2x + 12.", "Subtract 2x -> 3x - 3 = 12 -> 3x = 15.", "x = 5."),
            ("Linear Inequality Flip", "Solve -3x + 4 ≤ 19.", "Subtract 4 -> -3x ≤ 15; divide by -3 and FLIP sign.", "x ≥ -5."),
        ],
        "pitfalls": [
            "Forgetting to flip < / > after dividing both sides by a negative coefficient.",
            "Subtracting when adding an inverse was required.",
        ],
    },
    "MAT8-T1-NA-W3": {
        "hook": "Factoring quadratic polynomials breaks complex area expressions back into simple rectangle length × width dimensions.",
        "table": [
            ("Greatest Common Factor (GCF)", "Pull out common number & lowest variable power", "6x³ + 9x² = 3x²(2x + 3)"),
            ("Difference of Squares", "a² - b² = (a - b)(a + b)", "4x² - 9 = (2x - 3)(2x + 3)"),
            ("Trinomial x² + bx + c", "Find p + q = b and p · q = c", "x² + 7x + 12 = (x + 3)(x + 4)"),
            ("Perfect Square Trinomial", "a² ± 2ab + b² = (a ± b)²", "x² - 10x + 25 = (x - 5)²"),
        ],
        "examples": [
            ("Difference of Two Squares", "Factor 9x² - 25.", "Identify squares: (3x)² - 5².", "(3x - 5)(3x + 5)."),
            ("Simple Trinomial", "Factor x² - 2x - 15.", "Find two integers multiplying to -15 and adding to -2: -5 and +3.", "(x - 5)(x + 3)."),
            ("Factor GCF First!", "Factor 2x² + 10x + 12.", "Factor out GCF 2 -> 2(x² + 5x + 6).", "2(x + 2)(x + 3)."),
        ],
        "pitfalls": [
            "Trying to factor a SUM of squares x² + 9 over the real numbers (it is prime!).",
            "Stopping before checking if a common GCF can be factored out first.",
        ],
    },
    "MAT8-T2-NA-W8": {
        "hook": "Taxi fare formulas, phone plans, and straight mountain grades follow linear y = mx + b graphs.",
        "table": [
            ("Slope Formula", "m = (y₂ - y₁)/(x₂ - x₁)", "Positive rises, negative falls, 0 is flat"),
            ("Slope-Intercept Form", "y = mx + b", "Slope m, y-intercept (0, b)"),
            ("Standard Form", "Ax + By = C", "Find x-int (y=0) & y-int (x=0)"),
            ("Parallel vs. Perpendicular", "Same m  |  Negative reciprocal -1/m", "m = 2 -> perp slope = -1/2"),
        ],
        "examples": [
            ("Slope from Two Points", "Find slope through (1, 3) and (4, 15).", "(15 - 3) / (4 - 1) = 12 / 3.", "m = 4."),
            ("Line from Slope & Point", "Slope m = 3 passing through (2, 8). Find equation.", "8 = 3(2) + b -> b = 2.", "y = 3x + 2."),
            ("Finding Intercepts", "Find x- and y-intercepts of 3x + 2y = 12.", "Set y = 0 -> x = 4; set x = 0 -> y = 6.", "x-int (4, 0); y-int (0, 6)."),
        ],
        "pitfalls": [
            "Computing Δx / Δy upside down instead of Rise (Δy) / Run (Δx).",
            "Mixing up slopes of horizontal lines (m = 0) and vertical lines (undefined slope).",
        ],
    },
    "MAT8-T3-NA-W2": {
        "hook": "Comparing two competing cell-phone plans or finding the exact mix of ticket types solves two linear equations simultaneously.",
        "table": [
            ("1 Solution (Consistent Indep.)", "Different slopes -> lines cross once", "Exact intersection (x, y)"),
            ("No Solution (Inconsistent)", "Same slope, different y-int -> parallel", "0 = nonzero false statement"),
            ("Infinite Solutions (Dependent)", "Identical lines", "0 = 0 true identity"),
            ("Elimination / Substitution", "Cancel 1 variable, solve, back-substitute", "Check (x, y) in BOTH equations"),
        ],
        "examples": [
            ("Elimination by Adding", "Solve x + y = 10 and x - y = 4.", "Add vertically: 2x = 14 -> x = 7; then 7 + y = 10 -> y = 3.", "Solution: (7, 3)."),
            ("Substitution Method", "Solve y = 2x and 3x + y = 15.", "Replace y with 2x: 3x + 2x = 15 -> 5x = 15 -> x = 3.", "y = 2(3) = 6 -> (3, 6)."),
            ("Spotting Parallel Lines", "Compare y = 3x + 1 and y = 3x - 5.", "Equal slope m = 3, different intercepts 1 ≠ -5.", "Parallel -> No solution."),
        ],
        "pitfalls": [
            "Stopping after solving for x and forgetting to solve for y.",
            "Checking your (x, y) pair in only ONE of the two original equations.",
        ],
    },
    "MAT9-T1-MG-W2": {
        "hook": "Scaffolding trusses, parking lot stripes, and scissor lifts stay sturdy because opposite sides of a parallelogram stay parallel and diagonals bisect each other.",
        "table": [
            ("Opposite Sides & Angles", "AB ≅ DC, AD ≅ BC; ∠A ≅ ∠C, ∠B ≅ ∠D", "Opposite pairs match in length and degree"),
            ("Consecutive Angles", "m∠A + m∠B = 180°", "Interior same-side angles are supplementary"),
            ("Diagonals Property", "AE = EC and BE = ED", "Diagonals cut each other exactly in half"),
            ("Rectangle / Rhombus / Square", "90° corners / 4 equal sides / Both", "Square satisfies every parallelogram rule"),
        ],
        "examples": [
            ("Consecutive Angle Measure", "In parallelogram EFGH, m∠E = 68°. Find m∠F and m∠G.", "m∠F = 180° - 68° = 112° (consecutive); m∠G = m∠E = 68° (opposite).", "m∠F = 112°, m∠G = 68°."),
            ("Solving Algebraic Side Equation", "Opposite sides of ABCD measure (3x + 5) cm and (5x - 7) cm.", "Set equal: 3x + 5 = 5x - 7 -> 12 = 2x -> x = 6; Side = 3(6)+5.", "x = 6, side length = 23 cm."),
            ("Diagonal Bisector Find", "Diagonals AC and BD meet at M. AM = 2y + 3 and MC = 15.", "Set halves equal: 2y + 3 = 15 -> 2y = 12 -> y = 6; full AC = 30.", "y = 6 and AC = 30 units."),
        ],
        "pitfalls": [
            "Setting consecutive angles equal instead of summing them to 180°.",
            "Assuming parallelogram diagonals are always equal in length (only true for rectangles and squares).",
        ],
    },
    "MAT9-T2-NA-W9": {
        "hook": "Rocket trajectories, bridge suspension cables, and rectangular fence area maximization follow quadratic ax² + bx + c = 0 models.",
        "table": [
            ("Factoring Method", "(x - p)(x - q) = 0 -> x = p, q", "Fastest when integers factor cleanly"),
            ("Quadratic Formula", "x = [-b ± √(b² - 4ac)] / (2a)", "Works on EVERY quadratic"),
            ("Vertex Formula", "h = -b/(2a), k = f(h)", "Gives min (a > 0) or max (a < 0)"),
            ("Completing the Square", "Add (b/2)² when a = 1", "Converts to (x - h)² + k"),
        ],
        "examples": [
            ("Solve by Factoring", "Solve x² - 7x + 10 = 0.", "(x - 2)(x - 5) = 0.", "x = 2 or x = 5."),
            ("Vertex Max/Min", "Find vertex of y = x² - 6x + 5.", "h = -(-6)/(2·1) = 3; k = 3² - 6(3) + 5 = -4.", "Vertex (3, -4) minimum."),
            ("Sum & Product of Roots", "Find sum & product of roots for 2x² - 8x + 6 = 0.", "Sum = -b/a = 8/2 = 4; Product = c/a = 6/2 = 3.", "Sum = 4, Product = 3 (roots 1 & 3)."),
        ],
        "pitfalls": [
            "Applying Zero-Product Property before setting the right-hand side equal to 0.",
            "Dropping the ± sign when taking square roots of both sides.",
        ],
    },
    "MAT9-T3-MG-W6": {
        "hook": "Measuring towering flagpoles, mountain cliffs, and rooftop heights from a distance relies on SOH-CAH-TOA trigonometric ratios.",
        "table": [
            ("sin θ / cos θ / tan θ", "Opp/Hyp  |  Adj/Hyp  |  Opp/Adj", "Always identify Hyp opposite 90° first"),
            ("30°-60°-90° Ratio", "1 : √3 : 2", "sin 30° = 0.5; tan 45° = 1"),
            ("45°-45°-90° Ratio", "1 : 1 : √2", "Isosceles right triangle"),
            ("Elevation vs. Depression", "Horizontal line up vs. Horizontal line down", "Alternate interior angles make both equal!"),
        ],
        "examples": [
            ("Finding Opposite Side with sin", "Right triangle hypotenuse is 20 m and angle θ = 30°.", "sin 30° = Opp / 20 -> Opp = 20 × 0.5.", "Opposite height = 10 m."),
            ("Tangent Height Survey", "Stand 30 m from a tree base; elevation angle is 45°.", "tan 45° = h / 30 -> 1 = h / 30.", "Tree height h = 30 m."),
            ("Using 3-4-5 Ratio", "In right triangle with legs 3, 4 and hypotenuse 5 facing θ opposite leg 3.", "sin θ = Opp/Hyp = 3/5; cos θ = 4/5; tan θ = 3/4.", "sin θ = 3/5, tan θ = 3/4."),
        ],
        "pitfalls": [
            "Drawing the angle of depression against the VERTICAL wall instead of the HORIZONTAL eye line.",
            "Mixing up Adjacent and Opposite relative to the reference angle θ.",
        ],
    },
    "MAT10-T1-DP-W8": {
        "hook": "National exam percentile ranks, university cutoffs, and pediatric growth charts measure exact position inside sorted data.",
        "table": [
            ("Quartiles (Q₁, Q₂, Q₃)", "Divide data into 4 parts (25% each)", "Q₂ is always the Median"),
            ("Deciles (D₁..D₉)", "Divide data into 10 parts (10% each)", "D₅ = Q₂ = P₅₀"),
            ("Percentiles (P₁..P₉₉)", "Position = k(n + 1)/100 (Mendenhall)", "P_k means ≥ k% of scores"),
            ("Interquartile Range", "IQR = Q₃ - Q₁", "Spread of middle 50%"),
        ],
        "examples": [
            ("Finding Q1, Q2, Q3", "Sorted scores: {10, 12, 15, 18, 20, 22, 25}.", "Middle Q₂ = 18; lower half {10,12,15} -> Q₁ = 12; upper {20,22,25} -> Q₃ = 22.", "Q₁ = 12, Q₂ = 18, Q₃ = 22, IQR = 10."),
            ("Quartile Position Formula", "n = 11 sorted scores. Find position of Q₃.", "Position = 3(11 + 1)/4 = 36/4.", "9th data value in sorted list."),
            ("Interpreting Percentile", "You scored at the 85th percentile.", "85% of test takers scored at or below your score.", "Strong top-15% rank."),
        ],
        "pitfalls": [
            "Computing quartiles BEFORE sorting the numbers from smallest to largest.",
            "Confusing percentile rank (position out of 100) with percentage quiz score (correct items ÷ total items).",
        ],
    },
    "MAT10-T2-NA-W3": {
        "hook": "Testing whether a bridge cable clears a river or checking radical velocity equations without wasted solving uses the discriminant and extraneous checks.",
        "table": [
            ("Discriminant D", "D = b² - 4ac", "Inspect b² - 4ac before full solving"),
            ("D > 0 / D = 0 / D < 0", "2 real / 1 repeated / 0 real roots", "Perfect square D -> rational roots"),
            ("Sum & Product of Roots", "Sum = -b/a; Product = c/a", "No need to solve roots separately!"),
            ("Radical Equation Step", "Isolate √(...), square BOTH sides, CHECK", "Reject any root making √ = negative"),
        ],
        "examples": [
            ("Classifying Roots by Discriminant", "Inspect 2x² - 4x + 5 = 0.", "D = (-4)² - 4(2)(5) = 16 - 40 = -24.", "D < 0 -> No real roots (2 complex roots)."),
            ("Rational vs. Irrational Roots", "Inspect x² - 6x + 9 = 0.", "D = (-6)² - 4(1)(9) = 36 - 36 = 0.", "D = 0 -> One real rational double root (x = 3)."),
            ("Solving Radical Equation Safely", "Solve √(x + 5) = 3.", "Square both sides: x + 5 = 9 -> x = 4. Check: √(4+5) = 3 ✓.", "Valid solution x = 4."),
        ],
        "pitfalls": [
            "Forgetting to check for extraneous solutions after squaring both sides of a radical equation.",
            "Using +b/a instead of -b/a for the sum of roots.",
        ],
    },
    "MAT10-T3-DP-W2": {
        "hook": "Quality testing, card probabilities, and medical diagnostic rates combine multiple conditions using union and conditional rules.",
        "table": [
            ("Mutually Exclusive", "Cannot occur simultaneously (A ∩ B = ∅)", "P(A ∪ B) = P(A) + P(B)"),
            ("Not Mutually Exclusive", "Can share outcomes", "P(A ∪ B) = P(A) + P(B) - P(A ∩ B)"),
            ("Independent Events", "P(A ∩ B) = P(A) × P(B)", "Coin flip, die roll, WITH replacement"),
            ("Dependent Events", "Without replacement adjusts remaining count", "52 cards -> 51 left on 2nd draw"),
        ],
        "examples": [
            ("Mutually Exclusive Die", "Roll 2 OR roll 5 on a single 6-sided die.", "Cannot roll both at once -> 1/6 + 1/6.", "2/6 = 1/3."),
            ("Independent Sequential Tosses", "Two fair coins tossed: P(Heads AND Heads).", "1/2 × 1/2.", "1/4."),
            ("Dependent Without Replacement", "Draw 2 Aces from 52 cards without putting the 1st card back.", "1st: 4/52; 2nd: 3/51.", "(4/52)(3/51) = 12/2652 = 1/221."),
        ],
        "pitfalls": [
            "Adding 1/2 + 1/2 = 1 instead of multiplying 1/2 × 1/2 = 1/4 for two coin heads.",
            "Leaving denominator at 52 when cards are drawn without replacement.",
        ],
    },
}


def _resolve_guide(deped_code: str) -> dict | None:
    return TOPIC_DEEP_GUIDES.get(deped_code) or SHOWCASE_TOPIC_GUIDES.get(deped_code)


def _format_table_md(rows: list[tuple[str, str, str]]) -> str:
    lines = [
        "| Concept / Rule | Formula or Test | Quick Application |",
        "| :--- | :--- | :--- |",
    ]
    for col1, col2, col3 in rows:
        lines.append(f"| **{col1}** | `{col2}` | {col3} |")
    return "\n".join(lines)


def _format_examples_md(examples: list[tuple[str, str, str, str]], extra_examples: list[str] | None = None) -> str:
    blocks = []
    for idx, (title, given, strategy, answer) in enumerate(examples, start=1):
        blocks.append(
            f"### Worked Example {idx}: {title}\n"
            f"* **Given:** {given}\n"
            f"* **Step-by-Step Strategy:** {strategy}\n"
            f"* **Final Result:** **{answer}**"
        )
    if extra_examples:
        for idx, raw_ex in enumerate(extra_examples, start=len(blocks) + 1):
            blocks.append(f"### Worked Example {idx}: Module Focus Walkthrough\n* {raw_ex}")
    return "\n\n".join(blocks)


def _build_visual_block(spec: dict) -> str:
    svg_xml, caption = build_visual_svg_for_spec(spec)
    return (
        "## Visual Concept Guide & Diagram\n"
        f"> **Diagram Tip:** Tap the visual below anytime to enlarge it while reading.\n\n"
        "```svg\n"
        f"{svg_xml}\n"
        "```\n\n"
        f"* **What to Observe:** {caption}\n"
    )


def _build_pitfalls_block(guide: dict | None, objective: str) -> str:
    pitfalls = list((guide or {}).get("pitfalls") or [])
    if not pitfalls:
        pitfalls = [
            "Double-check all signs (+ / -), units, and variable definitions before locking in your answer.",
            "Verify your result by substituting back into the original equation or diagram condition.",
        ]
    bullets = "\n".join(f"* **Avoid This Mistake:** {p}" for p in pitfalls)
    return (
        "## Common Mistakes to Avoid & Pre-Quiz Checklist\n"
        f"{bullets}\n"
        f"* **Ready Check:** Before starting the quiz, make sure you can confidently *{objective[0].lower() + objective[1:] if objective else 'apply each worked step independently'}*"
    )


def enrich_starter_spec_lesson(spec: dict) -> dict:
    """Enrich a starter, expansion, or Trimester BOW spec's `note_markdown` with SVG diagrams and full SLM depth."""
    if spec.get("_lesson_enriched"):
        return spec

    raw_md = (spec.get("note_markdown") or "").strip()
    code = spec.get("deped_code", "")
    grade = spec.get("grade_level", 7)
    term = spec.get("term_number", 1)
    skill_name = spec.get("skill_name", "Mathematics")
    mod_title = spec.get("module_title", skill_name)
    objective = (spec.get("module_description") or f"Master {skill_name} for Grade {grade}.").strip()
    guide = _resolve_guide(code)

    visual_block = _build_visual_block(spec)
    pitfalls_block = _build_pitfalls_block(guide, objective)

    # Case 1: Baseline 14 core showcase modules — preserve existing detailed SLM sections and inject diagram + checklist
    if not spec.get("is_expansion_slot") and not spec.get("is_trimester_bow_topic"):
        if "## Visual Concept Guide & Diagram" not in raw_md:
            anchor = "## Step-by-Step Worked Examples"
            if anchor in raw_md:
                before, after = raw_md.split(anchor, 1)
                raw_md = f"{before.rstrip()}\n\n---\n\n{visual_block}\n---\n\n{anchor}{after}"
            else:
                raw_md = f"{raw_md}\n\n---\n\n{visual_block}"
        if guide and guide.get("hook") and "## Real-Life Connection" not in raw_md:
            raw_md = raw_md.replace(
                "## What I Need to Know",
                f"## Real-Life Connection\n{guide['hook']}\n\n## What I Need to Know",
                1,
            )
        if "## Common Mistakes to Avoid" not in raw_md:
            raw_md = f"{raw_md.rstrip()}\n\n---\n\n{pitfalls_block}\n"
        spec["note_markdown"] = raw_md
        spec["_lesson_enriched"] = True
        return spec

    # Case 2: 56 Expansion Slots (2-5) and 45 Trimester BOW Topics — build full 5-section DepEd SLM Lesson
    auth_label = spec.get("authorship_label") or "DepEd-aligned SINAG Curriculum Guide"
    slm_source = spec.get("slm_source") or f"DepEd Three-Term BOW Grade {grade} Term {term}"
    slot_num = spec.get("slot_number", 1)
    slot_badge = f"Slot {slot_num} of 5" if spec.get("is_expansion_slot") else "Topic Module (1/1)"

    hook_text = (guide or {}).get(
        "hook",
        f"Understanding {skill_name} helps solve everyday Grade {grade} measurement, financial, and data reasoning problems cleanly.",
    )
    table_rows = (guide or {}).get("table") or [
        ("Key Concept", mod_title, objective[:80]),
        ("Primary Check", "Identify Given → Formula", "Verify units & signs before submitting"),
    ]
    examples_list = list((guide or {}).get("examples") or [])
    raw_examples = list(spec.get("examples") or spec.get("worked_examples") or [])

    # Extract concise core summary from the existing spec markdown without keeping the old 3-bullet placeholder
    summary_lines = []
    capture = False
    for ln in raw_md.splitlines():
        if ln.startswith("## Core Concepts") or ln.startswith("## Core Discussion"):
            capture = True
            continue
        if capture and ln.startswith("## Step-by-Step"):
            break
        if capture and ln.strip() != "---":
            summary_lines.append(ln)
    summary_section = "\n".join(summary_lines).strip()
    if not summary_section:
        summary_section = objective

    enriched_md = (
        f"# {mod_title}\n\n"
        f"> **Curriculum Reference:** Grade {grade} Three-Term BOW (`{code}`) · **Term {term}** · **{slot_badge}**\n"
        f"> **Source Material:** *{slm_source}*\n"
        f"> **Authorship Classification:** **{auth_label}**\n\n"
        f"## 1. What I Need to Know & Real-Life Connection\n"
        f"{hook_text}\n\n"
        f"* **Module Competency Goal:** {objective}\n\n"
        f"---\n\n"
        f"{visual_block.replace('## Visual Concept Guide & Diagram', '## 2. Visual Concept Guide & Diagram')}\n"
        f"---\n\n"
        f"## 3. What Is It (Core Concepts & Quick Reference Table)\n"
        f"{summary_section}\n\n"
        f"{_format_table_md(table_rows)}\n\n"
        f"---\n\n"
        f"## 4. Step-by-Step Worked Examples\n"
        f"{_format_examples_md(examples_list, raw_examples if len(examples_list) < 2 else None)}\n\n"
        f"---\n\n"
        f"{pitfalls_block.replace('## Common Mistakes to Avoid & Pre-Quiz Checklist', '## 5. Common Mistakes to Avoid & Pre-Quiz Checklist')}\n"
    )

    spec["note_markdown"] = enriched_md
    spec["_lesson_enriched"] = True
    return spec


def enrich_all_starter_specs(specs: list[dict]) -> list[dict]:
    """Enrich a list of module specs in-place cleanly without modifying quiz/poll/metadata fields."""
    for spec in specs:
        enrich_starter_spec_lesson(spec)
    return specs
