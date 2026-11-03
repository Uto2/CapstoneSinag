import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import Svg, { Path, Circle, Line, Rect, G, Polygon, Text as SvgText } from 'react-native-svg';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { paperGrid } from './scratchpad/grid';
import {
  COLORS,
  Stroke,
  Point,
  History,
  emptyHistory,
  storageKey,
  decodeStrokes,
  pathFor,
  simplify,
  commit,
  undo,
  redo,
  hit,
  toolStrokeStyle,
} from './scratchpad/strokes';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const SavedPath = memo(({ stroke }: { stroke: Stroke }) => (
  <Path
    d={pathFor(stroke)}
    stroke={stroke.color}
    strokeWidth={stroke.width}
    opacity={stroke.opacity}
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
));

type AidKind =
  | 'none'
  | 'coord'
  | 'angle'
  | 'venn'
  | 'numberline'
  | 'triangle'
  | 'circle';

type CoordSubMode = 'line' | 'parabola' | 'points' | 'polygon';

const VISUAL_AIDS: Array<{ id: AidKind; label: string }> = [
  { id: 'none', label: 'Freehand Pad' },
  { id: 'coord', label: 'Coordinate Graph' },
  { id: 'angle', label: 'Angle Protractor' },
  { id: 'venn', label: 'Venn Diagram' },
  { id: 'numberline', label: 'Number Line' },
  { id: 'triangle', label: 'Right Triangle' },
  { id: 'circle', label: 'Circle & Sector' },
];

const writes = new Map<string, Promise<unknown>>();
function persist(key: string, value: string) {
  const next = (writes.get(key) || Promise.resolve())
    .catch(() => {})
    .then(() => AsyncStorage.setItem(key, value));
  writes.set(key, next);
  void next
    .finally(() => {
      if (writes.get(key) === next) writes.delete(key);
    })
    .catch(() => {});
  return next;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const clampedEnd = Math.max(startAngle + 0.5, Math.min(359.5, endAngle));
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, clampedEnd);
  const largeArcFlag = clampedEnd - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

function roundHalf(v: number) {
  return Math.round(v * 2) / 2;
}

export default function ScratchpadOverlay({
  ownerId,
  attemptId,
  stepId,
  onClose,
  question,
}: {
  ownerId: string;
  attemptId: string;
  stepId: string;
  onClose: () => void;
  question?: string;
}) {
  const [annotate, setAnnotate] = useState(false);
  const [reference, setReference] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ width: 1, height: 1 });
  const key = storageKey(ownerId, attemptId, stepId) + (annotate ? '' : ':paper');
  const scope = useRef(key);
  scope.current = key;

  const [history, setHistory] = useState<History>(emptyHistory);
  const [draw, setDraw] = useState(true);
  const [grid, setGrid] = useState(false);
  const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [loaded, setLoaded] = useState('');
  const [toolbarHeight, setToolbarHeight] = useState(175);

  // Active Visual Aid & whether user wants to sketch ink on top of an aid
  const [aid, setAid] = useState<AidKind>('none');
  const [sketchOnAid, setSketchOnAid] = useState(false);

  // 1. Interactive Coordinate Graph state (-6..6 domain mapped to 120..880 in 1000x1000 SVG)
  const [coordMode, setCoordMode] = useState<CoordSubMode>('line');
  const [linePts, setLinePts] = useState<[[number, number], [number, number]]>([
    [-3, -2],
    [3, 4],
  ]);
  const [parabolaPts, setParabolaPts] = useState<[[number, number], [number, number]]>([
    [0, -2], // vertex V(h, k)
    [2, 2],  // pass-through point P(x, y)
  ]);
  const [plotPts, setPlotPts] = useState<Array<[number, number]>>([
    [2, 3],
    [-3, 1],
  ]);
  const [activePlotIdx, setActivePlotIdx] = useState(0);
  const [polyVerts, setPolyVerts] = useState<Array<[number, number]>>([
    [-3, -2],
    [3, -2],
    [2, 3],
    [-2, 3],
  ]);

  // 2. Interactive Angle Protractor state
  const [angleDeg, setAngleDeg] = useState(60);

  // 3. Interactive Venn Diagram state
  const [vennShaded, setVennShaded] = useState<{ aOnly: boolean; both: boolean; bOnly: boolean; outside: boolean }>({
    aOnly: false,
    both: true,
    bOnly: false,
    outside: false,
  });
  const [vennCounts, setVennCounts] = useState<{ aOnly: number; both: number; bOnly: number; outside: number }>({
    aOnly: 12,
    both: 5,
    bOnly: 8,
    outside: 3,
  });

  // 4. Interactive Number Line state (-10..10)
  const [numLeft, setNumLeft] = useState(-3);
  const [numRight, setNumRight] = useState(4);
  const [numLeftClosed, setNumLeftClosed] = useState(true);
  const [numRightClosed, setNumRightClosed] = useState(false);

  // 5. Interactive Right Triangle state
  const [triLegA, setTriLegA] = useState(3); // Opposite (vertical)
  const [triLegB, setTriLegB] = useState(4); // Adjacent (horizontal)

  // 6. Interactive Circle & Sector state
  const [circleAngle, setCircleAngle] = useState(120);
  const [circleRadius, setCircleRadius] = useState(5);

  const historyRef = useRef(history);
  historyRef.current = history;
  const width = useSharedValue(1);
  const height = useSharedValue(1);
  const live = useSharedValue('');
  const points = useSharedValue<Point[]>([]);
  const animated = useAnimatedProps(() => ({ d: live.value }));

  // Freehand pen is ONLY active when in Freehand Pad ('none'), Annotate mode, or when 'Sketch on top' is explicitly enabled
  const isPenActive = annotate ? draw : aid === 'none' || sketchOnAid;

  useEffect(() => {
    let active = true;
    setLoaded('');
    setHistory(emptyHistory());
    setMessage('');
    void (writes.get(key) || Promise.resolve())
      .catch(() => {})
      .then(() => AsyncStorage.getItem(key))
      .then(raw => {
        if (active) {
          setHistory({ ...emptyHistory(), strokes: decodeStrokes(raw) });
          setLoaded(key);
        }
      })
      .catch(() => {
        if (active) setMessage('Saved drawing could not be loaded. Close and retry.');
      });
    return () => {
      active = false;
    };
  }, [key]);

  const change = (next: History) => {
    setHistory(next);
    historyRef.current = next;
    const owner = key;
    void persist(owner, JSON.stringify(next.strokes)).catch(() => {
      if (scope.current === owner) setMessage('Drawing is in memory, but could not be saved on this device.');
    });
  };

  const finish = (raw: Point[], origin: string) => {
    if (scope.current !== origin || loaded !== origin) return;
    try {
      const h = historyRef.current;
      if (tool === 'eraser') {
        const sample = simplify(raw, 4);
        change(commit(h, h.strokes.filter(s => !sample.some(p => hit(s, p, (12 * 1000) / width.value)))));
      } else {
        const style = toolStrokeStyle(tool, color);
        const stroke: Stroke = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2),
          color: style.color,
          width: style.width,
          opacity: style.opacity,
          segments: [
            simplify(
              raw.map(p => ({ x: (p.x * width.value) / 1000, y: (p.y * height.value) / 1000 })),
              1.5
            ).map(p => ({ x: (p.x / width.value) * 1000, y: (p.y / height.value) * 1000 })),
          ],
        };
        change(commit(h, [...h.strokes, stroke]));
      }
      setMessage('');
    } catch (e: any) {
      setMessage(e.message);
    }
  };

  // Coordinate plane mapping helpers: math [-6, 6] <-> SVG [140, 860] (center 500, 500, step = 60)
  const C_CENTER = 500;
  const C_STEP = 60;
  const mathToSvgX = (x: number) => C_CENTER + x * C_STEP;
  const mathToSvgY = (y: number) => C_CENTER - y * C_STEP;
  const svgToMathX = (sx: number) => Math.max(-6, Math.min(6, roundHalf((sx - C_CENTER) / C_STEP)));
  const svgToMathY = (sy: number) => Math.max(-6, Math.min(6, roundHalf((C_CENTER - sy) / C_STEP)));

  // Handle direct touch/drag manipulation on the interactive visual aid!
  const handleAidTouch = (sx: number, sy: number, isTap: boolean) => {
    if (aid === 'coord') {
      const mx = svgToMathX(sx);
      const my = svgToMathY(sy);
      if (coordMode === 'line') {
        const [[x1, y1], [x2, y2]] = linePts;
        const d1 = Math.hypot(mx - x1, my - y1);
        const d2 = Math.hypot(mx - x2, my - y2);
        if (d1 <= d2) {
          if (mx !== x2 || my !== y2) setLinePts([[mx, my], [x2, y2]]);
        } else {
          if (mx !== x1 || my !== y1) setLinePts([[x1, y1], [mx, my]]);
        }
      } else if (coordMode === 'parabola') {
        const [[vx, vy], [px, py]] = parabolaPts;
        const dV = Math.hypot(mx - vx, my - vy);
        const dP = Math.hypot(mx - px, my - py);
        if (dV <= dP) {
          const nextPx = mx === px ? mx + 1 : px;
          setParabolaPts([[mx, my], [nextPx, py]]);
        } else {
          if (mx !== vx) setParabolaPts([[vx, vy], [mx, my]]);
        }
      } else if (coordMode === 'points') {
        setPlotPts(prev =>
          prev.map((pt, i) => (i === activePlotIdx ? [mx, my] : pt))
        );
      } else if (coordMode === 'polygon') {
        // Move nearest vertex
        let bestIdx = 0;
        let bestDist = Infinity;
        polyVerts.forEach(([vx, vy], idx) => {
          const d = Math.hypot(mx - vx, my - vy);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        });
        setPolyVerts(prev => prev.map((pt, idx) => (idx === bestIdx ? [mx, my] : pt)));
      }
      return;
    }

    if (aid === 'angle') {
      const cx = 500;
      const cy = 640;
      const dx = sx - cx;
      const dy = cy - sy;
      let deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      if (deg < 0) deg = dy < 0 ? (dx < 0 ? 180 : 0) : deg + 360;
      deg = Math.max(0, Math.min(180, deg));
      setAngleDeg(deg);
      return;
    }

    if (aid === 'venn' && isTap) {
      // Circle A center (380, 440), r=200; Circle B center (620, 440), r=200
      const dA = Math.hypot(sx - 380, sy - 440);
      const dB = Math.hypot(sx - 620, sy - 440);
      const inA = dA <= 200;
      const inB = dB <= 200;
      if (inA && inB) {
        setVennShaded(s => ({ ...s, both: !s.both }));
      } else if (inA) {
        setVennShaded(s => ({ ...s, aOnly: !s.aOnly }));
      } else if (inB) {
        setVennShaded(s => ({ ...s, bOnly: !s.bOnly }));
      } else if (sx >= 70 && sx <= 930 && sy >= 110 && sy <= 770) {
        setVennShaded(s => ({ ...s, outside: !s.outside }));
      }
      return;
    }

    if (aid === 'numberline') {
      // Number line from sx=80 (-10) to sx=920 (+10)
      const val = Math.max(-10, Math.min(10, roundHalf(((sx - 80) / 840) * 20 - 10)));
      if (Math.abs(val - numLeft) <= Math.abs(val - numRight)) {
        setNumLeft(Math.min(val, numRight));
      } else {
        setNumRight(Math.max(val, numLeft));
      }
      return;
    }

    if (aid === 'triangle') {
      // Base corner at (240, 680). Horizontal leg b along x (240..840), vertical leg a along y (680..160)
      if (sx > 320 && sy > 520) {
        const nextB = Math.max(1, Math.min(12, Math.round((sx - 240) / 45)));
        setTriLegB(nextB);
      } else {
        const nextA = Math.max(1, Math.min(12, Math.round((680 - sy) / 40)));
        setTriLegA(nextA);
      }
      return;
    }

    if (aid === 'circle') {
      const cx = 500;
      const cy = 470;
      const dx = sx - cx;
      const dy = cy - sy;
      let deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      if (deg < 0) deg += 360;
      setCircleAngle(Math.max(5, Math.min(355, deg)));
    }
  };

  const pan = Gesture.Pan()
    .enabled(loaded === key && (annotate ? draw : true))
    .minDistance(0)
    .onBegin(e => {
      const p = {
        x: Math.max(0, Math.min(1000, (e.x / width.value) * 1000)),
        y: Math.max(0, Math.min(1000, (e.y / height.value) * 1000)),
      };
      if (!isPenActive) {
        runOnJS(handleAidTouch)(p.x, p.y, true);
        return;
      }
      points.value = [p];
      live.value = `M${p.x},${p.y}`;
    })
    .onUpdate(e => {
      const p = {
        x: Math.max(0, Math.min(1000, (e.x / width.value) * 1000)),
        y: Math.max(0, Math.min(1000, (e.y / height.value) * 1000)),
      };
      if (!isPenActive) {
        runOnJS(handleAidTouch)(p.x, p.y, false);
        return;
      }
      points.value =
        points.value.length >= 512 ? [...points.value.filter((_, i) => i % 2 === 0), p] : [...points.value, p];
      live.value = points.value.map((q, i) => `${i ? 'L' : 'M'}${q.x},${q.y}`).join(' ');
    })
    .onEnd(() => {
      if (isPenActive && points.value.length > 0) {
        runOnJS(finish)(points.value, key);
      }
      live.value = '';
    })
    .onFinalize(() => {
      live.value = '';
    });

  const button = (label: string, action: () => void, disabled = false, active = false) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={action}
      style={[
        styles.button,
        active && styles.buttonActive,
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text style={[styles.buttonText, active && styles.buttonTextActive]}>{label}</Text>
    </Pressable>
  );

  const renderSvgAid = () => {
    if (aid === 'none') return null;

    // 1. INTERACTIVE COORDINATE PLANE (CONNECTED LINES, PARABOLAS, POINTS, POLYGONS)
    if (aid === 'coord') {
      const ticks = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];
      const minSvg = mathToSvgX(-6);
      const maxSvg = mathToSvgX(6);

      // Compute connected curve / line / polygon
      let graphOverlay: React.ReactNode = null;
      let readoutTitle = '';
      let readoutSub = '';

      if (coordMode === 'line') {
        const [[x1, y1], [x2, y2]] = linePts;
        const dx = x2 - x1;
        const dy = y2 - y1;
        let lineX1 = x1;
        let lineY1 = y1;
        let lineX2 = x2;
        let lineY2 = y2;
        if (Math.abs(dx) < 1e-9) {
          lineX1 = x1;
          lineY1 = -6.5;
          lineX2 = x1;
          lineY2 = 6.5;
          readoutTitle = `Vertical Line: x = ${x1} (Slope Undefined)`;
        } else {
          const m = dy / dx;
          const b = y1 - m * x1;
          lineX1 = -6.5;
          lineY1 = m * lineX1 + b;
          lineX2 = 6.5;
          lineY2 = m * lineX2 + b;
          const bStr = b >= 0 ? `+ ${b.toFixed(2)}` : `- ${Math.abs(b).toFixed(2)}`;
          readoutTitle = `Line Equation: y = ${m.toFixed(2)}x ${bStr} · Slope m = ${m.toFixed(2)}`;
        }
        readoutSub = `Drag Point A(${x1}, ${y1}) or Point B(${x2}, ${y2}) on the grid · Distance |AB| = ${Math.hypot(dx, dy).toFixed(2)}`;

        graphOverlay = (
          <G>
            {/* Full extended straight line connecting A and B */}
            <Line
              x1={mathToSvgX(lineX1)}
              y1={mathToSvgY(lineY1)}
              x2={mathToSvgX(lineX2)}
              y2={mathToSvgY(lineY2)}
              stroke="#c8902e"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Rise / Run right-triangle dashed helper */}
            <Line
              x1={mathToSvgX(x1)}
              y1={mathToSvgY(y1)}
              x2={mathToSvgX(x2)}
              y2={mathToSvgY(y1)}
              stroke="#9a6812"
              strokeWidth="3"
              strokeDasharray="8,8"
            />
            <Line
              x1={mathToSvgX(x2)}
              y1={mathToSvgY(y1)}
              x2={mathToSvgX(x2)}
              y2={mathToSvgY(y2)}
              stroke="#9a6812"
              strokeWidth="3"
              strokeDasharray="8,8"
            />
            {/* Point A */}
            <Circle cx={mathToSvgX(x1)} cy={mathToSvgY(y1)} r="15" fill="#70394c" stroke="#fffaf0" strokeWidth="4" />
            <SvgText
              x={mathToSvgX(x1)}
              y={mathToSvgY(y1) - 22}
              fill="#70394c"
              fontSize="22"
              fontWeight="800"
              textAnchor="middle"
            >
              {`A(${x1}, ${y1})`}
            </SvgText>
            {/* Point B */}
            <Circle cx={mathToSvgX(x2)} cy={mathToSvgY(y2)} r="15" fill="#d97706" stroke="#fffaf0" strokeWidth="4" />
            <SvgText
              x={mathToSvgX(x2)}
              y={mathToSvgY(y2) - 22}
              fill="#b45309"
              fontSize="22"
              fontWeight="800"
              textAnchor="middle"
            >
              {`B(${x2}, ${y2})`}
            </SvgText>
          </G>
        );
      } else if (coordMode === 'parabola') {
        const [[vx, vy], [px, py]] = parabolaPts;
        const a = px !== vx ? (py - vy) / ((px - vx) ** 2) : 0;
        const pts: string[] = [];
        for (let x = -6.2; x <= 6.2; x += 0.15) {
          const y = a * ((x - vx) ** 2) + vy;
          if (y >= -6.8 && y <= 6.8) {
            pts.push(`${pts.length === 0 ? 'M' : 'L'} ${mathToSvgX(x)} ${mathToSvgY(y)}`);
          }
        }
        const mirrorX = 2 * vx - px;
        readoutTitle = `Parabola: y = ${a.toFixed(2)}(x - ${vx})² + ${vy}`;
        readoutSub = `Drag Vertex V(${vx}, ${vy}) or Point P(${px}, ${py}) · Axis of Symmetry x = ${vx}`;

        graphOverlay = (
          <G>
            {/* Axis of symmetry */}
            <Line
              x1={mathToSvgX(vx)}
              y1={minSvg}
              x2={mathToSvgX(vx)}
              y2={maxSvg}
              stroke="#9a6812"
              strokeWidth="3"
              strokeDasharray="10,8"
            />
            {/* Connected parabola curve */}
            {pts.length > 1 && (
              <Path d={pts.join(' ')} fill="none" stroke="#c8902e" strokeWidth="6" strokeLinecap="round" />
            )}
            {/* Mirror point P' */}
            {mirrorX >= -6 && mirrorX <= 6 && (
              <Circle
                cx={mathToSvgX(mirrorX)}
                cy={mathToSvgY(py)}
                r="11"
                fill="#059669"
                stroke="#fffaf0"
                strokeWidth="3"
              />
            )}
            {/* Vertex V */}
            <Circle cx={mathToSvgX(vx)} cy={mathToSvgY(vy)} r="15" fill="#70394c" stroke="#fffaf0" strokeWidth="4" />
            <SvgText
              x={mathToSvgX(vx)}
              y={mathToSvgY(vy) + 34}
              fill="#70394c"
              fontSize="22"
              fontWeight="800"
              textAnchor="middle"
            >
              {`V(${vx}, ${vy})`}
            </SvgText>
            {/* Pass-through Point P */}
            <Circle cx={mathToSvgX(px)} cy={mathToSvgY(py)} r="15" fill="#d97706" stroke="#fffaf0" strokeWidth="4" />
            <SvgText
              x={mathToSvgX(px)}
              y={mathToSvgY(py) - 22}
              fill="#b45309"
              fontSize="22"
              fontWeight="800"
              textAnchor="middle"
            >
              {`P(${px}, ${py})`}
            </SvgText>
          </G>
        );
      } else if (coordMode === 'points') {
        const activePt = plotPts[activePlotIdx] || [0, 0];
        readoutTitle = `Plotted Points: ${plotPts.map((pt, i) => `P${i + 1}(${pt[0]}, ${pt[1]})`).join(' · ')}`;
        readoutSub = `Tap anywhere on the grid to place P${activePlotIdx + 1} · Distance from origin = ${Math.hypot(
          activePt[0],
          activePt[1]
        ).toFixed(2)}`;

        graphOverlay = (
          <G>
            {plotPts.map(([px, py], idx) => (
              <G key={idx}>
                {/* Dashed coordinate drop lines to X and Y axes */}
                <Line
                  x1={mathToSvgX(px)}
                  y1={mathToSvgY(0)}
                  x2={mathToSvgX(px)}
                  y2={mathToSvgY(py)}
                  stroke="#9c7a86"
                  strokeWidth="3"
                  strokeDasharray="6,6"
                />
                <Line
                  x1={mathToSvgX(0)}
                  y1={mathToSvgY(py)}
                  x2={mathToSvgX(px)}
                  y2={mathToSvgY(py)}
                  stroke="#9c7a86"
                  strokeWidth="3"
                  strokeDasharray="6,6"
                />
                <Circle
                  cx={mathToSvgX(px)}
                  cy={mathToSvgY(py)}
                  r={idx === activePlotIdx ? '16' : '12'}
                  fill={idx === activePlotIdx ? '#70394c' : '#d97706'}
                  stroke="#fffaf0"
                  strokeWidth="4"
                />
                <SvgText
                  x={mathToSvgX(px)}
                  y={mathToSvgY(py) - 22}
                  fill="#70394c"
                  fontSize="22"
                  fontWeight="800"
                  textAnchor="middle"
                >
                  {`P${idx + 1}(${px}, ${py})`}
                </SvgText>
              </G>
            ))}
          </G>
        );
      } else if (coordMode === 'polygon') {
        let perim = 0;
        let shoelace = 0;
        for (let i = 0; i < polyVerts.length; i++) {
          const [x1, y1] = polyVerts[i];
          const [x2, y2] = polyVerts[(i + 1) % polyVerts.length];
          perim += Math.hypot(x2 - x1, y2 - y1);
          shoelace += x1 * y2 - x2 * y1;
        }
        const area = Math.abs(shoelace) / 2;
        const polyPointsStr = polyVerts.map(([x, y]) => `${mathToSvgX(x)},${mathToSvgY(y)}`).join(' ');
        readoutTitle = `Polygon (${polyVerts.length}-gon) · Area = ${area.toFixed(2)} · Perimeter = ${perim.toFixed(2)}`;
        readoutSub = `Drag any vertex V1–V${polyVerts.length} on the coordinate grid to reshape the polygon`;

        graphOverlay = (
          <G>
            <Polygon
              points={polyPointsStr}
              fill="rgba(200,144,46,0.22)"
              stroke="#70394c"
              strokeWidth="5"
              strokeLinejoin="round"
            />
            {polyVerts.map(([vx, vy], idx) => (
              <G key={idx}>
                <Circle
                  cx={mathToSvgX(vx)}
                  cy={mathToSvgY(vy)}
                  r="14"
                  fill="#70394c"
                  stroke="#fffaf0"
                  strokeWidth="4"
                />
                <SvgText
                  x={mathToSvgX(vx)}
                  y={mathToSvgY(vy) - 20}
                  fill="#70394c"
                  fontSize="20"
                  fontWeight="800"
                  textAnchor="middle"
                >
                  {`V${idx + 1}(${vx},${vy})`}
                </SvgText>
              </G>
            ))}
          </G>
        );
      }

      return (
        <G>
          <Rect x="105" y="105" width="790" height="790" rx="18" fill="#fdfaf3" stroke="#d8c3a5" strokeWidth="3" />
          {/* Coordinate grid lines */}
          {ticks.map(t => (
            <G key={t}>
              <Line
                x1={mathToSvgX(t)}
                y1={minSvg}
                x2={mathToSvgX(t)}
                y2={maxSvg}
                stroke={t === 0 ? '#70394c' : '#e6dac8'}
                strokeWidth={t === 0 ? '4' : '2'}
              />
              <Line
                x1={minSvg}
                y1={mathToSvgY(t)}
                x2={maxSvg}
                y2={mathToSvgY(t)}
                stroke={t === 0 ? '#70394c' : '#e6dac8'}
                strokeWidth={t === 0 ? '4' : '2'}
              />
              {t !== 0 && t % 2 === 0 && (
                <>
                  <SvgText
                    x={mathToSvgX(t)}
                    y={C_CENTER + 28}
                    fill="#70394c"
                    fontSize="19"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {String(t)}
                  </SvgText>
                  <SvgText
                    x={C_CENTER - 16}
                    y={mathToSvgY(t) + 7}
                    fill="#70394c"
                    fontSize="19"
                    fontWeight="700"
                    textAnchor="end"
                  >
                    {String(t)}
                  </SvgText>
                </>
              )}
            </G>
          ))}
          <SvgText x={maxSvg + 18} y={C_CENTER + 7} fill="#70394c" fontSize="24" fontWeight="800">
            x
          </SvgText>
          <SvgText x={C_CENTER + 12} y={minSvg - 10} fill="#70394c" fontSize="24" fontWeight="800">
            y
          </SvgText>
          {graphOverlay}
          {/* Live formula banner at bottom of SVG */}
          <Rect x="80" y="905" width="840" height="76" rx="14" fill="#fff6e5" stroke="#e9bc58" strokeWidth="3" />
          <SvgText x="500" y="936" fill="#70394c" fontSize="22" fontWeight="800" textAnchor="middle">
            {readoutTitle}
          </SvgText>
          <SvgText x="500" y="966" fill="#6e5a4f" fontSize="18" fontWeight="700" textAnchor="middle">
            {readoutSub}
          </SvgText>
        </G>
      );
    }

    // 2. INTERACTIVE ANGLE PROTRACTOR (TOUCH / DRAG RAY DIRECTLY)
    if (aid === 'angle') {
      const cx = 500;
      const cy = 640;
      const r = 340;
      const rayEnd = polarToCartesian(cx, cy, r, angleDeg);
      const arcPath = describeArc(cx, cy, 125, 0, Math.max(1, angleDeg));
      const ticks = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180];
      const classification =
        angleDeg === 0
          ? 'Zero Angle'
          : angleDeg < 90
          ? 'Acute Angle'
          : angleDeg === 90
          ? 'Right Angle (90°)'
          : angleDeg < 180
          ? 'Obtuse Angle'
          : 'Straight Angle (180°)';

      return (
        <G>
          <Path d={describeArc(cx, cy, r, 0, 180)} fill="#fdf6ec" stroke="#d8c3a5" strokeWidth="4" />
          <Line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="#d8c3a5" strokeWidth="4" />
          {ticks.map(t => {
            const inner = polarToCartesian(cx, cy, r - (t % 30 === 0 ? 28 : 16), t);
            const outer = polarToCartesian(cx, cy, r, t);
            const lbl = polarToCartesian(cx, cy, r - 56, t);
            const guide = polarToCartesian(cx, cy, r - 28, t);
            return (
              <G key={t}>
                {t % 30 === 0 && (
                  <Line
                    x1={cx}
                    y1={cy}
                    x2={guide.x}
                    y2={guide.y}
                    stroke="#efe4d4"
                    strokeWidth="2"
                    strokeDasharray="6,6"
                  />
                )}
                <Line
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                  stroke="#9c7a86"
                  strokeWidth={t % 30 === 0 ? '3' : '2'}
                />
                {t % 15 === 0 && (
                  <SvgText x={lbl.x} y={lbl.y + 7} fill="#70394c" fontSize="19" fontWeight="800" textAnchor="middle">
                    {`${t}°`}
                  </SvgText>
                )}
              </G>
            );
          })}
          {/* Swept sector & arc */}
          <Path d={`${arcPath} L ${cx} ${cy} Z`} fill="rgba(217,119,6,0.20)" />
          <Path d={arcPath} fill="none" stroke="#d97706" strokeWidth="6" />
          {/* Base ray OA */}
          <Line x1={cx} y1={cy} x2={cx + r} y2={cy} stroke="#70394c" strokeWidth="7" strokeLinecap="round" />
          {/* Draggable ray OB */}
          <Line x1={cx} y1={cy} x2={rayEnd.x} y2={rayEnd.y} stroke="#d97706" strokeWidth="8" strokeLinecap="round" />
          <Circle cx={cx} cy={cy} r="13" fill="#70394c" />
          <Circle cx={rayEnd.x} cy={rayEnd.y} r="20" fill="#d97706" stroke="#fffaf0" strokeWidth="4" />
          {/* Live angle readout card */}
          <Rect x="90" y="730" width="820" height="110" rx="16" fill="#fff6e5" stroke="#e9bc58" strokeWidth="3" />
          <SvgText x="500" y="772" fill="#70394c" fontSize="28" fontWeight="800" textAnchor="middle">
            {`θ = ${angleDeg}° · ${classification}`}
          </SvgText>
          <SvgText x="500" y="814" fill="#6e5a4f" fontSize="21" fontWeight="700" textAnchor="middle">
            {`Complement: ${angleDeg <= 90 ? `${90 - angleDeg}°` : 'N/A (>90°)'} · Supplement: ${
              180 - angleDeg
            }° · Drag orange handle to rotate`}
          </SvgText>
        </G>
      );
    }

    // 3. INTERACTIVE VENN DIAGRAM (TAP REGIONS TO SHADE + LIVE SET CARDINALITY)
    if (aid === 'venn') {
      const nA = vennCounts.aOnly + vennCounts.both;
      const nB = vennCounts.bOnly + vennCounts.both;
      const nUnion = vennCounts.aOnly + vennCounts.both + vennCounts.bOnly;
      const nTotal = nUnion + vennCounts.outside;
      return (
        <G>
          <Rect
            x="70"
            y="110"
            width="860"
            height="660"
            rx="24"
            fill={vennShaded.outside ? 'rgba(59,130,246,0.12)' : '#fdf8f0'}
            stroke="#cbb8a0"
            strokeWidth="4"
          />
          <SvgText x="110" y="160" fill="#70394c" fontSize="24" fontWeight="800">
            {`Universal Set U · Outside (A ∪ B)' = ${vennCounts.outside}`}
          </SvgText>
          {/* Circle A */}
          <Circle
            cx="380"
            cy="440"
            r="200"
            fill={vennShaded.aOnly ? 'rgba(112,57,76,0.28)' : 'rgba(112,57,76,0.06)'}
            stroke="#70394c"
            strokeWidth="5"
          />
          {/* Circle B */}
          <Circle
            cx="620"
            cy="440"
            r="200"
            fill={vennShaded.bOnly ? 'rgba(217,119,6,0.28)' : 'rgba(217,119,6,0.06)'}
            stroke="#d97706"
            strokeWidth="5"
          />
          {/* Intersection lens A ∩ B */}
          <Path
            d="M 500 280 A 200 200 0 0 1 500 600 A 200 200 0 0 1 500 280"
            fill={vennShaded.both ? 'rgba(16,185,129,0.38)' : 'rgba(255,250,240,0.65)'}
            stroke="#059669"
            strokeWidth="4"
          />
          <SvgText x="290" y="395" fill="#70394c" fontSize="25" fontWeight="800" textAnchor="middle">
            Only A
          </SvgText>
          <SvgText x="290" y="455" fill="#70394c" fontSize="42" fontWeight="900" textAnchor="middle">
            {String(vennCounts.aOnly)}
          </SvgText>

          <SvgText x="500" y="395" fill="#065f46" fontSize="24" fontWeight="800" textAnchor="middle">
            A ∩ B
          </SvgText>
          <SvgText x="500" y="455" fill="#065f46" fontSize="42" fontWeight="900" textAnchor="middle">
            {String(vennCounts.both)}
          </SvgText>

          <SvgText x="710" y="395" fill="#b45309" fontSize="25" fontWeight="800" textAnchor="middle">
            Only B
          </SvgText>
          <SvgText x="710" y="455" fill="#b45309" fontSize="42" fontWeight="900" textAnchor="middle">
            {String(vennCounts.bOnly)}
          </SvgText>

          <Rect x="70" y="800" width="860" height="115" rx="16" fill="#fff6e5" stroke="#e9bc58" strokeWidth="3" />
          <SvgText x="500" y="842" fill="#70394c" fontSize="24" fontWeight="800" textAnchor="middle">
            {`n(A) = ${nA} · n(B) = ${nB} · n(A ∩ B) = ${vennCounts.both} · n(A ∪ B) = ${nUnion} · n(U) = ${nTotal}`}
          </SvgText>
          <SvgText x="500" y="886" fill="#6e5a4f" fontSize="19" fontWeight="700" textAnchor="middle">
            {`P(A) = ${(nA / Math.max(1, nTotal)).toFixed(2)} · P(B) = ${(nB / Math.max(1, nTotal)).toFixed(
              2
            )} · P(A ∩ B) = ${(vennCounts.both / Math.max(1, nTotal)).toFixed(2)} · Tap any region to shade`}
          </SvgText>
        </G>
      );
    }

    // 4. INTERACTIVE NUMBER LINE (DRAG ENDPOINTS a & b DIRECTLY)
    if (aid === 'numberline') {
      const y = 440;
      const startX = 80;
      const endX = 920;
      const span = endX - startX;
      const posFor = (v: number) => startX + ((v + 10) / 20) * span;
      const lo = Math.min(numLeft, numRight);
      const hi = Math.max(numLeft, numRight);
      const leftX = posFor(lo);
      const rightX = posFor(hi);
      const ineq = `${lo} ${numLeftClosed ? '≤' : '<'} x ${numRightClosed ? '≤' : '<'} ${hi}`;
      const notation = `${numLeftClosed ? '[' : '('}${lo}, ${hi}${numRightClosed ? ']' : ')'}`;

      return (
        <G>
          <Rect x="45" y="290" width="910" height="290" rx="20" fill="#fdfaf3" stroke="#d8c3a5" strokeWidth="3" />
          <Line x1={startX} y1={y} x2={endX} y2={y} stroke="#70394c" strokeWidth="5" />
          {Array.from({ length: 21 }, (_, i) => i - 10).map(v => {
            const x = posFor(v);
            return (
              <G key={v}>
                <Line x1={x} y1={y - 18} x2={x} y2={y + 18} stroke="#70394c" strokeWidth={v === 0 ? '5' : '2'} />
                {v % 2 === 0 && (
                  <SvgText x={x} y={y + 52} fill="#70394c" fontSize="22" fontWeight="800" textAnchor="middle">
                    {String(v)}
                  </SvgText>
                )}
              </G>
            );
          })}
          {/* Connected interval bar */}
          <Line x1={leftX} y1={y} x2={rightX} y2={y} stroke="#d97706" strokeWidth="14" />
          <Circle
            cx={leftX}
            cy={y}
            r="16"
            fill={numLeftClosed ? '#70394c' : '#fffaf0'}
            stroke="#70394c"
            strokeWidth="5"
          />
          <SvgText x={leftX} y={y - 30} fill="#70394c" fontSize="22" fontWeight="800" textAnchor="middle">
            {`a = ${lo}`}
          </SvgText>
          <Circle
            cx={rightX}
            cy={y}
            r="16"
            fill={numRightClosed ? '#d97706' : '#fffaf0'}
            stroke="#d97706"
            strokeWidth="5"
          />
          <SvgText x={rightX} y={y - 30} fill="#b45309" fontSize="22" fontWeight="800" textAnchor="middle">
            {`b = ${hi}`}
          </SvgText>

          <Rect x="70" y="640" width="860" height="110" rx="16" fill="#fff6e5" stroke="#e9bc58" strokeWidth="3" />
          <SvgText x="500" y="685" fill="#70394c" fontSize="25" fontWeight="800" textAnchor="middle">
            {`Interval: ${notation} · Inequality: ${ineq}`}
          </SvgText>
          <SvgText x="500" y="726" fill="#6e5a4f" fontSize="20" fontWeight="700" textAnchor="middle">
            {`Distance |b - a| = ${(hi - lo).toFixed(1)} · Midpoint = ${((lo + hi) / 2).toFixed(
              2
            )} · Drag endpoints on the line`}
          </SvgText>
        </G>
      );
    }

    // 5. INTERACTIVE RIGHT TRIANGLE (DRAG VERTICES OR ADJUST LEGS)
    if (aid === 'triangle') {
      const hyp = Math.hypot(triLegA, triLegB);
      const theta = (Math.atan2(triLegA, triLegB) * 180) / Math.PI;
      const baseX = 240;
      const baseY = 660;
      const topY = Math.max(170, baseY - triLegA * 38);
      const rightX = Math.min(820, baseX + triLegB * 45);

      return (
        <G>
          <Path
            d={`M ${baseX} ${baseY} L ${rightX} ${baseY} L ${baseX} ${topY} Z`}
            fill="rgba(217,119,6,0.18)"
            stroke="#70394c"
            strokeWidth="6"
            strokeLinejoin="round"
          />
          <Rect x={baseX} y={baseY - 36} width="36" height="36" fill="none" stroke="#70394c" strokeWidth="4" />
          <Circle cx={baseX} cy={topY} r="15" fill="#70394c" stroke="#fffaf0" strokeWidth="4" />
          <Circle cx={rightX} cy={baseY} r="15" fill="#d97706" stroke="#fffaf0" strokeWidth="4" />

          <SvgText
            x={(baseX + rightX) / 2}
            y={baseY + 46}
            fill="#b45309"
            fontSize="24"
            fontWeight="800"
            textAnchor="middle"
          >
            {`Adjacent (b) = ${triLegB}`}
          </SvgText>
          <SvgText
            x={baseX - 20}
            y={(baseY + topY) / 2}
            fill="#70394c"
            fontSize="24"
            fontWeight="800"
            textAnchor="end"
          >
            {`Opposite (a) = ${triLegA}`}
          </SvgText>
          <SvgText
            x={(baseX + rightX) / 2 + 30}
            y={(baseY + topY) / 2 - 15}
            fill="#065f46"
            fontSize="24"
            fontWeight="800"
          >
            {`Hypotenuse c = ${hyp.toFixed(2)}`}
          </SvgText>

          <Rect x="70" y="750" width="860" height="120" rx="16" fill="#fff6e5" stroke="#e9bc58" strokeWidth="3" />
          <SvgText x="500" y="794" fill="#70394c" fontSize="24" fontWeight="800" textAnchor="middle">
            {`c = √(${triLegA}² + ${triLegB}²) = ${hyp.toFixed(2)} · θ = ${theta.toFixed(1)}° · Area = ${(
              0.5 *
              triLegA *
              triLegB
            ).toFixed(1)}`}
          </SvgText>
          <SvgText x="500" y="838" fill="#6e5a4f" fontSize="20" fontWeight="700" textAnchor="middle">
            {`sin θ = ${triLegA}/${hyp.toFixed(2)} (${(triLegA / hyp).toFixed(2)}) · cos θ = ${triLegB}/${hyp.toFixed(
              2
            )} (${(triLegB / hyp).toFixed(2)}) · tan θ = ${triLegA}/${triLegB} (${(triLegA / triLegB).toFixed(2)})`}
          </SvgText>
        </G>
      );
    }

    // 6. INTERACTIVE CIRCLE & SECTOR (DRAG HANDLE TO SWEEP SECTOR ANGLE)
    if (aid === 'circle') {
      const cx = 500;
      const cy = 450;
      const r = 240;
      const end = polarToCartesian(cx, cy, r, circleAngle);
      const arc = describeArc(cx, cy, r, 0, circleAngle);
      const arcLen = (circleAngle / 360) * 2 * Math.PI * circleRadius;
      const sectorArea = (circleAngle / 360) * Math.PI * circleRadius * circleRadius;

      return (
        <G>
          <Circle cx={cx} cy={cy} r={r} fill="#fdf8f0" stroke="#70394c" strokeWidth="5" />
          <Path d={`${arc} L ${cx} ${cy} Z`} fill="rgba(217,119,6,0.22)" stroke="#d97706" strokeWidth="5" />
          <Line x1={cx} y1={cy} x2={cx + r} y2={cy} stroke="#70394c" strokeWidth="6" />
          <Line x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="#d97706" strokeWidth="6" />
          <Circle cx={cx} cy={cy} r="10" fill="#70394c" />
          <Circle cx={end.x} cy={end.y} r="18" fill="#d97706" stroke="#fffaf0" strokeWidth="4" />
          <SvgText x={cx + r / 2} y={cy + 32} fill="#70394c" fontSize="22" fontWeight="800" textAnchor="middle">
            {`r = ${circleRadius}`}
          </SvgText>

          <Rect x="70" y="750" width="860" height="120" rx="16" fill="#fff6e5" stroke="#e9bc58" strokeWidth="3" />
          <SvgText x="500" y="794" fill="#70394c" fontSize="24" fontWeight="800" textAnchor="middle">
            {`Central Angle θ = ${circleAngle}° · Radius r = ${circleRadius}`}
          </SvgText>
          <SvgText x="500" y="838" fill="#6e5a4f" fontSize="20" fontWeight="700" textAnchor="middle">
            {`Arc Length s = ${arcLen.toFixed(2)} · Sector Area A = ${sectorArea.toFixed(2)} · Total Area πr² = ${(
              Math.PI *
              circleRadius *
              circleRadius
            ).toFixed(2)}`}
          </SvgText>
        </G>
      );
    }

    return null;
  };

  return (
    <GestureHandlerRootView
      accessibilityViewIsModal={!annotate}
      style={[StyleSheet.absoluteFill, { backgroundColor: annotate ? 'transparent' : '#fffaf0' }]}
      pointerEvents="box-none"
    >
      <View
        style={styles.toolbar}
        onLayout={e => setToolbarHeight(e.nativeEvent.layout.height + 18)}
        pointerEvents="auto"
      >
        {/* ROW 1: Clean Header Bar (Title + Question Reference + Mode Switch + Close) */}
        <View style={styles.headerRow}>
          <View style={styles.headerTitle}>
            <Text style={styles.title}>Working paper</Text>
            <Text style={styles.subtitle}>Private · never graded</Text>
          </View>
          <View style={styles.headerActions}>
            {!!question && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: reference }}
                onPress={() => setReference(!reference)}
                style={[styles.button, reference && styles.buttonActive]}
              >
                <Text style={[styles.buttonText, reference && styles.buttonTextActive]}>
                  {reference ? 'Hide question' : 'Show question reference'}
                </Text>
              </Pressable>
            )}
            {button(annotate ? 'Use working paper' : 'Annotate question', () => {
              setAnnotate(!annotate);
              setDraw(true);
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </View>
        </View>

        {!!question && reference && (
          <ScrollView style={styles.questionBox}>
            <Text style={styles.questionText}>{question}</Text>
          </ScrollView>
        )}

        {/* ROW 2: Workspace Selector Strip (Freehand Pad vs Interactive Math Tools) */}
        {!annotate && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.aidStrip}>
            {VISUAL_AIDS.map(item =>
              button(
                item.label,
                () => {
                  setAid(item.id);
                  if (item.id !== 'none') setSketchOnAid(false);
                },
                false,
                aid === item.id
              )
            )}
          </ScrollView>
        )}

        {/* ROW 3A: Freehand Drawing Toolbar (shown on Freehand Pad, Annotate mode, or when Sketching on top of an aid) */}
        {(annotate || aid === 'none' || sketchOnAid) && (
          <View style={styles.tools}>
            {annotate && button(draw ? 'Draw: on' : 'Interact: on', () => setDraw(!draw), false, draw)}
            {!annotate && aid !== 'none' &&
              button('Back to Touch Tool', () => setSketchOnAid(false), false, false)}
            {button('Pen', () => setTool('pen'), false, tool === 'pen')}
            {button('Highlight', () => setTool('highlighter'), false, tool === 'highlighter')}
            {button('Eraser', () => setTool('eraser'), false, tool === 'eraser')}
            {COLORS.map((c, i) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityLabel={`Pen colour ${i + 1}`}
                accessibilityState={{ selected: c === color }}
                onPress={() => {
                  setColor(c);
                  if (tool === 'eraser') setTool('pen');
                }}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: c,
                  borderWidth: c === color ? 3 : 1,
                  borderColor: c === color ? '#eacb72' : '#d8c8b4',
                  marginHorizontal: 2,
                }}
              />
            ))}
            {button('Undo', () => change(undo(historyRef.current)), !history.undo.length)}
            {button('Redo', () => change(redo(historyRef.current)), !history.redo.length)}
            {button(grid ? 'Hide grid' : 'Show grid', () => setGrid(!grid), false, grid)}
            {button('Clear', () => setConfirm(true), !history.strokes.length)}
          </View>
        )}

        {/* ROW 3B: Interactive Tool Controls (when an Interactive Math Aid is active & pen is off) */}
        {!annotate && aid !== 'none' && !sketchOnAid && (
          <View style={styles.aidControls}>
            {aid === 'coord' && (
              <>
                {button('Straight Line', () => setCoordMode('line'), false, coordMode === 'line')}
                {button('Parabola', () => setCoordMode('parabola'), false, coordMode === 'parabola')}
                {button('Plot Points', () => setCoordMode('points'), false, coordMode === 'points')}
                {button('Polygon', () => setCoordMode('polygon'), false, coordMode === 'polygon')}
                {coordMode === 'points' && (
                  <>
                    {plotPts.map((_, idx) =>
                      button(`Move P${idx + 1}`, () => setActivePlotIdx(idx), false, activePlotIdx === idx)
                    )}
                    {plotPts.length < 4 &&
                      button('+ Point', () => {
                        setPlotPts([...plotPts, [0, 0]]);
                        setActivePlotIdx(plotPts.length);
                      })}
                  </>
                )}
              </>
            )}

            {aid === 'angle' && (
              <>
                {[30, 45, 60, 90, 120, 135, 150, 180].map(deg =>
                  button(`${deg}°`, () => setAngleDeg(deg), false, angleDeg === deg)
                )}
                {button('-5°', () => setAngleDeg(Math.max(0, angleDeg - 5)))}
                {button('+5°', () => setAngleDeg(Math.min(180, angleDeg + 5)))}
              </>
            )}

            {aid === 'venn' && (
              <>
                {button('Only A +1', () => setVennCounts(c => ({ ...c, aOnly: c.aOnly + 1 })))}
                {button('Only A -1', () => setVennCounts(c => ({ ...c, aOnly: Math.max(0, c.aOnly - 1) })))}
                {button('A∩B +1', () => setVennCounts(c => ({ ...c, both: c.both + 1 })))}
                {button('A∩B -1', () => setVennCounts(c => ({ ...c, both: Math.max(0, c.both - 1) })))}
                {button('Only B +1', () => setVennCounts(c => ({ ...c, bOnly: c.bOnly + 1 })))}
                {button('Only B -1', () => setVennCounts(c => ({ ...c, bOnly: Math.max(0, c.bOnly - 1) })))}
              </>
            )}

            {aid === 'numberline' && (
              <>
                {button(
                  numLeftClosed ? 'Left: Closed [a' : 'Left: Open (a',
                  () => setNumLeftClosed(!numLeftClosed),
                  false,
                  numLeftClosed
                )}
                {button(
                  numRightClosed ? 'Right: Closed b]' : 'Right: Open b)',
                  () => setNumRightClosed(!numRightClosed),
                  false,
                  numRightClosed
                )}
                {button('Reset [-3, 4)', () => {
                  setNumLeft(-3);
                  setNumRight(4);
                  setNumLeftClosed(true);
                  setNumRightClosed(false);
                })}
              </>
            )}

            {aid === 'triangle' && (
              <>
                {button('3-4-5', () => {
                  setTriLegA(3);
                  setTriLegB(4);
                }, false, triLegA === 3 && triLegB === 4)}
                {button('5-12-13', () => {
                  setTriLegA(5);
                  setTriLegB(12);
                }, false, triLegA === 5 && triLegB === 12)}
                {button('6-8-10', () => {
                  setTriLegA(6);
                  setTriLegB(8);
                }, false, triLegA === 6 && triLegB === 8)}
                {button('a + 1', () => setTriLegA(Math.min(12, triLegA + 1)))}
                {button('a - 1', () => setTriLegA(Math.max(1, triLegA - 1)))}
                {button('b + 1', () => setTriLegB(Math.min(12, triLegB + 1)))}
                {button('b - 1', () => setTriLegB(Math.max(1, triLegB - 1)))}
              </>
            )}

            {aid === 'circle' && (
              <>
                {[45, 60, 90, 120, 180, 270].map(deg =>
                  button(`${deg}°`, () => setCircleAngle(deg), false, circleAngle === deg)
                )}
                {button('r - 1', () => setCircleRadius(Math.max(1, circleRadius - 1)))}
                {button('r + 1', () => setCircleRadius(Math.min(12, circleRadius + 1)))}
              </>
            )}

            {/* Toggle to allow sketching freehand notes on top of the constructed diagram */}
            {button('Sketch over diagram', () => setSketchOnAid(true), false, false)}
          </View>
        )}

        {confirm && (
          <View style={styles.confirmRow}>
            <Text style={styles.confirmText}>Clear this drawing?</Text>
            {button('Clear drawing', () => {
              change(commit(historyRef.current, []));
              setConfirm(false);
            })}
            {button('Keep drawing', () => setConfirm(false))}
          </View>
        )}

        {!!message && (
          <Text accessibilityRole="alert" style={styles.alertText}>
            {message}
          </Text>
        )}
      </View>

      <GestureDetector gesture={pan}>
        <View
          pointerEvents={annotate && !draw ? 'none' : 'auto'}
          onLayout={e => {
            width.value = e.nativeEvent.layout.width;
            height.value = e.nativeEvent.layout.height;
            setCanvasSize(e.nativeEvent.layout);
          }}
          style={[styles.canvas, { top: toolbarHeight }]}
        >
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            pointerEvents="none"
          >
            {grid && (
              <Path
                d={paperGrid(canvasSize.width, canvasSize.height)}
                fill="none"
                stroke="#c9bda9"
                strokeWidth="1"
                opacity={0.45}
              />
            )}
            {!annotate && renderSvgAid()}
            {history.strokes.map(stroke => (
              <SavedPath key={stroke.id} stroke={stroke} />
            ))}
            <AnimatedPath
              animatedProps={animated}
              stroke={color}
              strokeWidth={tool === 'highlighter' ? 18 : 4}
              opacity={tool === 'highlighter' ? 0.4 : 1}
              fill="none"
              strokeLinecap="round"
            />
          </Svg>
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    position: 'absolute',
    top: 12,
    left: 8,
    right: 8,
    zIndex: 2,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#dccdbb',
    backgroundColor: '#fffaf0',
    gap: 6,
  },
  headerTitle: { width: '100%', gap: 2 },
  subtitle: { fontSize: 12, lineHeight: 17, color: '#785e69' },
  headerRow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    gap: 6,
  },
  headerActions: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: '#613649',
  },
  questionBox: {
    maxHeight: 90,
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#f7efe2',
    borderWidth: 1,
    borderColor: '#e4d5c3',
  },
  questionText: {
    color: '#52303f',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  aidStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#ece0d0',
  },
  tools: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  aidControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  button: {
    minHeight: 32,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: '#f3e8d8',
    borderWidth: 1,
    borderColor: '#e2d3be',
  },
  buttonActive: {
    backgroundColor: '#70394c',
    borderColor: '#70394c',
  },
  buttonText: {
    color: '#613649',
    fontSize: 12,
    fontWeight: '700',
  },
  buttonTextActive: {
    color: '#ffffff',
  },
  closeBtn: {
    minHeight: 32,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: '#70394c',
  },
  closeBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
  },
  confirmText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9f1239',
  },
  alertText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9f1239',
  },
  canvas: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 175,
    bottom: 0,
  },
});
