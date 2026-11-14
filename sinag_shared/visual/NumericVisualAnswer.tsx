import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { WidgetConfig } from './bridge';
const contract = require('./wave6.cjs');

function numeric(text: string) {
  if (!text.trim()) throw Error('Enter a value');
  let n: number;
  const fraction = text.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)$/);
  const root = text.match(/^(-?)sqrt\((\d+(?:\.\d+)?)\)$/);
  if (fraction) n = Number(fraction[1]) / Number(fraction[2]);
  else if (root) n = (root[1] ? -1 : 1) * Math.sqrt(Number(root[2]));
  else n = Number(text);
  if (!contract.num(n)) throw Error('Use a finite number, fraction, or sqrt(2)');
  return n;
}

const GRID_MIN = -6;
const GRID_MAX = 6;
const GRID_SPAN = GRID_MAX - GRID_MIN; // 12

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));
}

function toPctX(x: number) {
  return ((clamp(x, GRID_MIN, GRID_MAX) - GRID_MIN) / GRID_SPAN) * 100;
}

function toPctY(y: number) {
  return ((GRID_MAX - clamp(y, GRID_MIN, GRID_MAX)) / GRID_SPAN) * 100;
}

/**
 * Generates closely-spaced percentage coordinates (xPct, yPct) between two math points
 * (x1, y1) and (x2, y2) for connected SVG line segments.
 */
function sampleSegmentMath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  steps = 44
): Array<{ left: string; top: string }> {
  const pts: Array<{ left: string; top: string }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    if (x >= GRID_MIN && x <= GRID_MAX && y >= GRID_MIN && y <= GRID_MAX) {
      pts.push({ left: `${toPctX(x)}%`, top: `${toPctY(y)}%` });
    }
  }
  return pts;
}

/**
 * Generates percentage coordinates directly in (0..100, 0..100) stage space.
 */
function sampleSegmentPct(
  x1Pct: number,
  y1Pct: number,
  x2Pct: number,
  y2Pct: number,
  steps = 36
): Array<{ left: string; top: string }> {
  const pts: Array<{ left: string; top: string }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x1Pct + (x2Pct - x1Pct) * t;
    const y = y1Pct + (y2Pct - y1Pct) * t;
    pts.push({ left: `${x}%`, top: `${y}%` });
  }
  return pts;
}

// A single connected vector stroke scales cleanly at every Android density.
function VectorStroke({points, color, guide = false}: {points: Array<{left: string; top: string}>; color: string; guide?: boolean}) {
  return <Svg pointerEvents="none" style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}} width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
    <Polyline points={points.map(p => `${parseFloat(p.left)},${parseFloat(p.top)}`).join(' ')} fill="none" stroke={color} strokeWidth={guide ? 1 : 2.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
  </Svg>;
}
const displayNumber = (n: number) => Number.isFinite(n) ? String(Number(n.toFixed(2))) : '—';

function polygonMetrics(vertices: number[][]) {
  if (!Array.isArray(vertices) || vertices.length < 3) return { perimeter: 0, area: 0 };
  let perimeter = 0;
  let shoelace = 0;
  for (let i = 0; i < vertices.length; i++) {
    const [x1, y1] = vertices[i];
    const [x2, y2] = vertices[(i + 1) % vertices.length];
    perimeter += Math.hypot(x2 - x1, y2 - y1);
    shoelace += x1 * y2 - x2 * y1;
  }
  return { perimeter, area: Math.abs(shoelace) / 2 };
}

export default function NumericVisualAnswer({
  config,
  value,
  onChange,
  disabled = false,
}: {
  config: WidgetConfig;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const seed = () => {
    try {
      const v = JSON.parse(value);
      if (contract.matchesConfig(config, v)) return v;
    } catch {}
    return contract.initial(config);
  };
  const [data, setData] = useState<any>(seed);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [activeTarget, setActiveTarget] = useState(0);
  const sent = useRef(value);
  const invalid = useRef(new Set<string>());

  useEffect(() => {
    if (value === sent.current || !value) return;
    try {
      const next = JSON.parse(value);
      if (contract.matchesConfig(config, next)) {
        setData(next);
        setDraft({});
        invalid.current.clear();
        setError('');
      }
    } catch {}
  }, [value, config]);

  const commit = (next: any) => {
    setData(next);
    if (!invalid.current.size && contract.matchesConfig(config, next)) {
      const encoded = JSON.stringify(next);
      sent.current = encoded;
      onChange(encoded);
      setError('');
    } else {
      sent.current = '';
      onChange('');
      setError('Check the shape and endpoint values.');
    }
  };

  const applyInteractiveChange = (next: any) => {
    if (disabled) return;
    invalid.current.clear();
    setDraft({});
    commit(next);
  };

  const change = (path: (string | number)[], v: any) => {
    const next = JSON.parse(JSON.stringify(data));
    let at = next;
    for (const k of path.slice(0, -1)) at = at[k];
    at[path.at(-1)!] = v;
    commit(next);
  };

  const renderCoordinateGridBase = () => {
    const gridTicks = [-4, -2, 2, 4];
    return (
      <>
        {gridTicks.map(t => (
          <React.Fragment key={`grid-${t}`}>
            <View style={[styles.gridLineH, { top: `${toPctY(t)}%` as any }]} />
            <View style={[styles.gridLineV, { left: `${toPctX(t)}%` as any }]} />
            <Text style={[styles.axisTickLabelX, { left: `${toPctX(t)}%` as any }]}>{t}</Text>
            <Text style={[styles.axisTickLabelY, { top: `${toPctY(t)}%` as any }]}>{t}</Text>
          </React.Fragment>
        ))}
        <View style={styles.axisH} />
        <View style={styles.axisV} />
        <Text style={styles.axisNameX}>x</Text>
        <Text style={styles.axisNameY}>y</Text>
      </>
    );
  };

  const renderVisualPreview = () => {
    if (!config || !data) return null;

    // 1. PLOT POINTS
    if (config.response_kind === 'point' && Array.isArray(data.point)) {
      const [px, py] = data.point;
      const projX = sampleSegmentMath(0, py, px, py, 18);
      const projY = sampleSegmentMath(px, 0, px, py, 18);
      const dist = Math.hypot(px, py).toFixed(2);
      const quad =
        px === 0 && py === 0
          ? 'Origin (0, 0)'
          : px === 0
          ? 'On Y-Axis'
          : py === 0
          ? 'On X-Axis'
          : px > 0 && py > 0
          ? 'Quadrant I (+, +)'
          : px < 0 && py > 0
          ? 'Quadrant II (-, +)'
          : px < 0 && py < 0
          ? 'Quadrant III (-, -)'
          : 'Quadrant IV (+, -)';

      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>
              COORDINATE PLANE · P({Number(px).toFixed(2)}, {Number(py).toFixed(2)})
            </Text>
            <Text style={styles.previewFormulaBadge}>|OP| = {dist}</Text>
          </View>
          <View style={styles.gridBox}>
            {renderCoordinateGridBase()}
            {/* Projection guide lines to X and Y axes */}
            <VectorStroke points={projX} color="#B7AA8B" guide/>
            <VectorStroke points={projY} color="#B7AA8B" guide/>
            <View
              style={[
                styles.dotPrimary,
                { left: `${toPctX(px)}%` as any, top: `${toPctY(py)}%` as any },
              ]}
            />
            <Text
              style={[
                styles.pointTag,
                {
                  left: `${clamp(toPctX(px) + 3, 6, 78)}%` as any,
                  top: `${clamp(toPctY(py) - 10, 4, 84)}%` as any,
                },
              ]}
            >
              P({Number(px).toFixed(1)}, {Number(py).toFixed(1)})
            </Text>
          </View>
          {/* Quick interactive nudge bar */}
          <View style={styles.nudgeBar}>
            <Text style={styles.nudgeLabel}>Move P:</Text>
            {[
              { label: 'X - 1', dx: -1, dy: 0 },
              { label: 'X + 1', dx: 1, dy: 0 },
              { label: 'Y - 1', dx: 0, dy: -1 },
              { label: 'Y + 1', dx: 0, dy: 1 },
              { label: 'Origin (0,0)', set: [0, 0] },
            ].map(btn => (
              <Pressable
                key={btn.label}
                disabled={disabled}
                onPress={() =>
                  applyInteractiveChange({
                    ...data,
                    point: btn.set ? btn.set : [px + (btn.dx || 0), py + (btn.dy || 0)],
                  })
                }
                style={styles.nudgeBtn}
              >
                <Text style={styles.nudgeBtnText}>{btn.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.previewSub}>{quad}</Text>
        </View>
      );
    }

    // 2. STRAIGHT LINES (CONNECTED LINEAR GRAPH)
    if (config.response_kind === 'line' && Array.isArray(data.points) && data.points.length >= 2) {
      const [[x1, y1], [x2, y2]] = data.points;
      const dx = x2 - x1;
      const dy = y2 - y1;
      let linePixels: Array<{ left: string; top: string }> = [];
      let equationText = '';
      if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) {
        equationText = 'Move Point B so A and B are distinct';
      } else if (Math.abs(dx) < 1e-9) {
        // Vertical line x = x1 across full grid
        linePixels = sampleSegmentMath(x1, GRID_MIN, x1, GRID_MAX, 80);
        equationText = `x = ${Number(x1).toFixed(2)} (Vertical Line · Undefined Slope)`;
      } else {
        const m = dy / dx;
        const b = y1 - m * x1;
        // Sample across full coordinate domain [-6, 6]
        const steps = 96;
        for (let i = 0; i <= steps; i++) {
          const x = GRID_MIN + (i / steps) * GRID_SPAN;
          const y = m * x + b;
          if (y >= GRID_MIN && y <= GRID_MAX) {
            linePixels.push({ left: `${toPctX(x)}%`, top: `${toPctY(y)}%` });
          }
        }
        const bSign = b >= 0 ? `+ ${b.toFixed(2)}` : `- ${Math.abs(b).toFixed(2)}`;
        equationText = `y = ${m.toFixed(2)}x ${bSign} (Slope m = ${m.toFixed(2)})`;
      }

      const targetIdx = activeTarget === 1 ? 1 : 0;
      const activePt = data.points[targetIdx] || [0, 0];

      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>LINEAR GRAPH · CONNECTED LINE</Text>
            <Text style={styles.previewFormulaBadge}>{equationText}</Text>
          </View>
          <View style={styles.gridBox}>
            {renderCoordinateGridBase()}
            {/* Continuous connected straight line across the graph */}
            <VectorStroke points={linePixels} color="#7A304A"/>
            {/* Point A */}
            <View
              style={[
                styles.dotPrimary,
                { left: `${toPctX(x1)}%` as any, top: `${toPctY(y1)}%` as any },
              ]}
            />
            <Text
              style={[
                styles.pointTag,
                {
                  left: `${clamp(toPctX(x1) + 2, 4, 76)}%` as any,
                  top: `${clamp(toPctY(y1) - 11, 4, 84)}%` as any,
                },
              ]}
            >
              A({displayNumber(x1)},{displayNumber(y1)})
            </Text>
            {/* Point B */}
            <View
              style={[
                styles.dotSecondary,
                { left: `${toPctX(x2)}%` as any, top: `${toPctY(y2)}%` as any },
              ]}
            />
            <Text
              style={[
                styles.pointTagSecondary,
                {
                  left: `${clamp(toPctX(x2) + 2, 4, 76)}%` as any,
                  top: `${clamp(toPctY(y2) + 3, 4, 84)}%` as any,
                },
              ]}
            >
              B({displayNumber(x2)},{displayNumber(y2)})
            </Text>
          </View>
          {/* Interactive control bar for Point A and Point B */}
          <View style={styles.nudgeBar}>
            <Pressable
              disabled={disabled}
              onPress={() => setActiveTarget(0)}
              style={[styles.nudgeBtn, targetIdx === 0 && styles.nudgeBtnActive]}
            >
              <Text style={[styles.nudgeBtnText, targetIdx === 0 && styles.nudgeBtnTextActive]}>
                Point A({displayNumber(x1)},{displayNumber(y1)})
              </Text>
            </Pressable>
            <Pressable
              disabled={disabled}
              onPress={() => setActiveTarget(1)}
              style={[styles.nudgeBtn, targetIdx === 1 && styles.nudgeBtnActive]}
            >
              <Text style={[styles.nudgeBtnText, targetIdx === 1 && styles.nudgeBtnTextActive]}>
                Point B({displayNumber(x2)},{displayNumber(y2)})
              </Text>
            </Pressable>
            {[
              { label: 'X-1', dx: -1, dy: 0 },
              { label: 'X+1', dx: 1, dy: 0 },
              { label: 'Y-1', dx: 0, dy: -1 },
              { label: 'Y+1', dx: 0, dy: 1 },
            ].map(btn => (
              <Pressable
                key={btn.label}
                disabled={disabled}
                onPress={() => {
                  const nextPts = data.points.map((pt: number[], idx: number) =>
                    idx === targetIdx ? [pt[0] + btn.dx, pt[1] + btn.dy] : pt
                  );
                  applyInteractiveChange({ ...data, points: nextPts });
                }}
                style={styles.nudgeBtn}
              >
                <Text style={styles.nudgeBtnText}>{btn.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.previewSub}>
            Line through A({displayNumber(x1)}, {displayNumber(y1)}) and B({displayNumber(x2)}, {displayNumber(y2)}) · Distance |AB| = {Math.hypot(dx, dy).toFixed(2)}
          </Text>
        </View>
      );
    }

    // 3. PARABOLAS (CONNECTED QUADRATIC CURVE)
    if (
      config.response_kind === 'parabola' &&
      Array.isArray(data.vertex) &&
      Array.isArray(data.point)
    ) {
      const [vx, vy] = data.vertex;
      const [px, py] = data.point;
      const aNum = px !== vx ? (py - vy) / ((px - vx) ** 2) : 0;
      const curvePixels: Array<{ left: string; top: string }> = [];
      const axisSymPixels = sampleSegmentMath(vx, GRID_MIN, vx, GRID_MAX, 28);

      if (px !== vx) {
        const steps = 120;
        let prevX: number | null = null;
        let prevY: number | null = null;
        for (let i = 0; i <= steps; i++) {
          const x = GRID_MIN + (i / steps) * GRID_SPAN;
          const y = aNum * ((x - vx) ** 2) + vy;
          if (y >= GRID_MIN - 1 && y <= GRID_MAX + 1) {
            if (prevX !== null && prevY !== null) {
              const seg = sampleSegmentMath(prevX, prevY, x, y, 4);
              curvePixels.push(...seg);
            } else if (y >= GRID_MIN && y <= GRID_MAX) {
              curvePixels.push({ left: `${toPctX(x)}%`, top: `${toPctY(y)}%` });
            }
            prevX = x;
            prevY = y;
          } else {
            prevX = null;
            prevY = null;
          }
        }
      }

      const targetIdx = activeTarget === 1 ? 1 : 0;

      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>QUADRATIC PARABOLA GRAPH</Text>
            <Text style={styles.previewFormulaBadge}>
              y = {aNum.toFixed(2)}(x - {displayNumber(vx)})² + {displayNumber(vy)}
            </Text>
          </View>
          <View style={styles.gridBox}>
            {renderCoordinateGridBase()}
            {/* Dashed Axis of Symmetry x = vx */}
            <VectorStroke points={axisSymPixels} color="#B7AA8B" guide/>
            {/* Connected Parabola Curve */}
            <VectorStroke points={curvePixels} color="#7A304A"/>
            {/* Vertex V */}
            <View
              style={[
                styles.dotPrimary,
                { left: `${toPctX(vx)}%` as any, top: `${toPctY(vy)}%` as any },
              ]}
            />
            <Text
              style={[
                styles.pointTag,
                {
                  left: `${clamp(toPctX(vx) + 2, 4, 74)}%` as any,
                  top: `${clamp(toPctY(vy) + 3, 4, 84)}%` as any,
                },
              ]}
            >
              V({displayNumber(vx)},{displayNumber(vy)})
            </Text>
            {/* Point P and Mirror P' */}
            <View
              style={[
                styles.dotSecondary,
                { left: `${toPctX(px)}%` as any, top: `${toPctY(py)}%` as any },
              ]}
            />
            <View
              style={[
                styles.dotSecondary,
                { left: `${toPctX(2 * vx - px)}%` as any, top: `${toPctY(py)}%` as any },
              ]}
            />
          </View>
          <View style={styles.nudgeBar}>
            <Pressable
              disabled={disabled}
              onPress={() => setActiveTarget(0)}
              style={[styles.nudgeBtn, targetIdx === 0 && styles.nudgeBtnActive]}
            >
              <Text style={[styles.nudgeBtnText, targetIdx === 0 && styles.nudgeBtnTextActive]}>
                Vertex V({displayNumber(vx)},{displayNumber(vy)})
              </Text>
            </Pressable>
            <Pressable
              disabled={disabled}
              onPress={() => setActiveTarget(1)}
              style={[styles.nudgeBtn, targetIdx === 1 && styles.nudgeBtnActive]}
            >
              <Text style={[styles.nudgeBtnText, targetIdx === 1 && styles.nudgeBtnTextActive]}>
                Point P({px},{py})
              </Text>
            </Pressable>
            {[
              { label: 'X-1', dx: -1, dy: 0 },
              { label: 'X+1', dx: 1, dy: 0 },
              { label: 'Y-1', dx: 0, dy: -1 },
              { label: 'Y+1', dx: 0, dy: 1 },
            ].map(btn => (
              <Pressable
                key={btn.label}
                disabled={disabled}
                onPress={() => {
                  if (targetIdx === 0) {
                    applyInteractiveChange({
                      ...data,
                      vertex: [vx + btn.dx, vy + btn.dy],
                    });
                  } else {
                    applyInteractiveChange({
                      ...data,
                      point: [px + btn.dx, py + btn.dy],
                    });
                  }
                }}
                style={styles.nudgeBtn}
              >
                <Text style={styles.nudgeBtnText}>{btn.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.previewSub}>
            Vertex V({displayNumber(vx)}, {displayNumber(vy)}) · Axis of Symmetry x = {displayNumber(vx)} · Opens{' '}
            {aNum > 0 ? 'Upward (Minimum)' : aNum < 0 ? 'Downward (Maximum)' : 'Degenerate (px = vx)'}
          </Text>
        </View>
      );
    }

    // 4. MEASURE ANGLES (ACCURATE VERTEX-PIVOTED PROTRACTOR)
    if (config.response_kind === 'angle' && typeof data.degrees === 'number') {
      const deg = clamp(data.degrees, 0, 360);
      const kind =
        deg === 90
          ? 'Right Angle (90°)'
          : deg < 90
          ? 'Acute Angle'
          : deg === 180
          ? 'Straight Angle (180°)'
          : deg < 180
          ? 'Obtuse Angle'
          : 'Reflex Angle';

      // Protractor center in stage %: (50%, 78%)
      const cx = 50;
      const cy = 78;
      const rx = 36;
      const ry = 58;
      const rad = (deg * Math.PI) / 180;
      const endX = cx + rx * Math.cos(rad);
      const endY = cy - ry * Math.sin(rad);

      const baseRay = sampleSegmentPct(cx, cy, cx + rx, cy, 28);
      const rotRay = sampleSegmentPct(cx, cy, endX, endY, 28);
      const rimArc: Array<{ left: string; top: string }> = [];
      for (let a = 0; a <= 180; a += 4) {
        const r = (a * Math.PI) / 180;
        rimArc.push({
          left: `${cx + rx * Math.cos(r)}%`,
          top: `${cy - ry * Math.sin(r)}%`,
        });
      }
      const measureArc: Array<{ left: string; top: string }> = [];
      const arcSteps = Math.max(8, Math.round(deg / 3));
      for (let i = 0; i <= arcSteps; i++) {
        const a = (i / arcSteps) * deg;
        const r = (a * Math.PI) / 180;
        measureArc.push({
          left: `${cx + rx * 0.42 * Math.cos(r)}%`,
          top: `${cy - ry * 0.42 * Math.sin(r)}%`,
        });
      }

      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>INTERACTIVE PROTRACTOR · θ = {displayNumber(deg)}°</Text>
            <Text style={styles.previewFormulaBadge}>{kind}</Text>
          </View>
          <View style={styles.angleStage}>
            {/* Protractor outer rim */}
            <VectorStroke points={rimArc} color="#B7AA8B" guide/>
            {[0, 30, 45, 60, 90, 120, 135, 150, 180].map(t => {
              const r = (t * Math.PI) / 180;
              return (
                <Text
                  key={`tk-${t}`}
                  style={[
                    styles.protractorTickText,
                    {
                      left: `${cx + rx * 1.12 * Math.cos(r) - 4}%` as any,
                      top: `${cy - ry * 1.12 * Math.sin(r) - 6}%` as any,
                    },
                  ]}
                >
                  {t}°
                </Text>
              );
            })}
            {/* Swept angle arc */}
            <VectorStroke points={measureArc} color="#C67B13"/>
            {/* Base Ray OA (0°) */}
            <VectorStroke points={baseRay} color="#7A304A"/>
            {/* Rotated Ray OB (θ°) */}
            <VectorStroke points={rotRay} color="#C67B13"/>
            <View style={[styles.dotPrimary, { left: `${cx}%` as any, top: `${cy}%` as any }]} />
            <View style={[styles.dotSecondary, { left: `${endX}%` as any, top: `${endY}%` as any }]} />
          </View>
          <View style={styles.nudgeBar}>
            {[30, 45, 60, 90, 120, 135, 150, 180].map(preset => (
              <Pressable
                key={preset}
                disabled={disabled}
                onPress={() => applyInteractiveChange({ ...data, degrees: preset })}
                style={[styles.nudgeBtn, deg === preset && styles.nudgeBtnActive]}
              >
                <Text style={[styles.nudgeBtnText, deg === preset && styles.nudgeBtnTextActive]}>
                  {preset}°
                </Text>
              </Pressable>
            ))}
            <Pressable
              disabled={disabled}
              onPress={() => applyInteractiveChange({ ...data, degrees: Math.max(0, deg - 5) })}
              style={styles.nudgeBtn}
            >
              <Text style={styles.nudgeBtnText}>-5°</Text>
            </Pressable>
            <Pressable
              disabled={disabled}
              onPress={() => applyInteractiveChange({ ...data, degrees: Math.min(360, deg + 5) })}
              style={styles.nudgeBtn}
            >
              <Text style={styles.nudgeBtnText}>+5°</Text>
            </Pressable>
          </View>
          <Text style={styles.previewSub}>
            {deg <= 90 ? `Complement: ${(90 - deg).toFixed(1)}° · ` : ''}
            {deg <= 180 ? `Supplement: ${(180 - deg).toFixed(1)}°` : `Reflex: ${(360 - deg).toFixed(1)}°`}
          </Text>
        </View>
      );
    }

    // 5. POLYGONS (CONNECTED EDGES + AREA & PERIMETER)
    if (config.response_kind === 'polygon' && Array.isArray(data.vertices)) {
      const verts: number[][] = data.vertices;
      const edgePixels: Array<{ left: string; top: string }> = [];
      for (let i = 0; i < verts.length; i++) {
        const [x1, y1] = verts[i];
        const [x2, y2] = verts[(i + 1) % verts.length];
        edgePixels.push(...sampleSegmentMath(x1, y1, x2, y2, 36));
      }
      const { perimeter, area } = polygonMetrics(verts);
      const selIdx = Math.min(activeTarget, Math.max(0, verts.length - 1));

      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>CONNECTED {verts.length}-SIDED POLYGON</Text>
            <Text style={styles.previewFormulaBadge}>
              Area = {area.toFixed(2)} · Perim = {perimeter.toFixed(2)}
            </Text>
          </View>
          <View style={styles.gridBox}>
            {renderCoordinateGridBase()}
            {/* Connected polygon edges */}
            <VectorStroke points={edgePixels} color="#7A304A"/>
            {verts.map((pt: number[], idx: number) => (
              <React.Fragment key={`v-${idx}`}>
                <View
                  style={[
                    idx === selIdx ? styles.dotSecondary : styles.dotPrimary,
                    { left: `${toPctX(pt[0])}%` as any, top: `${toPctY(pt[1])}%` as any },
                  ]}
                />
                <Text
                  style={[
                    styles.pointTag,
                    {
                      left: `${clamp(toPctX(pt[0]) + 2, 4, 78)}%` as any,
                      top: `${clamp(toPctY(pt[1]) - 10, 4, 84)}%` as any,
                    },
                  ]}
                >
                  V{idx + 1}
                </Text>
              </React.Fragment>
            ))}
          </View>
          <View style={styles.nudgeBar}>
            {verts.map((pt: number[], idx: number) => (
              <Pressable
                key={`sel-${idx}`}
                disabled={disabled}
                onPress={() => setActiveTarget(idx)}
                style={[styles.nudgeBtn, selIdx === idx && styles.nudgeBtnActive]}
              >
                <Text style={[styles.nudgeBtnText, selIdx === idx && styles.nudgeBtnTextActive]}>
                  V{idx + 1}({displayNumber(pt[0])},{displayNumber(pt[1])})
                </Text>
              </Pressable>
            ))}
            {[
              { label: 'X-1', dx: -1, dy: 0 },
              { label: 'X+1', dx: 1, dy: 0 },
              { label: 'Y-1', dx: 0, dy: -1 },
              { label: 'Y+1', dx: 0, dy: 1 },
            ].map(btn => (
              <Pressable
                key={btn.label}
                disabled={disabled}
                onPress={() => {
                  const nextVerts = verts.map((pt, i) =>
                    i === selIdx ? [pt[0] + btn.dx, pt[1] + btn.dy] : pt
                  );
                  applyInteractiveChange({ ...data, vertices: nextVerts });
                }}
                style={styles.nudgeBtn}
              >
                <Text style={styles.nudgeBtnText}>{btn.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.previewSub}>
            Vertices: {verts.map((pt: number[], i: number) => `V${i + 1}(${displayNumber(pt[0])},${displayNumber(pt[1])})`).join(' → ')}
          </Text>
        </View>
      );
    }

    // 6. NUMBER LINE (1D POINT)
    if (config.response_kind === 'point1d' && typeof data.value === 'number') {
      const bbox = Array.isArray(config.board?.bbox) && config.board.bbox.length === 4 ? config.board.bbox : null;
      const lineMin = bbox ? Number(bbox[0]) : -6;
      const lineMax = bbox ? Number(bbox[2]) : 6;
      const lineSpan = Math.max(1e-9, lineMax - lineMin);
      const snapStep =
        typeof config.board?.snap_size === 'number' &&
        config.board.snap_size > 0 &&
        lineSpan / config.board.snap_size <= 20
          ? config.board.snap_size
          : lineSpan <= 16
            ? 1
            : Math.max(1, Math.round(lineSpan / 8));
      const ticks: number[] = [];
      for (let v = lineMin; v <= lineMax + 1e-9 && ticks.length <= 24; v += snapStep) {
        ticks.push(Number(v.toFixed(4)));
      }
      const pct = clamp(((data.value - lineMin) / lineSpan) * 100, 4, 96);
      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>
              INTERACTIVE NUMBER LINE ({lineMin} to {lineMax})
            </Text>
            <Text style={styles.previewFormulaBadge}>x = {data.value}</Text>
          </View>
          <View style={styles.numLineStage}>
            <View style={styles.numLineTrack} />
            <View style={[styles.dotPrimary, { left: `${pct}%` as any, top: 22 }]} />
          </View>
          <View style={styles.numLineTicks}>
            {ticks.map(n => (
              <Pressable
                key={n}
                disabled={disabled}
                onPress={() => applyInteractiveChange({ ...data, value: n })}
                style={[styles.tickChip, data.value === n && styles.tickChipActive]}
              >
                <Text style={[styles.tickText, data.value === n && styles.tickTextActive]}>{n}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      );
    }

    // 7. INTERVAL SET
    if (config.response_kind === 'interval' && Array.isArray(data.intervals)) {
      const bbox = Array.isArray(config.board?.bbox) && config.board.bbox.length === 4 ? config.board.bbox : null;
      const lineMin = bbox ? Number(bbox[0]) : -6;
      const lineMax = bbox ? Number(bbox[2]) : 6;
      const lineSpan = Math.max(1e-9, lineMax - lineMin);
      const first = data.intervals[0] || { low: -2, high: 3, low_closed: true, high_closed: false };
      const lo = first.low === null ? lineMin : first.low;
      const hi = first.high === null ? lineMax : first.high;
      const left = clamp(((lo - lineMin) / lineSpan) * 100, 4, 94);
      const right = clamp(((hi - lineMin) / lineSpan) * 100, 6, 96);
      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>INTERVAL SET GRAPH</Text>
            <Text style={styles.previewFormulaBadge}>
              {data.intervals
                .map(
                  (iv: any) =>
                    `${iv.low_closed ? '[' : '('}${iv.low ?? '-∞'}, ${iv.high ?? '+∞'}${
                      iv.high_closed ? ']' : ')'
                    }`
                )
                .join(' ∪ ')}
            </Text>
          </View>
          <View style={styles.numLineStage}>
            <View style={styles.numLineTrack} />
            <View
              style={[
                styles.intervalBar,
                {
                  left: `${Math.min(left, right)}%` as any,
                  width: `${Math.max(3, Math.abs(right - left))}%` as any,
                },
              ]}
            />
            <View
              style={[
                first.low_closed ? styles.dotPrimary : styles.dotHollow,
                { left: `${left}%` as any, top: 22 },
              ]}
            />
            <View
              style={[
                first.high_closed ? styles.dotPrimary : styles.dotHollow,
                { left: `${right}%` as any, top: 22 },
              ]}
            />
          </View>
          <View style={styles.numLineTicks}>
            {[-6, -4, -2, 0, 2, 4, 6].map(n => (
              <Text key={n} style={styles.tickText}>
                {n}
              </Text>
            ))}
          </View>
        </View>
      );
    }

    // 8. CIRCLE ARC & SECTOR
    if (config.mode === 'circle') {
      const start = data.start_deg ?? 0;
      const end = data.end_deg ?? 90;
      const span = Math.abs(end - start);
      const cx = 50;
      const cy = 50;
      const rx = 28;
      const ry = 40;
      const circleRing: Array<{ left: string; top: string }> = [];
      for (let a = 0; a < 360; a += 6) {
        const r = (a * Math.PI) / 180;
        circleRing.push({ left: `${cx + rx * Math.cos(r)}%`, top: `${cy - ry * Math.sin(r)}%` });
      }
      const arcPixels: Array<{ left: string; top: string }> = [];
      const sDeg = Math.min(start, end);
      const eDeg = Math.max(start, end);
      for (let a = sDeg; a <= eDeg; a += 3) {
        const r = (a * Math.PI) / 180;
        arcPixels.push({ left: `${cx + rx * Math.cos(r)}%`, top: `${cy - ry * Math.sin(r)}%` });
      }
      const r1 = (start * Math.PI) / 180;
      const r2 = (end * Math.PI) / 180;
      const arm1 = sampleSegmentPct(cx, cy, cx + rx * Math.cos(r1), cy - ry * Math.sin(r1), 20);
      const arm2 = sampleSegmentPct(cx, cy, cx + rx * Math.cos(r2), cy - ry * Math.sin(r2), 20);

      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>CIRCLE ARC & SECTOR</Text>
            <Text style={styles.previewFormulaBadge}>Δθ = {displayNumber(span)}° ({((span / 360) * 100).toFixed(1)}%)</Text>
          </View>
          <View style={styles.angleStage}>
            <VectorStroke points={circleRing} color="#B7AA8B" guide/>
            <VectorStroke points={arcPixels} color="#C67B13"/>
            <VectorStroke points={arm1} color="#7A304A"/>
            <VectorStroke points={arm2} color="#C67B13"/>
            <View style={[styles.dotPrimary, { left: `${cx}%` as any, top: `${cy}%` as any }]} />
          </View>
          <Text style={styles.previewSub}>
            Start: {displayNumber(start)}° → End: {displayNumber(end)}° · Arc Length = ({displayNumber(span)}/360)·2πr · Sector Area = ({displayNumber(span)}/360)·πr²
          </Text>
        </View>
      );
    }

    // 9. RIGHT TRIANGLE TRIGONOMETRY
    if (config.mode === 'trig') {
      const baseLeg = sampleSegmentPct(24, 80, 76, 80, 32);
      const vertLeg = sampleSegmentPct(76, 80, 76, 20, 32);
      const hypLeg = sampleSegmentPct(24, 80, 76, 20, 38);
      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>
              RIGHT TRIANGLE · {(data.ratio || 'sin').toUpperCase()}(θ)
            </Text>
            <Text style={styles.previewFormulaBadge}>SOH · CAH · TOA</Text>
          </View>
          <View style={styles.angleStage}>
            <VectorStroke points={baseLeg} color="#7A304A"/>
            <VectorStroke points={vertLeg} color="#C67B13"/>
            <VectorStroke points={hypLeg} color="#7A304A"/>
            <Text style={[styles.pointTag, { left: '44%', top: '82%' }]}>Adjacent</Text>
            <Text style={[styles.pointTagSecondary, { left: '78%', top: '46%' }]}>Opposite</Text>
            <Text style={[styles.pointTag, { left: '36%', top: '38%' }]}>Hypotenuse</Text>
            <Text style={[styles.pointTagSecondary, { left: '31%', top: '67%' }]}>θ</Text>
          </View>
          <Text style={styles.previewSub}>
            sin(θ) = Opposite / Hypotenuse · cos(θ) = Adjacent / Hypotenuse · tan(θ) = Opposite / Adjacent
          </Text>
        </View>
      );
    }

    // 10. VENN DIAGRAM
    if (config.mode === 'venn' && Array.isArray(data.regions)) {
      const sets = config.venn?.sets || ['A', 'B'];
      const toggleMask = (mask: number) => {
        if (disabled) return;
        const nextRegions = data.regions.includes(mask)
          ? data.regions.filter((v: number) => v !== mask)
          : [...data.regions, mask];
        applyInteractiveChange({ ...data, regions: nextRegions });
      };
      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>INTERACTIVE VENN DIAGRAM ({sets.join(', ')})</Text>
            <Text style={styles.previewFormulaBadge}>{data.regions.length} Region(s) Shaded</Text>
          </View>
          <View style={styles.vennStage}>
            <Pressable
              disabled={disabled}
              onPress={() => toggleMask(1)}
              style={[
                styles.vennCircle,
                {
                  left: '18%',
                  backgroundColor: data.regions.includes(1)
                    ? 'rgba(245,158,11,0.38)'
                    : 'rgba(122,48,74,0.06)',
                },
              ]}
            >
              <Text style={styles.vennLabel}>{sets[0] || 'A'} only</Text>
            </Pressable>
            <Pressable
              disabled={disabled}
              onPress={() => toggleMask(2)}
              style={[
                styles.vennCircle,
                {
                  left: '48%',
                  backgroundColor: data.regions.includes(2)
                    ? 'rgba(122,48,74,0.32)'
                    : 'rgba(122,48,74,0.06)',
                },
              ]}
            >
              <Text style={styles.vennLabel}>{sets[1] || 'B'} only</Text>
            </Pressable>
            <Pressable
              disabled={disabled}
              onPress={() => toggleMask(3)}
              style={[
                styles.vennIntersectionPill,
                data.regions.includes(3) && styles.vennIntersectionPillActive,
              ]}
            >
              <Text
                style={[
                  styles.vennIntersectionText,
                  data.regions.includes(3) && { color: '#FFFFFF' },
                ]}
              >
                A ∩ B
              </Text>
            </Pressable>
          </View>
          <Text style={styles.previewSub}>
            Tap circles or checkboxes below to shade regions · Active masks:{' '}
            {data.regions.length ? data.regions.join(', ') : 'None'}
          </Text>
        </View>
      );
    }

    // 11. PROBABILITY TREE
    if (config.mode === 'tree' && Array.isArray(data.branches)) {
      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>PROBABILITY TREE DIAGRAM</Text>
            <Text style={styles.previewFormulaBadge}>{data.branches.length} Branches</Text>
          </View>
          <View style={styles.treeDiagramBox}>
            {data.branches.map((b: any) => (
              <View key={b.id} style={styles.treeNodePill}>
                <Text style={styles.treeNodeText}>
                  {b.parent ? `${b.parent} → ` : 'Start → '}
                  {b.label} (p = {b.probability})
                </Text>
              </View>
            ))}
          </View>
        </View>
      );
    }

    // 12. 3D SOLID GEOMETRY
    if (config.mode === 'solid3d') {
      const dims = data.dimensions || {};
      const entries = Object.entries(dims);
      return (
        <View style={styles.previewBox}>
          <View style={styles.previewHeaderRow}>
            <Text style={styles.previewTitle}>
              3D SOLID GEOMETRY · {String(data.solid || 'PRISM').toUpperCase()}
            </Text>
            <Text style={styles.previewFormulaBadge}>
              {entries.map(([k, v]) => `${k}=${v}`).join(' · ')}
            </Text>
          </View>
          <Text style={styles.previewSub}>
            Adjust dimensions or net selection below to compute surface area and volume.
          </Text>
        </View>
      );
    }

    return null;
  };

  const field = (v: any, path: (string | number)[] = []): React.ReactNode => {
    if (Array.isArray(v))
      return (
        <View key={path.join('.')} style={styles.group}>
          {v.map((x, i) => field(x, [...path, i]))}
        </View>
      );
    if (v && typeof v === 'object')
      return (
        <View key={path.join('.')} style={styles.group}>
          {Object.entries(v).map(([k, x]) => field(x, [...path, k]))}
        </View>
      );
    if (['solid', 'set_count', 'id', 'parent'].includes(String(path.at(-1))))
      return (
        <View key={path.join('.')} style={styles.metaPill}>
          <Text style={styles.metaPillText}>
            {path.join(' ')}: {String(v ?? 'start')}
          </Text>
        </View>
      );
    const key = path.join('.');
    const label = path
      .map(k => (typeof k === 'number' ? String(k + 1) : k.replaceAll('_', ' ')))
      .join(' ');
    if (typeof v === 'boolean')
      return (
        <Pressable
          key={key}
          disabled={disabled}
          accessibilityRole="switch"
          accessibilityState={{ checked: v, disabled }}
          accessibilityLabel={label}
          onPress={() => change(path, !v)}
          style={[styles.toggle, v && styles.toggleActive]}
        >
          <Text style={[styles.toggleText, v && styles.toggleTextActive]}>
            {label}: {v ? 'closed / yes' : 'open / no'}
          </Text>
        </Pressable>
      );
    const choices =
      path.at(-1) === 'tool'
        ? contract.constructionTools
        : path.at(-1) === 'criterion'
        ? contract.criteria
        : path.at(-1) === 'ratio'
        ? ['sin', 'cos', 'tan']
        : path.at(-1) === 'net'
        ? contract.nets
        : null;
    if (choices)
      return (
        <View key={key} style={styles.group}>
          <Text style={styles.label}>{label}</Text>
          {choices.map((s: string) => (
            <Pressable
              key={s}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected: v === s, disabled }}
              onPress={() => change(path, s)}
              style={[styles.toggle, v === s && styles.toggleActive]}
            >
              <Text style={[styles.toggleText, v === s && styles.toggleTextActive]}>
                {s.replaceAll('_', ' ')}
              </Text>
            </Pressable>
          ))}
        </View>
      );
    return (
      <View key={key} style={styles.field}>
        <Text style={styles.label}>
          {label}
          {v === null ? ' (infinite)' : ''}
        </Text>
        <TextInput
          accessibilityLabel={label}
          editable={!disabled}
          value={draft[key] ?? (v === null ? '' : String(v))}
          maxLength={80}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
          onChangeText={text => {
            setDraft(d => ({ ...d, [key]: text }));
            try {
              const parsed = typeof v === 'string' ? text : numeric(text);
              invalid.current.delete(key);
              change(path, parsed);
            } catch (e) {
              invalid.current.add(key);
              sent.current = '';
              onChange('');
              setError((e as Error).message);
            }
          }}
        />
        {['low', 'high'].includes(String(path.at(-1))) && (
          <Pressable
            disabled={disabled}
            accessibilityRole="button"
            style={styles.infiniteBtn}
            onPress={() => {
              const next = JSON.parse(JSON.stringify(data));
              let at = next;
              for (const k of path.slice(0, -1)) at = at[k];
              at[path.at(-1)!] = null;
              at[String(path.at(-1)) + '_closed'] = false;
              invalid.current.delete(key);
              setDraft(d => ({ ...d, [key]: '' }));
              commit(next);
            }}
          >
            <Text style={styles.infiniteBtnText}>Set infinite endpoint</Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {renderVisualPreview()}
      <Text style={styles.heading}>Interactive Values & Coordinates</Text>
      <Text style={styles.label}>
        Use the interactive buttons above or type exact coordinates below (fractions like 1/2 and sqrt(2) supported).
      </Text>
      {field(data)}
      {config.mode === 'venn' &&
        Array.from({ length: 2 ** data.set_count }, (_, mask) => (
          <Pressable
            key={mask}
            disabled={disabled}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: data.regions.includes(mask), disabled }}
            style={[styles.toggle, data.regions.includes(mask) && styles.toggleActive]}
            onPress={() =>
              commit({
                ...data,
                regions: data.regions.includes(mask)
                  ? data.regions.filter((v: number) => v !== mask)
                  : [...data.regions, mask],
              })
            }
          >
            <Text style={[styles.toggleText, data.regions.includes(mask) && styles.toggleTextActive]}>
              Region {mask}:{' '}
              {mask === 0
                ? 'outside all sets'
                : config.venn.sets
                    .map((s: string, i: number) => (mask & (1 << i) ? 'in ' : 'not in ') + s)
                    .join(', ')}
            </Text>
          </Pressable>
        ))}
      {config.mode === 'tree' && config.student_tools?.includes('add_branch') && (
        <View style={styles.group}>
          {[
            null,
            ...data.branches
              .filter((b: any) => {
                let depth = 1;
                while (b.parent !== null) {
                  b = data.branches.find((p: any) => p.id === b.parent);
                  depth++;
                }
                return depth < 4;
              })
              .map((b: any) => b.id),
          ].map(parent => (
            <Pressable
              key={parent || 'root'}
              disabled={disabled || data.branches.length >= 39}
              style={styles.toggle}
              onPress={() => {
                let n = 1;
                while (data.branches.some((b: any) => b.id === 'b' + n)) n++;
                commit({
                  ...data,
                  branches: [
                    ...data.branches,
                    { id: 'b' + n, parent, label: 'Outcome ' + n, probability: 0 },
                  ],
                  outcomes: [],
                });
              }}
            >
              <Text style={styles.toggleText}>Add branch to {parent || 'start'}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {config.mode === 'tree' && (
        <Pressable
          disabled={disabled}
          style={styles.toggle}
          onPress={() => {
            const leaves = data.branches.filter(
              (b: any) => !data.branches.some((p: any) => p.parent === b.id)
            );
            const outcomes = leaves.map((b: any) => {
              const path = [b.id];
              while (b.parent !== null) {
                b = data.branches.find((p: any) => p.id === b.parent);
                path.unshift(b.id);
              }
              return (
                data.outcomes.find((o: any) => o.path.join('/') === path.join('/')) || {
                  path,
                  probability: 0,
                }
              );
            });
            commit({ ...data, outcomes });
          }}
        >
          <Text style={styles.toggleText}>List leaf outcomes</Text>
        </Pressable>
      )}
      {config.response_kind === 'interval' && (
        <View style={styles.group}>
          <Pressable
            disabled={disabled || data.intervals.length >= 8}
            accessibilityRole="button"
            style={styles.toggle}
            onPress={() =>
              commit({
                ...data,
                intervals: [
                  ...data.intervals,
                  { low: 2, high: 4, low_closed: false, high_closed: false },
                ],
              })
            }
          >
            <Text style={styles.toggleText}>Add interval</Text>
          </Pressable>
          {data.intervals.length > 1 && (
            <Pressable
              disabled={disabled}
              accessibilityRole="button"
              style={styles.toggle}
              onPress={() => {
                invalid.current.clear();
                setDraft({});
                commit({ ...data, intervals: data.intervals.slice(0, -1) });
              }}
            >
              <Text style={styles.toggleText}>Remove last interval</Text>
            </Pressable>
          )}
        </View>
      )}
      {config.mode === 'stem_leaf' &&
        data.rows.map((row: number[], i: number) => (
          <View key={i} style={styles.group}>
            <Pressable
              disabled={disabled || row.length >= 40}
              accessibilityRole="button"
              style={styles.toggle}
              onPress={() => {
                const next = JSON.parse(JSON.stringify(data));
                next.rows[i].push(0);
                commit(next);
              }}
            >
              <Text style={styles.toggleText}>Add leaf to stem {config.table.stems[i]}</Text>
            </Pressable>
            {row.length > 0 && (
              <Pressable
                disabled={disabled}
                accessibilityRole="button"
                style={styles.toggle}
                onPress={() => {
                  const next = JSON.parse(JSON.stringify(data));
                  next.rows[i].pop();
                  commit(next);
                }}
              >
                <Text style={styles.toggleText}>Remove last leaf</Text>
              </Pressable>
            )}
          </View>
        ))}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#9f1239', fontWeight: '700', fontSize: 12 }}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFDF8',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
  },
  heading: { fontWeight: '900', fontSize: 14, color: '#3D2230' },
  label: { fontSize: 12, fontWeight: '700', color: '#6E5A4F' },
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  field: { minWidth: 110, flexGrow: 1, maxWidth: 220, gap: 4 },
  input: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 42,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    borderRadius: 10,
    backgroundColor: '#FFF9EE',
    color: '#3D2230',
    fontWeight: '800',
  },
  toggle: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1.5,
    borderColor: '#E9BC58',
    borderRadius: 10,
    backgroundColor: '#FFF6E5',
  },
  toggleActive: { backgroundColor: '#7A304A', borderColor: '#7A304A' },
  toggleText: { fontSize: 12, fontWeight: '800', color: '#542E43' },
  toggleTextActive: { color: '#FFFFFF' },
  metaPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFE9CF',
    borderWidth: 1,
    borderColor: '#E9BC58',
  },
  metaPillText: { fontSize: 11, fontWeight: '800', color: '#7A304A' },
  infiniteBtn: {
    marginTop: 4,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#FFE9CF',
    alignSelf: 'flex-start',
  },
  infiniteBtnText: { fontSize: 11, fontWeight: '800', color: '#7A304A' },
  previewBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFF6E5',
    borderWidth: 1,
    borderColor: '#E9BC58',
    gap: 8,
  },
  previewHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  previewTitle: { fontSize: 11, fontWeight: '900', color: '#7A304A', letterSpacing: 0.4 },
  previewFormulaBadge: {
    fontSize: 11,
    fontWeight: '900',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  previewSub: { fontSize: 11.5, fontWeight: '700', color: '#6E5A4F' },
  gridBox: {
    height: 190,
    borderRadius: 12,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E2CCA8',
    position: 'relative',
    overflow: 'hidden',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: '#F1E6D4',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: '#F1E6D4',
  },
  axisH: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 2,
    backgroundColor: '#B89F82',
  },
  axisV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 2,
    backgroundColor: '#B89F82',
  },
  axisTickLabelX: {
    position: 'absolute',
    top: '52%',
    marginLeft: -6,
    fontSize: 9,
    fontWeight: '800',
    color: '#8C725A',
  },
  axisTickLabelY: {
    position: 'absolute',
    left: '51.5%',
    marginTop: -6,
    fontSize: 9,
    fontWeight: '800',
    color: '#8C725A',
  },
  axisNameX: {
    position: 'absolute',
    right: 6,
    top: '42%',
    fontSize: 11,
    fontWeight: '900',
    color: '#7A304A',
  },
  axisNameY: {
    position: 'absolute',
    left: '52%',
    top: 4,
    fontSize: 11,
    fontWeight: '900',
    color: '#7A304A',
  },
  guidePixel: {
    position: 'absolute',
    width: 3,
    height: 3,
    marginLeft: -1.5,
    marginTop: -1.5,
    borderRadius: 1.5,
    backgroundColor: '#C2AB92',
  },
  curvePixelPrimary: {
    position: 'absolute',
    width: 5,
    height: 5,
    marginLeft: -2.5,
    marginTop: -2.5,
    borderRadius: 2.5,
    backgroundColor: '#7A304A',
  },
  curvePixelSecondary: {
    position: 'absolute',
    width: 5,
    height: 5,
    marginLeft: -2.5,
    marginTop: -2.5,
    borderRadius: 2.5,
    backgroundColor: '#D97706',
  },
  dotPrimary: {
    position: 'absolute',
    width: 14,
    height: 14,
    marginLeft: -7,
    marginTop: -7,
    borderRadius: 7,
    backgroundColor: '#7A304A',
    borderWidth: 2,
    borderColor: '#FFFDF8',
  },
  dotSecondary: {
    position: 'absolute',
    width: 14,
    height: 14,
    marginLeft: -7,
    marginTop: -7,
    borderRadius: 7,
    backgroundColor: '#D97706',
    borderWidth: 2,
    borderColor: '#FFFDF8',
  },
  dotHollow: {
    position: 'absolute',
    width: 14,
    height: 14,
    marginLeft: -7,
    marginTop: -7,
    borderRadius: 7,
    backgroundColor: '#FFFDF8',
    borderWidth: 3,
    borderColor: '#7A304A',
  },
  pointTag: {
    position: 'absolute',
    fontSize: 10,
    fontWeight: '900',
    color: '#7A304A',
    backgroundColor: 'rgba(255,253,248,0.9)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  pointTagSecondary: {
    position: 'absolute',
    fontSize: 10,
    fontWeight: '900',
    color: '#B45309',
    backgroundColor: 'rgba(255,253,248,0.9)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  nudgeBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  nudgeLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7A304A',
    marginRight: 2,
  },
  nudgeBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#E2C385',
  },
  nudgeBtnActive: {
    backgroundColor: '#7A304A',
    borderColor: '#7A304A',
  },
  nudgeBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#542E43',
  },
  nudgeBtnTextActive: {
    color: '#FFFFFF',
  },
  angleStage: {
    height: 165,
    borderRadius: 12,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E2CCA8',
    position: 'relative',
    overflow: 'hidden',
  },
  protractorTickText: {
    position: 'absolute',
    fontSize: 9,
    fontWeight: '800',
    color: '#7A304A',
  },
  numLineStage: {
    height: 46,
    borderRadius: 12,
    backgroundColor: '#FFFDF8',
    borderWidth: 1.5,
    borderColor: '#E2CCA8',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 12,
  },
  numLineTrack: { height: 3, backgroundColor: '#7A304A', borderRadius: 2 },
  intervalBar: {
    position: 'absolute',
    top: 17,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(217,119,6,0.55)',
    borderWidth: 1.5,
    borderColor: '#B45309',
  },
  numLineTicks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 3,
    paddingHorizontal: 2,
  },
  tickChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#FFFDF8',
    borderWidth: 1,
    borderColor: '#E2CCA8',
  },
  tickChipActive: {
    backgroundColor: '#7A304A',
    borderColor: '#7A304A',
  },
  tickText: { fontSize: 10, fontWeight: '800', color: '#6E5A4F' },
  tickTextActive: { color: '#FFFFFF' },
  vennStage: {
    height: 115,
    position: 'relative',
    justifyContent: 'center',
    backgroundColor: '#FFFDF8',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2CCA8',
  },
  vennCircle: {
    position: 'absolute',
    width: 110,
    height: 92,
    borderRadius: 46,
    borderWidth: 2,
    borderColor: '#7A304A',
    alignItems: 'center',
    justifyContent: 'center',
    top: 10,
  },
  vennLabel: { fontSize: 12, fontWeight: '900', color: '#3D2230' },
  vennIntersectionPill: {
    position: 'absolute',
    left: '41%',
    top: 42,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFF6E5',
    borderWidth: 1.5,
    borderColor: '#D97706',
  },
  vennIntersectionPillActive: {
    backgroundColor: '#D97706',
  },
  vennIntersectionText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#92400E',
  },
  treeDiagramBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: 8,
    backgroundColor: '#FFFDF8',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2CCA8',
  },
  treeNodePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  treeNodeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7A304A',
  },
});
