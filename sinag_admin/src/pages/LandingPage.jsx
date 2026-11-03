import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  BrainCircuit,
  Bot,
  Gamepad2,
  Users,
  ShieldCheck,
  BarChart3,
  ArrowRight,
  Lock,
  Sparkles,
  CheckCircle2,
  X,
  BookOpen,
  Building2,
  Sun,
  Moon,
  ExternalLink,
} from 'lucide-react';
import logo from '../assets/logo-symbol.svg';
import SinagSolarBackdrop from '../components/SinagSolarBackdrop';
import FloatingHeroSinagEmblem from '../components/FloatingHeroSinagEmblem';
import AnimatedNumber from '../components/AnimatedNumber';

const CAPABILITIES = [
  {
    id: 'bkt',
    icon: BrainCircuit,
    title: 'Bayesian Knowledge Tracing',
    badge: 'Adaptive Engine · 4 Parameters',
    desc: 'Dynamically computes student skill mastery P(L_t) using Prior P(L₀), Learn P(T), Guess P(G), and Slip P(S) across scaffolded problem steps with a 95% standard.',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.14)',
    specs: [
      {
        title: 'Mastery Standard ≥ 95%',
        detail:
          'Ensures learners genuinely understand mathematical sub-skills before unlocking advanced competencies in the mobile Constellation map.',
      },
      {
        title: 'Dynamic Guess & Slip Attenuation',
        detail:
          'Adjusts guess and slip parameters based on scaffolded step difficulty (Easy, Medium, Hard) and hint consumption.',
      },
      {
        title: 'DepEd Competency Mapping',
        detail:
          'Every quiz step is tied to official DepEd MATATAG competency codes (e.g., M7AL-Ia-1, M8GE-IIIa-1).',
      },
    ],
  },
  {
    id: 'rag',
    icon: Bot,
    title: 'Curriculum-Grounded RAG AI',
    badge: 'pgvector · MATATAG Index',
    desc: 'Retrieves verified DepEd Grade 7–10 curriculum chunks from PostgreSQL pgvector to generate contextual hints and remedial problem drafts for teachers.',
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.14)',
    specs: [
      {
        title: 'Zero Hallucination Guardrails',
        detail:
          'Generative AI prompts are strictly grounded in indexed DepEd MATATAG curriculum guides and approved textbooks.',
      },
      {
        title: 'School Knowledge Management',
        detail:
          'School administrators can upload, index, and monitor custom supplementary instructional guides in the RAG Knowledge Base.',
      },
      {
        title: 'Socratic Scaffolding Prompts',
        detail:
          'Drafts multi-step hint sequences that guide learners toward mathematical intuition rather than giving away direct answers.',
      },
    ],
  },
  {
    id: 'hitl',
    icon: ShieldCheck,
    title: 'Human-in-the-Loop Review Queue',
    badge: 'Educator Oversight · Zero Auto-Publish',
    desc: 'Every AI-generated lesson, question draft, and remediation plan must pass educator inspection in the Review Queue before it can reach students.',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.14)',
    specs: [
      {
        title: 'Educator Veto & Edit Authority',
        detail:
          'Math teachers inspect step formulas, LaTeX math expressions, and hint text, modifying drafts with one-click approval.',
      },
      {
        title: 'Audit Trail & Provenance',
        detail:
          'Tracks which teacher reviewed each item, timestamp of approval, and the original RAG document reference.',
      },
      {
        title: 'Trimester Release Safeguards',
        detail:
          'Prevents unapproved content from appearing in active student mobile app quiz rotations.',
      },
    ],
  },
  {
    id: 'roster',
    icon: Users,
    title: 'Bulk 12-Digit Student LRN Provisioning',
    badge: 'School-Scoped · Atomic CSV',
    desc: 'Provision hundreds of students in seconds with pre-flight UTF-8 CSV validation for official 12-digit DepEd Learner Reference Numbers (LRN).',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.14)',
    specs: [
      {
        title: 'Pre-Flight Validation Engine',
        detail:
          'Detects duplicate LRNs, malformed emails, and invalid section tags before touching the database.',
      },
      {
        title: 'Automated Account Provisioning',
        detail:
          'Generates secure temporary credentials (LRN-<12digits>) and formats printable credential rosters for classroom distribution.',
      },
      {
        title: 'Teacher Account Provisioning',
        detail:
          'Easily invite math department educators with section-level assignments and role-scoped permissions.',
      },
    ],
  },
  {
    id: 'analytics',
    icon: BarChart3,
    title: 'Mastery & Evidence Analytics',
    badge: 'Real-Time · CSV Compliance Exports',
    desc: 'Inspect school-wide skill mastery matrices, confirmed observation counts, daily active students, and exportable CSV reports for DepEd supervisory compliance.',
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.14)',
    specs: [
      {
        title: 'Section & Grade Pivot Tables',
        detail:
          'Pinpoint exactly which grade levels and sections need targeted intervention across algebra and geometry competencies.',
      },
      {
        title: 'Real-Time Mastery Distribution',
        detail:
          'Visualize the percentage of learners reaching the 95% mastery standard versus those needing teacher remediation.',
      },
      {
        title: 'DepEd Form Compliance Export',
        detail:
          'One-click CSV exports formatted to align with quarterly DepEd academic progress reporting requirements.',
      },
    ],
  },
  {
    id: 'mobile',
    icon: Gamepad2,
    title: 'Offline-First Student Synchronization',
    badge: 'SQLite Event Ledger · 60 FPS',
    desc: 'Supports resilient mobile quiz attempts, step-level scaffolding, XP progression, and daily streaks designed for Philippine classrooms with intermittent connectivity.',
    color: '#6366f1',
    bg: 'rgba(99, 102, 241, 0.14)',
    specs: [
      {
        title: 'Local Event Ledger',
        detail:
          'Stores timestamped quiz interactions in SQLite offline, syncing idempotently to the school PostgreSQL database upon reconnect.',
      },
      {
        title: 'Gamified Constellation Skill Tree',
        detail:
          'Transforms DepEd math topics into interactive star nodes that illuminate as learners demonstrate BKT mastery.',
      },
      {
        title: 'Optimized for Entry-Level Devices',
        detail:
          'Smooth performance on 3GB/4GB RAM Android devices commonly used in public secondary schools.',
      },
    ],
  },
];

const MATATAG_CURRICULUM_PREVIEW = [
  {
    grade: 'Grade 7',
    focus: 'Rational Numbers & Linear Equations',
    competencies: [
      'Operations on rational numbers and real-world representations',
      'Algebraic expressions and linear equations in one variable',
      'Sub-skill scaffolding with Bayesian Knowledge Tracing',
    ],
  },
  {
    grade: 'Grade 8',
    focus: 'Linear Functions & Axiomatic Geometry',
    competencies: [
      'Slope-intercept equations and systems of linear equations',
      'Triangle congruence postulates (SSS, SAS, ASA, AAS)',
      'Multi-step deductive proofs with Socratic guidance',
    ],
  },
  {
    grade: 'Grade 9',
    focus: 'Quadratic Functions & Similarity',
    competencies: [
      'Quadratic equations, discriminant analysis, and parabolic graphing',
      'Triangle similarity theorems and right-triangle trigonometry',
      'Step-level error diagnosis and automated teacher struggle alerts',
    ],
  },
  {
    grade: 'Grade 10',
    focus: 'Polynomials, Circles & Probability',
    competencies: [
      'Polynomial functions, synthetic division, and remainder theorems',
      'Circle chords, tangents, secants, and inscribed angles',
      'Combinatorics, compound probability, and data interpretation',
    ],
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const [selectedCap, setSelectedCap] = useState(null);
  const [activeGradeTab, setActiveGradeTab] = useState(0);
  const [isDark, setIsDark] = useState(() => localStorage.getItem('sinag_admin_dark_mode') !== 'false');

  function toggleTheme() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    localStorage.setItem('sinag_admin_dark_mode', String(nextDark));
    document.documentElement.dataset.theme = nextDark ? 'dark' : 'light';
  }

  function scrollTo(id) {
    const el = document.querySelector(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', position: 'relative', overflow: 'hidden' }}>
      {/* Volumetric Solar Light Rays & Floating SINAG Orb Backdrop */}
      <SinagSolarBackdrop subtle={false} />

      {/* Top Navigation */}
      <nav
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 100,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 36px',
          background: 'var(--glass-surface)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <motion.div
            className="brand-orb-badge"
            style={{ width: 38, height: 38 }}
            whileHover={{ scale: 1.1, rotate: 6 }}
          >
            <img className="sinag-brand-image" src={logo} alt="SINAG Logo" />
          </motion.div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                SINAG
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  padding: '2px 8px',
                  borderRadius: 99,
                  background: 'rgba(56, 189, 248, 0.14)',
                  color: 'var(--accent-cyan)',
                  border: '1px solid rgba(56, 189, 248, 0.28)',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                }}
              >
                SCHOOL ADMIN STUDIO
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>DepEd MATATAG Mathematics Ecosystem</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => scrollTo('#capabilities')}
            style={{ fontWeight: 600 }}
          >
            Architecture
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => scrollTo('#curriculum')}
            style={{ fontWeight: 600 }}
          >
            Curriculum
          </button>
          <button
            type="button"
            className="topbar-icon-btn"
            onClick={toggleTheme}
            title={isDark ? 'Switch to Light Studio' : 'Switch to Dark Slate'}
            aria-label="Toggle color theme"
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/login')}
            style={{
              boxShadow: '0 4px 14px rgba(56, 189, 248, 0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              fontWeight: 700,
            }}
          >
            <Lock size={13} />
            <span>Sign In to School Studio</span>
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section
        style={{
          maxWidth: 1080,
          margin: '0 auto',
          padding: '72px 28px 56px',
          textAlign: 'center',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {/* Floating SINAG Emblem with Animated anime.js Rays */}
        <FloatingHeroSinagEmblem
          badgeText="PHILIPPINE DEPED MATATAG GRADES 7–10"
          subText="Dedicated School Administration, Roster Provisioning & Curriculum Mastery Studio"
          size={100}
        />

        <motion.h1
          style={{
            fontSize: 46,
            fontWeight: 800,
            lineHeight: 1.15,
            letterSpacing: '-0.03em',
            marginBottom: 20,
            color: 'var(--text-primary)',
          }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          Unified Control for Math Educators,{' '}
          <span
            style={{
              background: 'linear-gradient(135deg, var(--accent-cyan) 0%, #818cf8 50%, var(--accent-amber) 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Learners &amp; Adaptive Mastery
          </span>
        </motion.h1>

        <motion.p
          style={{
            fontSize: 17,
            color: 'var(--text-secondary)',
            lineHeight: 1.65,
            maxWidth: 720,
            margin: '0 auto 36px',
          }}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
        >
          Manage student LRNs and math faculty rosters, inspect real-time Bayesian Knowledge Tracing skill matrices,
          maintain grounded MATATAG RAG documents, and curate DepEd-aligned question banks.
        </motion.p>

        {/* Action Buttons */}
        <motion.div
          style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 48, flexWrap: 'wrap' }}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          <button
            type="button"
            className="btn btn-primary"
            style={{
              padding: '13px 26px',
              fontSize: 15,
              fontWeight: 700,
              boxShadow: '0 8px 24px rgba(56, 189, 248, 0.4)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
            onClick={() => navigate('/login')}
          >
            <span>Enter School Admin Studio</span>
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '13px 24px', fontSize: 15, fontWeight: 600 }}
            onClick={() => scrollTo('#capabilities')}
          >
            Explore System Architecture
          </button>
        </motion.div>

        {/* Pillars Row with Animated Numbers */}
        <div className="cards-row cards-row-4" style={{ textAlign: 'left', marginBottom: 24 }}>
          {[
            {
              num: '4',
              suffix: '-Param BKT',
              label: 'Bayesian Mastery Engine',
              sub: 'P(L₀), P(T), P(G), P(S)',
            },
            {
              num: '95',
              suffix: '% Standard',
              label: 'DepEd Mastery Threshold',
              sub: 'Unlocks advanced competencies',
            },
            {
              num: '4',
              suffix: ' Grade Levels',
              label: 'DepEd MATATAG Aligned',
              sub: 'Grade 7, 8, 9 & 10',
            },
            {
              num: '100',
              suffix: '% Offline-Ready',
              label: 'Resilient Student App',
              sub: 'SQLite event queue sync',
            },
          ].map((item, idx) => (
            <motion.div
              key={item.label}
              className="solar-card"
              style={{ padding: '20px 18px', textAlign: 'center' }}
              whileHover={{ y: -4, scale: 1.02 }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + idx * 0.08 }}
            >
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 800,
                  color: 'var(--accent-cyan)',
                  letterSpacing: '-0.02em',
                }}
              >
                <AnimatedNumber value={item.num} suffix={item.suffix} />
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginTop: 4 }}>
                {item.label}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{item.sub}</div>
            </motion.div>
          ))}
        </div>

        {/* AppAdmin Onboarding Notice Banner */}
        <motion.div
          style={{
            maxWidth: 780,
            margin: '0 auto',
            padding: '14px 20px',
            borderRadius: 'var(--radius)',
            background: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid rgba(245, 158, 11, 0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            textAlign: 'left',
          }}
          whileHover={{ scale: 1.01 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <Building2 size={18} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
            <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
              <strong>Prospective School Administrator?</strong> New schools are verified and onboarded via the{' '}
              <span style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>SINAG App Admin Portal</span>.
            </div>
          </div>
          <a
            href="http://localhost:5174"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline btn-sm"
            style={{
              flexShrink: 0,
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              borderColor: 'rgba(245, 158, 11, 0.4)',
              color: 'var(--accent-amber)',
            }}
          >
            <span>Apply via App Admin</span>
            <ExternalLink size={12} />
          </a>
        </motion.div>
      </section>

      {/* Capabilities Section */}
      <section
        id="capabilities"
        style={{
          maxWidth: 1140,
          margin: '0 auto',
          padding: '48px 28px 72px',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 44 }}>
          <div className="hero-badge" style={{ marginBottom: 12 }}>
            <Sparkles size={12} /> PLATFORM ARCHITECTURE &amp; WORKSPACE CAPABILITIES
          </div>
          <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Engineered Specifically for Philippine Secondary Schools
          </h2>
          <p style={{ fontSize: 15, color: 'var(--text-secondary)', maxWidth: 640, margin: '8px auto 0' }}>
            Click any capability card to inspect its technical specifications, data privacy safeguards, and DepEd alignment.
          </p>
        </div>

        <div className="cards-row cards-row-2" style={{ gap: 20 }}>
          {CAPABILITIES.map((cap) => {
            const IconComponent = cap.icon;
            return (
              <motion.div
                key={cap.id}
                className="solar-card"
                style={{
                  padding: 24,
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                }}
                whileHover={{ y: -5, scale: 1.01 }}
                onClick={() => setSelectedCap(cap)}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 12,
                      background: cap.bg,
                      color: cap.color,
                      border: `1px solid ${cap.color}40`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <IconComponent size={24} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: cap.color,
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                        }}
                      >
                        {cap.badge}
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Details →</span>
                    </div>
                    <h3
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        marginTop: 4,
                        marginBottom: 8,
                      }}
                    >
                      {cap.title}
                    </h3>
                    <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
                      {cap.desc}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Curriculum Preview Section */}
      <section
        id="curriculum"
        style={{
          maxWidth: 1140,
          margin: '0 auto',
          padding: '24px 28px 84px',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <div className="solar-card" style={{ padding: '36px 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div className="hero-badge" style={{ marginBottom: 10 }}>
              <BookOpen size={12} /> DEPED MATATAG MATHEMATICS TAXONOMY
            </div>
            <h2 style={{ fontSize: 26, fontWeight: 800, color: 'var(--text-primary)' }}>
              Curriculum Grounding Across Grades 7 to 10
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', maxWidth: 600, margin: '6px auto 0' }}>
              Inspect how the School Admin Studio organizes skills, question items, and RAG documents across each secondary grade level.
            </p>
          </div>

          {/* Grade Tabs */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: 10,
              marginBottom: 28,
              flexWrap: 'wrap',
            }}
          >
            {MATATAG_CURRICULUM_PREVIEW.map((item, idx) => (
              <button
                key={item.grade}
                type="button"
                onClick={() => setActiveGradeTab(idx)}
                style={{
                  padding: '9px 20px',
                  borderRadius: 99,
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  background: activeGradeTab === idx ? 'var(--blue)' : 'var(--bg-darker)',
                  color: activeGradeTab === idx ? '#fff' : 'var(--text-secondary)',
                  border: `1px solid ${activeGradeTab === idx ? 'var(--blue)' : 'var(--border)'}`,
                  boxShadow: activeGradeTab === idx ? '0 4px 14px rgba(56, 189, 248, 0.35)' : 'none',
                }}
              >
                {item.grade}
              </button>
            ))}
          </div>

          {/* Active Tab Content */}
          <motion.div
            key={activeGradeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
            style={{
              background: 'var(--bg-darker)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: 24,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--accent-cyan)',
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                  }}
                >
                  Curriculum Domain Focus
                </span>
                <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', margin: '4px 0 0' }}>
                  {MATATAG_CURRICULUM_PREVIEW[activeGradeTab].focus}
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => navigate('/login')}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <span>Manage Topics</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
              {MATATAG_CURRICULUM_PREVIEW[activeGradeTab].competencies.map((comp) => (
                <div
                  key={comp}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '12px 14px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    fontSize: 13,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <CheckCircle2 size={16} style={{ color: 'var(--accent-cyan)', flexShrink: 0, marginTop: 2 }} />
                  <span>{comp}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Interactive Pop-Up Modal for Capability Deep-Dive */}
      <AnimatePresence>
        {selectedCap && (
          <div
            className="modal-overlay"
            style={{ backdropFilter: 'blur(12px)', zIndex: 500 }}
            onClick={() => setSelectedCap(null)}
          >
            <motion.div
              className="modal"
              style={{
                width: 620,
                maxWidth: '94vw',
                background: 'var(--glass-surface)',
                backdropFilter: 'blur(24px)',
                border: '1px solid var(--border-strong)',
                boxShadow: '0 28px 70px -15px rgba(0,0,0,0.7)',
              }}
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', damping: 26, stiffness: 340 }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 18,
                  paddingBottom: 14,
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div className="brand-orb-badge">
                    <img className="sinag-brand-image" src={logo} alt="SINAG" />
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: selectedCap.color,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {selectedCap.badge}
                    </div>
                    <h3 style={{ fontSize: 19, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                      {selectedCap.title}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedCap(null)}
                  aria-label="Close modal"
                >
                  <X size={16} />
                </button>
              </div>

              <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 20 }}>
                {selectedCap.desc}
              </p>

              {/* Specs List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
                {selectedCap.specs.map((s) => (
                  <div
                    key={s.title}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius)',
                      background: 'var(--bg-darker)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                      {s.title}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      {s.detail}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setSelectedCap(null)}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setSelectedCap(null);
                    navigate('/login');
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <span>Access via Portal</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer
        style={{
          borderTop: '1px solid var(--border)',
          padding: '24px 48px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--glass-surface)',
          backdropFilter: 'blur(16px)',
          fontSize: 12.5,
          color: 'var(--text-muted)',
          position: 'relative',
          zIndex: 1,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="brand-orb-badge" style={{ width: 28, height: 28 }}>
            <img className="sinag-brand-image" src={logo} alt="SINAG" style={{ width: 20, height: 20 }} />
          </div>
          <strong style={{ color: 'var(--text-primary)' }}>SINAG</strong>
          <span>· Philippine DepEd MATATAG Grade 7–10 Adaptive Mathematics Ecosystem</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span>Dedicated School Administration Studio</span>
          <span>·</span>
          <button
            type="button"
            onClick={() => navigate('/login')}
            style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}
          >
            Staff Sign In
          </button>
        </div>
      </footer>
    </div>
  );
}
