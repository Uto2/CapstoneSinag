import { useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import PaymentMethodLogo, { CardBrandLogo } from './PaymentMethodLogo';
import bdoLogo from '../assets/payment-logos/bdo.jpg';
import bpiLogo from '../assets/payment-logos/bpi.png';
import landbankLogo from '../assets/payment-logos/landbank.jpg';

const BANKS = [
  { id: 'BDO', label: 'BDO', logo: bdoLogo },
  { id: 'BPI', label: 'BPI', logo: bpiLogo },
  { id: 'LandBank', label: 'LandBank', logo: landbankLogo },
];

export function defaultPaymentDetails({ contactName = '', email = '' } = {}) {
  return {
    cardHolder: contactName,
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
    walletNumber: '',
    walletName: contactName,
    paypalEmail: email,
    bankName: 'BDO',
    bankAccountName: contactName,
    bankAccountNumber: '',
  };
}

function onlyDigits(val) {
  return String(val || '').replace(/\D/g, '');
}

function formatCardNumber(val) {
  const digits = onlyDigits(val).slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(val) {
  const digits = onlyDigits(val).slice(0, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)} / ${digits.slice(2)}`;
  return digits;
}

function formatPhMobile(val) {
  const digits = onlyDigits(val).slice(0, 11);
  if (digits.length > 7) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  if (digits.length > 4) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  return digits;
}

function detectCardBrand(cardNumber) {
  const d = onlyDigits(cardNumber);
  if (d.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|5$|2[2-7]|2$)/.test(d)) return 'Mastercard';
  return 'Card';
}

export function validatePaymentDetails(methodId, details) {
  if (methodId === 'card') {
    const digits = onlyDigits(details.cardNumber);
    if (digits.length < 13 || digits.length > 16) {
      return { ok: false, error: 'Enter a valid 16-digit card number.' };
    }
    const exp = onlyDigits(details.cardExpiry);
    const mm = Number(exp.slice(0, 2));
    const yy = Number(exp.slice(2, 4));
    if (exp.length !== 4 || mm < 1 || mm > 12) {
      return { ok: false, error: 'Enter a valid card expiration date (MM / YY).' };
    }
    const now = new Date();
    const fullYear = 2000 + yy;
    if (fullYear < now.getFullYear() || (fullYear === now.getFullYear() && mm < now.getMonth() + 1)) {
      return { ok: false, error: 'This card is expired. Enter a future expiration date (MM / YY).' };
    }
    const cvc = onlyDigits(details.cardCvc);
    if (cvc.length < 3 || cvc.length > 4) {
      return { ok: false, error: 'Enter a valid 3- or 4-digit security code (CVC).' };
    }
    if (!String(details.cardHolder || '').trim()) {
      return { ok: false, error: 'Enter the cardholder name.' };
    }
    const brand = detectCardBrand(digits);
    return { ok: true, reference: `${brand} •••• ${digits.slice(-4)}` };
  }

  if (methodId === 'simulated_gcash' || methodId === 'maya') {
    const label = methodId === 'maya' ? 'Maya' : 'GCash';
    const digits = onlyDigits(details.walletNumber);
    const normalized = digits.startsWith('63') && digits.length === 12 ? `0${digits.slice(2)}` : digits;
    if (!/^09\d{9}$/.test(normalized)) {
      return { ok: false, error: `Enter a valid 11-digit ${label} mobile number (starting with 09).` };
    }
    if (!String(details.walletName || '').trim()) {
      return { ok: false, error: `Enter the ${label} account name.` };
    }
    return { ok: true, reference: `${label} · 09•••${normalized.slice(-4)}` };
  }

  if (methodId === 'paypal') {
    const email = String(details.paypalEmail || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: 'Enter a valid PayPal email address.' };
    }
    return { ok: true, reference: `PayPal · ${email}` };
  }

  if (methodId === 'bank_transfer') {
    const bank = details.bankName || 'BDO';
    const acctDigits = onlyDigits(details.bankAccountNumber);
    if (acctDigits.length < 4) {
      return { ok: false, error: `Enter at least the last 4 digits of your ${bank} account number.` };
    }
    if (!String(details.bankAccountName || '').trim()) {
      return { ok: false, error: 'Enter the bank account holder or school name.' };
    }
    return { ok: true, reference: `${bank} · •••• ${acctDigits.slice(-4)}` };
  }

  return { ok: true, reference: 'SINAG-PILOT-WAIVER' };
}

export default function PaymentMethodSection({
  paymentMethods,
  selectedMethod,
  onSelectMethod,
  details,
  onChangeDetails,
  fallbackContact = '',
  fallbackEmail = '',
}) {
  const [focusedField, setFocusedField] = useState(null);

  function patch(fields) {
    onChangeDetails({ ...details, ...fields });
  }

  function fillDemoCard() {
    patch({
      cardHolder: details.cardHolder || fallbackContact || 'School Admin',
      cardNumber: '4242 4242 4242 4242',
      cardExpiry: '12 / 28',
      cardCvc: '123',
    });
  }

  const cardBrand = detectCardBrand(details.cardNumber);

  return (
    <div className="payment-section-stack">
      <div className="payment-method-grid">
        {paymentMethods.map((method) => {
          const active = selectedMethod === method.id;
          return (
            <button
              key={method.id}
              type="button"
              className={`payment-method-card${active ? ' selected' : ''}`}
              onClick={() => onSelectMethod(method.id)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <PaymentMethodLogo methodId={method.id} size={30} />
                <span className={`tier-radio${active ? ' checked' : ''}`}>
                  {active && <Check size={12} />}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: 13, textAlign: 'left' }}>{method.label}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2, textAlign: 'left' }}>
                {method.description}
              </div>
            </button>
          );
        })}
      </div>

      {/* ── DYNAMIC PAYMENT DETAILS PANEL (GEMINI PRO STYLE) ── */}
      <div className="payment-detail-panel">
        {selectedMethod === 'card' && (
          <>
            <div className="payment-detail-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <PaymentMethodLogo methodId="card" size={28} />
                <div>
                  <div className="payment-detail-title">Credit or Debit Card</div>
                  <div className="payment-detail-sub">₱0.00 charged today under Pilot Waiver</div>
                </div>
              </div>
              <button type="button" className="demo-fill-link" onClick={fillDemoCard}>
                <Sparkles size={12} /> Fill demo card
              </button>
            </div>

            <div className="school-form-grid" style={{ marginTop: 12 }}>
              <div className="school-field school-field-wide">
                <label className="school-field-label" htmlFor="pay_card_number">
                  Card Number
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    id="pay_card_number"
                    className="form-input mono"
                    style={{ paddingRight: cardBrand === 'Card' ? 96 : 62 }}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={focusedField === 'cardNumber' ? '1234 1234 1234 1234' : ''}
                    onFocus={() => setFocusedField('cardNumber')}
                    onBlur={() => setFocusedField((prev) => (prev === 'cardNumber' ? null : prev))}
                    value={details.cardNumber}
                    onChange={(e) => patch({ cardNumber: formatCardNumber(e.target.value) })}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      right: 8,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      pointerEvents: 'none',
                    }}
                  >
                    {cardBrand === 'Visa' || cardBrand === 'Mastercard' ? (
                      <CardBrandLogo brand={cardBrand} size={24} />
                    ) : (
                      <span style={{ display: 'inline-flex', gap: 4, opacity: 0.45 }}>
                        <CardBrandLogo brand="Visa" size={22} />
                        <CardBrandLogo brand="Mastercard" size={22} />
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="school-field">
                <label className="school-field-label" htmlFor="pay_card_expiry">Expiration (MM / YY)</label>
                <input
                  id="pay_card_expiry"
                  className="form-input mono"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={focusedField === 'cardExpiry' ? 'MM / YY' : ''}
                  onFocus={() => setFocusedField('cardExpiry')}
                  onBlur={() => setFocusedField((prev) => (prev === 'cardExpiry' ? null : prev))}
                  value={details.cardExpiry}
                  onChange={(e) => patch({ cardExpiry: formatExpiry(e.target.value) })}
                />
              </div>
              <div className="school-field">
                <label className="school-field-label" htmlFor="pay_card_cvc">Security Code (CVC)</label>
                <input
                  id="pay_card_cvc"
                  type="password"
                  className="form-input mono"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  placeholder={focusedField === 'cardCvc' ? 'CVC' : ''}
                  onFocus={() => setFocusedField('cardCvc')}
                  onBlur={() => setFocusedField((prev) => (prev === 'cardCvc' ? null : prev))}
                  value={details.cardCvc}
                  onChange={(e) => patch({ cardCvc: onlyDigits(e.target.value).slice(0, 4) })}
                />
              </div>
              <div className="school-field school-field-wide">
                <label className="school-field-label" htmlFor="pay_card_holder">Name on Card</label>
                <input
                  id="pay_card_holder"
                  className="form-input"
                  placeholder="e.g. Maria Santos"
                  value={details.cardHolder}
                  onChange={(e) => patch({ cardHolder: e.target.value })}
                />
              </div>
            </div>
            <div className="payment-safe-note">
              <Lock size={12} /> Card details are never stored; only the masked last 4 digits appear on your receipt.
            </div>
          </>
        )}

        {(selectedMethod === 'simulated_gcash' || selectedMethod === 'maya') && (
          <>
            <div className="payment-detail-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <PaymentMethodLogo methodId={selectedMethod} size={28} />
                <div>
                  <div className="payment-detail-title">
                    {selectedMethod === 'maya' ? 'Maya E-Wallet' : 'GCash E-Wallet'}
                  </div>
                  <div className="payment-detail-sub">₱0.00 charged today · Enter wallet details for receipt</div>
                </div>
              </div>
            </div>

            <div className="school-form-grid" style={{ marginTop: 12 }}>
              <div className="school-field">
                <label className="school-field-label" htmlFor="pay_wallet_num">
                  {selectedMethod === 'maya' ? 'Maya' : 'GCash'} Mobile Number
                </label>
                <input
                  id="pay_wallet_num"
                  className="form-input mono"
                  inputMode="tel"
                  placeholder="0917 123 4567"
                  value={details.walletNumber}
                  onChange={(e) => patch({ walletNumber: formatPhMobile(e.target.value) })}
                />
              </div>
              <div className="school-field">
                <label className="school-field-label" htmlFor="pay_wallet_name">Account Name</label>
                <input
                  id="pay_wallet_name"
                  className="form-input"
                  placeholder="e.g. Juan Dela Cruz"
                  value={details.walletName}
                  onChange={(e) => patch({ walletName: e.target.value })}
                />
              </div>
            </div>
            <div className="payment-safe-note">
              <Lock size={12} /> No wallet balance is deducted. Only your masked number appears on your receipt.
            </div>
          </>
        )}

        {selectedMethod === 'paypal' && (
          <>
            <div className="payment-detail-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <PaymentMethodLogo methodId="paypal" size={28} />
                <div>
                  <div className="payment-detail-title">PayPal Account</div>
                  <div className="payment-detail-sub">₱0.00 authorized today under Pilot Waiver</div>
                </div>
              </div>
            </div>

            <div className="school-form-grid" style={{ marginTop: 12 }}>
              <div className="school-field school-field-wide">
                <label className="school-field-label" htmlFor="pay_paypal_email">PayPal Email Address</label>
                <input
                  id="pay_paypal_email"
                  type="email"
                  className="form-input"
                  placeholder={fallbackEmail || 'finance@school.edu.ph'}
                  value={details.paypalEmail}
                  onChange={(e) => patch({ paypalEmail: e.target.value })}
                />
              </div>
            </div>
            <div className="payment-safe-note">
              <Lock size={12} /> No charge will be billed to your PayPal account during the ₱0.00 Pilot Evaluation.
            </div>
          </>
        )}

        {selectedMethod === 'bank_transfer' && (
          <>
            <div className="payment-detail-head">
              <div>
                <div className="payment-detail-title">Philippine Bank Transfer</div>
                <div className="payment-detail-sub">Select your school&rsquo;s bank (₱0.00 due today)</div>
              </div>
            </div>

            <div className="bank-picker-row">
              {BANKS.map((bank) => {
                const active = (details.bankName || 'BDO') === bank.id;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    className={`bank-picker-pill${active ? ' selected' : ''}`}
                    onClick={() => patch({ bankName: bank.id })}
                  >
                    <span className="bank-picker-logo-wrap">
                      <img src={bank.logo} alt={bank.label} />
                    </span>
                    <span>{bank.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="school-form-grid" style={{ marginTop: 12 }}>
              <div className="school-field">
                <label className="school-field-label" htmlFor="pay_bank_name">Account Holder / School Name</label>
                <input
                  id="pay_bank_name"
                  className="form-input"
                  placeholder="e.g. Rizal National High School"
                  value={details.bankAccountName}
                  onChange={(e) => patch({ bankAccountName: e.target.value })}
                />
              </div>
              <div className="school-field">
                <label className="school-field-label" htmlFor="pay_bank_acct">Account Number (or last 4 digits)</label>
                <input
                  id="pay_bank_acct"
                  className="form-input mono"
                  inputMode="numeric"
                  placeholder="e.g. 001234567890"
                  value={details.bankAccountNumber}
                  onChange={(e) => patch({ bankAccountNumber: onlyDigits(e.target.value).slice(0, 16) })}
                />
              </div>
            </div>
            <div className="payment-safe-note">
              <Lock size={12} /> Only the bank name and masked last 4 digits appear on your official receipt.
            </div>
          </>
        )}

        {selectedMethod === 'pilot_waiver' && (
          <div className="payment-detail-head" style={{ alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <PaymentMethodLogo methodId="pilot_waiver" size={34} />
              <div>
                <div className="payment-detail-title">SINAG Institutional Pilot Waiver</div>
                <div className="payment-detail-sub">
                  No card or wallet details required — covered for 1 full school year at ₱0.00.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
