import { useState } from 'react';
import { CheckCircle2, Printer, Mail, X } from 'lucide-react';
import PaymentMethodLogo from './PaymentMethodLogo';
import sinagBookLogo from '../assets/payment-logos/sinag-book.png';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateLong(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function printInvoiceReceipt(invoice) {
  if (!invoice) return;
  const w = window.open('', '_blank', 'width=820,height=880');
  if (!w) {
    window.print();
    return;
  }
  const classesLabel =
    invoice.max_classes == null ? 'Unlimited classes' : `${Number(invoice.max_classes).toLocaleString()} classes`;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SINAG Receipt · ${esc(invoice.receipt_number)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      margin: 0;
      padding: 32px 20px;
      line-height: 1.5;
    }
    .sheet {
      max-width: 680px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
    }
    .bar { height: 5px; background: linear-gradient(90deg, #0f172a 0%, #2563eb 50%, #f59e0b 100%); }
    .body { padding: 34px 36px; }
    .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 28px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; color: #0f172a; }
    .brand-sub { font-size: 12px; color: #64748b; }
    .pill {
      display: inline-block;
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: 999px;
    }
    .eyebrow { font-size: 12px; color: #64748b; font-family: ui-monospace, monospace; }
    .amount { font-size: 42px; font-weight: 800; letter-spacing: -0.03em; margin: 4px 0; }
    .plan { font-size: 15px; color: #334155; font-weight: 500; margin-bottom: 26px; }
    .rows { border-top: 1px solid #e2e8f0; }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 13px 0;
      border-bottom: 1px solid #f1f5f9;
      font-size: 13.5px;
    }
    .row span { color: #64748b; }
    .row strong { color: #0f172a; text-align: right; }
    .mono { font-family: ui-monospace, monospace; }
    .foot {
      margin-top: 24px;
      padding-top: 16px;
      font-size: 11.5px;
      color: #64748b;
      text-align: center;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { box-shadow: none; border: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="bar"></div>
    <div class="body">
      <div class="top">
        <div>
          <div class="brand">SINAG</div>
          <div class="brand-sub">Official Subscription Receipt</div>
        </div>
        <span class="pill">Paid</span>
      </div>

      <div class="eyebrow">${esc(invoice.receipt_number)} &middot; ${esc(invoice.invoice_number)}</div>
      <div class="amount">&#8369;${esc(invoice.total_php || '0.00')}</div>
      <div class="plan">${esc(invoice.plan_name)} &middot; ${esc(invoice.billing_cycle_label || '1 School Year')}</div>

      <div class="rows">
        <div class="row"><span>School</span><strong>${esc(invoice.school_name)} (${esc(invoice.school_code || '—')})</strong></div>
        ${invoice.billing_contact_name ? `<div class="row"><span>Billed to</span><strong>${esc(invoice.billing_contact_name)}</strong></div>` : ''}
        ${invoice.billing_email ? `<div class="row"><span>Billing email</span><strong>${esc(invoice.billing_email)}</strong></div>` : ''}
        ${invoice.billing_address ? `<div class="row"><span>Address</span><strong>${esc(invoice.billing_address)}</strong></div>` : ''}
        <div class="row"><span>Payment method</span><strong>${esc(invoice.payment_method_label || invoice.payment_method)}</strong></div>
        <div class="row"><span>Reference</span><strong class="mono">${esc(invoice.payment_reference || '—')}</strong></div>
        <div class="row"><span>Plan limits</span><strong>${Number(invoice.max_students || 0).toLocaleString()} students &middot; ${esc(classesLabel)} &middot; ${Number(invoice.monthly_ai_limit || 0).toLocaleString()} AI/mo</strong></div>
        <div class="row"><span>Coverage</span><strong>${esc(formatDateLong(invoice.period_start))} &ndash; ${esc(formatDateLong(invoice.period_end))}</strong></div>
        <div class="row"><span>Issued</span><strong>${esc(formatDateTime(invoice.issued_at))}</strong></div>
      </div>

      <div class="foot">
        Issued under the SINAG &#8369;0.00 Pilot Evaluation Waiver (Non-BIR electronic receipt for institutional records).
      </div>
    </div>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 180); };</script>
</body>
</html>`;
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export function ReceiptDocument({
  invoice,
  onResend,
  resending = false,
  emailStatusNote = '',
}) {
  const [resendMsg, setResendMsg] = useState('');

  if (!invoice) return null;

  async function handleResend() {
    if (!onResend) return;
    setResendMsg('');
    const result = await onResend(invoice);
    if (result?.note) setResendMsg(result.note);
  }

  const classesText =
    invoice.max_classes == null
      ? 'Unlimited classes'
      : `${Number(invoice.max_classes).toLocaleString()} classes`;

  const limitsSummary = `${Number(invoice.max_students || 0).toLocaleString()} students · ${classesText} · ${Number(
    invoice.monthly_ai_limit || 0
  ).toLocaleString()} AI/mo`;

  return (
    <div className="clean-receipt-card">
      <div className="clean-receipt-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <img
            src={sinagBookLogo}
            alt="SINAG"
            style={{ width: 36, height: 36, borderRadius: 9, objectFit: 'contain', background: '#fff', padding: 3 }}
          />
          <div>
            <div className="clean-receipt-plan">{invoice.plan_name}</div>
            <div className="clean-receipt-sub">{invoice.billing_cycle_label || '1 School Year'}</div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="clean-receipt-amount mono">₱{invoice.total_php || '0.00'}</div>
          <span className="clean-receipt-paid">
            <CheckCircle2 size={11} /> Paid
          </span>
        </div>
      </div>

      <div className="clean-receipt-rows">
        <div className="clean-receipt-row">
          <span>Receipt No.</span>
          <strong className="mono">{invoice.receipt_number}</strong>
        </div>
        <div className="clean-receipt-row">
          <span>School</span>
          <strong>
            {invoice.school_name}
            {invoice.school_code ? ` · ${invoice.school_code}` : ''}
          </strong>
        </div>
        <div className="clean-receipt-row">
          <span>Payment</span>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <PaymentMethodLogo methodId={invoice.payment_method} size={24} />
            <span>
              {invoice.payment_reference && !invoice.payment_reference.startsWith('SNG-') && !invoice.payment_reference.startsWith('SIM-')
                ? invoice.payment_reference
                : invoice.payment_method_label || invoice.payment_method}
            </span>
          </strong>
        </div>
        <div className="clean-receipt-row">
          <span>Plan Limits</span>
          <strong>{limitsSummary}</strong>
        </div>
        <div className="clean-receipt-row">
          <span>Valid Until</span>
          <strong>{formatDateLong(invoice.period_end)}</strong>
        </div>
      </div>

      {(resendMsg || emailStatusNote) && (
        <div className="clean-receipt-status">
          <Mail size={13} />
          <span>{resendMsg || emailStatusNote}</span>
        </div>
      )}

      <div className="clean-receipt-actions">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => printInvoiceReceipt(invoice)}
        >
          <Printer size={14} /> Download / Print PDF
        </button>
        {onResend && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleResend}
            disabled={resending}
          >
            <Mail size={14} /> {resending ? 'Sending...' : 'Email Receipt Copy'}
          </button>
        )}
      </div>
    </div>
  );
}

export default function InvoiceReceiptModal({
  invoice,
  onClose,
  onResend,
  resending = false,
}) {
  if (!invoice) return null;
  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Subscription Receipt"
      onClick={onClose}
    >
      <div
        className="modal"
        style={{ maxWidth: 560, width: '94vw', maxHeight: '90vh', overflowY: 'auto', padding: 24 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Subscription Receipt</div>
          <button
            type="button"
            className="topbar-icon-btn"
            onClick={onClose}
            aria-label="Close receipt"
          >
            <X size={16} />
          </button>
        </div>
        <ReceiptDocument invoice={invoice} onResend={onResend} resending={resending} />
      </div>
    </div>
  );
}
