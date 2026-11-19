import WebPasswordField from '../../sinag_shared/WebPasswordField';
import SchoolLocationFields, { LocationDropdown } from '../../sinag_shared/SchoolLocationFields';
import '../../sinag_shared/schoolForms.css';
import Turnstile, { turnstileEnabled } from './components/Turnstile';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { jwtDecode } from 'jwt-decode';
import { motion, AnimatePresence } from 'motion/react';
import { animate } from 'animejs';
import {
  ShieldCheck,
  Smartphone,
  GraduationCap,
  Building2,
  BrainCircuit,
  Bot,
  BarChart3,
  BookOpen,
  ArrowRight,
  CheckCircle2,
  Clock,
  Send,
  X,
  Sun,
  Moon,
  LogIn,
  LogOut,
  Eye,
  Trash2,
  Users,
  Search,
} from 'lucide-react';
import sinagLogo from './assets/logo-symbol.svg';
import mathRobotHero from './assets/math-robot-hero-flipped.png';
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
    badge: 'STUDENTS · GRADES 7–10',
    title: 'For students',
    shortDesc: 'Practice adapts to each student, skill by skill.',
    color: '#f59e0b',
    bgSoft: 'rgba(245, 158, 11, 0.14)',
    icon: Smartphone,
    highlights: [
      'Questions adjust as skills improve',
      'Downloaded lessons work offline',
      'Rewards make practice engaging',
    ],
    specs: [
      {
        title: 'Offline reading, connected practice',
        detail:
          'Students can read downloaded modules without internet access. They need a connection to answer assessments, receive AI feedback, and update mastery records.',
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
        title: 'Rewards and customization',
        detail:
          'A reward system and cosmetic shop let students customize their experience and encourage continued engagement.',
      },
    ],
  },
  {
    id: 'teacher-studio',
    badge: 'TEACHERS · CLASSROOM SUPPORT',
    title: 'For teachers',
    shortDesc: 'See learning gaps and guide the next lesson.',
    color: '#38bdf8',
    bgSoft: 'rgba(56, 189, 248, 0.14)',
    icon: GraduationCap,
    highlights: [
      'Spot skills where students need help',
      'Get curriculum-aligned lesson drafts',
      'Review AI content before publishing',
    ],
    specs: [
      {
        title: 'Knowledge Heatmap',
        detail:
          'A summary of student mastery helps teachers identify learning gaps and plan targeted interventions.',
      },
      {
        title: 'Curriculum-Grounded RAG Engine',
        detail:
          'Retrieval-Augmented Generation helps prepare curriculum-aligned instructional content and practice questions for teachers to review.',
      },
      {
        title: 'Human-in-the-Loop Verification',
        detail:
          'Teachers review instructional content and practice questions prepared with AI before using them with students.',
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
    badge: 'SCHOOLS · WORKSPACE TOOLS',
    title: 'For schools',
    shortDesc: 'Manage your school and support every class.',
    color: '#10b981',
    bgSoft: 'rgba(16, 185, 129, 0.14)',
    icon: Building2,
    highlights: [
      'Import student records in bulk',
      'Manage teacher and student accounts',
      'See learning gaps across classes',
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
          'Summarize student mastery across Grades 7–10 so teachers can identify learning gaps and plan targeted interventions.',
      },
      {
        title: 'First-Login Password Enforcement',
        detail:
          'All newly created student and teacher accounts are required to set a private password upon their first sign-in.',
      },
    ],
  },
];

const CAPABILITIES = [
  { title: 'Bayesian Knowledge Tracing', tag: 'ADAPTIVE PRACTICE', icon: BrainCircuit, color: 'cyan', description: 'Estimates mastery skill by skill and helps choose what learners practice next.', detail: 'SINAG uses student responses to update skill mastery estimates. Those estimates guide difficulty and progression through prerequisite skills.' },
  { title: 'Curriculum-Grounded AI', tag: 'TEACHER REVIEW', icon: Bot, color: 'violet', description: 'Prepares curriculum-aligned hints and practice drafts for teacher review.', detail: 'Retrieval-augmented generation draws on curriculum material to help prepare instructional content. Teachers review drafts before using them with students.' },
  { title: 'Teacher Review Queue', tag: 'HUMAN OVERSIGHT', icon: ShieldCheck, color: 'gold', description: 'Keeps teachers in control of AI-prepared lessons and questions.', detail: 'Teachers inspect, revise, and approve instructional material before publication to their classes.' },
  { title: 'School Roster Tools', tag: 'SCHOOL WORKSPACE', icon: Users, color: 'green', description: 'Organizes teachers and students within each school workspace.', detail: 'School administrators manage their own staff and student roster, including student LRN records.' },
  { title: 'Knowledge Heatmap', tag: 'LEARNING INSIGHTS', icon: BarChart3, color: 'cyan', description: 'Shows where learners need support across mathematical skills.', detail: 'Mastery summaries help teachers spot learning gaps and plan targeted interventions for individuals or groups.' },
  { title: 'Downloaded Lessons', tag: 'MOBILE LEARNING', icon: BookOpen, color: 'violet', description: 'Lets students read saved modules when connectivity is limited.', detail: 'Downloaded modules can be read offline. Assessments, AI feedback, and mastery updates require an internet connection.' },
];

const ONBOARDING_JOURNEY = [
  {
    step: 'STEP 01',
    title: 'Apply',
    short: 'Send your school details.',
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
    title: 'Get verified',
    short: 'We review your application.',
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
    title: 'Activate',
    short: 'Use the setup link sent to your school.',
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
    title: 'Get started',
    short: 'Set up staff and student access.',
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

function App() {
  const [session, setSession] = useState(savedSession);
  const [theme, setTheme] = useState(savedTheme);

  // Pop-Up Modal states
  const [activePillarModal, setActivePillarModal] = useState(null);
  const [activeCapability, setActiveCapability] = useState(null);
  const [activeJourneyModal, setActiveJourneyModal] = useState(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const [demoChoice, setDemoChoice] = useState(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [challengeReset, setChallengeReset] = useState(0);
  const [selectedAppModal, setSelectedAppModal] = useState(null);
  const [selectedSchoolModal, setSelectedSchoolModal] = useState(null);

  // MATATAG Grade 7-10 Explorer state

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
  const [applicationSort, setApplicationSort] = useState('newest');
  const [applicationSearch, setApplicationSearch] = useState('');
  const [applicationStatusFilter, setApplicationStatusFilter] = useState('ALL');
  const [invitationSort, setInvitationSort] = useState('newest');
  const [schoolSort, setSchoolSort] = useState('name');
  const [inviteFormOpen, setInviteFormOpen] = useState(false);
  const [reissueInvite, setReissueInvite] = useState(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState(null);
  const [inviteSuccessEmail, setInviteSuccessEmail] = useState('');
  const [activeAdminSection, setActiveAdminSection] = useState('onboarding');

  function closeInviteModal() {
    setInviteFormOpen(false);
    setReissueInvite(null);
    setError('');
  }

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setInviteFormOpen(false);
      setReissueInvite(null);
      setError('');
      setConfirmRevokeId(null);
      setInviteSuccessEmail('');
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, []);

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
        `Request failed (${res.status}) at ${path}. Please try again.`;
      throw new Error(msg);
    }
    return payload;
  }

  async function fetchOnboardingDesk() {
    if (!token) return;
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        apiFetch('/api/v1/admin/invitations/applications/'),
        apiFetch('/api/v1/admin/invitations/'),
        apiFetch('/api/v1/admin/schools/'),
      ]);
      const [appsResult, invitesResult, schoolsResult] = results;
      if (appsResult.status === 'fulfilled') setApplications(Array.isArray(appsResult.value) ? appsResult.value : []);
      if (invitesResult.status === 'fulfilled') setInvitations(Array.isArray(invitesResult.value) ? invitesResult.value : []);
      if (schoolsResult.status === 'fulfilled') setSchools(Array.isArray(schoolsResult.value) ? schoolsResult.value : []);
      const failures = results
        .map((result, index) => result.status === 'rejected' ? `${['Applications', 'Invitations', 'Schools'][index]}: ${result.reason.message}` : null)
        .filter(Boolean);
      setError(failures.join(' '));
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
    if (!applyForm.region || !applyForm.division) {
      setApplyError('Select a region and schools division.');
      return;
    }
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
      const data = await apiFetch('/api/v1/auth/admin/login/', {
        method: 'POST',
        body: JSON.stringify({ ...fields, turnstile_token: challenge }),
      });
      const claims = jwtDecode(data.access);
      if (!claims.is_superuser && claims.role === 'admin') {
        localStorage.setItem('sinag_admin_token', data.access);
        localStorage.setItem('sinag_admin_refresh_token', data.refresh);
        localStorage.setItem('sinag_admin_username', fields.username);
        window.location.assign('/school/dashboard');
        return;
      }
      if (!claims.is_superuser) throw new Error('An administrator account is required.');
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
    const sentEmail = inviteEmail.trim();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await apiFetch('/api/v1/admin/invitations/', {
        method: 'POST',
        body: JSON.stringify({
          school_name: inviteSchoolName.trim(),
          email: sentEmail,
          email_confirmed: reissueInvite && sentEmail.toLowerCase() === reissueInvite.email.toLowerCase() ? true : inviteConfirmed,
          ...(reissueInvite ? { reissue_id: reissueInvite.id } : {}),
        }),
      });
      setMessage(data.message || 'Invitation sent to the official school email.');
      setInviteSchoolName('');
      setInviteEmail('');
      setInviteConfirmed(false);
      closeInviteModal();
      setInviteSuccessEmail(sentEmail);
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
    setInviteConfirmed(false);
    setReissueInvite(inv);
    setInviteFormOpen(true);
    setMessage('');
    setError('');
  }

  const activeApplications = applications.filter((app) => app.status !== 'onboarded');
  const sortedApplications = useMemo(() => [...activeApplications].sort((a, b) => {
    if (applicationSort === 'school') return (a.school_name || '').localeCompare(b.school_name || '');
    if (applicationSort === 'pending') {
      const priority = (status) => status === 'pending_review' ? 0 : status === 'invited' ? 1 : 2;
      return priority(a.status) - priority(b.status) || new Date(b.created_at) - new Date(a.created_at);
    }
    return (applicationSort === 'oldest' ? 1 : -1) * (new Date(a.created_at) - new Date(b.created_at));
  }), [applications, applicationSort]);
  const filteredApplications = sortedApplications.filter((app) => {
    if (applicationStatusFilter !== 'ALL' && app.status !== applicationStatusFilter) return false;
    const query = applicationSearch.trim().toLowerCase();
    return !query || [app.school_name, app.school_code, app.contact_name, app.email].some((value) => String(value || '').toLowerCase().includes(query));
  });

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
    }).sort((a, b) => {
      if (invitationSort === 'school') return (a.school_name || '').localeCompare(b.school_name || '');
      if (invitationSort === 'expiring') return new Date(a.expires_at) - new Date(b.expires_at);
      return (invitationSort === 'oldest' ? 1 : -1) * (new Date(a.created_at) - new Date(b.created_at));
    });
  }, [invitations, invStatusFilter, invSearch, invitationSort]);
  const invitationStatusCounts = useMemo(() => ({
    ALL: invitations.length,
    pending: invitations.filter((item) => item.status === 'pending').length,
    accepted: invitations.filter((item) => item.status === 'accepted').length,
    expired: invitations.filter((item) => item.status === 'expired').length,
  }), [invitations]);

  const filteredSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    return schools.filter(
      (s) =>
        s.invitation_accepted && (
          !q || (s.name || '').toLowerCase().includes(q) ||
          (s.school_code || '').toLowerCase().includes(q) ||
          (s.region || '').toLowerCase().includes(q)
        )
    ).sort((a, b) => {
      if (schoolSort === 'newest') return new Date(b.created_at) - new Date(a.created_at);
      if (schoolSort === 'students') return (b.student_count || 0) - (a.student_count || 0);
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [schools, schoolSearch, schoolSort]);

  const counts = useMemo(() => {
    const pendingApps = applications.filter((a) => a.status === 'pending_review').length;
    const pendingInvites = invitations.filter((i) => i.status === 'pending').length;
    const acceptedInvites = invitations.filter((i) => i.status === 'accepted').length;
    return {
      pendingApps,
      pendingInvites,
      acceptedInvites,
      schools: schools.filter((school) => school.invitation_accepted).length,
    };
  }, [applications, invitations, schools]);

  // ==========================================================================
  // VIEW 1: PUBLIC INTERACTIVE SHOWCASE & SCHOOL ONBOARDING PORTAL
  // ==========================================================================
  if (!token) {
    return (
      <>
        <div id="top" className="shell public-shell">
          <div className="public-atmosphere" aria-hidden="true">
            <div className="solar-conic-beam" />
          </div>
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
                SINAG
              </a>
            </div>

            <nav className="nav-links" aria-label="Showcase Sections">
              <a className="nav-pill" href="#ecosystem">Features</a>
              <a className="nav-pill" href="#how-it-works">How it works</a>
              <a className="nav-pill" href="#for-schools">For schools</a>
            </nav>

            <div className="topbar-actions">
              <button type="button" className="secondary public-theme-toggle"
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setError('');
                  setLoginModalOpen(true);
                }}
              >
                Sign in
              </button>
              <button type="button" onClick={() => {
                setApplySuccess('');
                setApplyError('');
                setApplyModalOpen(true);
              }}><Send size={15} /> Apply your school</button>
            </div>
          </header>

          {/* Public introduction and illustrative mastery preview */}
          <section className="hero-section">
            <motion.div
              initial={{ opacity: 0, x: -28 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            >
              <span className="hero-kicker">SINAG FOR SCHOOLS</span>

              <h1 className="hero-title">
                Math practice that <span>grows with every learner.</span>
              </h1>
              <p className="hero-desc">
                SINAG tracks mastery skill by skill, adjusts what comes next, and shows teachers where support is needed.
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
                  <Send size={16} /> Apply your school
                </motion.button>
                <button type="button" className="secondary" onClick={() => {
                  setDemoStep(0);
                  setDemoChoice(null);
                  setDemoModalOpen(true);
                }}>Try demo</button>
              </div>

            </motion.div>
            <div className="robot-hero-illustration">
              <div className="robot-hero-halo" aria-hidden="true" />
              <img src={mathRobotHero} alt="Friendly robot tutor surrounded by a fraction, triangle, plus sign, and graph" />
            </div>
          </section>

          {/* SECTION 2: 3-PILLAR ECOSYSTEM WITH POP-UP DEEP-DIVE MODALS */}
          <section id="ecosystem" className="unified-overview">
            <div className="section-head">
              <div>
                <span className="section-kicker">MADE FOR YOUR WHOLE SCHOOL</span>
                <h2>One place for students, teachers, and schools</h2>
                <p>Personalized practice for learners, clear guidance for educators, and simple oversight for schools.</p>
              </div>
            </div>

            <div className="pillars-grid-3">
              {PILLAR_DATA.map((pillar, idx) => {
                const IconComponent = pillar.icon;
                return (
                  <motion.button
                    key={pillar.id}
                    type="button"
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
                      </div>

                      <h3 className="pillar-title">
                        {pillar.id === 'student-app' && 'Adaptive math practice'}
                        {pillar.id === 'teacher-studio' && 'Targeted teaching support'}
                        {pillar.id === 'school-studio' && 'School oversight'}
                      </h3>
                      <p className="pillar-desc">
                        {pillar.id === 'student-app' && 'Practice one skill at a time as mastery grows.'}
                        {pillar.id === 'teacher-studio' && 'Use mastery insights to help learners who need it.'}
                        {pillar.id === 'school-studio' && 'Organize access and see progress across classes.'}
                      </p>
                    </div>

                    <div className="pillar-footer-link">
                      <span>Learn more</span>
                      <ArrowRight size={15} />
                    </div>
                  </motion.button>
                );
              })}
            </div>

          </section>

          <section id="how-it-works" className="capabilities-section" aria-labelledby="capabilities-title">
            <div className="capabilities-heading">
              <span>HOW IT WORKS</span>
              <h2 id="capabilities-title">The tools that make every lesson count</h2>
              <p>Adaptive practice, teacher-reviewed content, learning insights, school tools, and lessons students can read offline.</p>
            </div>
            <div className="capability-list">
              {CAPABILITIES.map((item) => {
                const Icon = item.icon;
                return <div key={item.title} className="capability-list-item">
                  <span className={`capability-list-icon ${item.color}`}><Icon size={21} /></span>
                  <span className="capability-list-content"><small>{item.tag}</small><strong>{item.title}</strong><span>{item.detail}</span></span>
                </div>;
              })}
            </div>
          </section>

          {/* School application and onboarding steps */}
          <motion.section
            id="for-schools"
            className="school-cta"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <div className="school-cta-intro">
              <span>FOR SCHOOLS</span>
              <h2>Bring SINAG to your school</h2>
              <p>Four steps from application to your first class.</p>
              <button
                type="button"
                onClick={() => {
                  setApplySuccess('');
                  setApplyError('');
                  setApplyModalOpen(true);
                }}
              >
                <Send size={16} /> Apply your school
              </button>
            </div>
            <div className="school-cta-steps" aria-label="School onboarding steps">
              {ONBOARDING_JOURNEY.map((item) => (
                <button type="button" className="school-cta-step" key={item.step} onClick={() => setActiveJourneyModal(item)} aria-label={`More about ${item.title}`}>
                  <span>{item.step.slice(-2)}</span>
                  <span><strong>{item.title}</strong><small>{item.short}</small></span>
                </button>
              ))}
            </div>
          </motion.section>

          <footer>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img className="sinag-brand-image"
                src={sinagLogo}
                alt=""
                style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'contain' }}
              />
              <span>SINAG · Adaptive math practice</span>
            </div>
          </footer>

          {/* ====================================================================
              PUBLIC POP-UP MODALS (SPRING ANIMATED VIA MOTION ANIMATEPRESENCE)
             ==================================================================== */}
          <AnimatePresence>
            {activeCapability && (
              <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setActiveCapability(null)}>
                <motion.div className="modal-dialog capability-modal" role="dialog" aria-modal="true" aria-labelledby="capability-modal-title" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header"><div><span className="hero-kicker">{activeCapability.tag}</span><h3 id="capability-modal-title">{activeCapability.title}</h3></div><button type="button" className="modal-close-btn" aria-label="Close details" onClick={() => setActiveCapability(null)}><X size={18} /></button></div>
                  <p>{activeCapability.detail}</p>
                </motion.div>
              </motion.div>
            )}
            {demoModalOpen && (
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDemoModalOpen(false)}
              >
                <motion.div
                  className="modal-dialog demo-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="demo-title"
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12, scale: 0.96 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div><span className="hero-kicker">SAMPLE PRACTICE</span><h3 id="demo-title">Try a math question</h3></div>
                    <button type="button" className="modal-close-btn" aria-label="Close demo" onClick={() => setDemoModalOpen(false)}><X size={18} /></button>
                  </div>
                  <p className="demo-context">Step {demoStep + 1} of 2 · Illustrative preview</p>
                  <p className="demo-question">{demoStep === 0 ? 'What is 3/4 of 20?' : 'A notebook costs ₱80. What is the price after a 25% discount?'}</p>
                  <div className="demo-options">
                    {(demoStep === 0 ? ['12', '15', '18'] : ['₱55', '₱60', '₱65']).map((answer, idx) => (
                      <button
                        key={answer}
                        type="button"
                        className={`demo-option ${demoChoice === idx ? 'selected' : ''}`}
                        onClick={() => setDemoChoice(idx)}
                        aria-pressed={demoChoice === idx}
                      >{answer}</button>
                    ))}
                  </div>
                  {demoChoice !== null && (
                    <p className={`demo-feedback ${demoChoice === 1 ? 'correct' : ''}`} role="status">
                      {demoChoice === 1
                        ? demoStep === 0 ? 'Correct. Divide 20 into four groups of 5, then take three groups.' : 'Correct. 25% of ₱80 is ₱20, so the new price is ₱60.'
                        : demoStep === 0 ? 'Try finding one quarter of 20 first.' : 'Find one quarter of ₱80, then subtract it.'}
                    </p>
                  )}
                  <div className="demo-actions">
                    {demoStep === 0 && demoChoice === 1 && <button type="button" onClick={() => { setDemoStep(1); setDemoChoice(null); }}>Next question</button>}
                    {demoStep === 1 && demoChoice === 1 && <button type="button" onClick={() => { setDemoStep(0); setDemoChoice(null); }}>Try again</button>}
                  </div>
                </motion.div>
              </motion.div>
            )}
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
                  className="modal-dialog pillar-modal"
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
                        <span className="pillar-modal-eyebrow">{activePillarModal.badge}</span>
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

                  <div className="pillar-modal-highlights">
                    {activePillarModal.highlights.map((highlight) => (
                      <div key={highlight}><CheckCircle2 size={17} /><span>{highlight}</span></div>
                    ))}
                  </div>

                  <div className="pillar-modal-footer">
                      <button
                        type="button"
                        onClick={() => {
                          setActivePillarModal(null);
                          setApplyModalOpen(true);
                        }}
                      >
                        <Send size={15} /> Apply your school
                      </button>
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
                  className="modal-dialog application-modal"
                  initial={{ scale: 0.9, opacity: 0, y: 24 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 16 }}
                  transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <span className="application-icon">
                        <img src={sinagLogo} alt="" />
                      </span>
                      <div>
                        <h3>Apply your school</h3>
                        <p className="card-subtitle">
                          Submit your school details for verification and setup.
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
                        <legend><span className="application-step">1</span> School</legend>
                        <div className="school-form-grid">
                          <div className="school-field school-field-wide">
                            <label className="school-field-label" htmlFor="apply-school-name">School name</label>
                            <input id="apply-school-name" required maxLength={150} placeholder="Cebu City National Science High School"
                              value={applyForm.school_name} onChange={(event) => setApplyForm({ ...applyForm, school_name: event.target.value })} />
                          </div>
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-school-id">DepEd School ID</label>
                            <input id="apply-school-id" required maxLength={6} pattern="[0-9]{6}" inputMode="numeric" aria-describedby="apply-school-id-help"
                              placeholder="303123" value={applyForm.school_code}
                              onChange={(event) => setApplyForm({ ...applyForm, school_code: event.target.value })} />
                            <small className="school-field-help" id="apply-school-id-help">The six-digit identifier on your official school records.</small>
                          </div>
                          <SchoolLocationFields region={applyForm.region} division={applyForm.division} shortLabels dropdowns
                            onChange={(location) => setApplyForm((form) => ({ ...form, ...location }))} />
                        </div>
                      </fieldset>
                      <fieldset className="school-form-section">
                        <legend><span className="application-step">2</span> Representative</legend>
                        <div className="school-form-grid">
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-first-name">First name</label>
                            <input id="apply-first-name" required maxLength={150} autoComplete="given-name" placeholder="Maria"
                              value={applyForm.contact_first_name} onChange={(event) => setApplyForm({ ...applyForm, contact_first_name: event.target.value })} />
                          </div>
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-last-name">Last name</label>
                            <input id="apply-last-name" required maxLength={150} autoComplete="family-name" placeholder="Santos"
                              value={applyForm.contact_last_name} onChange={(event) => setApplyForm({ ...applyForm, contact_last_name: event.target.value })} />
                          </div>
                          <div className="school-field school-field-wide designation-dropdown">
                            <label className="school-field-label" htmlFor="apply-designation">Designation</label>
                            <LocationDropdown id="apply-designation" name="contact_role" value={applyForm.contact_role}
                              options={['School Principal / Head', 'Math Department Head', 'School ICT Coordinator', 'Division / District Representative']}
                              onChange={(value) => setApplyForm({ ...applyForm, contact_role: value })} />
                          </div>
                          <div className="school-field school-field-wide">
                            <label className="school-field-label" htmlFor="apply-email">DepEd email</label>
                            <input id="apply-email" required type="email" autoComplete="email" placeholder="principal@school.edu.ph"
                              value={applyForm.email} onChange={(event) => setApplyForm({ ...applyForm, email: event.target.value })} />
                          </div>
                        </div>
                      </fieldset>
                      {applyError && <p className="error" role="alert">{applyError}</p>}
                      <button className="btn-full" type="submit" disabled={busy}>
                        {busy ? 'Submitting application...' : 'Submit application'}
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
                  className="modal-dialog login-modal"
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
                        <h3>Sign in</h3>
                        <p className="card-subtitle">Your workspace opens automatically.</p>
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

                  <form className="login-modal-form" onSubmit={handleLogin}>
                    <label>
                      Email
                      <input
                        name="username"
                        required
                        type="text"
                        autoComplete="username"
                        placeholder="Email address"
                      />
                    </label>
                    <WebPasswordField label="Password" name="password" autoComplete="current-password" placeholder="Password" />
                    {error && (
                      <p className="error" role="alert">
                        {error}
                      </p>
                    )}
                    <Turnstile onToken={setChallenge} reset={challengeReset} />
                    <button className="btn-full" type="submit" disabled={busy || (turnstileEnabled && !challenge)}>
                      <LogIn size={15} />
                      {busy ? 'Signing in...' : 'Sign in'}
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
      <div className="shell app-admin-shell">
        <aside className="admin-sidebar" aria-label="App Admin navigation">
          <a className="admin-sidebar-brand" href="/">
            <img src={sinagLogo} alt="" className="sinag-brand-image" />
            <span>SINAG <small>APP ADMIN</small></span>
          </a>
          <nav className="admin-sidebar-nav">
            <a href="#onboarding" className={activeAdminSection === 'onboarding' ? 'active' : ''} onClick={() => setActiveAdminSection('onboarding')}><Building2 size={17} /> School onboarding</a>
            <a href="#applications" className={activeAdminSection === 'applications' ? 'active' : ''} onClick={() => setActiveAdminSection('applications')}><Clock size={17} /> Applications</a>
            <a href="#invitations" className={activeAdminSection === 'invitations' ? 'active' : ''} onClick={() => setActiveAdminSection('invitations')}><Send size={17} /> Invitations</a>
            <a href="#schools" className={activeAdminSection === 'schools' ? 'active' : ''} onClick={() => setActiveAdminSection('schools')}><Users size={17} /> Schools</a>
          </nav>
          <div className="admin-sidebar-user"><span className="operator-dot" />{session?.claims?.username || 'appadmin'}</div>
        </aside>
        <header className="topbar">
          <div className="topbar-actions">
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

        <main id="onboarding" className="workspace">
          <div className="page-header">
            <div>
              <h1>School onboarding</h1>
              <p>Review applications, invite schools, and track activations.</p>
            </div>
            <button type="button" className="admin-invite-button" onClick={() => { setError(''); setMessage(''); setReissueInvite(null); setInviteSchoolName(''); setInviteEmail(''); setInviteConfirmed(false); setInviteFormOpen(true); }}>
              Invite a school
            </button>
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
                <span>Applications to review</span>
                <Clock size={15} color="var(--warning)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.pendingApps} />
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Invites awaiting reply</span>
                <Send size={15} color="var(--info)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.pendingInvites} />
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Accepted invitations</span>
                <CheckCircle2 size={15} color="var(--success)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.acceptedInvites} />
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Onboarded schools</span>
                <Building2 size={15} color="var(--accent)" />
              </div>
              <div className="kpi-value">
                <AnimatedNumber value={counts.schools} />
              </div>
            </div>
          </div>

          {/* SECTION 1: INCOMING SCHOOL APPLICATIONS QUEUE */}
          <section id="applications" className="card applications-card">
            <div className="card-header">
              <h2>Applications</h2>
              <div className="application-status-filters" aria-label="Filter applications by status">
                {[
                  ['ALL', 'All'], ['pending_review', 'Pending review'], ['invited', 'Invite sent'],
                ].map(([status, label]) => <button type="button" key={status} aria-pressed={applicationStatusFilter === status}
                  className={applicationStatusFilter === status ? 'active' : ''} onClick={() => setApplicationStatusFilter(status)}>
                  {label} <span>{status === 'ALL' ? activeApplications.length : activeApplications.filter((app) => app.status === status).length}</span>
                </button>)}
              </div>
            </div>
            <div className="application-filter-bar">
              <div className="application-search">
                <Search size={15} aria-hidden="true" />
                <input type="search" aria-label="Search applications" placeholder="Search school, DepEd ID or representative..." value={applicationSearch} onChange={(event) => setApplicationSearch(event.target.value)} />
              </div>
              <div className="application-sort"><select aria-label="Sort applications" value={applicationSort} onChange={(e) => setApplicationSort(e.target.value)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="pending">Pending first</option>
                <option value="school">School name</option>
              </select></div>
            </div>
            <p className="application-results">Showing {filteredApplications.length} of {activeApplications.length} · sorted by {({ newest: 'newest first', oldest: 'oldest first', pending: 'pending first', school: 'school name' })[applicationSort]}</p>

            {filteredApplications.length === 0 ? <div className="panel-empty-state">{activeApplications.length ? 'No applications match your filters.' : 'No applications to review yet.'}</div> : <div className="table-wrap panel-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>School</th>
                    <th>Representative</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredApplications.map((app) => (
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
                        <td>
                          <div style={{ color: 'var(--text)' }}>{app.contact_name}</div>
                          <div className="kpi-sub">{app.contact_role}</div>
                        </td>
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
                              <Eye size={13} /> View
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
                    ))}
                </tbody>
              </table>
            </div>}
          </section>

          {/* SECTION 2: DIRECT INVITE + SENT INVITATIONS TRACKER */}
          <div className="grid-2">
            {inviteFormOpen && <div className="modal-backdrop" onClick={closeInviteModal}>
              <section id="invite-school-form" className="modal-dialog admin-invite-modal" role="dialog" aria-modal="true" aria-labelledby="invite-school-title" onClick={(event) => event.stopPropagation()}>
              <div className="modal-header"><div><h2 id="invite-school-title">{reissueInvite ? 'Re-issue invitation' : 'Invite a school'}</h2><p className="card-subtitle">{reissueInvite ? 'Send a new setup link. The old link will stop working.' : "Send a setup link to the school's verified email."}</p></div>
                <button type="button" className="modal-close-btn" aria-label="Close invitation form" onClick={closeInviteModal}><X size={18} /></button>
              </div>
              {reissueInvite && <p className="reissue-status">Previous invite {reissueInvite.status} {formatDate(reissueInvite.expires_at)}</p>}
              {error && <p className="error" role="alert">{error}</p>}
              <form onSubmit={handleSendInvite}>
                <label>
                  School name
                  <input
                    name="school_name"
                    required
                    type="text"
                    maxLength={150}
                    placeholder="e.g. Manila Science High School"
                    value={inviteSchoolName}
                    onChange={(e) => setInviteSchoolName(e.target.value)}
                    readOnly={Boolean(reissueInvite)}
                  />
                </label>
                {reissueInvite?.school_code && <label>DepEd ID<input value={reissueInvite.school_code} readOnly /></label>}
                <label>
                  School email
                  <input
                    name="email"
                    required
                    type="email"
                    placeholder="principal@deped.gov.ph"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </label>
                {(!reissueInvite || inviteEmail.trim().toLowerCase() !== reissueInvite.email.toLowerCase()) && <label className="check">
                  <input
                    name="email_confirmed"
                    type="checkbox"
                    required
                    checked={inviteConfirmed}
                    onChange={(e) => setInviteConfirmed(e.target.checked)}
                  />
                  I verified this school email.
                </label>}
                <button className="btn-full" disabled={busy}>
                  <Send size={15} />
                  {busy ? 'Sending...' : reissueInvite ? 'Send new invitation' : 'Send invitation'}
                </button>
                {reissueInvite && <p className="reissue-hint">The new link expires in 48 hours.</p>}
              </form>
              </section>
            </div>}

            {confirmRevokeId && <div className="modal-backdrop" onClick={() => setConfirmRevokeId(null)}>
              <div className="modal-dialog invitation-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="revoke-title" onClick={(event) => event.stopPropagation()}>
                <h2 id="revoke-title">Revoke invitation?</h2>
                <p className="card-subtitle">The current setup link will stop working. You can issue a new invitation later.</p>
                <div className="invitation-modal-actions">
                  <button type="button" className="secondary" onClick={() => setConfirmRevokeId(null)}>Cancel</button>
                  <button type="button" className="btn-danger" disabled={busy} onClick={async () => { const id = confirmRevokeId; setConfirmRevokeId(null); await handleRevokeInvite(id); }}>Revoke invitation</button>
                </div>
              </div>
            </div>}

            {inviteSuccessEmail && <div className="modal-backdrop" onClick={() => setInviteSuccessEmail('')}>
              <div className="modal-dialog invitation-success-modal" role="dialog" aria-modal="true" aria-labelledby="invite-success-title" onClick={(event) => event.stopPropagation()}>
                <span className="invitation-success-icon"><CheckCircle2 size={25} /></span>
                <h2 id="invite-success-title">New invitation sent</h2>
                <p className="card-subtitle">A setup link was sent to <strong>{inviteSuccessEmail}</strong>. It expires in 48 hours.</p>
                <button type="button" className="secondary" onClick={() => setInviteSuccessEmail('')}>Done</button>
              </div>
            </div>}

            <section id="invitations" className="card directory-card invitations-card">
              <div className="card-header invitations-heading">
                <h2>Invitations</h2>
                <div className="invitations-filters" aria-label="Filter invitations by status">
                  {['ALL', 'accepted', 'pending', 'expired'].map((st) => (
                    <button key={st} type="button" className={invStatusFilter === st ? 'active' : ''}
                      aria-pressed={invStatusFilter === st} onClick={() => setInvStatusFilter(st)}>
                      {st === 'ALL' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)} <span>{invitationStatusCounts[st]}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="invitations-controls">
                <div className="invitations-search">
                  <Search size={16} aria-hidden="true" />
                  <input type="search" aria-label="Search invitations" placeholder="Search school, DepEd ID or email..." value={invSearch} onChange={(e) => setInvSearch(e.target.value)} />
                </div>
                <div className="invitations-sort">
                  <select aria-label="Sort invitations" value={invitationSort} onChange={(e) => setInvitationSort(e.target.value)}>
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="expiring">Expiring first</option>
                    <option value="school">School name</option>
                  </select>
                </div>
              </div>
              <p className="invitations-summary">Showing {filteredInvitations.length} of {invitations.length} · sorted by {({ newest: 'newest first', oldest: 'oldest first', expiring: 'expiring first', school: 'school name' })[invitationSort]}</p>

              <div className="invitations-card-scroll">
                {filteredInvitations.length === 0 ? <div className="panel-empty-state">No invitations match the current filter.</div> :
                  <div className="invitation-list">
                    <div className="invitation-list-header" aria-hidden="true">
                      <span>School</span><span>Email</span><span>Status</span><span>Sent</span><span>Actions</span>
                    </div>
                    {filteredInvitations.map((inv) => {
                      return <div className={`invitation-list-row invitation-list-row-${inv.status}`} key={inv.id}>
                        <div className="invitation-list-school">
                          <span className="invitation-avatar" aria-hidden="true">{(inv.school_name || 'S').charAt(0).toUpperCase()}</span>
                          <div className="invitation-tile-school">
                            <strong>{inv.school_name}</strong>
                            {inv.school_code && <small>DepEd ID: {inv.school_code}</small>}
                          </div>
                        </div>
                        <div className="invitation-list-email" title={inv.email}>{inv.email}</div>
                        <span className={`badge ${inv.status === 'accepted' ? 'badge-success' : inv.status === 'pending' ? 'badge-warning' : 'badge-neutral'}`}>{inv.status}</span>
                        <div className="invitation-list-date">{formatDate(inv.created_at)}</div>
                        <div className="invitation-tile-actions">
                          {inv.status === 'accepted' && <span className="invitation-no-action">—</span>}
                          {inv.status === 'expired' && <button type="button" className="secondary btn-sm" onClick={() => handlePrefillResend(inv)}>Re-issue</button>}
                          {inv.status === 'pending' && <button type="button" className="btn-danger btn-sm" onClick={() => setConfirmRevokeId(inv.id)}>Revoke</button>}
                        </div>
                      </div>;
                    })}
                  </div>}
              </div>
            </section>
          </div>

          {/* SECTION 3: ONBOARDED SCHOOLS DIRECTORY */}
          <section id="schools" className="card directory-card">
            <div className="card-header">
              <div>
                <h2>Onboarded schools ({counts.schools})</h2>
              </div>
              <div className="panel-controls">
                <select className="panel-sort" aria-label="Sort schools" value={schoolSort} onChange={(e) => setSchoolSort(e.target.value)}>
                  <option value="name">School name</option>
                  <option value="newest">Newest first</option>
                  <option value="students">Most students</option>
                </select>
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search school, code, region..."
                  value={schoolSearch}
                  onChange={(e) => setSchoolSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="table-wrap panel-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>School</th>
                    <th>Region</th>
                    <th>Admins</th>
                    <th>Teachers</th>
                    <th>Students</th>
                    <th>Onboarded</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSchools.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        {schoolSearch ? 'No onboarded schools match your search.' : 'No schools onboarded yet.'}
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
                          <div className="mono" style={{ color: 'var(--accent)' }}>DepEd ID: {s.school_code}</div>
                        </td>
                        <td>{s.region}</td>
                        <td>{s.admin_count ?? 0}</td>
                        <td>{s.teacher_count ?? 0}</td>
                        <td>{s.student_count ?? 0}</td>
                        <td>{formatDate(s.created_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>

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
