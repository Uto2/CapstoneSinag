import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Users,
  Layers,
  Sparkles,
  GraduationCap,
  Check,
  Receipt,
  Printer,
  Mail,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/Layout';
import InvoiceReceiptModal, {
  formatDateLong,
  formatDateTime,
  printInvoiceReceipt,
} from '../components/InvoiceReceiptModal';
import PaymentMethodLogo from '../components/PaymentMethodLogo';
import PaymentMethodSection, {
  defaultPaymentDetails,
  validatePaymentDetails,
} from '../components/PaymentMethodSection';
import api from '../api';

function meterColor(pct) {
  if (pct >= 95) return 'var(--red)';
  if (pct >= 75) return 'var(--amber)';
  return 'var(--green)';
}

function statusPillStyle(status) {
  if (status === 'active') {
    return { background: 'var(--green-glow)', color: 'var(--green)', border: '1px solid rgba(16,185,129,0.38)' };
  }
  if (status === 'grace') {
    return { background: 'var(--amber-glow)', color: 'var(--amber)', border: '1px solid rgba(245,158,11,0.38)' };
  }
  return { background: 'var(--red-glow)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.38)' };
}

export default function BillingPage() {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [resendingId, setResendingId] = useState('');
  const [queuedEmailIds, setQueuedEmailIds] = useState({});

  // Checkout modal state
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [checkoutContact, setCheckoutContact] = useState('');
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [checkoutAddress, setCheckoutAddress] = useState('');
  const [checkoutMethod, setCheckoutMethod] = useState('card');
  const [checkoutPayDetails, setCheckoutPayDetails] = useState(() => defaultPaymentDetails());
  const [submittingCheckout, setSubmittingCheckout] = useState(false);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/api/v1/admin/billing/');
      setOverview(data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load subscription and billing overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const sub = overview?.subscription;
  const usage = overview?.usage || {};
  const plans = overview?.plans || [];
  const paymentMethods = overview?.payment_methods || [];
  const invoices = overview?.invoices || [];

  const studentPct = useMemo(() => {
    if (!sub?.max_students) return 0;
    return Math.min(100, Math.round(((usage.active_students || 0) / sub.max_students) * 100));
  }, [sub, usage]);

  const classPct = useMemo(() => {
    if (!sub?.max_classes) return 0;
    return Math.min(100, Math.round(((usage.active_classes || 0) / sub.max_classes) * 100));
  }, [sub, usage]);

  const aiPct = useMemo(() => {
    if (!sub?.monthly_ai_limit) return 0;
    return Math.min(100, Math.round(((usage.ai_requests_mtd || 0) / sub.monthly_ai_limit) * 100));
  }, [sub, usage]);

  function openCheckout(plan) {
    const contact = sub?.billing_contact_name || sub?.school_name || '';
    const email = sub?.billing_email || localStorage.getItem('sinag_admin_email') || '';
    setCheckoutPlan(plan);
    setCheckoutContact(contact);
    setCheckoutEmail(email);
    setCheckoutAddress(sub?.billing_address || '');
    const validIds = new Set(paymentMethods.map((m) => m.id));
    setCheckoutMethod(validIds.has(sub?.payment_method) ? sub.payment_method : (paymentMethods[0]?.id || 'card'));
    setCheckoutPayDetails(defaultPaymentDetails({ contactName: contact, email }));
  }

  async function submitCheckout(e) {
    e.preventDefault();
    if (!checkoutPlan) return;
    const payCheck = validatePaymentDetails(checkoutMethod, checkoutPayDetails);
    if (!payCheck.ok) {
      toast.error(payCheck.error);
      return;
    }
    setSubmittingCheckout(true);
    try {
      const { data } = await api.post('/api/v1/admin/billing/checkout/', {
        plan_tier: checkoutPlan.id,
        billing_contact_name: checkoutContact.trim(),
        billing_email: checkoutEmail.trim(),
        billing_address: checkoutAddress.trim(),
        payment_method: checkoutMethod,
        payment_reference: payCheck.reference,
      });
      toast.success(data.message || 'Subscription updated!');
      setCheckoutPlan(null);
      if (data.invoice?.id && data.receipt_email_sent) {
        setQueuedEmailIds((prev) => ({ ...prev, [data.invoice.id]: true }));
        setTimeout(() => loadBilling(), 4500);
      }
      await loadBilling();
      if (data.invoice) {
        setActiveReceipt(data.invoice);
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Unable to update subscription.');
    } finally {
      setSubmittingCheckout(false);
    }
  }

  async function handleResend(invoice) {
    setResendingId(invoice.id);
    try {
      const { data } = await api.post(`/api/v1/admin/billing/invoices/${invoice.id}/resend/`, {
        email: invoice.billing_email || sub?.billing_email || undefined,
      });
      if (data.email_sent) {
        toast.success(data.note || 'Receipt emailed.');
        setQueuedEmailIds((prev) => ({ ...prev, [invoice.id]: true }));
        setTimeout(() => loadBilling(), 4500);
      } else {
        toast(data.note || 'Receipt saved in portal.');
      }
      return data;
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to send receipt email.';
      toast.error(msg);
      return { email_sent: false, note: msg };
    } finally {
      setResendingId('');
    }
  }

  const currentPlanSpec = plans.find((p) => p.id === sub?.plan_tier);

  return (
    <Layout
      title="Subscription & Billing"
      subtitle="Monitor live enforced school quotas, change institutional tiers, and manage official receipts."
      actions={
        <button type="button" className="btn btn-outline btn-sm" onClick={loadBilling} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </button>
      }
    >
      {loading && !overview ? (
        <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-secondary)' }}>
          <span className="spinner" style={{ marginRight: 8 }} /> Loading school subscription...
        </div>
      ) : (
        <>
          {/* ── EXPIRY / GRACE / SUSPENDED BANNER ── */}
          {sub && sub.status !== 'active' && (
            <div
              className="alert-banner error"
              style={{ marginBottom: 18, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                <span>
                  {sub.status === 'grace'
                    ? `Your 1-year subscription ended on ${formatDateLong(sub.valid_until)}. You are in a ${sub.grace_days}-day grace period until ${formatDateLong(sub.grace_until)}. Renew now (₱0.00) to prevent read-only mode.`
                    : sub.status === 'suspended'
                    ? 'Your school subscription is currently suspended by Platform Administration.'
                    : 'Your school subscription has expired past the grace period and is currently read-only. Renew your plan below to re-enable user creation, classes, and AI generation.'}
                </span>
              </div>
              {sub.status !== 'suspended' && currentPlanSpec && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openCheckout(currentPlanSpec)}>
                  Renew Now (₱0.00)
                </button>
              )}
            </div>
          )}

          {/* ── ACTIVE PLAN HERO CARD ── */}
          {sub && (
            <div className="card" style={{ padding: 22, marginBottom: 18 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 16,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        color: 'var(--accent)',
                      }}
                    >
                      ACTIVE INSTITUTIONAL PLAN
                    </span>
                    <span
                      style={{
                        ...statusPillStyle(sub.status),
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 9px',
                        borderRadius: 999,
                        textTransform: 'uppercase',
                      }}
                    >
                      {sub.status}
                    </span>
                  </div>
                  <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 6 }}>{sub.plan_display}</h2>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    <span>
                      <Calendar size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                      Valid until <strong>{formatDateLong(sub.valid_until)}</strong> ({sub.days_remaining} days left)
                    </span>
                    <span>
                      <CreditCard size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                      {sub.price_display} / {sub.billing_cycle || '1 School Year'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {currentPlanSpec && sub.status !== 'suspended' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openCheckout(currentPlanSpec)}
                    >
                      <RefreshCw size={14} /> Renew 1 School Year (₱0.00)
                    </button>
                  )}
                  {invoices[0] && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveReceipt(invoices[0])}
                    >
                      <Receipt size={14} /> Latest Receipt
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── LIVE ENFORCED USAGE METERS ── */}
          {sub && (
            <div className="quota-meter-grid">
              <div className="quota-meter-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Active Student Seats</span>
                  <Users size={15} style={{ color: 'var(--accent)' }} />
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8 }} className="mono">
                  {Number(usage.active_students || 0).toLocaleString()}
                  <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>
                    {' '}
                    / {Number(sub.max_students || 0).toLocaleString()}
                  </span>
                </div>
                <div className="quota-meter-bar">
                  <div
                    className="quota-meter-fill"
                    style={{ width: `${studentPct}%`, background: meterColor(studentPct) }}
                  />
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 7 }}>
                  {studentPct}% used · Archiving inactive students frees seats
                </div>
              </div>

              <div className="quota-meter-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Active Classes</span>
                  <Layers size={15} style={{ color: 'var(--cyan)' }} />
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8 }} className="mono">
                  {Number(usage.active_classes || 0).toLocaleString()}
                  <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>
                    {' '}
                    / {sub.max_classes == null ? '∞' : Number(sub.max_classes).toLocaleString()}
                  </span>
                </div>
                <div className="quota-meter-bar">
                  <div
                    className="quota-meter-fill"
                    style={{
                      width: sub.max_classes == null ? '18%' : `${classPct}%`,
                      background: sub.max_classes == null ? 'var(--cyan)' : meterColor(classPct),
                    }}
                  />
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 7 }}>
                  {sub.max_classes == null ? 'Unlimited sections on current tier' : `${classPct}% of class section cap`}
                </div>
              </div>

              <div className="quota-meter-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>AI Generations (MTD)</span>
                  <Sparkles size={15} style={{ color: 'var(--purple)' }} />
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8 }} className="mono">
                  {Number(usage.ai_requests_mtd || 0).toLocaleString()}
                  <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>
                    {' '}
                    / {Number(sub.monthly_ai_limit || 0).toLocaleString()}
                  </span>
                </div>
                <div className="quota-meter-bar">
                  <div
                    className="quota-meter-fill"
                    style={{ width: `${aiPct}%`, background: meterColor(aiPct) }}
                  />
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 7 }}>
                  {aiPct}% used this calendar month · Resets monthly
                </div>
              </div>

              <div className="quota-meter-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Teachers &amp; Admins</span>
                  <GraduationCap size={15} style={{ color: 'var(--green)' }} />
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8 }} className="mono">
                  {Number(usage.active_teachers || 0).toLocaleString()}
                  <span style={{ fontSize: 13, color: 'var(--green)', fontWeight: 600 }}> · Unlimited</span>
                </div>
                <div className="quota-meter-bar">
                  <div className="quota-meter-fill" style={{ width: '100%', background: 'var(--green)', opacity: 0.35 }} />
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 7 }}>
                  Teachers never consume student seats
                </div>
              </div>
            </div>
          )}

          {/* ── AVAILABLE SUBSCRIPTION TIERS ── */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ marginBottom: 14 }}>
              <h3 style={{ fontSize: 17, fontWeight: 800 }}>Choose or Change Plan</h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                All plans are ₱0 / school year and apply immediately.
              </p>
            </div>

            <div className="gemini-plan-grid">
              {plans.map((plan) => {
                const isCurrent = sub?.plan_tier === plan.id;
                const isPopular = Boolean(plan.recommended);
                const exceedsStudents = (usage.active_students || 0) > plan.max_students;
                const exceedsClasses = plan.max_classes != null && (usage.active_classes || 0) > plan.max_classes;
                const blockedDowngrade = exceedsStudents || exceedsClasses;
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
                    className={`gemini-plan-card${isPopular ? ' popular' : ''}${isCurrent ? ' selected' : ''}`}
                  >
                    <div className="gemini-plan-head">
                      <span className="gemini-plan-name">{plan.name}</span>
                      {isCurrent ? (
                        <span className="tier-waiver-pill" style={{ marginTop: 0 }}>Current</span>
                      ) : isPopular ? (
                        <span className="gemini-popular-pill">Popular</span>
                      ) : null}
                    </div>

                    <p className="gemini-plan-tagline">{plan.tagline}</p>

                    <div className="gemini-price-block">
                      <span className="gemini-price-value">{plan.price_display || '₱0'}</span>
                      <span className="gemini-price-period">/ school year</span>
                    </div>
                    {plan.pricing_badge ? (
                      <div className="gemini-waiver-note">{plan.pricing_badge}</div>
                    ) : null}

                    <button
                      type="button"
                      className={`btn btn-full gemini-plan-cta ${isCurrent ? 'btn-outline' : 'btn-primary'}`}
                      disabled={blockedDowngrade || sub?.status === 'suspended'}
                      onClick={() => openCheckout(plan)}
                    >
                      {blockedDowngrade
                        ? 'Roster Exceeds Limit'
                        : isCurrent
                        ? 'Renew Plan'
                        : `Switch to ${plan.name}`}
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
          </div>

          {/* ── BILLING & OFFICIAL RECEIPTS HISTORY ── */}
          <div className="card" style={{ padding: 22 }}>
            <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>Invoices &amp; Official Receipts History</h3>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                  Every onboarding, tier upgrade, renewal, and platform grant generates an immutable SINAG receipt.
                </p>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {invoices.length} {invoices.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="data-table responsive-table">
                <thead>
                  <tr>
                    <th>Receipt / Invoice</th>
                    <th>Plan &amp; Transaction</th>
                    <th>Payment Method</th>
                    <th>Issued</th>
                    <th>Total</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="mobile-empty-cell" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                        No receipts recorded yet. Renew or change your tier above to issue an official receipt.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td data-label="Receipt / Invoice">
                          <div className="mono" style={{ fontWeight: 700, fontSize: 12.5 }}>{inv.receipt_number}</div>
                          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{inv.invoice_number}</div>
                        </td>
                        <td data-label="Plan & Transaction">
                          <div style={{ fontWeight: 600 }}>{inv.plan_name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {inv.transaction_type_label} · {Number(inv.max_students).toLocaleString()} seats ·{' '}
                            {Number(inv.monthly_ai_limit).toLocaleString()} AI/mo
                          </div>
                        </td>
                        <td data-label="Payment Method">
                          <div style={{ fontSize: 12.5 }}>{inv.payment_method_label}</div>
                          <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            Ref: {inv.payment_reference}
                          </div>
                        </td>
                        <td data-label="Issued">
                          <div style={{ fontSize: 12.5 }}>{formatDateTime(inv.issued_at)}</div>
                          <div style={{ fontSize: 11, color: inv.email_sent ? 'var(--green)' : queuedEmailIds[inv.id] ? 'var(--cyan)' : 'var(--text-muted)' }}>
                            {inv.email_sent ? 'Emailed copy sent' : queuedEmailIds[inv.id] ? 'Sending email copy...' : 'Saved in portal'}
                          </div>
                        </td>
                        <td data-label="Total">
                          <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                            ₱{inv.total_php}
                          </span>
                        </td>
                        <td data-label="Actions" className="mobile-actions-cell">
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setActiveReceipt(inv)}
                            >
                              <Receipt size={13} /> View
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => printInvoiceReceipt(inv)}
                            >
                              <Printer size={13} /> PDF
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={resendingId === inv.id}
                              onClick={() => handleResend(inv)}
                            >
                              <Mail size={13} /> {resendingId === inv.id ? '...' : 'Email'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ── BILLING CHECKOUT MODAL ── */}
      {checkoutPlan && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Subscription Change"
          onClick={() => !submittingCheckout && setCheckoutPlan(null)}
        >
          <div
            className="modal"
            style={{ maxWidth: 640, width: '94vw', maxHeight: '90vh', overflowY: 'auto', padding: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 800 }}>
                  Confirm {checkoutPlan.tier_label} · {checkoutPlan.name}
                </h3>
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Institutional Billing Checkout · ₱0.00 · 1 School Year
                </p>
              </div>
              <button
                type="button"
                className="topbar-icon-btn"
                onClick={() => !submittingCheckout && setCheckoutPlan(null)}
                aria-label="Close checkout"
              >
                <X size={16} />
              </button>
            </div>

            <div className="receipt-cap-grid" style={{ marginBottom: 16 }}>
              <div className="receipt-cap-chip">
                <Users size={13} style={{ color: 'var(--accent)' }} />
                <span><strong>{Number(checkoutPlan.max_students).toLocaleString()}</strong> Active Students</span>
              </div>
              <div className="receipt-cap-chip">
                <Layers size={13} style={{ color: 'var(--cyan)' }} />
                <span><strong>{checkoutPlan.max_classes == null ? 'Unlimited' : checkoutPlan.max_classes}</strong> Classes</span>
              </div>
              <div className="receipt-cap-chip">
                <Sparkles size={13} style={{ color: 'var(--purple)' }} />
                <span><strong>{Number(checkoutPlan.monthly_ai_limit).toLocaleString()}</strong> AI / mo</span>
              </div>
            </div>

            <form className="school-form" onSubmit={submitCheckout}>
              <div className="school-form-grid">
                <div className="school-field">
                  <label className="school-field-label">Billing Contact</label>
                  <input
                    className="form-input"
                    value={checkoutContact}
                    onChange={(e) => setCheckoutContact(e.target.value)}
                    required
                  />
                </div>
                <div className="school-field">
                  <label className="school-field-label">Receipt Email</label>
                  <input
                    className="form-input"
                    type="email"
                    value={checkoutEmail}
                    onChange={(e) => setCheckoutEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="school-field school-field-wide">
                  <label className="school-field-label">School Billing Address</label>
                  <input
                    className="form-input"
                    value={checkoutAddress}
                    onChange={(e) => setCheckoutAddress(e.target.value)}
                    placeholder="City / Municipality, Province"
                  />
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <label className="school-field-label" style={{ display: 'block', marginBottom: 8 }}>
                  Payment Method (₱0.00 Due Today)
                </label>
                <PaymentMethodSection
                  paymentMethods={paymentMethods}
                  selectedMethod={checkoutMethod}
                  onSelectMethod={setCheckoutMethod}
                  details={checkoutPayDetails}
                  onChangeDetails={setCheckoutPayDetails}
                  fallbackContact={checkoutContact}
                  fallbackEmail={checkoutEmail}
                />
              </div>

              <div className="review-total-strip" style={{ marginTop: 16, marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Total Due Today</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Instant activation + printable &amp; emailed ₱0.00 Official Receipt
                  </div>
                </div>
                <div className="review-total-amount mono">₱0.00</div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submittingCheckout}
                  onClick={() => setCheckoutPlan(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submittingCheckout}>
                  <ShieldCheck size={15} />{' '}
                  {submittingCheckout ? 'Issuing Receipt...' : 'Confirm & Issue Official Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── OFFICIAL INVOICE / RECEIPT MODAL ── */}
      <InvoiceReceiptModal
        invoice={activeReceipt}
        onClose={() => setActiveReceipt(null)}
        onResend={handleResend}
        resending={Boolean(activeReceipt && resendingId === activeReceipt.id)}
      />
    </Layout>
  );
}
