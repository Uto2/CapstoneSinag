import WebPasswordField, { PasswordRequirements } from '../../../sinag_shared/WebPasswordField';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  School,
  ShieldCheck,
  AlertCircle,
  Sun,
  Moon,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Sparkles,
  Building2,
} from 'lucide-react';
import api from '../api';
import SinagSolarBackdrop from '../components/SinagSolarBackdrop';
import { ReceiptDocument } from '../components/InvoiceReceiptModal';
import PaymentMethodLogo from '../components/PaymentMethodLogo';
import PaymentMethodSection, {
  defaultPaymentDetails,
  validatePaymentDetails,
} from '../components/PaymentMethodSection';
import logo from '../assets/logo-symbol.svg';
import favicon64 from '../assets/favicon-64.png';
import SchoolLocationFields from '../../../sinag_shared/SchoolLocationFields';

const WIZARD_STEPS = [
  { id: 1, label: 'Plan' },
  { id: 2, label: 'Billing' },
  { id: 3, label: 'Account' },
  { id: 4, label: 'Confirm' },
];

const FALLBACK_PLANS = [
  {
    id: 'starter',
    tier_label: 'Tier 1',
    name: 'Starter',
    tagline: 'For small campuses and pilot sections.',
    billing_cycle: '1 School Year',
    price_php: 0,
    price_display: '₱0',
    pricing_badge: 'Pilot Waiver',
    max_students: 150,
    monthly_ai_limit: 150,
    max_classes: 10,
    recommended: false,
    features: [
      'Up to 150 active students',
      'Up to 10 active classes',
      '150 AI generations / month',
      'Unlimited teachers & admins',
    ],
  },
  {
    id: 'standard',
    tier_label: 'Tier 2',
    name: 'Standard',
    tagline: 'For full Grades 7–10 school rollouts.',
    billing_cycle: '1 School Year',
    price_php: 0,
    price_display: '₱0',
    pricing_badge: 'Pilot Waiver',
    max_students: 600,
    monthly_ai_limit: 1000,
    max_classes: 40,
    recommended: true,
    features: [
      'Up to 600 active students',
      'Up to 40 active classes',
      '1,000 AI generations / month',
      'Unlimited teachers & admins',
    ],
  },
  {
    id: 'division',
    tier_label: 'Tier 3',
    name: 'Campus',
    tagline: 'For large high schools & divisions.',
    billing_cycle: '1 School Year',
    price_php: 0,
    price_display: '₱0',
    pricing_badge: 'Pilot Waiver',
    max_students: 2000,
    monthly_ai_limit: 3500,
    max_classes: null,
    recommended: false,
    features: [
      'Up to 2,000 active students',
      'Unlimited active classes',
      '3,500 AI generations / month',
      'Unlimited teachers & admins',
    ],
  },
];

const FALLBACK_METHODS = [
  {
    id: 'pilot_waiver',
    label: 'Pilot Evaluation Waiver',
    description: 'Free 1-year institutional evaluation',
  },
  {
    id: 'simulated_gcash',
    label: 'GCash',
    description: 'GCash e-wallet · ₱0.00 today',
  },
  {
    id: 'maya',
    label: 'Maya',
    description: 'Maya e-wallet · ₱0.00 today',
  },
  {
    id: 'card',
    label: 'Credit / Debit Card',
    description: 'Visa or Mastercard · ₱0.00 today',
  },
  {
    id: 'paypal',
    label: 'PayPal',
    description: 'PayPal checkout · ₱0.00 today',
  },
  {
    id: 'bank_transfer',
    label: 'Bank Transfer',
    description: 'BDO, BPI, or LandBank · ₱0.00 today',
  },
];

function getInitialDark() {
  try {
    const unified = localStorage.getItem('sinag_appadmin_theme');
    if (unified === 'light' || unified === 'dark') return unified === 'dark';
    return localStorage.getItem('sinag_admin_dark_mode') !== 'false';
  } catch {
    return true;
  }
}

export default function AcceptInvitationPage() {
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') || ''
  );
  const [isDark, setIsDark] = useState(getInitialDark);
  const [invitation, setInvitation] = useState(null);
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Step 1: Plan selection
  const [selectedTier, setSelectedTier] = useState('standard');

  // Step 2: Billing details & payment method
  const [billingContact, setBillingContact] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [paymentDetails, setPaymentDetails] = useState(() => defaultPaymentDetails());
  const [paymentSummaryRef, setPaymentSummaryRef] = useState('');

  // Step 3: School details & admin account credentials
  const [schoolCode, setSchoolCode] = useState('');
  const [location, setLocation] = useState({ region: '', division: '' });
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  // Step 4: Terms confirmation
  const [confirmedTerms, setConfirmedTerms] = useState(false);

  // Step 5: Completed onboarding + official receipt
  const [completedPayload, setCompletedPayload] = useState(null);
  const [resendingReceipt, setResendingReceipt] = useState(false);

  const navigate = useNavigate();

  function toggleTheme() {
    const nextDark = !isDark;
    const nextTheme = nextDark ? 'dark' : 'light';
    setIsDark(nextDark);
    try {
      localStorage.setItem('sinag_admin_dark_mode', String(nextDark));
      localStorage.setItem('sinag_appadmin_theme', nextTheme);
    } catch {
      /* Ignore storage restrictions */
    }
    document.documentElement.dataset.theme = nextTheme;
  }

  useEffect(() => {
    document.title = 'SINAG · School Setup';
    let link = document.querySelector("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/png';
    link.href = favicon64;
  }, []);

  useEffect(() => {
    api
      .post('/api/v1/admin/invitations/accept/', { token, preview: true })
      .then(({ data }) => {
        setInvitation(data);
        setSelectedTier('standard');
        setSchoolCode(data.school_code || '');
        setLocation({ region: data.region || '', division: data.division || '' });
        const contact = data.contact_name || data.school || '';
        const email = data.email || '';
        setBillingContact(contact);
        setBillingEmail(email);
        setBillingAddress([data.division, data.region].filter(Boolean).join(', '));
        setPaymentDetails(defaultPaymentDetails({ contactName: contact, email }));
      })
      .catch((err) =>
        setError(err.response?.data?.error || 'Unable to verify invitation link.')
      );
  }, [token]);

  const plans = invitation?.plans?.length ? invitation.plans : FALLBACK_PLANS;
  const paymentMethods = invitation?.payment_methods?.length
    ? invitation.payment_methods
    : FALLBACK_METHODS;

  const activePlan = useMemo(
    () => plans.find((p) => p.id === selectedTier) || plans[0],
    [plans, selectedTier]
  );

  const activeMethod = useMemo(
    () => paymentMethods.find((m) => m.id === paymentMethod) || paymentMethods[0],
    [paymentMethods, paymentMethod]
  );

  function choosePlanAndContinue(planId) {
    setSelectedTier(planId);
    setError('');
    setStep(2);
  }

  function goNext() {
    setError('');
    if (step === 2) {
      if (!billingContact.trim()) {
        setError('Enter the billing contact person or school office name.');
        return;
      }
      if (!billingEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail.trim())) {
        setError('Enter a valid email address for your official receipt.');
        return;
      }
      if (!billingAddress.trim()) {
        setError('Enter the school billing address.');
        return;
      }
      const payCheck = validatePaymentDetails(paymentMethod, paymentDetails);
      if (!payCheck.ok) {
        setError(payCheck.error);
        return;
      }
      setPaymentSummaryRef(payCheck.reference);
      setStep(3);
      return;
    }
    if (step === 3) {
      const code = schoolCode.trim();
      if (!/^[0-9]{6}$/.test(code)) {
        setError('Enter a valid 6-digit DepEd School ID.');
        return;
      }
      if (!location.region?.trim() || !location.division?.trim()) {
        setError('Select both the DepEd Region and Schools Division.');
        return;
      }
      if (!password || password.length < 8) {
        setError('Create a password with at least 8 characters.');
        return;
      }
      if (password !== confirmation) {
        setError('Enter the same password in both fields.');
        return;
      }
      setStep(4);
    }
  }

  function goBack() {
    setError('');
    setStep((prev) => Math.max(1, prev - 1));
  }

  async function submitActivation(event) {
    event.preventDefault();
    if (!confirmedTerms) {
      setError('Please confirm your subscription details before activating.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/api/v1/admin/invitations/accept/', {
        token,
        school_code: schoolCode.trim(),
        region: location.region.trim(),
        division: location.division.trim(),
        password,
        confirm_password: confirmation,
        plan_tier: selectedTier,
        billing_contact_name: billingContact.trim(),
        billing_email: billingEmail.trim(),
        billing_address: billingAddress.trim(),
        payment_method: paymentMethod,
        payment_reference: paymentSummaryRef,
      });
      localStorage.setItem('sinag_admin_token', data.access);
      localStorage.setItem('sinag_admin_refresh_token', data.refresh);
      localStorage.setItem('sinag_admin_username', invitation.email);
      localStorage.setItem('sinag_admin_email', invitation.email);
      window.history.replaceState(null, '', window.location.pathname);
      setCompletedPayload(data);
      setStep(5);
    } catch (err) {
      const data = err.response?.data;
      const listErr =
        data && typeof data === 'object'
          ? Object.values(data).find((v) => Array.isArray(v) && v.length)
          : null;
      const msg =
        data?.error ||
        (listErr ? listErr.join(' ') : null) ||
        'Unable to activate school admin account.';
      setError(msg);
      if (/password/i.test(msg)) {
        setStep(3);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResendReceipt(invoice) {
    setResendingReceipt(true);
    try {
      const { data } = await api.post(`/api/v1/admin/billing/invoices/${invoice.id}/resend/`, {
        email: invoice.billing_email || invitation?.email,
      });
      return data;
    } catch (err) {
      return {
        email_sent: false,
        note: err.response?.data?.error || 'Unable to resend receipt email right now.',
      };
    } finally {
      setResendingReceipt(false);
    }
  }

  return (
    <div className="onboarding-page-shell">
      <SinagSolarBackdrop subtle={false} />

      {/* ── FULL-WIDTH TOP HEADER ── */}
      <header className="onboarding-header">
        <div className="auth-brand">
          <div className="brand-orb-badge" style={{ width: 36, height: 36 }}>
            <img className="sinag-brand-image" src={logo} alt="SINAG" style={{ width: '100%', height: '100%' }} />
          </div>
          <div>
            <div className="auth-brand-title">
              <span>SINAG</span>
              <span className="auth-brand-pill">SCHOOL SETUP</span>
            </div>
            <div className="auth-brand-sub">{invitation?.school || 'Workspace Activation'}</div>
          </div>
        </div>

        {invitation && step < 5 && (
          <nav className="onboarding-mini-stepper" aria-label="Setup steps">
            {WIZARD_STEPS.map((item, idx) => {
              const isDone = step > item.id;
              const isCurrent = step === item.id;
              return (
                <div key={item.id} className="onboarding-mini-step-wrap">
                  <button
                    type="button"
                    className={`wizard-step-pill${isCurrent ? ' current' : ''}${isDone ? ' done' : ''}`}
                    onClick={() => {
                      if (isDone) {
                        setError('');
                        setStep(item.id);
                      }
                    }}
                    disabled={!isDone}
                  >
                    <span className="wizard-step-num">
                      {isDone ? <Check size={12} /> : item.id}
                    </span>
                    <span>{item.label}</span>
                  </button>
                  {idx < WIZARD_STEPS.length - 1 && (
                    <span className={`wizard-step-line${isDone ? ' done' : ''}`} />
                  )}
                </div>
              );
            })}
          </nav>
        )}

        <div className="auth-topbar-actions">
          <button
            type="button"
            className="topbar-icon-btn"
            onClick={toggleTheme}
            title={isDark ? 'Switch to Light Studio theme' : 'Switch to Dark Obsidian theme'}
            aria-label="Toggle color theme"
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          {step < 5 && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => window.location.replace('/?signin=1')}
            >
              <ArrowLeft size={14} /> Sign In
            </button>
          )}
        </div>
      </header>

      {/* ── STEP 1: FULL-WIDTH GEMINI-STYLE PLAN SHOWCASE ── */}
      {invitation && step === 1 && (
        <main className="pricing-showcase">
          <div className="pricing-hero">
            <div className="pricing-school-pill">
              <School size={13} style={{ color: 'var(--accent)' }} />
              <span>{invitation.school}</span>
              <span className="pricing-school-dot">·</span>
              <span>{invitation.email}</span>
            </div>
            <h1 className="pricing-hero-title">Choose your school plan</h1>
            <p className="pricing-hero-sub">
              All plans are <strong>₱0 / school year</strong> during pilot evaluation. Upgrade anytime.
            </p>
          </div>

          <div className="gemini-plan-grid">
            {plans.map((plan) => {
              const isPopular = Boolean(plan.recommended);
              const isSelected = selectedTier === plan.id;
              const bullets = plan.features?.length
                ? plan.features.slice(0, 4)
                : [
                    `Up to ${Number(plan.max_students).toLocaleString()} active students`,
                    plan.max_classes == null ? 'Unlimited active classes' : `Up to ${plan.max_classes} active classes`,
                    `${Number(plan.monthly_ai_limit).toLocaleString()} AI generations / month`,
                    'Unlimited teachers & admins',
                  ];

              return (
                <div
                  key={plan.id}
                  className={`gemini-plan-card${isPopular ? ' popular' : ''}${isSelected ? ' selected' : ''}`}
                >
                  <div className="gemini-plan-head">
                    <span className="gemini-plan-name">{plan.name}</span>
                    {isPopular && <span className="gemini-popular-pill">Popular</span>}
                  </div>

                  <p className="gemini-plan-tagline">{plan.tagline}</p>

                  <div className="gemini-price-block">
                    <span className="gemini-price-value">{plan.price_display || '₱0'}</span>
                    <span className="gemini-price-period">/ school year</span>
                  </div>
                  <div className="gemini-waiver-note">{plan.pricing_badge || 'Pilot Waiver'}</div>

                  <button
                    type="button"
                    className={`btn btn-full gemini-plan-cta ${isPopular ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => choosePlanAndContinue(plan.id)}
                  >
                    Select {plan.name} <ArrowRight size={15} />
                  </button>

                  <ul className="gemini-feature-list">
                    {bullets.map((line) => (
                      <li key={line}>
                        <Check size={15} className="gemini-check-icon" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* ── STEPS 2–5 & LOADING/ERROR: FOCUSED CENTERED CARD ── */}
      {(step > 1 || !invitation) && (
        <main className="auth-card onboarding-focused-card">
          {/* ── STEP 2: BILLING INFORMATION & PAYMENT METHOD ── */}
          {invitation && step === 2 && (
            <div className="wizard-panel">
              <div className="auth-heading" style={{ marginBottom: 16 }}>
                <h1 className="auth-card-title">Billing &amp; Payment Method</h1>
                <p className="auth-card-subtitle">
                  Selected plan: <strong>{activePlan?.name}</strong> (₱0 / school year). Enter your billing details for the official receipt.
                </p>
              </div>

              <div className="school-form">
                <fieldset className="school-form-section">
                  <legend>Billing Details</legend>
                  <div className="school-form-grid">
                    <div className="school-field">
                      <label className="school-field-label" htmlFor="billing_contact">Billing Contact / School Office</label>
                      <input
                        id="billing_contact"
                        className="form-input"
                        value={billingContact}
                        onChange={(e) => setBillingContact(e.target.value)}
                        placeholder="e.g. Dr. Maria Santos / Finance Office"
                        required
                      />
                    </div>
                    <div className="school-field">
                      <label className="school-field-label" htmlFor="billing_email">Receipt Delivery Email</label>
                      <input
                        id="billing_email"
                        type="email"
                        className="form-input"
                        value={billingEmail}
                        onChange={(e) => setBillingEmail(e.target.value)}
                        placeholder="school.admin@deped.gov.ph"
                        required
                      />
                    </div>
                    <div className="school-field school-field-wide">
                      <label className="school-field-label" htmlFor="billing_address">School Billing Address</label>
                      <input
                        id="billing_address"
                        className="form-input"
                        value={billingAddress}
                        onChange={(e) => setBillingAddress(e.target.value)}
                        placeholder="City / Municipality, Province"
                        required
                      />
                    </div>
                  </div>
                </fieldset>

                <fieldset className="school-form-section">
                  <legend>Payment Method (₱0.00 Due Today)</legend>
                  <PaymentMethodSection
                    paymentMethods={paymentMethods}
                    selectedMethod={paymentMethod}
                    onSelectMethod={(m) => {
                      setPaymentMethod(m);
                      setError('');
                    }}
                    details={paymentDetails}
                    onChangeDetails={setPaymentDetails}
                    fallbackContact={billingContact}
                    fallbackEmail={billingEmail}
                  />
                </fieldset>
              </div>

              {error && (
                <div className="alert-banner error" role="alert" style={{ marginTop: 14 }}>
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              <div className="wizard-footer-actions">
                <button type="button" className="btn btn-outline" onClick={goBack}>
                  <ArrowLeft size={15} /> Change Plan
                </button>
                <button type="button" className="btn btn-primary" onClick={goNext}>
                  Continue to Admin Account <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 3: SCHOOL DETAILS & CREATE ADMIN ACCOUNT ── */}
          {invitation && step === 3 && (
            <div className="wizard-panel">
              <div className="auth-heading" style={{ marginBottom: 14 }}>
                <h1 className="auth-card-title">Create School Admin Account</h1>
                <p className="auth-card-subtitle">
                  Verify your approved DepEd school record and set a private password for{' '}
                  <strong>{invitation.email}</strong>.
                </p>
              </div>

              <div className="school-form">
                <fieldset className="school-form-section">
                  <legend>School Details</legend>
                  <div className="school-form-grid">
                    <div className="school-field school-field-wide">
                      <label className="school-field-label" htmlFor="school_code">DepEd School ID</label>
                      <input
                        className="form-input"
                        id="school_code"
                        name="school_code"
                        value={schoolCode}
                        onChange={(e) => setSchoolCode(e.target.value)}
                        readOnly={Boolean(invitation.school_code)}
                        required
                        pattern="[0-9]{6}"
                        maxLength={6}
                        inputMode="numeric"
                        aria-describedby="school-code-help"
                        placeholder="e.g. 301234"
                      />
                      <small className="school-field-help" id="school-code-help">
                        Your school&rsquo;s permanent six-digit identifier.
                      </small>
                    </div>
                    <SchoolLocationFields {...location} onChange={setLocation} readOnly={Boolean(invitation.school_code)} />
                  </div>
                </fieldset>

                <fieldset className="school-form-section">
                  <legend>Account Password</legend>
                  <WebPasswordField
                    label="New password"
                    name="password"
                    value={password}
                    autoComplete="new-password"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Create a private password"
                  />
                  <WebPasswordField
                    label="Confirm password"
                    name="confirm_password"
                    value={confirmation}
                    autoComplete="new-password"
                    onChange={(event) => setConfirmation(event.target.value)}
                    placeholder="Re-enter your password"
                  />
                  <PasswordRequirements
                    requirements={invitation.password_requirements}
                    password={password}
                    confirmation={confirmation}
                  />
                </fieldset>
              </div>

              {error && (
                <div className="alert-banner error" role="alert" style={{ marginTop: 14 }}>
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              <div className="wizard-footer-actions">
                <button type="button" className="btn btn-outline" onClick={goBack}>
                  <ArrowLeft size={15} /> Back to Billing
                </button>
                <button type="button" className="btn btn-primary" onClick={goNext}>
                  Review &amp; Confirm <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 4: ORDER REVIEW & ATOMIC ACTIVATION ── */}
          {invitation && step === 4 && (
            <form className="wizard-panel" onSubmit={submitActivation}>
              <div className="auth-heading" style={{ marginBottom: 14 }}>
                <h1 className="auth-card-title">Review &amp; Confirm</h1>
                <p className="auth-card-subtitle">
                  Confirm your plan and account details to activate your workspace and issue your official receipt.
                </p>
              </div>

              <div className="review-summary-grid">
                <div className="review-box">
                  <div className="review-box-head">
                    <Sparkles size={14} style={{ color: 'var(--accent)' }} />
                    <span>Selected Plan</span>
                  </div>
                  <div className="review-plan-title">{activePlan?.name}</div>
                  <div className="review-sub">{activePlan?.billing_cycle || '1 School Year'}</div>
                  <div className="review-kv-list">
                    <div><span>Active Students</span><strong>{Number(activePlan?.max_students || 0).toLocaleString()}</strong></div>
                    <div><span>Active Classes</span><strong>{activePlan?.max_classes == null ? 'Unlimited' : activePlan?.max_classes}</strong></div>
                    <div><span>Monthly AI</span><strong>{Number(activePlan?.monthly_ai_limit || 0).toLocaleString()} / mo</strong></div>
                    <div><span>Teachers</span><strong>Unlimited</strong></div>
                  </div>
                </div>

                <div className="review-box">
                  <div className="review-box-head">
                    <Building2 size={14} style={{ color: 'var(--cyan)' }} />
                    <span>School &amp; Billing</span>
                  </div>
                  <div className="review-kv-list" style={{ marginTop: 4 }}>
                    <div><span>School</span><strong>{invitation.school}</strong></div>
                    <div><span>DepEd ID</span><strong className="mono">{schoolCode}</strong></div>
                    <div><span>Admin Email</span><strong>{invitation.email}</strong></div>
                    <div><span>Receipt Email</span><strong>{billingEmail}</strong></div>
                    <div>
                      <span>Payment</span>
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                        <PaymentMethodLogo methodId={paymentMethod} size={22} />
                        <span>{paymentSummaryRef || activeMethod?.label}</span>
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="review-total-strip">
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Total Due Today (Pilot Waiver)</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Receipt will be emailed to <strong>{billingEmail}</strong>.
                  </div>
                </div>
                <div className="review-total-amount mono">₱0.00</div>
              </div>

              <label className="confirm-checkbox-row">
                <input
                  type="checkbox"
                  checked={confirmedTerms}
                  onChange={(e) => setConfirmedTerms(e.target.checked)}
                />
                <span>
                  I confirm these details and activate the <strong>{activePlan?.name}</strong> plan (₱0.00) for 1 school year.
                </span>
              </label>

              {error && (
                <div className="alert-banner error" role="alert" style={{ marginTop: 12 }}>
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              <div className="wizard-footer-actions">
                <button type="button" className="btn btn-outline" onClick={goBack} disabled={busy}>
                  <ArrowLeft size={15} /> Back
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <ShieldCheck size={16} />{' '}
                  {busy ? 'Activating Workspace...' : 'Confirm & Activate Account'}
                </button>
              </div>
            </form>
          )}

          {/* ── STEP 5: CLEAN MINIMAL COMPLETION & RECEIPT ── */}
          {step === 5 && completedPayload && (
            <div className="wizard-panel">
              <div className="onboarding-done-hero">
                <div className="onboarding-done-icon">
                  <CheckCircle2 size={28} />
                </div>
                <h2>You&rsquo;re all set!</h2>
                <p>
                  <strong>{invitation?.school}</strong> is now live on{' '}
                  <strong>{completedPayload.subscription?.plan_display}</strong>.
                </p>
              </div>

              <ReceiptDocument
                invoice={completedPayload.invoice}
                onResend={handleResendReceipt}
                resending={resendingReceipt}
                emailStatusNote={completedPayload.receipt_email_note}
              />

              <div style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  style={{ padding: '13px 18px', fontSize: 14.5, borderRadius: 12 }}
                  onClick={() => navigate('/dashboard', { replace: true })}
                >
                  Open School Dashboard <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* ── LOADING / INVALID TOKEN STATES ── */}
          {!invitation && !error && (
            <div
              style={{
                padding: '32px 0',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              <span className="spinner" />
              <span>Verifying school invitation...</span>
            </div>
          )}

          {error && !invitation && (
            <div>
              <div className="alert-banner error" role="alert">
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-full"
                style={{ padding: '12px 16px' }}
                onClick={() => window.location.replace('/?signin=1')}
              >
                Return to Sign In
              </button>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
