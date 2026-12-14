import WebPasswordField, { PasswordRequirements } from '../../sinag_shared/WebPasswordField';
import WebPaginationBar from '../../sinag_shared/WebPaginationBar';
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
  ArrowLeft,
  Check,
  CheckCircle2,
  Sparkles,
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
  KeyRound,
  Mail,
  Hash,
  RefreshCw,
  Menu,
  Download,
} from 'lucide-react';
import sinagLogo from './assets/logo-symbol.svg';
import mathRobotHero from './assets/math-robot-hero-flipped.png';
import './style.css';

const tokenKey = 'sinag_appadmin_token';
const themeKey = 'sinag_appadmin_theme';
const base = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const ANDROID_APK_URL = 'https://github.com/Uto2/CapstoneSinag/releases/download/v1.1.0/SINAG-Mobile-v1.1.0.apk';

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
          'An XP reward system and cosmetic shop let students personalize their experience and stay motivated.',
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
          'Every query in the School Admin portal is strictly scoped to your school—your student records, classes, and analytics are never visible to other schools.',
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
      'Routes applications directly to the SINAG verification queue',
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
      'Fast review and approval by SINAG platform administrators',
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
      'The raw token is never stored in plaintext in the database',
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
      'Clicking the activation link lets the School Admin confirm their school code, set a private password, and immediately enter the SINAG School Admin Portal in a secure, signed-in session.',
    bullets: [
      'Instant access to Bulk 12-Digit Student LRN CSV Import',
      'Fast teacher account setup with first-login password protection',
      'Full school-scoped mastery analytics and question bank access',
    ],
  },
];

const PUBLIC_SUBSCRIPTION_PLANS = [
  {
    id: 'starter',
    tierLabel: 'Tier 1',
    name: 'Starter',
    tagline: 'For small campuses and starting sections.',
    price: '₱0',
    period: '/ school year',
    recommended: false,
    cta: 'Get started',
    highlights: [
      'Up to 150 active students',
      'Up to 10 active classes',
      '150 AI generations / month',
      'Unlimited teachers & admins',
    ],
  },
  {
    id: 'standard',
    tierLabel: 'Tier 2',
    name: 'Standard',
    tagline: 'For full Grades 7–10 school rollouts.',
    price: '₱0',
    period: '/ school year',
    recommended: true,
    cta: 'Get started',
    highlights: [
      'Up to 600 active students',
      'Up to 40 active classes',
      '1,000 AI generations / month',
      'Unlimited teachers & admins',
    ],
  },
  {
    id: 'division',
    tierLabel: 'Tier 3',
    name: 'Campus',
    tagline: 'For large high schools & divisions.',
    price: '₱0',
    period: '/ school year',
    recommended: false,
    cta: 'Get started',
    highlights: [
      'Up to 2,000 active students',
      'Unlimited active classes',
      '3,500 AI generations / month',
      'Unlimited teachers & admins',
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
    const stored = localStorage.getItem(themeKey);
    if (stored === 'light' || stored === 'dark') return stored;
    if (localStorage.getItem('sinag_admin_dark_mode') === 'false') return 'light';
    return 'dark';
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
  const [publicPage, setPublicPage] = useState(() =>
    typeof window !== 'undefined' && window.location.hash === '#plans' ? 'plans' : 'home'
  );

  useEffect(() => {
    const syncPublicHash = () => {
      setPublicPage(window.location.hash === '#plans' ? 'plans' : 'home');
    };
    window.addEventListener('hashchange', syncPublicHash);
    window.addEventListener('popstate', syncPublicHash);
    return () => {
      window.removeEventListener('hashchange', syncPublicHash);
      window.removeEventListener('popstate', syncPublicHash);
    };
  }, []);

  function openPlansPage() {
    setMobileNavOpen(false);
    setPublicPage('plans');
    if (window.location.hash !== '#plans') {
      window.history.pushState(null, '', '#plans');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function navigatePublicSection(hash) {
    setMobileNavOpen(false);
    const wasPlans = publicPage === 'plans';
    if (wasPlans) {
      setPublicPage('home');
    }
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash);
    }
    const targetId = hash.replace(/^#/, '');
    const scrollToTarget = () => {
      if (!targetId || targetId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(targetId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (wasPlans) {
      window.setTimeout(scrollToTarget, 60);
    } else {
      scrollToTarget();
    }
  }

  // Pop-Up Modal states
  const [activePillarModal, setActivePillarModal] = useState(null);
  const [activeCapability, setActiveCapability] = useState(null);
  const [activeJourneyModal, setActiveJourneyModal] = useState(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const [demoChoice, setDemoChoice] = useState(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginModalMode, setLoginModalMode] = useState('signin');
  const [loginEmail, setLoginEmail] = useState('');
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [challenge, setChallenge] = useState('');
  const [challengeReset, setChallengeReset] = useState(0);
  const [selectedAppModal, setSelectedAppModal] = useState(null);
  const [selectedSchoolModal, setSelectedSchoolModal] = useState(null);
  const [schoolBillingDetail, setSchoolBillingDetail] = useState(null);
  const [schoolBillingLoading, setSchoolBillingLoading] = useState(false);
  const [subEditForm, setSubEditForm] = useState({
    plan_tier: 'starter',
    status: 'active',
    max_students: '',
    max_classes: '',
    monthly_ai_limit: '',
    valid_days: '365',
    payment_reference: '',
  });
  const [subSaving, setSubSaving] = useState(false);
  const [subError, setSubError] = useState('');
  const [subSuccess, setSubSuccess] = useState('');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [adminProfile, setAdminProfile] = useState({
    first_name: '',
    last_name: '',
    username: '',
    email: '',
    profile_bio: '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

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
    custom_contact_role: '',
    email: '',
  });
  const [applySuccess, setApplySuccess] = useState('');
  const [applyError, setApplyError] = useState('');

  // Direct Invite form state (Logged-in App Admin)
  const [inviteSchoolName, setInviteSchoolName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteConfirmed, setInviteConfirmed] = useState(false);

  // Onboarding Queue & Schools state (server-paginated)
  const [applications, setApplications] = useState([]);
  const [appPage, setAppPage] = useState(1);
  const [appPageSize, setAppPageSize] = useState(15);
  const [appTotal, setAppTotal] = useState(0);
  const [appTotalPages, setAppTotalPages] = useState(1);
  const [appSummary, setAppSummary] = useState({ ALL: 0, pending_review: 0, invited: 0 });
  const [appLoading, setAppLoading] = useState(false);

  const [invitations, setInvitations] = useState([]);
  const [invPage, setInvPage] = useState(1);
  const [invPageSize, setInvPageSize] = useState(15);
  const [invTotal, setInvTotal] = useState(0);
  const [invTotalPages, setInvTotalPages] = useState(1);
  const [invSummary, setInvSummary] = useState({ ALL: 0, pending: 0, accepted: 0, expired: 0 });
  const [invLoading, setInvLoading] = useState(false);

  const [schools, setSchools] = useState([]);
  const [schoolPage, setSchoolPage] = useState(1);
  const [schoolPageSize, setSchoolPageSize] = useState(15);
  const [schoolTotal, setSchoolTotal] = useState(0);
  const [schoolTotalPages, setSchoolTotalPages] = useState(1);
  const [schoolSummary, setSchoolSummary] = useState({ onboarded_schools: 0, total_schools: 0 });
  const [schoolLoading, setSchoolLoading] = useState(false);

  const [invStatusFilter, setInvStatusFilter] = useState('ALL');
  const [invSearch, setInvSearch] = useState('');
  const [debouncedInvSearch, setDebouncedInvSearch] = useState('');
  const [schoolSearch, setSchoolSearch] = useState('');
  const [debouncedSchoolSearch, setDebouncedSchoolSearch] = useState('');
  const [applicationSort, setApplicationSort] = useState('newest');
  const [applicationSearch, setApplicationSearch] = useState('');
  const [debouncedAppSearch, setDebouncedAppSearch] = useState('');
  const [applicationStatusFilter, setApplicationStatusFilter] = useState('ALL');
  const [invitationSort, setInvitationSort] = useState('newest');
  const [schoolSort, setSchoolSort] = useState('name');
  const [inviteFormOpen, setInviteFormOpen] = useState(false);
  const [reissueInvite, setReissueInvite] = useState(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState(null);
  const [inviteSuccessEmail, setInviteSuccessEmail] = useState('');
  const [activeAdminSection, setActiveAdminSection] = useState('onboarding');
  const [refreshTick, setRefreshTick] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);

  function closeInviteModal() {
    setInviteFormOpen(false);
    setReissueInvite(null);
    setError('');
  }

  function openLoginModal(mode = 'signin') {
    setError('');
    setForgotError('');
    setForgotMessage('');
    setForgotStep(1);
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    if (mode === 'forgot' && loginEmail.includes('@')) {
      setForgotEmail(loginEmail.trim());
    }
    setLoginModalMode(mode);
    setLoginModalOpen(true);
  }

  function closeLoginModal() {
    setLoginModalOpen(false);
    setLoginModalMode('signin');
    setError('');
    setForgotError('');
    setForgotMessage('');
    setForgotStep(1);
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
  }

  function switchToForgotPassword() {
    setError('');
    setForgotError('');
    setForgotMessage('');
    setForgotStep(1);
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    if (loginEmail.trim().includes('@')) {
      setForgotEmail(loginEmail.trim());
    }
    setLoginModalMode('forgot');
  }

  function switchToSignIn(prefillEmail) {
    setError('');
    setForgotError('');
    setForgotMessage('');
    setForgotStep(1);
    setForgotOtp('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    if (typeof prefillEmail === 'string' && prefillEmail.trim()) {
      setLoginEmail(prefillEmail.trim());
    }
    setLoginModalMode('signin');
  }

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setInviteFormOpen(false);
      setReissueInvite(null);
      setError('');
      setConfirmRevokeId(null);
      setInviteSuccessEmail('');
      setLoginModalOpen(false);
      setMobileNavOpen(false);
      setAdminDrawerOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, []);

  const token = session?.token || null;

  useEffect(() => {
    if (token) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('signin') === '1' || params.get('forgot') === '1') {
        openLoginModal(params.get('forgot') === '1' ? 'forgot' : 'signin');
        params.delete('signin');
        params.delete('forgot');
        const nextQuery = params.toString();
        const nextUrl = window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      /* Ignore URL parsing errors */
    }
  }, [token]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(themeKey, theme);
      localStorage.setItem('sinag_admin_dark_mode', String(theme === 'dark'));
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
      let msg = '';
      if (typeof payload === 'object' && payload) {
        if (typeof payload.error === 'string' && payload.error) msg = payload.error;
        else if (typeof payload.detail === 'string' && payload.detail) msg = payload.detail;
        else if (Array.isArray(payload.new_password) && payload.new_password.length) {
          msg = payload.new_password.join(' ');
        } else {
          const firstField = Object.values(payload).find((v) => Array.isArray(v) && v.length);
          if (firstField) msg = firstField.join(' ');
        }
      }
      throw new Error(msg || `Request failed (${res.status}) at ${path}. Please try again.`);
    }
    return payload;
  }

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedAppSearch(applicationSearch.trim());
      setAppPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [applicationSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedInvSearch(invSearch.trim());
      setInvPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [invSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSchoolSearch(schoolSearch.trim());
      setSchoolPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [schoolSearch]);

  function openAdminSection(section) {
    setActiveAdminSection(section);
    setAdminDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function fetchOnboardingDesk() {
    setRefreshTick((n) => n + 1);
  }

  // Fetch Applications (Overview shows latest 5; Applications tab shows full paginated table)
  useEffect(() => {
    if (!token) return;
    if (activeAdminSection !== 'onboarding' && activeAdminSection !== 'applications') return;
    let cancelled = false;
    setAppLoading(true);
    const isOverview = activeAdminSection === 'onboarding';
    const params = new URLSearchParams({
      exclude_onboarded: '1',
      page: isOverview ? '1' : String(appPage),
      page_size: isOverview ? '5' : String(appPageSize),
      sort: isOverview ? 'newest' : applicationSort,
    });
    if (!isOverview && applicationStatusFilter !== 'ALL') params.set('status', applicationStatusFilter);
    if (!isOverview && debouncedAppSearch) params.set('search', debouncedAppSearch);

    apiFetch(`/api/v1/admin/invitations/applications/?${params.toString()}`)
      .then((payload) => {
        if (cancelled) return;
        if (Array.isArray(payload)) {
          setApplications(payload);
          setAppTotal(payload.length);
          setAppTotalPages(1);
        } else {
          setApplications(payload.results || []);
          setAppTotal(payload.total ?? 0);
          setAppTotalPages(payload.total_pages ?? 1);
          if (payload.summary) setAppSummary(payload.summary);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Unable to load applications.');
      })
      .finally(() => {
        if (!cancelled) setAppLoading(false);
      });
    return () => { cancelled = true; };
  }, [token, activeAdminSection, appPage, appPageSize, applicationStatusFilter, debouncedAppSearch, applicationSort, refreshTick]);

  // Fetch Invitations (Overview shows latest 5; Invitations tab shows full paginated table)
  useEffect(() => {
    if (!token) return;
    if (activeAdminSection !== 'onboarding' && activeAdminSection !== 'invitations') return;
    let cancelled = false;
    setInvLoading(true);
    const isOverview = activeAdminSection === 'onboarding';
    const params = new URLSearchParams({
      page: isOverview ? '1' : String(invPage),
      page_size: isOverview ? '5' : String(invPageSize),
      sort: isOverview ? 'newest' : invitationSort,
    });
    if (!isOverview && invStatusFilter !== 'ALL') params.set('status', invStatusFilter);
    if (!isOverview && debouncedInvSearch) params.set('search', debouncedInvSearch);

    apiFetch(`/api/v1/admin/invitations/?${params.toString()}`)
      .then((payload) => {
        if (cancelled) return;
        if (Array.isArray(payload)) {
          setInvitations(payload);
          setInvTotal(payload.length);
          setInvTotalPages(1);
        } else {
          setInvitations(payload.results || []);
          setInvTotal(payload.total ?? 0);
          setInvTotalPages(payload.total_pages ?? 1);
          if (payload.summary) setInvSummary(payload.summary);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Unable to load invitations.');
      })
      .finally(() => {
        if (!cancelled) setInvLoading(false);
      });
    return () => { cancelled = true; };
  }, [token, activeAdminSection, invPage, invPageSize, invStatusFilter, debouncedInvSearch, invitationSort, refreshTick]);

  // Fetch Onboarded Schools (Overview shows latest 5; Schools tab shows full paginated table)
  useEffect(() => {
    if (!token) return;
    if (activeAdminSection !== 'onboarding' && activeAdminSection !== 'schools') return;
    let cancelled = false;
    setSchoolLoading(true);
    const isOverview = activeAdminSection === 'onboarding';
    const params = new URLSearchParams({
      onboarded_only: '1',
      page: isOverview ? '1' : String(schoolPage),
      page_size: isOverview ? '5' : String(schoolPageSize),
      sort: isOverview ? 'newest' : schoolSort,
    });
    if (!isOverview && debouncedSchoolSearch) params.set('search', debouncedSchoolSearch);

    apiFetch(`/api/v1/admin/schools/?${params.toString()}`)
      .then((payload) => {
        if (cancelled) return;
        if (Array.isArray(payload)) {
          setSchools(payload);
          setSchoolTotal(payload.length);
          setSchoolTotalPages(1);
        } else {
          setSchools(payload.results || []);
          setSchoolTotal(payload.total ?? 0);
          setSchoolTotalPages(payload.total_pages ?? 1);
          if (payload.summary) setSchoolSummary(payload.summary);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Unable to load schools.');
      })
      .finally(() => {
        if (!cancelled) setSchoolLoading(false);
      });
    return () => { cancelled = true; };
  }, [token, activeAdminSection, schoolPage, schoolPageSize, debouncedSchoolSearch, schoolSort, refreshTick]);

  // Load live subscription & invoice history when inspecting a school tenant
  useEffect(() => {
    if (!token || !selectedSchoolModal?.id) {
      setSchoolBillingDetail(null);
      setSubError('');
      setSubSuccess('');
      return;
    }
    let cancelled = false;
    setSchoolBillingLoading(true);
    setSubError('');
    setSubSuccess('');
    apiFetch(`/api/v1/admin/billing/schools/${selectedSchoolModal.id}/`)
      .then((data) => {
        if (cancelled) return;
        setSchoolBillingDetail(data);
        const s = data.subscription || {};
        setSubEditForm({
          plan_tier: s.plan_tier || 'starter',
          status: s.raw_status === 'suspended' ? 'suspended' : 'active',
          max_students: s.max_students != null ? String(s.max_students) : '',
          max_classes: s.max_classes != null ? String(s.max_classes) : '',
          monthly_ai_limit: s.monthly_ai_limit != null ? String(s.monthly_ai_limit) : '',
          valid_days: '365',
          payment_reference: '',
        });
      })
      .catch((err) => {
        if (!cancelled) setSubError(err?.message || 'Unable to load school subscription details.');
      })
      .finally(() => {
        if (!cancelled) setSchoolBillingLoading(false);
      });
    return () => { cancelled = true; };
  }, [token, selectedSchoolModal?.id]);

  async function handleSchoolApplicationSubmit(event) {
    event.preventDefault();
    if (!applyForm.region || !applyForm.division) {
      setApplyError('Select a region and schools division.');
      return;
    }
    const resolvedRole =
      applyForm.contact_role === 'Other'
        ? (applyForm.custom_contact_role || '').trim()
        : applyForm.contact_role;
    if (!resolvedRole) {
      setApplyError('Please specify the representative designation.');
      return;
    }
    setBusy(true);
    setApplyError('');
    setApplySuccess('');
    try {
      const { custom_contact_role, ...restForm } = applyForm;
      const data = await apiFetch('/api/v1/admin/invitations/applications/', {
        method: 'POST',
        body: JSON.stringify({ ...restForm, contact_role: resolvedRole }),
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
        custom_contact_role: '',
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
        if (fields.username && String(fields.username).includes('@')) {
          localStorage.setItem('sinag_admin_email', String(fields.username).trim());
        }
        window.location.assign('/school/dashboard');
        return;
      }
      if (!claims.is_superuser) throw new Error('An administrator account is required.');
      sessionStorage.setItem(tokenKey, data.access);
      setSession({ token: data.access, claims });
      closeLoginModal();
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      setBusy(false);
      setChallenge('');
      setChallengeReset(n => n + 1);
    }
  }

  async function handleForgotRequestOtp(event) {
    if (event) event.preventDefault();
    const cleanedEmail = forgotEmail.trim();
    if (!cleanedEmail) {
      setForgotError('Enter your registered administrator email address.');
      return;
    }
    setForgotBusy(true);
    setForgotError('');
    setForgotMessage('');
    try {
      const data = await apiFetch('/api/v1/auth/request-password-reset/', {
        method: 'POST',
        body: JSON.stringify({ email: cleanedEmail, role: 'admin' }),
      });
      setForgotEmail(cleanedEmail);
      setForgotMessage(data.message || 'A 6-digit verification code has been sent to your email.');
      setForgotStep(2);
    } catch (err) {
      setForgotError(err.message || 'Failed to send reset code.');
    } finally {
      setForgotBusy(false);
    }
  }

  async function handleForgotConfirmReset(event) {
    event.preventDefault();
    const cleanedOtp = forgotOtp.replace(/\D/g, '');
    if (cleanedOtp.length < 6) {
      setForgotError('Enter the complete 6-digit verification code from your email.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('The new passwords do not match.');
      return;
    }
    setForgotBusy(true);
    setForgotError('');
    setForgotMessage('');
    try {
      const data = await apiFetch('/api/v1/auth/confirm-password-reset/', {
        method: 'POST',
        body: JSON.stringify({
          email: forgotEmail.trim(),
          role: 'admin',
          otp: cleanedOtp,
          new_password: forgotNewPassword,
        }),
      });
      setForgotMessage(data.message || 'Password updated successfully.');
      setForgotStep(3);
    } catch (err) {
      setForgotError(err.message || 'Unable to reset password. Check your code and password requirements.');
    } finally {
      setForgotBusy(false);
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

  const invitationStatusCounts = invSummary;

  const counts = useMemo(() => ({
    pendingApps: appSummary.pending_review || 0,
    pendingInvites: invSummary.pending || 0,
    acceptedInvites: invSummary.accepted || 0,
    schools: schoolSummary.onboarded_schools || 0,
  }), [appSummary, invSummary, schoolSummary]);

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
              <a
                className="brand"
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  navigatePublicSection('#top');
                }}
              >
                SINAG
              </a>
            </div>

            <nav className="nav-links" aria-label="Showcase Sections">
              <a
                className="nav-pill"
                href="#ecosystem"
                onClick={(e) => {
                  e.preventDefault();
                  navigatePublicSection('#ecosystem');
                }}
              >
                Features
              </a>
              <a
                className="nav-pill"
                href="#how-it-works"
                onClick={(e) => {
                  e.preventDefault();
                  navigatePublicSection('#how-it-works');
                }}
              >
                How it works
              </a>
              <a
                className="nav-pill"
                href="#for-schools"
                onClick={(e) => {
                  e.preventDefault();
                  navigatePublicSection('#for-schools');
                }}
              >
                For schools
              </a>
              <button
                type="button"
                className={`nav-pill${publicPage === 'plans' ? ' active' : ''}`}
                aria-current={publicPage === 'plans' ? 'page' : undefined}
                onClick={openPlansPage}
              >
                Plans
              </button>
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
                className="secondary public-signin-btn"
                onClick={() => {
                  setMobileNavOpen(false);
                  openLoginModal('signin');
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                className="public-apply-btn"
                onClick={() => {
                  setMobileNavOpen(false);
                  setApplySuccess('');
                  setApplyError('');
                  setApplyModalOpen(true);
                }}
              >
                <Send size={15} /> Apply now
              </button>
              <button
                type="button"
                className="secondary public-mobile-menu-btn"
                aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen((open) => !open)}
              >
                {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
              </button>
            </div>
          </header>

          <AnimatePresence>
            {mobileNavOpen && (
              <motion.nav
                className="public-mobile-drawer"
                aria-label="Mobile navigation"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
              >
                <a
                  className="mobile-nav-item"
                  href="#ecosystem"
                  onClick={(e) => {
                    e.preventDefault();
                    navigatePublicSection('#ecosystem');
                  }}
                >
                  <span>Features</span>
                  <ArrowRight size={15} />
                </a>
                <a
                  className="mobile-nav-item"
                  href="#how-it-works"
                  onClick={(e) => {
                    e.preventDefault();
                    navigatePublicSection('#how-it-works');
                  }}
                >
                  <span>How it works</span>
                  <ArrowRight size={15} />
                </a>
                <a
                  className="mobile-nav-item"
                  href="#for-schools"
                  onClick={(e) => {
                    e.preventDefault();
                    navigatePublicSection('#for-schools');
                  }}
                >
                  <span>For schools</span>
                  <ArrowRight size={15} />
                </a>
                <button
                  type="button"
                  className={`mobile-nav-item mobile-nav-item-btn${publicPage === 'plans' ? ' active' : ''}`}
                  onClick={openPlansPage}
                >
                  <span>Plans</span>
                  <ArrowRight size={15} />
                </button>
                <div className="mobile-nav-actions">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setMobileNavOpen(false);
                      openLoginModal('signin');
                    }}
                  >
                    <LogIn size={15} /> Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setApplySuccess('');
                      setApplyError('');
                      setApplyModalOpen(true);
                    }}
                  >
                    <Send size={15} /> Apply now
                  </button>
                </div>
              </motion.nav>
            )}
          </AnimatePresence>

          {publicPage === 'plans' ? (
            <motion.main
              key="public-plans-view"
              className="plans-page"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
            >
              <div className="plans-hero">
                <button
                  type="button"
                  className="plans-back-link"
                  onClick={() => navigatePublicSection('#top')}
                >
                  <ArrowLeft size={14} /> Back to overview
                </button>
                <span className="hero-kicker">INSTITUTIONAL PLANS</span>
                <h1 className="plans-hero-title">
                  Simple plans that <span>scale with your school.</span>
                </h1>
                <p className="plans-hero-sub">
                  Every tier is <strong>₱0 / school year</strong> today — with real enforced quotas, instant mid-year upgrades, and official electronic receipts.
                </p>
              </div>

              <section className="plans-tier-grid" aria-label="Subscription tiers">
                {PUBLIC_SUBSCRIPTION_PLANS.map((plan) => (
                  <div
                    key={plan.id}
                    className={`plans-tier-card${plan.recommended ? ' popular' : ''}`}
                  >
                    <div className="plans-tier-head">
                      <div>
                        <span className="plans-tier-kicker">{plan.tierLabel}</span>
                        <h2 className="plans-tier-name">{plan.name}</h2>
                      </div>
                      {plan.recommended && (
                        <span className="plans-popular-badge">
                          <Sparkles size={12} /> Popular
                        </span>
                      )}
                    </div>

                    <p className="plans-tier-tagline">{plan.tagline}</p>

                    <div className="plans-price-row">
                      <span className="plans-price-val">{plan.price}</span>
                      <span className="plans-price-period">{plan.period}</span>
                    </div>

                    <button
                      type="button"
                      className={`plans-tier-cta${plan.recommended ? '' : ' secondary'}`}
                      onClick={() => {
                        setApplySuccess('');
                        setApplyError('');
                        setApplyModalOpen(true);
                      }}
                    >
                      <span>{plan.cta}</span>
                      <ArrowRight size={15} />
                    </button>

                    <ul className="plans-feature-bullets">
                      {plan.highlights.map((bullet) => (
                        <li key={bullet}>
                          <Check size={15} className="plans-check-icon" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>

              <section className="plans-bottom-cta">
                <div>
                  <h3>Ready to activate your school workspace?</h3>
                  <p>Submit your school application first — once verified, you&rsquo;ll pick your tier and activate your admin workspace in minutes.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setApplySuccess('');
                    setApplyError('');
                    setApplyModalOpen(true);
                  }}
                >
                  <Send size={15} /> Apply now
                </button>
              </section>
            </motion.main>
          ) : (
            <>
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
                  <Send size={16} /> Apply now
                </motion.button>
                <a
                  href={ANDROID_APK_URL}
                  download="SINAG-Mobile-v1.1.0.apk"
                  className="btn secondary hero-apk-link"
                >
                  <Download size={16} /> Download Android app (.apk)
                </a>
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
                        {pillar.id === 'teacher-studio' && 'Use mastery insights to support learners who need help.'}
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
                <Send size={16} /> Apply now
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
            </>
          )}

          <footer>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img className="sinag-brand-image"
                src={sinagLogo}
                alt=""
                style={{ width: 22, height: 22, borderRadius: 5, objectFit: 'contain' }}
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
                        <Send size={15} /> Apply now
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
                      Got it
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveJourneyModal(null);
                        setApplyModalOpen(true);
                      }}
                    >
                      Apply now
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {/* MODAL D: REGISTER YOUR SCHOOL POP-UP MODAL */}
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
                        <h3>Register your school</h3>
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
                        Application submitted!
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
                              options={['School Principal / Head', 'Math Department Head', 'School ICT Coordinator', 'Division / District Representative', 'Other']}
                              onChange={(value) => setApplyForm({ ...applyForm, contact_role: value, ...(value !== 'Other' ? { custom_contact_role: '' } : {}) })} />
                          </div>
                          {applyForm.contact_role === 'Other' && (
                            <div className="school-field school-field-wide">
                              <label className="school-field-label" htmlFor="apply-custom-designation">Specify designation</label>
                              <input
                                id="apply-custom-designation"
                                required
                                maxLength={80}
                                placeholder="e.g. School Registrar, Academic Coordinator"
                                value={applyForm.custom_contact_role}
                                onChange={(event) => setApplyForm({ ...applyForm, custom_contact_role: event.target.value })}
                              />
                            </div>
                          )}
                          <div className="school-field school-field-wide">
                            <label className="school-field-label" htmlFor="apply-email">Official school email</label>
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

            {/* MODAL E: UNIFIED ADMIN SIGN IN & FORGOT PASSWORD POP-UP MODAL */}
            {loginModalOpen && (
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeLoginModal}
              >
                <motion.div
                  className={`modal-dialog login-modal${loginModalMode === 'forgot' ? ' forgot-modal' : ''}`}
                  initial={{ scale: 0.9, opacity: 0, y: 24 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 16 }}
                  transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      {loginModalMode === 'signin' ? (
                        <img
                          className="sinag-brand-image"
                          src={sinagLogo}
                          alt=""
                          style={{ width: 42, height: 42, objectFit: 'contain' }}
                        />
                      ) : (
                        <div className="auth-modal-icon-badge" aria-hidden="true">
                          <KeyRound size={20} />
                        </div>
                      )}
                      <div>
                        <h3>
                          {loginModalMode === 'signin'
                            ? 'Sign in'
                            : forgotStep === 1
                              ? 'Reset password'
                              : forgotStep === 2
                                ? 'Verify & update'
                                : 'Password updated'}
                        </h3>
                        <p className="card-subtitle">
                          {loginModalMode === 'signin'
                            ? 'Sign in with your School Admin or App Admin account.'
                            : forgotStep === 1
                              ? 'We will send a 6-digit code to your admin email.'
                              : forgotStep === 2
                                ? `Code sent to ${forgotEmail}`
                                : 'You can sign in with your new password now.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      aria-label="Close modal"
                      onClick={closeLoginModal}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {loginModalMode === 'signin' ? (
                    <form className="login-modal-form" onSubmit={handleLogin}>
                      <label>
                        Email
                        <input
                          name="username"
                          required
                          type="text"
                          autoComplete="username"
                          placeholder="Email address"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                        />
                      </label>
                      <div>
                        <WebPasswordField
                          label="Password"
                          name="password"
                          autoComplete="current-password"
                          placeholder="Password"
                        />
                        <div className="login-forgot-row">
                          <button
                            type="button"
                            className="login-link-btn"
                            onClick={switchToForgotPassword}
                          >
                            Forgot password?
                          </button>
                        </div>
                      </div>
                      {error && (
                        <p className="error" role="alert" style={{ marginTop: 0 }}>
                          {error}
                        </p>
                      )}
                      <Turnstile onToken={setChallenge} reset={challengeReset} />
                      <button className="btn-full" type="submit" disabled={busy || (turnstileEnabled && !challenge)}>
                        <LogIn size={15} />
                        {busy ? 'Signing in...' : 'Sign in'}
                      </button>
                    </form>
                  ) : (
                    <div className="forgot-flow-wrap">
                      <div className="auth-stepper" aria-label="Password reset progress">
                        {[
                          { num: 1, label: 'Email' },
                          { num: 2, label: 'Verify' },
                          { num: 3, label: 'Done' },
                        ].map((item) => (
                          <div
                            key={item.num}
                            className={`auth-step-pill${
                              forgotStep === item.num
                                ? ' active'
                                : forgotStep > item.num
                                  ? ' done'
                                  : ''
                            }`}
                          >
                            <span className="auth-step-num">
                              {forgotStep > item.num ? '✓' : item.num}
                            </span>
                            <span>{item.label}</span>
                          </div>
                        ))}
                      </div>

                      {forgotStep === 1 && (
                        <form className="login-modal-form" onSubmit={handleForgotRequestOtp}>
                          <label>
                            Admin email address
                            <div className="auth-input-icon-wrap">
                              <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                              <input
                                type="email"
                                required
                                autoComplete="email"
                                placeholder="admin@school.edu.ph"
                                value={forgotEmail}
                                onChange={(e) => setForgotEmail(e.target.value)}
                              />
                            </div>
                          </label>
                          {forgotError && (
                            <p className="error" role="alert" style={{ marginTop: 0 }}>
                              {forgotError}
                            </p>
                          )}
                          <button className="btn-full" type="submit" disabled={forgotBusy || !forgotEmail.trim()}>
                            <Send size={15} />
                            {forgotBusy ? 'Sending code...' : 'Send 6-digit reset code'}
                          </button>
                          <div className="login-back-row">
                            <button
                              type="button"
                              className="login-link-btn"
                              onClick={() => switchToSignIn()}
                            >
                              <ArrowLeft size={14} /> Back to sign in
                            </button>
                          </div>
                        </form>
                      )}

                      {forgotStep === 2 && (
                        <form className="login-modal-form" onSubmit={handleForgotConfirmReset}>
                          {forgotMessage && (
                            <p className="success" role="status" style={{ marginTop: 0 }}>
                              {forgotMessage}
                            </p>
                          )}
                          <label>
                            6-digit verification code
                            <div className="auth-input-icon-wrap">
                              <Hash size={16} className="auth-input-icon" aria-hidden="true" />
                              <input
                                className="auth-otp-input mono"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                required
                                placeholder="000000"
                                value={forgotOtp}
                                onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              />
                            </div>
                          </label>
                          <div className="auth-inline-actions">
                            <button
                              type="button"
                              className="login-link-btn"
                              disabled={forgotBusy}
                              onClick={handleForgotRequestOtp}
                            >
                              <RefreshCw size={13} /> Resend code
                            </button>
                            <button
                              type="button"
                              className="login-link-btn muted"
                              disabled={forgotBusy}
                              onClick={() => {
                                setForgotError('');
                                setForgotMessage('');
                                setForgotOtp('');
                                setForgotStep(1);
                              }}
                            >
                              Change email
                            </button>
                          </div>

                          <WebPasswordField
                            label="New password"
                            name="new_password"
                            autoComplete="new-password"
                            placeholder="Create a private password"
                            value={forgotNewPassword}
                            onChange={(e) => setForgotNewPassword(e.target.value)}
                          />
                          <WebPasswordField
                            label="Confirm new password"
                            name="confirm_password"
                            autoComplete="new-password"
                            placeholder="Re-enter your new password"
                            value={forgotConfirmPassword}
                            onChange={(e) => setForgotConfirmPassword(e.target.value)}
                          />
                          <PasswordRequirements
                            password={forgotNewPassword}
                            confirmation={forgotConfirmPassword}
                          />

                          {forgotError && (
                            <p className="error" role="alert" style={{ marginTop: 0 }}>
                              {forgotError}
                            </p>
                          )}

                          <button
                            className="btn-full"
                            type="submit"
                            disabled={
                              forgotBusy ||
                              forgotOtp.length < 6 ||
                              !forgotNewPassword ||
                              !forgotConfirmPassword
                            }
                          >
                            <KeyRound size={15} />
                            {forgotBusy ? 'Updating password...' : 'Update password'}
                          </button>

                          <div className="login-back-row">
                            <button
                              type="button"
                              className="login-link-btn"
                              onClick={() => switchToSignIn()}
                            >
                              <ArrowLeft size={14} /> Back to sign in
                            </button>
                          </div>
                        </form>
                      )}

                      {forgotStep === 3 && (
                        <div className="auth-reset-success">
                          <span className="invitation-success-icon" aria-hidden="true">
                            <CheckCircle2 size={28} />
                          </span>
                          <h4>Your password is all set</h4>
                          <p className="card-subtitle">
                            Your administrator account for <strong>{forgotEmail}</strong> has been updated. Sign in with your new password to open your workspace.
                          </p>
                          <button
                            type="button"
                            className="btn-full"
                            onClick={() => switchToSignIn(forgotEmail)}
                          >
                            <LogIn size={15} /> Continue to sign in
                          </button>
                        </div>
                      )}
                    </div>
                  )}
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
        {adminDrawerOpen && (
          <div
            className="admin-drawer-backdrop"
            aria-hidden="true"
            onClick={() => setAdminDrawerOpen(false)}
          />
        )}
        <aside className={`admin-sidebar${adminDrawerOpen ? ' open' : ''}`} aria-label="App Admin navigation">
          <div className="admin-sidebar-head">
            <a className="admin-sidebar-brand" href="/" onClick={() => setAdminDrawerOpen(false)}>
              <img src={sinagLogo} alt="" className="sinag-brand-image" />
              <span>SINAG <small>APP ADMIN</small></span>
            </a>
            <button
              type="button"
              className="secondary admin-drawer-close"
              aria-label="Close navigation menu"
              onClick={() => setAdminDrawerOpen(false)}
            >
              <X size={17} />
            </button>
          </div>
          <nav className="admin-sidebar-nav">
            <a
              href="#onboarding"
              className={activeAdminSection === 'onboarding' ? 'active' : ''}
              onClick={(e) => { e.preventDefault(); openAdminSection('onboarding'); }}
            >
              <span className="nav-link-left"><Building2 size={17} /> Overview</span>
            </a>
            <a
              href="#applications"
              className={activeAdminSection === 'applications' ? 'active' : ''}
              onClick={(e) => { e.preventDefault(); openAdminSection('applications'); }}
            >
              <span className="nav-link-left"><Clock size={17} /> Applications</span>
              <span className="nav-count-badge">{appSummary.ALL}</span>
            </a>
            <a
              href="#invitations"
              className={activeAdminSection === 'invitations' ? 'active' : ''}
              onClick={(e) => { e.preventDefault(); openAdminSection('invitations'); }}
            >
              <span className="nav-link-left"><Send size={17} /> Invitations</span>
              <span className="nav-count-badge">{invSummary.ALL}</span>
            </a>
            <a
              href="#schools"
              className={activeAdminSection === 'schools' ? 'active' : ''}
              onClick={(e) => { e.preventDefault(); openAdminSection('schools'); }}
            >
              <span className="nav-link-left"><Users size={17} /> Schools</span>
              <span className="nav-count-badge">{counts.schools}</span>
            </a>
          </nav>
          <button
            type="button"
            className="admin-sidebar-user"
            style={{ background: 'transparent', border: 0, width: '100%', justifyContent: 'flex-start', cursor: 'pointer', boxShadow: 'none' }}
            onClick={() => {
              setProfileError('');
              setProfileSuccess('');
              setProfileModalOpen(true);
              apiFetch('/api/v1/auth/profile/')
                .then((p) => {
                  if (p) {
                    setAdminProfile({
                      first_name: p.first_name || '',
                      last_name: p.last_name || '',
                      username: p.username || '',
                      email: p.email || '',
                      profile_bio: p.profile_bio || '',
                    });
                  }
                })
                .catch(() => {});
            }}
            title="Edit your App Admin profile"
          >
            <span className="operator-dot" />
            {(`${adminProfile.first_name || ''} ${adminProfile.last_name || ''}`.trim()) || adminProfile.username || session?.claims?.username || 'appadmin'}
          </button>
        </aside>
        <header className="topbar">
          <div className="admin-topbar-mobile-left">
            <button
              type="button"
              className="secondary admin-mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setAdminDrawerOpen(true)}
            >
              <Menu size={18} />
            </button>
            <a className="admin-topbar-mobile-brand" href="#onboarding" onClick={(e) => { e.preventDefault(); openAdminSection('onboarding'); }}>
              <img src={sinagLogo} alt="" className="sinag-brand-image" />
              <span>SINAG</span>
            </a>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setProfileError('');
                setProfileSuccess('');
                setProfileModalOpen(true);
                apiFetch('/api/v1/auth/profile/')
                  .then((p) => {
                    if (p) {
                      setAdminProfile({
                        first_name: p.first_name || '',
                        last_name: p.last_name || '',
                        username: p.username || '',
                        email: p.email || '',
                        profile_bio: p.profile_bio || '',
                      });
                    }
                  })
                  .catch(() => {});
              }}
            >
              <Users size={14} /> <span>Edit Profile</span>
            </button>
            <button
              type="button"
              className="secondary admin-topbar-theme"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <button type="button" className="secondary admin-topbar-signout" onClick={logout} disabled={busy}>
              <LogOut size={14} /> <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main id="onboarding" className="workspace">
          <div className="page-header">
            <div>
              <h1>
                {activeAdminSection === 'applications'
                  ? 'School Applications'
                  : activeAdminSection === 'invitations'
                    ? 'Sent Invitations'
                    : activeAdminSection === 'schools'
                      ? 'Onboarded Schools'
                      : 'School onboarding'}
              </h1>
              <p>
                {activeAdminSection === 'applications'
                  ? 'Review, verify, and approve incoming DepEd school onboarding requests.'
                  : activeAdminSection === 'invitations'
                    ? 'Track setup links, revoke pending invites, or re-issue expired invitations.'
                    : activeAdminSection === 'schools'
                      ? 'Browse all active DepEd schools and inspect faculty and student counts.'
                      : 'Review applications, invite schools, and track activations.'}
              </p>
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

          {activeAdminSection === 'onboarding' && (
            <div className="kpi-grid">
              <button
                type="button"
                className="kpi-card kpi-card-clickable"
                onClick={() => { setApplicationStatusFilter('pending_review'); setAppPage(1); openAdminSection('applications'); }}
              >
                <div className="kpi-label">
                  <span>Applications to review</span>
                  <Clock size={15} color="var(--warning)" />
                </div>
                <div className="kpi-value">
                  <AnimatedNumber value={counts.pendingApps} />
                </div>
              </button>
              <button
                type="button"
                className="kpi-card kpi-card-clickable"
                onClick={() => { setInvStatusFilter('pending'); setInvPage(1); openAdminSection('invitations'); }}
              >
                <div className="kpi-label">
                  <span>Invites awaiting reply</span>
                  <Send size={15} color="var(--info)" />
                </div>
                <div className="kpi-value">
                  <AnimatedNumber value={counts.pendingInvites} />
                </div>
              </button>
              <button
                type="button"
                className="kpi-card kpi-card-clickable"
                onClick={() => { setInvStatusFilter('accepted'); setInvPage(1); openAdminSection('invitations'); }}
              >
                <div className="kpi-label">
                  <span>Accepted invitations</span>
                  <CheckCircle2 size={15} color="var(--success)" />
                </div>
                <div className="kpi-value">
                  <AnimatedNumber value={counts.acceptedInvites} />
                </div>
              </button>
              <button
                type="button"
                className="kpi-card kpi-card-clickable"
                onClick={() => openAdminSection('schools')}
              >
                <div className="kpi-label">
                  <span>Onboarded schools</span>
                  <Building2 size={15} color="var(--accent)" />
                </div>
                <div className="kpi-value">
                  <AnimatedNumber value={counts.schools} />
                </div>
              </button>
            </div>
          )}

          {/* SHARED MODALS (AVAILABLE FROM OVERVIEW AND ALL DEDICATED TABS) */}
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

          {/* SECTION 1: APPLICATIONS (Latest 5 on Overview; full paginated table on Applications tab) */}
          {(activeAdminSection === 'onboarding' || activeAdminSection === 'applications') && (
            <section id="applications" className="card applications-card">
              <div className="card-header">
                <h2>{activeAdminSection === 'onboarding' ? 'Latest Applications' : 'Applications'}</h2>
                {activeAdminSection === 'onboarding' ? (
                  <button
                    type="button"
                    className="overview-view-all-btn"
                    onClick={() => openAdminSection('applications')}
                  >
                    View all ({appSummary.ALL}) <ArrowRight size={14} />
                  </button>
                ) : (
                  <div className="application-status-filters" aria-label="Filter applications by status">
                    {[
                      ['ALL', 'All', appSummary.ALL],
                      ['pending_review', 'Pending review', appSummary.pending_review],
                      ['invited', 'Invite sent', appSummary.invited],
                    ].map(([st, label, countVal]) => (
                      <button
                        type="button"
                        key={st}
                        aria-pressed={applicationStatusFilter === st}
                        className={applicationStatusFilter === st ? 'active' : ''}
                        onClick={() => { setApplicationStatusFilter(st); setAppPage(1); }}
                      >
                        {label} <span>{countVal}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeAdminSection === 'applications' && (
                <div className="application-filter-bar" style={{ marginBottom: 12 }}>
                  <div className="application-search">
                    <Search size={15} aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Search applications"
                      placeholder="Search school, DepEd ID or representative..."
                      value={applicationSearch}
                      onChange={(event) => setApplicationSearch(event.target.value)}
                    />
                  </div>
                  <div className="application-sort">
                    <select
                      aria-label="Sort applications"
                      value={applicationSort}
                      onChange={(e) => { setApplicationSort(e.target.value); setAppPage(1); }}
                    >
                      <option value="newest">Newest first</option>
                      <option value="oldest">Oldest first</option>
                      <option value="pending">Pending first</option>
                      <option value="school">School name</option>
                    </select>
                  </div>
                </div>
              )}

              {appLoading && applications.length === 0 ? (
                <div className="panel-empty-state">Loading applications...</div>
              ) : applications.length === 0 ? (
                <div className="panel-empty-state">
                  {appSummary.ALL ? 'No applications match your filters.' : 'No applications to review yet.'}
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="responsive-table">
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
                      {applications.map((app) => (
                        <tr
                          key={app.id}
                          className="clickable-row"
                          onClick={() => setSelectedAppModal(app)}
                        >
                          <td data-label="School" className="mobile-primary-cell">
                            <strong style={{ color: 'var(--text)' }}>{app.school_name}</strong>
                            <div className="mono" style={{ color: 'var(--accent)' }}>
                              DepEd ID: {app.school_code}
                            </div>
                          </td>
                          <td data-label="Representative">
                            <div style={{ color: 'var(--text)' }}>{app.contact_name}</div>
                            <div className="kpi-sub">{app.contact_role}</div>
                          </td>
                          <td data-label="Status">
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
                          <td data-label="Submitted">{formatDateTime(app.created_at)}</td>
                          <td data-label="Actions" className="mobile-actions-cell" onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
                </div>
              )}

              {activeAdminSection === 'applications' && (
                <WebPaginationBar
                  page={appPage}
                  pageSize={appPageSize}
                  total={appTotal}
                  totalPages={appTotalPages}
                  loading={appLoading}
                  pageSizeOptions={[10, 15, 25, 50]}
                  itemLabel="applications"
                  onPageChange={setAppPage}
                  onPageSizeChange={(size) => { setAppPageSize(size); setAppPage(1); }}
                />
              )}
            </section>
          )}

          {/* SECTION 2: INVITATIONS (Latest 5 on Overview; full paginated list on Invitations tab) */}
          {(activeAdminSection === 'onboarding' || activeAdminSection === 'invitations') && (
            <section id="invitations" className="card directory-card invitations-card">
              <div className="card-header invitations-heading">
                <h2>{activeAdminSection === 'onboarding' ? 'Latest Invitations' : 'Invitations'}</h2>
                {activeAdminSection === 'onboarding' ? (
                  <button
                    type="button"
                    className="overview-view-all-btn"
                    onClick={() => openAdminSection('invitations')}
                  >
                    View all ({invSummary.ALL}) <ArrowRight size={14} />
                  </button>
                ) : (
                  <div className="invitations-filters" aria-label="Filter invitations by status">
                    {['ALL', 'accepted', 'pending', 'expired'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={invStatusFilter === st ? 'active' : ''}
                        aria-pressed={invStatusFilter === st}
                        onClick={() => { setInvStatusFilter(st); setInvPage(1); }}
                      >
                        {st === 'ALL' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)} <span>{invitationStatusCounts[st]}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeAdminSection === 'invitations' && (
                <div className="invitations-controls" style={{ marginBottom: 12 }}>
                  <div className="invitations-search">
                    <Search size={16} aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Search invitations"
                      placeholder="Search school, DepEd ID or email..."
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                    />
                  </div>
                  <div className="invitations-sort">
                    <select
                      aria-label="Sort invitations"
                      value={invitationSort}
                      onChange={(e) => { setInvitationSort(e.target.value); setInvPage(1); }}
                    >
                      <option value="newest">Newest first</option>
                      <option value="oldest">Oldest first</option>
                      <option value="expiring">Expiring first</option>
                      <option value="school">School name</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                {invLoading && invitations.length === 0 ? (
                  <div className="panel-empty-state">Loading invitations...</div>
                ) : invitations.length === 0 ? (
                  <div className="panel-empty-state">No invitations match the current filter.</div>
                ) : (
                  <div className="invitation-list">
                    <div className="invitation-list-header" aria-hidden="true">
                      <span>School</span><span>Email</span><span>Status</span><span>Sent</span><span>Actions</span>
                    </div>
                    {invitations.map((inv) => (
                      <div className={`invitation-list-row invitation-list-row-${inv.status}`} key={inv.id}>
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
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {activeAdminSection === 'invitations' && (
                <WebPaginationBar
                  page={invPage}
                  pageSize={invPageSize}
                  total={invTotal}
                  totalPages={invTotalPages}
                  loading={invLoading}
                  pageSizeOptions={[10, 15, 25, 50]}
                  itemLabel="invitations"
                  onPageChange={setInvPage}
                  onPageSizeChange={(size) => { setInvPageSize(size); setInvPage(1); }}
                />
              )}
            </section>
          )}

          {/* SECTION 3: ONBOARDED SCHOOLS (Latest 5 on Overview; full paginated directory on Schools tab) */}
          {(activeAdminSection === 'onboarding' || activeAdminSection === 'schools') && (
            <section id="schools" className="card directory-card">
              <div className="card-header">
                <div>
                  <h2>
                    {activeAdminSection === 'onboarding'
                      ? 'Recently Onboarded Schools'
                      : `Onboarded schools (${counts.schools})`}
                  </h2>
                </div>
                {activeAdminSection === 'onboarding' ? (
                  <button
                    type="button"
                    className="overview-view-all-btn"
                    onClick={() => openAdminSection('schools')}
                  >
                    View all ({counts.schools}) <ArrowRight size={14} />
                  </button>
                ) : (
                  <div className="panel-controls">
                    <select
                      className="panel-sort"
                      aria-label="Sort schools"
                      value={schoolSort}
                      onChange={(e) => { setSchoolSort(e.target.value); setSchoolPage(1); }}
                    >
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
                )}
              </div>

              <div className="table-wrap">
                <table className="responsive-table">
                  <thead>
                    <tr>
                      <th>School</th>
                      <th>Subscription Tier</th>
                      <th>Region</th>
                      <th>Admins</th>
                      <th>Teachers</th>
                      <th>Students</th>
                      <th>Onboarded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schoolLoading && schools.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="empty-state">Loading onboarded schools...</td>
                      </tr>
                    ) : schools.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="empty-state">
                          {schoolSearch ? 'No onboarded schools match your search.' : 'No schools onboarded yet.'}
                        </td>
                      </tr>
                    ) : (
                      schools.map((s) => (
                        <tr
                          key={s.id}
                          className="clickable-row"
                          onClick={() => setSelectedSchoolModal(s)}
                        >
                          <td data-label="School" className="mobile-primary-cell">
                            <strong style={{ color: 'var(--text)' }}>{s.name}</strong>
                            <div className="mono" style={{ color: 'var(--accent)' }}>DepEd ID: {s.school_code}</div>
                          </td>
                          <td data-label="Subscription Tier">
                            <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                              {s.subscription?.plan_display || 'Tier 1 · Starter'}
                            </div>
                            <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                              <span
                                className={`badge ${
                                  s.subscription?.status === 'active'
                                    ? 'badge-success'
                                    : s.subscription?.status === 'grace'
                                    ? 'badge-warning'
                                    : 'badge-danger'
                                }`}
                                style={{ fontSize: 10, padding: '1px 6px', marginRight: 6 }}
                              >
                                {(s.subscription?.status || 'active').toUpperCase()}
                              </span>
                              {s.subscription?.active_students ?? s.student_count ?? 0}/{s.subscription?.max_students ?? 150} seats ·{' '}
                              {s.subscription?.ai_requests_mtd ?? 0}/{s.subscription?.monthly_ai_limit ?? 150} AI
                            </div>
                          </td>
                          <td data-label="Region">{s.region}</td>
                          <td data-label="Admins">{s.admin_count ?? 0}</td>
                          <td data-label="Teachers">{s.teacher_count ?? 0}</td>
                          <td data-label="Students">{s.student_count ?? 0}</td>
                          <td data-label="Onboarded">{formatDate(s.created_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {activeAdminSection === 'schools' && (
                <WebPaginationBar
                  page={schoolPage}
                  pageSize={schoolPageSize}
                  total={schoolTotal}
                  totalPages={schoolTotalPages}
                  loading={schoolLoading}
                  pageSizeOptions={[10, 15, 25, 50]}
                  itemLabel="schools"
                  onPageChange={setSchoolPage}
                  onPageSizeChange={(size) => { setSchoolPageSize(size); setSchoolPage(1); }}
                />
              )}
            </section>
          )}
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
                      Students: <strong>{schoolBillingDetail?.usage?.active_students ?? selectedSchoolModal.student_count ?? 0}</strong> · Classes:{' '}
                      <strong>{schoolBillingDetail?.usage?.active_classes ?? selectedSchoolModal.class_count ?? 0}</strong>
                    </p>
                  </div>
                </div>

                {/* SUBSCRIPTION & ENFORCED QUOTAS MANAGEMENT */}
                <div
                  style={{
                    marginTop: 16,
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-elevated, rgba(148, 163, 184, 0.08))',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 13.5 }}>Institutional Subscription &amp; Quota Controls</h4>
                      <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                        All tiers are ₱0.00. Quota adjustments enforce immediately on this school.
                      </p>
                    </div>
                    {schoolBillingDetail?.subscription && (
                      <span
                        className={`badge ${
                          schoolBillingDetail.subscription.status === 'active'
                            ? 'badge-success'
                            : schoolBillingDetail.subscription.status === 'grace'
                            ? 'badge-warning'
                            : 'badge-danger'
                        } mono`}
                      >
                        {schoolBillingDetail.subscription.plan_display} · {schoolBillingDetail.subscription.status.toUpperCase()}
                      </span>
                    )}
                  </div>

                  {schoolBillingLoading ? (
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 10 }}>
                      Loading subscription &amp; receipt history...
                    </p>
                  ) : (
                    <>
                      {schoolBillingDetail?.subscription && (
                        <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 10, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                          <span>
                            Seats: <strong>{schoolBillingDetail.usage?.active_students ?? 0} / {schoolBillingDetail.subscription.max_students}</strong>
                          </span>
                          <span>
                            Classes: <strong>{schoolBillingDetail.usage?.active_classes ?? 0} / {schoolBillingDetail.subscription.max_classes ?? '∞'}</strong>
                          </span>
                          <span>
                            AI MTD: <strong>{schoolBillingDetail.usage?.ai_requests_mtd ?? 0} / {schoolBillingDetail.subscription.monthly_ai_limit}</strong>
                          </span>
                          <span>
                            Valid Until: <strong>{formatDate(schoolBillingDetail.subscription.valid_until)}</strong>
                          </span>
                        </div>
                      )}

                      {subError && <p className="error" style={{ marginTop: 10 }}>{subError}</p>}
                      {subSuccess && <p className="success" style={{ marginTop: 10 }}>{subSuccess}</p>}

                      <form
                        style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setSubSaving(true);
                          setSubError('');
                          setSubSuccess('');
                          try {
                            const payload = {
                              plan_tier: subEditForm.plan_tier,
                              status: subEditForm.status,
                              valid_days: Number(subEditForm.valid_days || 365),
                              payment_reference: subEditForm.payment_reference.trim() || 'PLATFORM-ADMIN-GRANT',
                            };
                            if (subEditForm.max_students !== '') payload.max_students = Number(subEditForm.max_students);
                            if (subEditForm.monthly_ai_limit !== '') payload.monthly_ai_limit = Number(subEditForm.monthly_ai_limit);
                            payload.max_classes = subEditForm.max_classes === '' ? null : Number(subEditForm.max_classes);
                            const res = await apiFetch(`/api/v1/admin/billing/schools/${selectedSchoolModal.id}/`, {
                              method: 'PATCH',
                              body: JSON.stringify(payload),
                            });
                            setSubSuccess(
                              `${res.message || 'Subscription updated.'} Receipt ${res.invoice?.receipt_number || ''} issued.`
                            );
                            const fresh = await apiFetch(`/api/v1/admin/billing/schools/${selectedSchoolModal.id}/`);
                            setSchoolBillingDetail(fresh);
                            setRefreshTick((t) => t + 1);
                          } catch (err) {
                            setSubError(err?.message || 'Unable to update subscription.');
                          } finally {
                            setSubSaving(false);
                          }
                        }}
                      >
                        <label style={{ fontSize: 12 }}>
                          Subscription Tier
                          <select
                            value={subEditForm.plan_tier}
                            onChange={(e) => {
                              const nextTier = e.target.value;
                              const spec = (schoolBillingDetail?.plans || []).find((p) => p.id === nextTier);
                              setSubEditForm((prev) => ({
                                ...prev,
                                plan_tier: nextTier,
                                max_students: spec ? String(spec.max_students) : prev.max_students,
                                max_classes: spec ? (spec.max_classes == null ? '' : String(spec.max_classes)) : prev.max_classes,
                                monthly_ai_limit: spec ? String(spec.monthly_ai_limit) : prev.monthly_ai_limit,
                              }));
                            }}
                          >
                            <option value="starter">Tier 1 · Starter (150 seats)</option>
                            <option value="standard">Tier 2 · Standard School (600 seats)</option>
                            <option value="division">Tier 3 · Campus / Division (2,000 seats)</option>
                          </select>
                        </label>
                        <label style={{ fontSize: 12 }}>
                          Status
                          <select
                            value={subEditForm.status}
                            onChange={(e) => setSubEditForm((prev) => ({ ...prev, status: e.target.value }))}
                          >
                            <option value="active">Active</option>
                            <option value="suspended">Suspended (Read-only)</option>
                          </select>
                        </label>
                        <label style={{ fontSize: 12 }}>
                          Max Students
                          <input
                            type="number"
                            min={1}
                            value={subEditForm.max_students}
                            onChange={(e) => setSubEditForm((prev) => ({ ...prev, max_students: e.target.value }))}
                          />
                        </label>
                        <label style={{ fontSize: 12 }}>
                          Max Classes (blank = ∞)
                          <input
                            type="number"
                            min={1}
                            placeholder="Unlimited"
                            value={subEditForm.max_classes}
                            onChange={(e) => setSubEditForm((prev) => ({ ...prev, max_classes: e.target.value }))}
                          />
                        </label>
                        <label style={{ fontSize: 12 }}>
                          Monthly AI Limit
                          <input
                            type="number"
                            min={0}
                            value={subEditForm.monthly_ai_limit}
                            onChange={(e) => setSubEditForm((prev) => ({ ...prev, monthly_ai_limit: e.target.value }))}
                          />
                        </label>
                        <label style={{ fontSize: 12 }}>
                          Valid Days
                          <input
                            type="number"
                            min={1}
                            max={1825}
                            value={subEditForm.valid_days}
                            onChange={(e) => setSubEditForm((prev) => ({ ...prev, valid_days: e.target.value }))}
                          />
                        </label>
                        <label style={{ fontSize: 12, gridColumn: '1 / -1' }}>
                          Grant / Override Reference Note
                          <input
                            type="text"
                            placeholder="e.g. CAMPUS-EXPANSION or ADMIN-GRANT"
                            value={subEditForm.payment_reference}
                            onChange={(e) => setSubEditForm((prev) => ({ ...prev, payment_reference: e.target.value }))}
                          />
                        </label>
                        <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                          <button type="submit" disabled={subSaving}>
                            {subSaving ? 'Saving Subscription...' : 'Save Subscription & Issue Grant Receipt'}
                          </button>
                        </div>
                      </form>

                      {schoolBillingDetail?.invoices?.length > 0 && (
                        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                          <h4 style={{ margin: '0 0 8px', fontSize: 12.5 }}>Recent Official Receipts ({schoolBillingDetail.invoices.length})</h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
                            {schoolBillingDetail.invoices.slice(0, 6).map((inv) => (
                              <div
                                key={inv.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  gap: 10,
                                  fontSize: 12,
                                  padding: '6px 10px',
                                  borderRadius: 8,
                                  border: '1px solid var(--border)',
                                }}
                              >
                                <div>
                                  <strong className="mono">{inv.receipt_number}</strong> · {inv.plan_name} ({inv.transaction_type_label})
                                </div>
                                <div className="mono" style={{ color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                                  ₱{inv.total_php} · {formatDate(inv.issued_at)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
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

        {/* MODAL 3: APP ADMIN EDIT PROFILE */}
        <AnimatePresence>
          {profileModalOpen && (
            <motion.div
              className="modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !profileSaving && setProfileModalOpen(false)}
            >
              <motion.div
                className="modal-dialog"
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: 480 }}
              >
                <div className="modal-header">
                  <div>
                    <h2 style={{ margin: 0 }}>Edit Profile</h2>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                      Update your App Administrator name and account details
                    </p>
                  </div>
                  <button
                    type="button"
                    className="modal-close"
                    disabled={profileSaving}
                    onClick={() => setProfileModalOpen(false)}
                    aria-label="Close edit profile modal"
                  >
                    <X size={18} />
                  </button>
                </div>

                {profileError && <p className="error" style={{ marginTop: 10 }}>{profileError}</p>}
                {profileSuccess && <p className="success" style={{ marginTop: 10 }}>{profileSuccess}</p>}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setProfileSaving(true);
                    setProfileError('');
                    setProfileSuccess('');
                    try {
                      const updated = await apiFetch('/api/v1/auth/profile/', {
                        method: 'PATCH',
                        body: JSON.stringify({
                          first_name: adminProfile.first_name.trim(),
                          last_name: adminProfile.last_name.trim(),
                          username: adminProfile.username.trim(),
                          profile_bio: adminProfile.profile_bio.trim(),
                        }),
                      });
                      setAdminProfile((prev) => ({
                        ...prev,
                        first_name: updated.first_name || '',
                        last_name: updated.last_name || '',
                        username: updated.username || prev.username,
                        email: updated.email || prev.email,
                        profile_bio: updated.profile_bio || '',
                      }));
                      setProfileSuccess('Profile updated successfully.');
                    } catch (err) {
                      setProfileError(err?.message || 'Could not update profile.');
                    } finally {
                      setProfileSaving(false);
                    }
                  }}
                  style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}
                >
                  <label>
                    First Name
                    <input
                      value={adminProfile.first_name}
                      onChange={(e) => setAdminProfile((p) => ({ ...p, first_name: e.target.value }))}
                      placeholder="e.g. Cydel"
                      maxLength={150}
                    />
                  </label>
                  <label>
                    Last Name
                    <input
                      value={adminProfile.last_name}
                      onChange={(e) => setAdminProfile((p) => ({ ...p, last_name: e.target.value }))}
                      placeholder="e.g. Judilla"
                      maxLength={150}
                    />
                  </label>
                  <label>
                    Username
                    <input
                      value={adminProfile.username}
                      onChange={(e) => setAdminProfile((p) => ({ ...p, username: e.target.value }))}
                      required
                    />
                  </label>
                  <label>
                    Email (read-only)
                    <input value={adminProfile.email} readOnly style={{ opacity: 0.7 }} />
                  </label>
                  <label>
                    Role / Bio (optional)
                    <input
                      value={adminProfile.profile_bio}
                      onChange={(e) => setAdminProfile((p) => ({ ...p, profile_bio: e.target.value }))}
                      placeholder="e.g. SINAG Platform Administrator"
                      maxLength={200}
                    />
                  </label>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      className="secondary"
                      disabled={profileSaving}
                      onClick={() => setProfileModalOpen(false)}
                    >
                      Close
                    </button>
                    <button type="submit" disabled={profileSaving}>
                      {profileSaving ? 'Saving...' : 'Save Profile'}
                    </button>
                  </div>
                </form>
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
