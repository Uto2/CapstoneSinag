import WebPasswordField from '../../sinag_shared/WebPasswordField';
import SchoolLocationFields from '../../sinag_shared/SchoolLocationFields';
import '../../sinag_shared/schoolForms.css';
import Turnstile, { turnstileEnabled } from './components/Turnstile';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { jwtDecode } from 'jwt-decode';
import { motion, AnimatePresence } from 'motion/react';
import { animate, stagger } from 'animejs';
import {
  Sparkles,
  ShieldCheck,
  Smartphone,
  GraduationCap,
  Building2,
  ArrowRight,
  CheckCircle2,
  Clock,
  Send,
  RefreshCw,
  X,
  HelpCircle,
  Cpu,
  Database,
  Lock,
  Layers,
  Award,
  Sun,
  Moon,
  LogIn,
  LogOut,
  Eye,
  Trash2,
  RotateCcw,
  Zap,
  BookOpen,
  Users,
} from 'lucide-react';
import sinagLogo from './assets/logo-symbol.svg';
import './style.css';

const tokenKey = 'sinag_appadmin_token';
const themeKey = 'sinag_appadmin_theme';
const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

// ============================================================================
// RICH SHOWCASE DATA (PILLARS, MATATAG GRADES 7-10, ONBOARDING STEPS)
// ============================================================================
const PILLAR_DATA = [
  {
    id: 'student-app',
    badge: 'Android · Offline-First · BKT',
    title: '1. Student Offline Mobile App',
    shortDesc:
      'Designed for real Philippine classrooms with intermittent connectivity. Students solve step-by-step scaffolded math problems offline while Bayesian Knowledge Tracing tracks mastery in real time.',
    color: '#f59e0b',
    bgSoft: 'rgba(245, 158, 11, 0.14)',
    icon: Smartphone,
    highlights: [
      '100% offline-capable SQLite & local event ledger queue',
      'Multi-Tier (Easy / Medium / Hard) Bayesian Knowledge Tracing',
      'Fast-Track Mastery at P(L_t) ≥ 95% with Constellation map unlocks',
    ],
    specs: [
      {
        title: 'Offline-First Synchronization',
        detail:
          'Every quiz interaction is tagged with a UUID event_id and timestamp locally, syncing idempotently to PostgreSQL once connectivity returns.',
      },
      {
        title: 'Dynamic BKT Parameter Scaling',
        detail:
          'Adjusts Guess P(G) and Slip P(S) dynamically across Easy, Medium, and Hard tiers and accounts for scaffolded hint usage so mastery is never inflated.',
      },
      {
        title: 'Step-Level Micro-Skill Tagging',
        detail:
          'Breaks complex word problems into guided algebraic/geometric steps to pinpoint the exact sub-skill where a learner hesitates.',
      },
      {
        title: 'Lightweight Entry-Level APK',
        detail:
          'Optimized to run smoothly at 60 FPS on entry-level 3GB/4GB RAM Android smartphones used by DepEd public school learners.',
      },
    ],
  },
  {
    id: 'teacher-studio',
    badge: 'Educator Studio · RAG AI Co-Pilot',
    title: '2. Teacher Educator Studio & AI Co-Pilot',
    shortDesc:
      'Empowers math teachers with real-time sub-skill struggle alerts and curriculum-grounded AI remediation drafts—always keeping the human teacher in control.',
    color: '#38bdf8',
    bgSoft: 'rgba(56, 189, 248, 0.14)',
    icon: GraduationCap,
    highlights: [
      'Automated sub-skill struggle detection from BKT stagnation',
      'pgvector RAG grounded strictly in DepEd MATATAG guides',
      'Human-in-the-Loop Teacher Review Queue before publication',
    ],
    specs: [
      {
        title: 'Pinpoint Struggle Alerts',
        detail:
          'Instead of vague low scores, teachers see the exact MATATAG competency and scaffolded step where a student or section is struggling.',
      },
      {
        title: 'Curriculum-Grounded RAG Engine',
        detail:
          'Retrieves verified DepEd MATATAG curriculum chunks from PostgreSQL pgvector before drafting Socratic hints or remediation exercises.',
      },
      {
        title: 'Human-in-the-Loop Verification',
        detail:
          'AI-generated lessons and quizzes never reach students unverified—teachers inspect, edit, and approve every draft in the Review Queue.',
      },
      {
        title: 'Trimester & Prerequisite Controls',
        detail:
          'Teachers control trimester locks, module prerequisites, and explicit mastery overrides with a complete audit trail.',
      },
    ],
  },
  {
    id: 'school-studio',
    badge: 'School-Scoped · LRN Roster & Analytics',
    title: '3. Dedicated School Admin Studio',
    shortDesc:
      'Once your school is verified here in App Admin, your designated School Administrator receives a private workspace (sinag_admin) to manage teachers, students, and analytics.',
    color: '#10b981',
    bgSoft: 'rgba(16, 185, 129, 0.14)',
    icon: Building2,
    highlights: [
      'Atomic Bulk CSV Import for 12-digit DepEd Student LRNs',
      'Automated educator credential provisioning & status controls',
      'School-wide BKT mastery pivot tables & CSV compliance exports',
    ],
    specs: [
      {
        title: 'Bulk 12-Digit LRN CSV Provisioning',
        detail:
          'Upload up to 1,000 students per CSV with pre-flight row validation and automatic temporary password generation (LRN-<12digits>).',
      },
      {
        title: 'Strict Multi-School Tenant Isolation',
        detail:
          'Every API query in sinag_admin is scoped to your school_id—your student records, classes, and analytics are never visible to other schools.',
      },
      {
        title: 'School-Wide Mastery Pivot Matrix',
        detail:
          'Track confirmed independent accuracy and BKT estimates across all Grade 7–10 DepEd MATATAG competencies with one-click CSV export.',
      },
      {
        title: 'First-Login Password Enforcement',
        detail:
          'All newly created student and teacher accounts are required to set a private password upon their first sign-in.',
      },
    ],
  },
];

const MATATAG_BY_GRADE = {
  '7': [
    {
      code: 'M7GE-IIIa-1',
      name: 'Polygon Interior & Exterior Angle Sum',
      domain: 'Measurement and Geometry',
      term: 'Trimester 1',
      problem:
        'A regular hexagon is used as the floor tile pattern of a classroom in Cebu. Find the sum of its interior angles and the measure of each interior angle.',
      steps: [
        'Step 1: Identify the number of sides n of a regular hexagon → Expected: 6',
        'Step 2: Apply S = (n - 2) × 180° to find the interior angle sum → Expected: 720',
        'Step 3: Divide 720° by n = 6 for each interior angle → Expected: 120',
      ],
      aiHint:
        'Remember the DepEd MATATAG polygon triangulation rule: any n-sided polygon can be divided into (n − 2) non-overlapping triangles from one vertex, each having 180°.',
    },
    {
      code: 'M7NS-Ia-2',
      name: 'Operations on Rational Numbers & Percentages',
      domain: 'Numbers and Algebra',
      term: 'Trimester 1',
      problem:
        'A school cooperative offers a 15% student discount on a math workbook originally priced at ₱240. What is the discounted price?',
      steps: [
        'Step 1: Convert 15% to decimal and multiply by 240 to find the discount → Expected: 36',
        'Step 2: Subtract the discount from the original price (240 - 36) → Expected: 204',
      ],
      aiHint:
        'To find 15% of 240 mentally, find 10% (₱24) and add half of that (5% = ₱12). Then subtract that total discount from ₱240.',
    },
  ],
  '8': [
    {
      code: 'M8AL-IIa-2',
      name: 'Linear Functions, Slope & Intercept Modeling',
      domain: 'Numbers and Algebra',
      term: 'Trimester 2',
      problem:
        'A line passes through the points (0, 3) and (4, 11). Determine its slope m and write its equation in slope-intercept form y = mx + b.',
      steps: [
        'Step 1: Compute the slope m = (11 - 3) / (4 - 0) → Expected: 2',
        'Step 2: Identify the y-intercept b from (0, 3) → Expected: 3',
        'Step 3: Write the linear equation → Expected: y = 2x + 3',
      ],
      aiHint:
        'Slope measures rise over run: m = (y₂ − y₁) / (x₂ − x₁). Since (0, 3) lies on the y-axis, b is directly 3.',
    },
  ],
  '9': [
    {
      code: 'M9AL-Ia-1',
      name: 'Quadratic Equations & Discriminant Analysis',
      domain: 'Numbers and Algebra',
      term: 'Trimester 1',
      problem:
        'Given the quadratic equation x² - 6x + 8 = 0, compute the discriminant D = b² - 4ac and find its roots.',
      steps: [
        'Step 1: Compute D = (-6)² - 4(1)(8) → Expected: 4',
        'Step 2: Factor (x - 2)(x - 4) = 0 and state the positive roots → Expected: 2, 4',
      ],
      aiHint:
        'Here a = 1, b = -6, and c = 8. Because D = 36 - 32 = 4 is a positive perfect square, the quadratic has two distinct rational roots.',
    },
  ],
  '10': [
    {
      code: 'M10GE-IIa-1',
      name: 'Circle Chords, Arcs, Central & Inscribed Angles',
      domain: 'Measurement and Geometry',
      term: 'Trimester 2',
      problem:
        'In Circle O, central angle ∠AOB intercepts minor arc AB and measures 84°. What is the measure of any inscribed angle ∠ACB intercepting the same arc AB?',
      steps: [
        'Step 1: Determine the measure of intercepted minor arc AB → Expected: 84',
        'Step 2: Apply the Inscribed Angle Theorem (half of the intercepted arc) → Expected: 42',
      ],
      aiHint:
        'By the DepEd Grade 10 Inscribed Angle Theorem, the measure of an inscribed angle is always half the measure of its intercepted arc (or central angle).',
    },
  ],
};

const ONBOARDING_JOURNEY = [
  {
    step: 'STEP 01',
    title: 'Submit School Application',
    short: 'School Principal or ICT Coordinator submits your DepEd School ID & official email.',
    popupTitle: 'Step 1: Institutional Application & Domain Check',
    popupDesc:
      'Prospective schools apply through this portal by providing their official DepEd School Name, 6-digit School ID/Code, Region/Division, Representative Name, and official institutional email (@deped.gov.ph or .edu.ph).',
    bullets: [
      'Prevents duplicate school codes across the platform',
      'Captures official representative role (Principal, Math Dept. Head, ICT Coordinator)',
      'Immediately enters the SINAG Onboarding Verification Queue',
    ],
  },
  {
    step: 'STEP 02',
    title: 'Platform Team Verification',
    short: 'SINAG onboarding staff verify your school credentials to protect student privacy.',
    popupTitle: 'Step 2: Human Verification & Data Privacy Compliance',
    popupDesc:
      'Just like Google Workspace for Education and Canva for Education, SINAG verifies that every school workspace is requested by an authorized school official in compliance with the Philippine Data Privacy Act of 2012 (RA 10173).',
    bullets: [
      'Verifies DepEd School ID against regional school directories',
      'Confirms institutional email ownership before provisioning',
      'One-click approval by SINAG App Admin staff',
    ],
  },
  {
    step: 'STEP 03',
    title: '48-Hour Single-Use Setup Link',
    short: 'A cryptographic single-use activation link is emailed to your official school inbox.',
    popupTitle: 'Step 3: Cryptographic 48-Hour Single-Use Token',
    popupDesc:
      'Upon approval, SINAG generates a 256-bit random token, stores only its SHA-256 hash in PostgreSQL, and emails a 48-hour single-use setup link to the school administrator.',
    bullets: [
      'Raw token is never stored in plaintext in the database',
      'Re-issuing an invitation automatically expires any earlier unused link',
      'Single-use atomic transaction prevents replay attacks',
    ],
  },
  {
    step: 'STEP 04',
    title: 'Launch School Admin Studio',
    short: 'Set your password, bulk-import student LRNs via CSV, and onboard your math teachers.',
    popupTitle: 'Step 4: Dedicated School Workspace Activation',
    popupDesc:
      'Clicking the activation link lets the School Admin confirm their school code, set a private password, and immediately enter the SINAG School Admin Studio (sinag_admin) with an active JWT session.',
    bullets: [
      'Instant access to Bulk 12-Digit Student LRN CSV Import',
      'Automated educator credential generation & email delivery',
      'Full school-scoped mastery analytics and question bank access',
    ],
  },
];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================
function savedSession() {
  try {
    const token = sessionStorage.getItem(tokenKey);
    if (!token) return null;
    const claims = jwtDecode(token);
    if (claims.is_superuser && claims.exp * 1000 > Date.now()) {
      return { token, claims };
    }
  } catch {
    /* No usable App Admin session. */
  }
  sessionStorage.removeItem(tokenKey);
  return null;
}

function savedTheme() {
  try {
    return localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ============================================================================
// COMPONENT: AMBIENT FLOATING SINAG ORB & VOLUMETRIC RAYS OF LIGHT BACKDROP
// ============================================================================
function SinagSolarBackdrop() {
  const raysGroupRef = useRef(null);

  useEffect(() => {
    if (!raysGroupRef.current) return;
    const rayEls = raysGroupRef.current.querySelectorAll('.solar-ray-line');
    const anim = animate(rayEls, {
      opacity: [0.15, 0.65, 0.15],
      scale: [0.92, 1.08, 0.92],
      delay: stagger(140),
      duration: 3600,
      loop: true,
      ease: 'inOutSine',
    });
    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, []);

  const rayAngles = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

  return (
    <div className="solar-backdrop" aria-hidden="true">
      <div className="solar-conic-beam" />

      <motion.div
        className="ambient-orb-watermark"
        animate={{
          y: [-18, 18, -18],
          rotate: [-4, 4, -4],
          scale: [0.98, 1.03, 0.98],
        }}
        transition={{
          duration: 9,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <svg className="ambient-rays-svg" viewBox="0 0 540 540">
          <defs>
            <radialGradient id="sinagOrbAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
              <stop offset="52%" stopColor="#f59e0b" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="270" cy="270" r="245" fill="url(#sinagOrbAura)" />
          <circle
            cx="270"
            cy="270"
            r="195"
            fill="none"
            stroke="rgba(56, 189, 248, 0.25)"
            strokeWidth="1.5"
            strokeDasharray="8 8"
          />
          <circle
            cx="270"
            cy="270"
            r="235"
            fill="none"
            stroke="rgba(245, 158, 11, 0.22)"
            strokeWidth="1.2"
            strokeDasharray="12 10"
          />
          <g ref={raysGroupRef}>
            {rayAngles.map((deg) => (
              <line
                key={deg}
                className="solar-ray-line"
                x1="270"
                y1="270"
                x2="270"
                y2="12"
                stroke={deg % 60 === 0 ? 'rgba(245, 158, 11, 0.45)' : 'rgba(56, 189, 248, 0.38)'}
                strokeWidth={deg % 60 === 0 ? '3' : '1.8'}
                strokeLinecap="round"
                transform={`rotate(${deg} 270 270)`}
              />
            ))}
          </g>
        </svg>
        <img className="sinag-brand-image" src={sinagLogo} alt="" />
      </motion.div>
    </div>
  );
}

// ============================================================================
// COMPONENT: HERO FLOATING SINAG EMBLEM WITH ANIME.JS RAYS OF LIGHT
// ============================================================================
function FloatingHeroSinagEmblem() {
  const spokeRef = useRef(null);

  useEffect(() => {
    if (!spokeRef.current) return;
    const spokes = spokeRef.current.querySelectorAll('.hero-ray-spoke');
    const anim = animate(spokes, {
      opacity: [0.3, 1, 0.3],
      strokeDashoffset: [24, 0],
      delay: stagger(90),
      duration: 2400,
      loop: true,
      ease: 'inOutQuad',
    });
    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, []);

  const angles = [0, 45, 90, 135, 180, 225, 270, 315];

  return (
    <div className="hero-emblem-bar">
      <motion.div
        className="hero-floating-orb-wrap"
        animate={{ y: [-7, 7, -7] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        whileHover={{ scale: 1.12, rotate: 8 }}
      >
        <div className="hero-orb-glow" />
        <svg className="hero-orb-rays-svg" viewBox="0 0 140 140" ref={spokeRef}>
          <circle
            cx="70"
            cy="70"
            r="52"
            fill="none"
            stroke="rgba(56, 189, 248, 0.35)"
            strokeWidth="1.5"
            strokeDasharray="5 5"
          />
          {angles.map((angle) => (
            <line
              key={angle}
              className="hero-ray-spoke"
              x1="70"
              y1="14"
              x2="70"
              y2="2"
              stroke={angle % 90 === 0 ? '#f59e0b' : '#38bdf8'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="12 6"
              transform={`rotate(${angle} 70 70)`}
            />
          ))}
        </svg>
        <img src={sinagLogo} alt="SINAG sun and book logo" className="sinag-brand-image hero-orb-img" />
      </motion.div>

      <div>
        <div className="hero-badge">
          <Zap size={13} /> PHILIPPINE DEPED MATATAG GRADES 7–10 ECOSYSTEM
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
          Official SINAG School Discovery, Verification &amp; Onboarding Portal
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// COMPONENT: ANIME.JS NUMBER COUNTER
// ============================================================================
function AnimatedNumber({ value, suffix = '' }) {
  const spanRef = useRef(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    const target = Number(value) || 0;
    const state = { val: 0 };
    const anim = animate(state, {
      val: target,
      duration: 950,
      ease: 'outExpo',
      onUpdate: () => {
        if (spanRef.current) {
          spanRef.current.textContent = `${Math.round(state.val)}${suffix}`;
        }
      },
    });
    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, [value, suffix]);

  return <span ref={spanRef}>{`${value ?? 0}${suffix}`}</span>;
}

// ============================================================================
// COMPONENT: LIVE INTERACTIVE BKT SIMULATOR (ANIME.JS + SVG CONSTELLATION)
// ============================================================================
function BktSimulatorWidget({ onOpenBktInfo }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [mastery, setMastery] = useState(42);
  const [hintShown, setHintShown] = useState(false);
  const [logText, setLogText] = useState(
    'Initial Prior P(L₀) = 42%. Solve scaffolded steps to reach ≥95% Mastery!'
  );

  const circleRef = useRef(null);
  const pctRef = useRef(null);
  const prevMasteryRef = useRef(42);

  const steps = [
    {
      label: 'Step 1 of 3 · Easy Tier',
      prompt: 'How many sides (n) does a regular hexagon have?',
      answer: 'n = 6 sides',
      hint: 'A hexagon ("hexa-") is a 6-sided polygon.',
    },
    {
      label: 'Step 2 of 3 · Medium Tier',
      prompt: 'Using S = (n − 2) × 180°, what is the sum of its interior angles?',
      answer: 'S = (6 − 2) × 180° = 720°',
      hint: 'Substitute n = 6 into (n − 2) × 180° → 4 × 180°.',
    },
    {
      label: 'Step 3 of 3 · Hard Tier',
      prompt: 'Since all angles are equal, what is each interior angle (720° ÷ 6)?',
      answer: '120° per interior angle',
      hint: 'Divide the total interior sum (720°) by 6 equal angles.',
    },
  ];

  useEffect(() => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    const targetOffset = circumference - (mastery / 100) * circumference;

    if (circleRef.current) {
      animate(circleRef.current, {
        strokeDashoffset: targetOffset,
        duration: 850,
        ease: 'outCubic',
      });
    }

    const counter = { v: prevMasteryRef.current };
    animate(counter, {
      v: mastery,
      duration: 850,
      ease: 'outExpo',
      onUpdate: () => {
        if (pctRef.current) {
          pctRef.current.textContent = `${Math.round(counter.v)}%`;
        }
      },
    });
    prevMasteryRef.current = mastery;
  }, [mastery]);

  function handleSolveCorrect() {
    if (mastery >= 95) {
      handleReset();
      return;
    }
    const nextMastery = stepIdx === 0 ? 68 : stepIdx === 1 ? 86 : 97;
    setMastery(nextMastery);
    setHintShown(false);
    if (nextMastery >= 95) {
      setLogText(
        '🎉 P(L_t) = 97% (≥95% Threshold)! Fast-Track Mastery unlocked + Bonus XP awarded!'
      );
    } else {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
      setLogText(
        `✓ Correct independent step! Bayesian posterior updated to P(L_t) = ${nextMastery}%.`
      );
    }
  }

  function handleUseHint() {
    setHintShown(true);
    const adjusted = Math.min(92, mastery + 9);
    setMastery(adjusted);
    setLogText(
      `💡 MATATAG RAG Hint displayed. BKT adjusted Guess parameter P(G) → P(L_t) = ${adjusted}%.`
    );
  }

  function handleReset() {
    setStepIdx(0);
    setMastery(42);
    setHintShown(false);
    setLogText('Simulation reset to initial prior P(L₀) = 42%.');
  }

  const currentStep = steps[stepIdx];
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const isMastered = mastery >= 95;

  return (
    <motion.div
      className="simulator-card"
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, type: 'spring', damping: 22 }}
    >
      <div className="simulator-top">
        <div className="simulator-title">
          <img className="sinag-brand-image"
            src={sinagLogo}
            alt=""
            style={{ width: 24, height: 24, borderRadius: '50%', objectFit: 'contain' }}
          />
          <span>Live Interactive BKT Mastery Simulator</span>
        </div>
        <button type="button" className="secondary btn-sm" onClick={onOpenBktInfo}>
          <HelpCircle size={13} /> How BKT Works
        </button>
      </div>

      <div className="bkt-visualizer-grid">
        <div className="gauge-wrap">
          <svg width="136" height="136" viewBox="0 0 136 136">
            <circle
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="11"
            />
            <circle
              ref={circleRef}
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke={isMastered ? '#10b981' : '#f59e0b'}
              strokeWidth="11"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - 0.42)}
              transform="rotate(-90 68 68)"
            />
          </svg>
          <div className="gauge-center">
            <span
              ref={pctRef}
              className="gauge-pct"
              style={{ color: isMastered ? 'var(--success)' : 'var(--accent)' }}
            >
              42%
            </span>
            <span className="gauge-caption">{isMastered ? 'MASTERED' : 'BKT P(L_t)'}</span>
          </div>
        </div>

        <div className="constellation-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
              SKILL CONSTELLATION PATH
            </span>
            <span className={`badge ${isMastered ? 'badge-success' : 'badge-warning'}`}>
              {isMastered ? '≥95% Fast-Track Ready' : currentStep.label}
            </span>
          </div>

          <svg width="100%" height="58" viewBox="0 0 320 58">
            <line
              x1="40"
              y1="29"
              x2="160"
              y2="29"
              stroke={mastery >= 65 ? '#f59e0b' : 'rgba(255,255,255,0.15)'}
              strokeWidth="3"
              strokeDasharray="5 4"
            />
            <line
              x1="160"
              y1="29"
              x2="280"
              y2="29"
              stroke={mastery >= 95 ? '#10b981' : 'rgba(255,255,255,0.15)'}
              strokeWidth="3"
              strokeDasharray="5 4"
            />
            {[
              { cx: 40, label: 'Classify', active: true, done: mastery >= 65 },
              { cx: 160, label: 'Angle Sum', active: mastery >= 65, done: mastery >= 85 },
              { cx: 280, label: 'Mastered', active: mastery >= 95, done: mastery >= 95 },
            ].map((node) => (
              <g key={node.label}>
                <circle
                  cx={node.cx}
                  cy="24"
                  r="12"
                  fill={
                    node.done
                      ? '#10b981'
                      : node.active
                        ? '#f59e0b'
                        : 'rgba(30, 41, 59, 0.9)'
                  }
                  stroke="rgba(255,255,255,0.25)"
                  strokeWidth="2"
                />
                <text
                  x={node.cx}
                  y="50"
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {node.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      <div className="problem-preview-box">
        <div className="problem-step-prompt">
          {isMastered
            ? '🏆 Topic Mastered! Student promoted to next DepEd MATATAG Constellation Node.'
            : currentStep.prompt}
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--accent)', fontFamily: 'JetBrains Mono' }}>
          {isMastered
            ? 'All 3 scaffolded steps verified.'
            : `Expected Step Output: ${currentStep.answer}`}
        </div>
        {hintShown && !isMastered && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            style={{
              marginTop: 8,
              padding: '8px 10px',
              borderRadius: 8,
              background: 'var(--accent-soft)',
              fontSize: 12,
              color: 'var(--text)',
            }}
          >
            <strong>AI Co-Pilot Hint:</strong> {currentStep.hint}
          </motion.div>
        )}
      </div>

      <div className="sim-controls">
        <button type="button" className="btn-sm" onClick={handleSolveCorrect}>
          <CheckCircle2 size={14} />
          {isMastered ? 'Replay Simulation' : 'Simulate Correct Step'}
        </button>
        {!isMastered && (
          <button type="button" className="secondary btn-sm" onClick={handleUseHint}>
            <Sparkles size={14} /> Request AI Hint
          </button>
        )}
        <button type="button" className="secondary btn-sm" onClick={handleReset}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      <div
        className="mono"
        style={{
          marginTop: 12,
          fontSize: 11.5,
          color: isMastered ? 'var(--success)' : 'var(--muted)',
        }}
      >
        {logText}
      </div>
    </motion.div>
  );
}

// ============================================================================
// MAIN APP COMPONENT
// ============================================================================
function App() {
  const [session, setSession] = useState(savedSession);
  const [theme, setTheme] = useState(savedTheme);

  // Pop-Up Modal states
  const [activePillarModal, setActivePillarModal] = useState(null);
  const [activeJourneyModal, setActiveJourneyModal] = useState(null);
  const [bktModalOpen, setBktModalOpen] = useState(false);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [challengeReset, setChallengeReset] = useState(0);
  const [selectedAppModal, setSelectedAppModal] = useState(null);
  const [selectedSchoolModal, setSelectedSchoolModal] = useState(null);

  // MATATAG Grade 7-10 Explorer state
  const [selectedGrade, setSelectedGrade] = useState('7');
  const [selectedCompIdx, setSelectedCompIdx] = useState(0);

  // Shared status messages
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Public School Application form state
  const [applyForm, setApplyForm] = useState({
    school_name: '',
    school_code: '',
    region: '',
    contact_first_name: '',
    contact_last_name: '',
    division: '',
    contact_role: 'School Principal / Head',
    email: '',
  });
  const [applySuccess, setApplySuccess] = useState('');
  const [applyError, setApplyError] = useState('');

  // Direct Invite form state (Logged-in App Admin)
  const [inviteSchoolName, setInviteSchoolName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteConfirmed, setInviteConfirmed] = useState(false);

  // Onboarding Queue & Schools state
  const [applications, setApplications] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(false);
  const [invStatusFilter, setInvStatusFilter] = useState('ALL');
  const [invSearch, setInvSearch] = useState('');
  const [schoolSearch, setSchoolSearch] = useState('');

  const token = session?.token || null;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(themeKey, theme);
    } catch {
      /* Ignore storage restrictions */
    }
  }, [theme]);

  function logout() {
    sessionStorage.removeItem(tokenKey);
    setSession(null);
    setMessage('');
    setError('');
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(base + path, {
      ...options,
      headers: {
        ...(options.body && !(options.body instanceof FormData)
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    if (res.status === 401 && token) {
      logout();
      throw new Error('Your App Admin session expired. Please sign in again.');
    }
    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await res.json()
      : await res.text();
    if (!res.ok) {
      const msg =
        (typeof payload === 'object' && payload && (payload.error || payload.detail)) ||
        'Request failed. Please try again.';
      throw new Error(msg);
    }
    return payload;
  }

  async function fetchOnboardingDesk() {
    if (!token) return;
    setLoading(true);
    try {
      const [appList, invList, schoolList] = await Promise.all([
        apiFetch('/api/v1/admin/invitations/applications/'),
        apiFetch('/api/v1/admin/invitations/'),
        apiFetch('/api/v1/admin/schools/'),
      ]);
      setApplications(Array.isArray(appList) ? appList : []);
      setInvitations(Array.isArray(invList) ? invList : []);
      setSchools(Array.isArray(schoolList) ? schoolList : []);
    } catch (err) {
      setError(err.message || 'Unable to load school onboarding desk.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!token) return;
    fetchOnboardingDesk();
  }, [token]);

  async function handleSchoolApplicationSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setApplyError('');
    setApplySuccess('');
    try {
      const data = await apiFetch('/api/v1/admin/invitations/applications/', {
        method: 'POST',
        body: JSON.stringify(applyForm),
      });
      setApplySuccess(
        data.message ||
          'Application received! Our onboarding team will verify your DepEd school details and email your 48-hour activation link.'
      );
      setApplyForm({
        school_name: '',
        school_code: '',
        region: '',
        contact_first_name: '',
    contact_last_name: '',
    division: '',
        contact_role: 'School Principal / Head',
        email: '',
      });
    } catch (err) {
      setApplyError(err.message || 'Unable to submit school application.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (busy || (turnstileEnabled && !challenge)) return;
    setBusy(true);
    setError('');
    setMessage('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const data = await apiFetch('/api/v1/auth/app-admin/login/', {
        method: 'POST',
        body: JSON.stringify({ ...fields, turnstile_token: challenge }),
      });
      const claims = jwtDecode(data.access);
      if (!claims.is_superuser) {
        throw new Error('An App Admin account is required.');
      }
      sessionStorage.setItem(tokenKey, data.access);
      setSession({ token: data.access, claims });
      setLoginModalOpen(false);
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      setBusy(false);
      setChallenge('');
      setChallengeReset(n => n + 1);
    }
  }

  async function handleSendInvite(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await apiFetch('/api/v1/admin/invitations/', {
        method: 'POST',
        body: JSON.stringify({
          school_name: inviteSchoolName.trim(),
          email: inviteEmail.trim(),
          email_confirmed: inviteConfirmed,
        }),
      });
      setMessage(data.message || 'Invitation sent to the official school email.');
      setInviteSchoolName('');
      setInviteEmail('');
      setInviteConfirmed(false);
      await fetchOnboardingDesk();
    } catch (err) {
      setError(err.message || 'Unable to send invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveApplication(app) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/v1/admin/invitations/applications/', {
        method: 'PATCH',
        body: JSON.stringify({ id: app.id, school_code: app.school_code, region: app.region, division: app.division }),
      });
      const data = await apiFetch('/api/v1/admin/invitations/', {
        method: 'POST',
        body: JSON.stringify({
          application_id: app.id,
          school_name: app.school_name,
          email: app.email,
          email_confirmed: true,
        }),
      });
      setMessage(`Approved "${app.school_name}"! ${data.message || '48-hour link sent.'}`);
      setSelectedAppModal(null);
      await fetchOnboardingDesk();
    } catch (err) {
      setInviteSchoolName(app.school_name || '');
      setInviteEmail(app.email || '');
      setInviteConfirmed(true);
      setSelectedAppModal(null);
      setError(
        err.message || 'Could not auto-dispatch email. Pre-filled the invitation form below.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDismissApplication(id) {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/api/v1/admin/invitations/applications/?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setMessage('School application removed from queue.');
      setSelectedAppModal(null);
      await fetchOnboardingDesk();
    } catch (err) {
      setError(err.message || 'Unable to remove application.');
    }
  }

  async function handleRevokeInvite(id) {
    setError('');
    setMessage('');
    try {
      const res = await apiFetch(`/api/v1/admin/invitations/?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setMessage(res.message || 'Invitation revoked.');
      await fetchOnboardingDesk();
    } catch (err) {
      setError(err.message || 'Unable to revoke invitation.');
    }
  }

  function handlePrefillResend(inv) {
    setInviteSchoolName(inv.school_name || '');
    setInviteEmail(inv.email || '');
    setInviteConfirmed(true);
    setMessage(`Pre-filled "${inv.school_name}" (${inv.email}) to dispatch a fresh 48-hour link.`);
    setError('');
  }

  const filteredInvitations = useMemo(() => {
    return invitations.filter((inv) => {
      if (invStatusFilter !== 'ALL' && inv.status !== invStatusFilter) return false;
      if (invSearch.trim()) {
        const q = invSearch.toLowerCase();
        return (
          (inv.school_name || '').toLowerCase().includes(q) ||
          (inv.email || '').toLowerCase().includes(q) ||
          (inv.school_code || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [invitations, invStatusFilter, invSearch]);

  const filteredSchools = useMemo(() => {
    if (!schoolSearch.trim()) return schools;
    const q = schoolSearch.toLowerCase();
    return schools.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.school_code || '').toLowerCase().includes(q) ||
        (s.region || '').toLowerCase().includes(q)
    );
  }, [schools, schoolSearch]);

  const counts = useMemo(() => {
    const pendingApps = applications.filter((a) => a.status === 'pending_review').length;
    const pendingInvites = invitations.filter((i) => i.status === 'pending').length;
    const acceptedInvites = invitations.filter((i) => i.status === 'accepted').length;
    return {
      pendingApps,
      pendingInvites,
      acceptedInvites,
      schools: schools.length,
    };
  }, [applications, invitations, schools]);

  const activeGradeCompetencies = MATATAG_BY_GRADE[selectedGrade] || MATATAG_BY_GRADE['7'];
  const activeCompetency =
    activeGradeCompetencies[selectedCompIdx] || activeGradeCompetencies[0];

  // ==========================================================================
  // VIEW 1: PUBLIC INTERACTIVE SHOWCASE & SCHOOL ONBOARDING PORTAL
  // ==========================================================================
  if (!token) {
    return (
      <>
        <SinagSolarBackdrop />
        <div className="shell">
          <header className="topbar">
            <div className="brand-wrap">
              <motion.div
                className="brand-logo-wrap"
                whileHover={{ rotate: 14, scale: 1.08 }}
                transition={{ type: 'spring', stiffness: 300 }}
              >
                <img src={sinagLogo} alt="SINAG Logo" className="sinag-brand-image brand-logo-img" />
              </motion.div>
              <a className="brand" href="#top">
                SINAG <span>FOR DEPED SCHOOLS</span>
              </a>
            </div>

            <nav className="nav-links" aria-label="Showcase Sections">
              <a className="nav-pill" href="#ecosystem">
                <Layers size={14} /> 3-Pillar Ecosystem
              </a>
              <a className="nav-pill" href="#matatag">
                <BookOpen size={14} /> MATATAG Grades 7–10
              </a>
              <a className="nav-pill" href="#journey">
                <ShieldCheck size={14} /> Verification Flow
              </a>
              <button
                type="button"
                className="nav-pill active"
                onClick={() => {
                  setApplySuccess('');
                  setApplyError('');
                  setApplyModalOpen(true);
                }}
              >
                <Sparkles size={14} /> Apply Your School
              </button>
            </nav>

            <div className="topbar-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                title="Switch Theme"
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setError('');
                  setLoginModalOpen(true);
                }}
              >
                <LogIn size={15} /> Staff Sign In
              </button>
            </div>
          </header>

          {/* SECTION 1: ANIMATED HERO + FLOATING SINAG EMBLEM + LIVE BKT SIMULATOR */}
          <section id="top" className="hero-section">
            <motion.div
              initial={{ opacity: 0, x: -28 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            >
              <FloatingHeroSinagEmblem />

              <h1 className="hero-title">
                Illuminate Math Mastery with{' '}
                <span className="hero-gradient-text">Offline-First BKT &amp; Grounded AI</span>
              </h1>
              <p className="hero-desc">
                SINAG (<em>&ldquo;Ray of Light&rdquo;</em>) connects an offline-capable Student
                Mobile App, a Teacher Educator Studio with RAG AI Co-Pilot, and a dedicated School
                Admin Studio—purpose-built for Philippine secondary schools.
              </p>

              <div className="hero-cta-row">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    setApplySuccess('');
                    setApplyError('');
                    setApplyModalOpen(true);
                  }}
                >
                  <Send size={15} /> Apply Your School to SINAG <ArrowRight size={15} />
                </motion.button>
                <motion.button
                  type="button"
                  className="secondary"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setBktModalOpen(true)}
                >
                  <Cpu size={15} /> Inspect BKT &amp; RAG Architecture
                </motion.button>
              </div>

              <div className="hero-stats-strip">
                <div className="hero-stat-box">
                  <div className="hero-stat-num">
                    <AnimatedNumber value={95} suffix="%" />
                  </div>
                  <div className="hero-stat-label">BKT Mastery Threshold</div>
                </div>
                <div className="hero-stat-box">
                  <div className="hero-stat-num">
                    <AnimatedNumber value={100} suffix="%" />
                  </div>
                  <div className="hero-stat-label">Offline Quiz &amp; Sync Ready</div>
                </div>
                <div className="hero-stat-box">
                  <div className="hero-stat-num">
                    G<AnimatedNumber value={7} />–G<AnimatedNumber value={10} />
                  </div>
                  <div className="hero-stat-label">DepEd MATATAG Aligned</div>
                </div>
              </div>
            </motion.div>

            <BktSimulatorWidget onOpenBktInfo={() => setBktModalOpen(true)} />
          </section>

          {/* SECTION 2: 3-PILLAR ECOSYSTEM WITH POP-UP DEEP-DIVE MODALS */}
          <section id="ecosystem" className="section-block">
            <div className="section-head">
              <div>
                <span className="hero-badge" style={{ marginBottom: 8 }}>
                  <Layers size={12} /> COMPLETE 3-PILLAR ARCHITECTURE
                </span>
                <h2>Click Any Pillar to Inspect Its Full Technical Deep-Dive</h2>
                <p>
                  Every component in SINAG has a strict boundary—no duplicate clutter. Click any
                  card below to launch an interactive pop-up specification modal.
                </p>
              </div>
            </div>

            <div className="pillars-grid-3">
              {PILLAR_DATA.map((pillar, idx) => {
                const IconComponent = pillar.icon;
                return (
                  <motion.div
                    key={pillar.id}
                    className="interactive-pillar"
                    initial={{ opacity: 0, y: 28 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -6, scale: 1.01 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.45, delay: idx * 0.1 }}
                    onClick={() => setActivePillarModal(pillar)}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 12,
                        }}
                      >
                        <div
                          className="pillar-icon-box"
                          style={{
                            background: pillar.bgSoft,
                            color: pillar.color,
                            marginBottom: 0,
                          }}
                        >
                          <IconComponent size={22} />
                        </div>
                        <span className="badge badge-neutral mono">{pillar.badge}</span>
                      </div>

                      <h3 className="pillar-title">{pillar.title}</h3>
                      <p className="pillar-desc">{pillar.shortDesc}</p>

                      <div className="pillar-highlights">
                        {pillar.highlights.map((h) => (
                          <div key={h} className="pillar-highlight-item">
                            <CheckCircle2
                              size={14}
                              color={pillar.color}
                              style={{ flexShrink: 0 }}
                            />
                            <span>{h}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pillar-footer-link">
                      <span>Open Interactive Specs Pop-Up</span>
                      <ArrowRight size={15} />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* SECTION 3: INTERACTIVE DEPED MATATAG GRADE 7-10 EXPLORER */}
          <section id="matatag" className="section-block">
            <div className="section-head">
              <div>
                <span className="hero-badge" style={{ marginBottom: 8 }}>
                  <BookOpen size={12} /> CURRICULUM &amp; SCAFFOLDING PREVIEW
                </span>
                <h2>Interactive DepEd MATATAG Grade 7–10 Explorer</h2>
                <p>
                  Switch between Grade 7 to Grade 10 below to see how SINAG decomposes official
                  DepEd MATATAG competencies into step-by-step scaffolded problems and grounded AI
                  hints.
                </p>
              </div>

              <div className="segmented">
                {['7', '8', '9', '10'].map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={selectedGrade === g ? 'active' : ''}
                    onClick={() => {
                      setSelectedGrade(g);
                      setSelectedCompIdx(0);
                    }}
                  >
                    Grade {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="explorer-card">
              <div className="competency-list">
                <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                  SELECT A GRADE {selectedGrade} MATATAG COMPETENCY
                </div>
                {activeGradeCompetencies.map((comp, idx) => (
                  <div
                    key={comp.code}
                    className={`competency-item ${selectedCompIdx === idx ? 'active' : ''}`}
                    onClick={() => setSelectedCompIdx(idx)}
                  >
                    <div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--accent)' }}>
                        {comp.code} · {comp.term}
                      </div>
                      <div style={{ fontWeight: 700, color: 'var(--text)', marginTop: 2 }}>
                        {comp.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{comp.domain}</div>
                    </div>
                    <ArrowRight size={16} color="var(--accent)" />
                  </div>
                ))}

                <div
                  style={{
                    marginTop: 'auto',
                    padding: 14,
                    borderRadius: 12,
                    background: 'var(--bg-muted)',
                    border: '1px solid var(--border)',
                    fontSize: 12.5,
                    color: 'var(--muted)',
                  }}
                >
                  <strong style={{ color: 'var(--text)' }}>Want custom school problems?</strong>{' '}
                  Once your school is onboarded, your School Admin and Teachers can author
                  school-specific questions and upload supplementary PDFs in{' '}
                  <code>sinag_admin</code>.
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeCompetency.code}
                  className="scaffold-preview-panel"
                  initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -12, filter: 'blur(4px)' }}
                  transition={{ duration: 0.28 }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 10,
                      }}
                    >
                      <span className="badge badge-info mono">{activeCompetency.code}</span>
                      <span className="badge badge-neutral">{activeCompetency.domain}</span>
                    </div>
                    <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>{activeCompetency.name}</h3>
                    <p
                      style={{
                        margin: '0 0 14px',
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--bg-surface-solid)',
                        border: '1px solid var(--border)',
                        fontSize: 13.5,
                        color: 'var(--text)',
                        lineHeight: 1.55,
                      }}
                    >
                      <strong>Sample Problem:</strong> {activeCompetency.problem}
                    </p>

                    <div
                      className="mono"
                      style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}
                    >
                      STEP-LEVEL SCAFFOLDING BREAKDOWN
                    </div>
                    <div style={{ display: 'grid', gap: 7, marginBottom: 14 }}>
                      {activeCompetency.steps.map((st) => (
                        <div
                          key={st}
                          style={{
                            padding: '9px 12px',
                            borderRadius: 8,
                            background: 'var(--bg-surface-solid)',
                            border: '1px solid var(--border)',
                            fontSize: 12.5,
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {st}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'var(--accent-soft)',
                      border: '1px solid rgba(245, 158, 11, 0.3)',
                      fontSize: 12.5,
                      color: 'var(--text)',
                    }}
                  >
                    <strong style={{ color: 'var(--accent)' }}>
                      Grounded pgvector RAG Socratic Hint:
                    </strong>{' '}
                    {activeCompetency.aiHint}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </section>

          {/* SECTION 4: 4-STEP SCHOOL ONBOARDING JOURNEY (CLICK FOR SECURITY POP-UP) */}
          <section id="journey" className="section-block">
            <div className="section-head">
              <div>
                <span className="hero-badge" style={{ marginBottom: 8 }}>
                  <ShieldCheck size={12} /> VERIFIED INSTITUTIONAL ONBOARDING
                </span>
                <h2>How School Onboarding Works (Click Any Step for Details)</h2>
                <p>
                  Modeled after Google Workspace for Education and Khan Academy Districts to ensure
                  strict student data privacy and verified school tenancy.
                </p>
              </div>
            </div>

            <div className="journey-grid-4">
              {ONBOARDING_JOURNEY.map((item, idx) => (
                <motion.div
                  key={item.step}
                  className="journey-card"
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -5, scale: 1.01 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: idx * 0.08 }}
                  onClick={() => setActiveJourneyModal(item)}
                >
                  <div>
                    <span className="journey-step-num">{item.step}</span>
                    <h3 style={{ margin: '10px 0 6px', fontSize: 16 }}>{item.title}</h3>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        color: 'var(--muted)',
                        lineHeight: 1.55,
                      }}
                    >
                      {item.short}
                    </p>
                  </div>
                  <div className="pillar-footer-link" style={{ fontSize: 12 }}>
                    <span>Inspect Security Policy</span>
                    <ArrowRight size={13} />
                  </div>
                </motion.div>
              ))}
            </div>
          </section>

          {/* SECTION 5: BOTTOM CTA BANNER WITH FLOATING SINAG LOGO */}
          <motion.section
            className="card"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 20,
              flexWrap: 'wrap',
              background:
                'linear-gradient(135deg, rgba(245, 158, 11, 0.16), rgba(56, 189, 248, 0.12))',
              borderColor: 'var(--border-glow)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <motion.img
                src={sinagLogo}
                alt="SINAG Orb"
                style={{ width: 64, height: 64, objectFit: 'contain' }}
                animate={{ y: [-5, 5, -5] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              />
              <div>
                <h2 style={{ fontSize: 22, marginBottom: 6 }}>
                  Ready to Onboard Your DepEd Secondary School?
                </h2>
                <p className="card-subtitle" style={{ maxWidth: 640 }}>
                  Submit your institutional details in under 60 seconds. Once verified by the SINAG
                  onboarding team, your School Administrator will receive a 48-hour single-use setup
                  link.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setApplySuccess('');
                  setApplyError('');
                  setApplyModalOpen(true);
                }}
              >
                <Send size={15} /> Launch School Application Pop-Up
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setError('');
                  setLoginModalOpen(true);
                }}
              >
                <LogIn size={15} /> Onboarding Staff Sign In
              </button>
            </div>
          </motion.section>

          <footer>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img className="sinag-brand-image"
                src={sinagLogo}
                alt=""
                style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'contain' }}
              />
              <span>SINAG · DepEd MATATAG Adaptive Mathematics Ecosystem</span>
            </div>
            <span>Public School Discovery &amp; Verified Onboarding Portal</span>
          </footer>

          {/* ====================================================================
              PUBLIC POP-UP MODALS (SPRING ANIMATED VIA MOTION ANIMATEPRESENCE)
             ==================================================================== */}
          <AnimatePresence>
            {/* MODAL A: PILLAR DEEP-DIVE */}
            {activePillarModal && (
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setActivePillarModal(null)}
              >
                <motion.div
                  className="modal-dialog modal-lg"
                  initial={{ scale: 0.9, opacity: 0, y: 24 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 16 }}
                  transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <img className="sinag-brand-image"
                        src={sinagLogo}
                        alt=""
                        style={{ width: 46, height: 46, objectFit: 'contain' }}
                      />
                      <div>
                        <span className="badge badge-warning mono">{activePillarModal.badge}</span>
                        <h3>{activePillarModal.title}</h3>
                        <p className="card-subtitle">{activePillarModal.shortDesc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={() => setActivePillarModal(null)}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="modal-spec-grid">
                    {activePillarModal.specs.map((sp) => (
                      <div key={sp.title} className="modal-spec-card">
                        <h4>
                          <CheckCircle2 size={15} /> {sp.title}
                        </h4>
                        <p>{sp.detail}</p>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      marginTop: 20,
                      paddingTop: 16,
                      borderTop: '1px solid var(--border)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                      Included automatically with every verified SINAG School Workspace.
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setActivePillarModal(null)}
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePillarModal(null);
                          setApplyModalOpen(true);
                        }}
                      >
                        <Send size={14} /> Apply Your School Now
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {/* MODAL B: ONBOARDING STEP SECURITY & PRIVACY DEEP-DIVE */}
            {activeJourneyModal && (
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setActiveJourneyModal(null)}
              >
                <motion.div
                  className="modal-dialog"
                  initial={{ scale: 0.9, opacity: 0, y: 24 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 16 }}
                  transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <img className="sinag-brand-image"
                        src={sinagLogo}
                        alt=""
                        style={{ width: 42, height: 42, objectFit: 'contain' }}
                      />
                      <div>
                        <span className="journey-step-num">{activeJourneyModal.step}</span>
                        <h3>{activeJourneyModal.popupTitle}</h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={() => setActiveJourneyModal(null)}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                    {activeJourneyModal.popupDesc}
                  </p>

                  <div className="pillar-highlights" style={{ marginTop: 16 }}>
                    {activeJourneyModal.bullets.map((b) => (
                      <div key={b} className="pillar-highlight-item">
                        <ShieldCheck size={15} color="var(--success)" />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}
                  >
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setActiveJourneyModal(null)}
                    >
                      Got It
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveJourneyModal(null);
                        setApplyModalOpen(true);
                      }}
                    >
                      Start Step 01 Now
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {/* MODAL C: BKT & RAG ARCHITECTURE POP-UP */}
            {bktModalOpen && (
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setBktModalOpen(false)}
              >
                <motion.div
                  className="modal-dialog modal-lg"
                  initial={{ scale: 0.9, opacity: 0, y: 24 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 16 }}
                  transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <img className="sinag-brand-image"
                        src={sinagLogo}
                        alt=""
                        style={{ width: 46, height: 46, objectFit: 'contain' }}
                      />
                      <div>
                        <span className="badge badge-info mono">PEDAGOGICAL ENGINE</span>
                        <h3>How SINAG&apos;s Bayesian Knowledge Tracing &amp; RAG Engine Work</h3>
                        <p className="card-subtitle">
                          Transparent, non-punitive mastery estimation paired with DepEd MATATAG
                          curriculum grounding.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={() => setBktModalOpen(false)}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="modal-spec-grid">
                    <div className="modal-spec-card">
                      <h4>
                        <Cpu size={15} /> 1. Bayesian Posterior Update
                      </h4>
                      <p>
                        After every qualifying step, SINAG updates P(L_t) using prior mastery
                        P(L_t-1), Transit P(T), Slip P(S), and Guess P(G). Practice replays and
                        hints never falsely inflate independent mastery evidence.
                      </p>
                    </div>
                    <div className="modal-spec-card">
                      <h4>
                        <Award size={15} /> 2. 95% Mastery &amp; Evidence Sufficiency
                      </h4>
                      <p>
                        A topic is marked Mastered only when P(L_t) ≥ 0.95 AND sufficient
                        independent observations exist—preventing a lucky guess from skipping
                        foundational instruction.
                      </p>
                    </div>
                    <div className="modal-spec-card">
                      <h4>
                        <Database size={15} /> 3. pgvector Curriculum Grounding
                      </h4>
                      <p>
                        Official DepEd MATATAG curriculum guides are chunked and embedded into
                        PostgreSQL pgvector so AI hints and remediation stay strictly aligned with
                        Grade 7–10 competencies.
                      </p>
                    </div>
                    <div className="modal-spec-card">
                      <h4>
                        <Lock size={15} /> 4. Teacher-Approved Progression
                      </h4>
                      <p>
                        Adaptive recommendations never bypass class enrollment, trimester locks, or
                        teacher module publication rules.
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
                    <button type="button" onClick={() => setBktModalOpen(false)}>
                      Close Architecture Overview
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {/* MODAL D: APPLY YOUR SCHOOL TO SINAG POP-UP MODAL */}
            {applyModalOpen && (
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setApplyModalOpen(false)}
              >
                <motion.div
                  className="modal-dialog"
                  initial={{ scale: 0.9, opacity: 0, y: 24 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 16 }}
                  transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <img className="sinag-brand-image"
                        src={sinagLogo}
                        alt=""
                        style={{ width: 44, height: 44, objectFit: 'contain' }}
                      />
                      <div>
                        <span className="badge badge-warning mono">SCHOOL ONBOARDING REQUEST</span>
                        <h3>Apply Your School to SINAG</h3>
                        <p className="card-subtitle">
                          Submit your DepEd institution details. Once verified, we will dispatch a
                          48-hour single-use School Admin setup link to your official email.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={() => setApplyModalOpen(false)}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {applySuccess ? (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      style={{ textAlign: 'center', padding: '18px 10px' }}
                    >
                      <CheckCircle2
                        size={48}
                        color="var(--success)"
                        style={{ marginBottom: 10 }}
                      />
                      <h4 style={{ fontSize: 19, margin: '0 0 8px' }}>
                        School Onboarding Application Submitted!
                      </h4>
                      <p
                        style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}
                      >
                        {applySuccess}
                      </p>
                      <div style={{ marginTop: 18 }}>
                        <button type="button" onClick={() => setApplyModalOpen(false)}>
                          Done
                        </button>
                      </div>
                    </motion.div>
                  ) : (
                    <form className="school-form" onSubmit={handleSchoolApplicationSubmit}>
                      <fieldset className="school-form-section">
                        <legend>School details</legend>
                        <div className="school-form-grid">
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-school-name">Official School Name</label>
                            <input id="apply-school-name" required maxLength={150} placeholder="e.g. Cebu City National Science High School"
                              value={applyForm.school_name} onChange={(event) => setApplyForm({ ...applyForm, school_name: event.target.value })} />
                          </div>
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-school-id">DepEd School ID</label>
                            <input id="apply-school-id" required maxLength={6} pattern="[0-9]{6}" inputMode="numeric" aria-describedby="apply-school-id-help"
                              placeholder="e.g. 303123" value={applyForm.school_code}
                              onChange={(event) => setApplyForm({ ...applyForm, school_code: event.target.value })} />
                            <small className="school-field-help" id="apply-school-id-help">The six-digit identifier on your official school records.</small>
                          </div>
                          <SchoolLocationFields region={applyForm.region} division={applyForm.division}
                            onChange={(location) => setApplyForm((form) => ({ ...form, ...location }))} />
                        </div>
                      </fieldset>
                      <fieldset className="school-form-section">
                        <legend>School representative</legend>
                        <div className="school-form-grid">
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-first-name">First Name</label>
                            <input id="apply-first-name" required maxLength={150} autoComplete="given-name" placeholder="e.g. Maria"
                              value={applyForm.contact_first_name} onChange={(event) => setApplyForm({ ...applyForm, contact_first_name: event.target.value })} />
                          </div>
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-last-name">Last Name</label>
                            <input id="apply-last-name" required maxLength={150} autoComplete="family-name" placeholder="e.g. Santos"
                              value={applyForm.contact_last_name} onChange={(event) => setApplyForm({ ...applyForm, contact_last_name: event.target.value })} />
                          </div>
                          <div className="school-field school-field-wide">
                            <label className="school-field-label" htmlFor="apply-designation">Official Designation</label>
                            <select id="apply-designation" value={applyForm.contact_role} onChange={(event) => setApplyForm({ ...applyForm, contact_role: event.target.value })}>
                              <option>School Principal / Head</option>
                              <option>Math Department Head</option>
                              <option>School ICT Coordinator</option>
                              <option>Division / District Representative</option>
                            </select>
                          </div>
                          <div className="school-field school-field-wide">
                            <label className="school-field-label" htmlFor="apply-email">Official School / DepEd Email Address</label>
                            <input id="apply-email" required type="email" autoComplete="email" placeholder="principal@school.edu.ph"
                              value={applyForm.email} onChange={(event) => setApplyForm({ ...applyForm, email: event.target.value })} />
                          </div>
                        </div>
                      </fieldset>
                      {applyError && <p className="error" role="alert">{applyError}</p>}
                      <button className="btn-full" type="submit" disabled={busy}>
                        <Send size={15} />{busy ? 'Submitting Application...' : 'Submit School Onboarding Application'}
                      </button>
                    </form>
                  )}
                </motion.div>
              </motion.div>
            )}

            {/* MODAL E: ONBOARDING STAFF SIGN IN POP-UP MODAL */}
            {loginModalOpen && (
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setLoginModalOpen(false)}
              >
                <motion.div
                  className="modal-dialog"
                  style={{ maxWidth: 460 }}
                  initial={{ scale: 0.9, opacity: 0, y: 24 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 16 }}
                  transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <img className="sinag-brand-image"
                        src={sinagLogo}
                        alt=""
                        style={{ width: 42, height: 42, objectFit: 'contain' }}
                      />
                      <div>
                        <span className="badge badge-info mono">PLATFORM STAFF ONLY</span>
                        <h3>Onboarding Console Sign In</h3>
                        <p className="card-subtitle">
                          Sign in with your SINAG App Admin superuser account to review school
                          applications and dispatch 48-hour setup links.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={() => setLoginModalOpen(false)}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <form onSubmit={handleLogin}>
                    <label>
                      App Admin Username or Email
                      <input
                        name="username"
                        required
                        type="text"
                        autoComplete="username"
                        placeholder="appadmin"
                      />
                    </label>
                    <WebPasswordField label="Password" name="password" autoComplete="current-password" />
                    {error && (
                      <p className="error" role="alert">
                        {error}
                      </p>
                    )}
                    <Turnstile onToken={setChallenge} reset={challengeReset} />
                    <button className="btn-full" type="submit" disabled={busy || (turnstileEnabled && !challenge)}>
                      <LogIn size={15} />
                      {busy ? 'Authenticating...' : 'Enter School Onboarding Console'}
                    </button>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </>
    );
  }

  // ==========================================================================
  // VIEW 2: AUTHENTICATED SCHOOL ONBOARDING & VERIFICATION CONSOLE (APP ADMIN)
  // ==========================================================================
  return (
    <>
      <SinagSolarBackdrop />
      <div className="shell">
        <header className="topbar">
          <div className="brand-wrap">
            <motion.div
              className="brand-logo-wrap"
              whileHover={{ rotate: 14, scale: 1.08 }}
              transition={{ type: 'spring', stiffness: 300 }}
            >
              <img src={sinagLogo} alt="SINAG Logo" className="sinag-brand-image brand-logo-img" />
            </motion.div>
            <a className="brand" href="/">
              SINAG <span>SCHOOL ONBOARDING CONSOLE</span>
            </a>
          </div>

          <div className="topbar-actions">
            <span className="operator-pill" title="Authenticated Onboarding Administrator">
              <span className="operator-dot" />
              {session?.claims?.username || 'appadmin'}
            </span>
            <button
              type="button"
              className="secondary"
              onClick={fetchOnboardingDesk}
              disabled={loading}
            >
              <RefreshCw size={14} />
              {loading ? 'Refreshing...' : 'Refresh Queue'}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button type="button" className="secondary" onClick={logout} disabled={busy}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </header>

        <main className="workspace">
          <div className="page-header">
            <div>
              <h1>School Applications, 48h Invitations &amp; Tenant Directory</h1>
              <p>
                Click any school application or onboarded school row below to open its interactive
                verification pop-up modal.
              </p>
            </div>
          </div>

          {error && (
            <p className="error" role="alert" style={{ marginTop: 0 }}>
              {error}
            </p>
          )}
          {message && (
            <p className="success" role="status" style={{ marginTop: 0 }}>
              {message}
            </p>
          )}

          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Incoming Applications</span>
                <Clock size={15} color="var(--warning)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.pendingApps} />
              </div>
              <div className="kpi-sub">Schools awaiting verification</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Pending 48h Links</span>
                <Send size={15} color="var(--info)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.pendingInvites} />
              </div>
              <div className="kpi-sub">Dispatched setup links</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Completed Activations</span>
                <CheckCircle2 size={15} color="var(--success)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.acceptedInvites} />
              </div>
              <div className="kpi-sub">Verified School Admin handshakes</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Onboarded Schools</span>
                <Building2 size={15} color="var(--accent)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.schools} />
              </div>
              <div className="kpi-sub">Active DepEd school tenants</div>
            </div>
          </div>

          {/* SECTION 1: INCOMING SCHOOL APPLICATIONS QUEUE */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2>1. Incoming School Onboarding Applications ({applications.length})</h2>
                <p className="card-subtitle">
                  Click any row to open the <strong>School Verification Pop-Up Modal</strong>, or
                  click <strong>Approve &amp; Invite</strong> directly.
                </p>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>School &amp; DepEd Code</th>
                    <th>Region / Division</th>
                    <th>Representative</th>
                    <th>Official Email</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="empty-state">
                        No incoming school applications yet. Prospective schools can apply from the
                        public showcase, or you can send a direct partner invitation below.
                      </td>
                    </tr>
                  ) : (
                    applications.map((app) => (
                      <tr
                        key={app.id}
                        className="clickable-row"
                        onClick={() => setSelectedAppModal(app)}
                      >
                        <td>
                          <strong style={{ color: 'var(--text)' }}>{app.school_name}</strong>
                          <div className="mono" style={{ color: 'var(--accent)' }}>
                            DepEd ID: {app.school_code}
                          </div>
                        </td>
                        <td>{app.region}<br />{app.division}{app.location_requires_review && <div>Typed location — review required</div>}</td>
                        <td>
                          <div style={{ color: 'var(--text)' }}>{app.contact_name}</div>
                          <div className="kpi-sub">{app.contact_role}</div>
                        </td>
                        <td className="mono">{app.email}</td>
                        <td>
                          <span
                            className={`badge ${
                              app.status === 'onboarded'
                                ? 'badge-success'
                                : app.status === 'invited'
                                  ? 'badge-info'
                                  : 'badge-warning'
                            }`}
                          >
                            {app.status === 'onboarded'
                              ? 'Onboarded'
                              : app.status === 'invited'
                                ? 'Invite Sent'
                                : 'Pending Review'}
                          </span>
                        </td>
                        <td>{formatDateTime(app.created_at)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="secondary btn-sm"
                              onClick={() => setSelectedAppModal(app)}
                            >
                              <Eye size={13} /> Inspect
                            </button>
                            {app.status !== 'onboarded' && (
                              <button
                                type="button"
                                className="btn-sm"
                                disabled={busy}
                                onClick={() => handleApproveApplication(app)}
                              >
                                <Send size={12} />
                                {app.status === 'invited' ? 'Re-send' : 'Approve & Invite'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* SECTION 2: DIRECT INVITE + SENT INVITATIONS TRACKER */}
          <div className="grid-2">
            <section className="card">
              <h2>2. Direct Partner School Invitation</h2>
              <p className="card-subtitle">
                Directly dispatch a 48-hour single-use School Admin setup link to an official school
                email.
              </p>
              <form onSubmit={handleSendInvite}>
                <label>
                  Official School Name
                  <input
                    name="school_name"
                    required
                    type="text"
                    maxLength={150}
                    placeholder="e.g. Manila Science High School"
                    value={inviteSchoolName}
                    onChange={(e) => setInviteSchoolName(e.target.value)}
                  />
                </label>
                <label>
                  Official School Email Address
                  <input
                    name="email"
                    required
                    type="email"
                    placeholder="principal@deped.gov.ph"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </label>
                <label className="check">
                  <input
                    name="email_confirmed"
                    type="checkbox"
                    required
                    checked={inviteConfirmed}
                    onChange={(e) => setInviteConfirmed(e.target.checked)}
                  />
                  I confirm this is the verified official email address of the school.
                </label>
                <button className="btn-full" disabled={busy}>
                  <Send size={15} />
                  {busy ? 'Sending Invitation...' : 'Send 48-Hour School Invitation'}
                </button>
              </form>
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <h2>Sent 48-Hour Invitations Tracker</h2>
                  <p className="card-subtitle">
                    Audit dispatched onboarding links, re-issue expired links, or revoke unused
                    links.
                  </p>
                </div>
                <div className="segmented">
                  {['ALL', 'pending', 'accepted', 'expired'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={invStatusFilter === st ? 'active' : ''}
                      onClick={() => setInvStatusFilter(st)}
                    >
                      {st === 'ALL' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="toolbar">
                <div style={{ position: 'relative', flex: 1, maxWidth: 260 }}>
                  <input
                    type="search"
                    className="search-input"
                    style={{ maxWidth: '100%' }}
                    placeholder="Filter by school or email..."
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                  />
                </div>
                <span className="kpi-sub">{filteredInvitations.length} invitation(s)</span>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Institution</th>
                      <th>Invited Email</th>
                      <th>Status</th>
                      <th>Issued / Expires</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvitations.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="empty-state">
                          No sent invitations match the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredInvitations.map((inv) => (
                        <tr key={inv.id}>
                          <td>
                            <strong style={{ color: 'var(--text)' }}>{inv.school_name}</strong>
                            {inv.school_code && (
                              <div className="mono" style={{ color: 'var(--accent)' }}>
                                Code: {inv.school_code} ({inv.region})
                              </div>
                            )}
                          </td>
                          <td className="mono">{inv.email}</td>
                          <td>
                            <span
                              className={`badge ${
                                inv.status === 'accepted'
                                  ? 'badge-success'
                                  : inv.status === 'pending'
                                    ? 'badge-warning'
                                    : 'badge-neutral'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td>
                            <div>Issued: {formatDateTime(inv.created_at)}</div>
                            <div className="kpi-sub">
                              {inv.used_at
                                ? `Activated: ${formatDateTime(inv.used_at)}`
                                : `Expires: ${formatDateTime(inv.expires_at)}`}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              {inv.status !== 'accepted' && (
                                <button
                                  type="button"
                                  className="secondary btn-sm"
                                  onClick={() => handlePrefillResend(inv)}
                                >
                                  Re-issue
                                </button>
                              )}
                              {inv.status === 'pending' && (
                                <button
                                  type="button"
                                  className="btn-danger btn-sm"
                                  onClick={() => handleRevokeInvite(inv.id)}
                                >
                                  Revoke
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* SECTION 3: ONBOARDED SCHOOLS DIRECTORY */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2>3. Onboarded DepEd Schools Directory ({schools.length})</h2>
                <p className="card-subtitle">
                  Click any school row to open its <strong>School Workspace Profile Pop-Up</strong>.
                </p>
              </div>
              <input
                type="search"
                className="search-input"
                placeholder="Search school, code, region..."
                value={schoolSearch}
                onChange={(e) => setSchoolSearch(e.target.value)}
              />
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>School Name</th>
                    <th>DepEd Code</th>
                    <th>Region</th>
                    <th>School Admin Email(s)</th>
                    <th>Active Teachers</th>
                    <th>Active Students</th>
                    <th>Classes</th>
                    <th>Onboarded</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSchools.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="empty-state">
                        No schools onboarded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredSchools.map((s) => (
                      <tr
                        key={s.id}
                        className="clickable-row"
                        onClick={() => setSelectedSchoolModal(s)}
                      >
                        <td>
                          <strong style={{ color: 'var(--text)' }}>{s.name}</strong>
                        </td>
                        <td>
                          <span className="badge badge-info mono">{s.school_code}</span>
                        </td>
                        <td>{s.region}</td>
                        <td className="mono">
                          {s.admin_emails?.length
                            ? s.admin_emails.join(', ')
                            : `${s.admin_count || 0} admin(s)`}
                        </td>
                        <td>{s.teacher_count ?? 0}</td>
                        <td>{s.student_count ?? 0}</td>
                        <td>{s.class_count ?? 0}</td>
                        <td>{formatDate(s.created_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>

        <footer>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img className="sinag-brand-image"
              src={sinagLogo}
              alt=""
              style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'contain' }}
            />
            <span>SINAG · School Onboarding &amp; Verification Console (`sinag_appadmin`)</span>
          </div>
          <span>
            Daily school operations &amp; analytics live in School Admin Studio (`sinag_admin`)
          </span>
        </footer>

        {/* ====================================================================
            AUTHENTICATED CONSOLE POP-UP MODALS
           ==================================================================== */}
        <AnimatePresence>
          {/* MODAL 1: SCHOOL APPLICATION INSPECTOR POP-UP */}
          {selectedAppModal && (
            <motion.div
              className="modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedAppModal(null)}
            >
              <motion.div
                className="modal-dialog"
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.94, opacity: 0, y: 16 }}
                transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <img className="sinag-brand-image"
                      src={sinagLogo}
                      alt=""
                      style={{ width: 42, height: 42, objectFit: 'contain' }}
                    />
                    <div>
                      <span className="badge badge-warning mono">
                        DEPED SCHOOL ID: {selectedAppModal.school_code}
                      </span>
                      <h3>{selectedAppModal.school_name}</h3>
                      <p className="card-subtitle">
                        Submitted on {formatDateTime(selectedAppModal.created_at)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setSelectedAppModal(null)}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="modal-spec-grid">
                  <div className="modal-spec-card">
                    <h4>
                      <Building2 size={14} /> Institution &amp; Region
                    </h4>
                    <div>
                      <strong>{selectedAppModal.school_name}</strong>
                      <br />
                      Region: {selectedAppModal.region}<br />Division: {selectedAppModal.division || "Needs review"}{selectedAppModal.location_requires_review && <p>Verify this typed location before approving.</p>}
                      {selectedAppModal.status !== 'onboarded' && <div className="school-form" style={{ marginTop: 16 }}>
                        <div className="school-field">
                          <label className="school-field-label" htmlFor="review-school-code">DepEd School ID</label>
                          <input id="review-school-code" value={selectedAppModal.school_code} maxLength={6} onChange={(event) => setSelectedAppModal({ ...selectedAppModal, school_code: event.target.value })} />
                        </div>
                        <SchoolLocationFields compact region={selectedAppModal.region} division={selectedAppModal.division || ''}
                          onChange={(location) => setSelectedAppModal({ ...selectedAppModal, ...location })} />
                      </div>}
                      <br />
                      DepEd Code: <span className="mono">{selectedAppModal.school_code}</span>
                    </div>
                  </div>
                  <div className="modal-spec-card">
                    <h4>
                      <Users size={14} /> Designated Representative
                    </h4>
                    <p>
                      <strong>{selectedAppModal.contact_name}</strong>
                      <br />
                      Role: {selectedAppModal.contact_role}
                      <br />
                      Email: <span className="mono">{selectedAppModal.email}</span>
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    marginTop: 20,
                    paddingTop: 16,
                    borderTop: '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    onClick={() => handleDismissApplication(selectedAppModal.id)}
                  >
                    <Trash2 size={13} /> Dismiss Application
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setSelectedAppModal(null)}
                    >
                      Close
                    </button>
                    {selectedAppModal.status !== 'onboarded' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApproveApplication(selectedAppModal)}
                      >
                        <Send size={14} /> Approve &amp; Dispatch 48h Setup Link
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* MODAL 2: ONBOARDED SCHOOL TENANT INSPECTOR POP-UP */}
          {selectedSchoolModal && (
            <motion.div
              className="modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedSchoolModal(null)}
            >
              <motion.div
                className="modal-dialog"
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.94, opacity: 0, y: 16 }}
                transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <img className="sinag-brand-image"
                      src={sinagLogo}
                      alt=""
                      style={{ width: 42, height: 42, objectFit: 'contain' }}
                    />
                    <div>
                      <span className="badge badge-success mono">
                        ACTIVE SCHOOL TENANT · {selectedSchoolModal.school_code}
                      </span>
                      <h3>{selectedSchoolModal.name}</h3>
                      <p className="card-subtitle">
                        Region: {selectedSchoolModal.region} · Onboarded{' '}
                        {formatDate(selectedSchoolModal.created_at)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setSelectedSchoolModal(null)}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="modal-spec-grid">
                  <div className="modal-spec-card">
                    <h4>Active School Admin(s)</h4>
                    <p className="mono">
                      {selectedSchoolModal.admin_emails?.length
                        ? selectedSchoolModal.admin_emails.join(', ')
                        : `${selectedSchoolModal.admin_count || 0} administrator(s)`}
                    </p>
                  </div>
                  <div className="modal-spec-card">
                    <h4>Workspace Provisioning</h4>
                    <p>
                      Teachers: <strong>{selectedSchoolModal.teacher_count ?? 0}</strong> ·
                      Students: <strong>{selectedSchoolModal.student_count ?? 0}</strong> · Classes:{' '}
                      <strong>{selectedSchoolModal.class_count ?? 0}</strong>
                    </p>
                  </div>
                </div>

                <div
                  style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}
                >
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setInviteSchoolName(selectedSchoolModal.name || '');
                      setInviteEmail(selectedSchoolModal.admin_emails?.[0] || '');
                      setInviteConfirmed(true);
                      setSelectedSchoolModal(null);
                      setMessage(
                        `Pre-filled "${selectedSchoolModal.name}" in the Direct Invitation form.`
                      );
                    }}
                  >
                    Pre-fill Additional Admin Invite
                  </button>
                  <button type="button" onClick={() => setSelectedSchoolModal(null)}>
                    Done
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
