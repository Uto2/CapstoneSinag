import gcashLogo from '../assets/payment-logos/gcash.png';
import mayaLogo from '../assets/payment-logos/maya.png';
import bdoLogo from '../assets/payment-logos/bdo.jpg';
import bpiLogo from '../assets/payment-logos/bpi.png';
import landbankLogo from '../assets/payment-logos/landbank.jpg';
import sinagBookLogo from '../assets/payment-logos/sinag-book.png';

const pillBase = (h, padX = 7) => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: h,
  padding: `3px ${padX}px`,
  borderRadius: 9,
  background: '#ffffff',
  border: '1px solid rgba(15, 23, 42, 0.12)',
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06)',
  flexShrink: 0,
  overflow: 'hidden',
});

export function CardBrandLogo({ brand, size = 26 }) {
  if (brand === 'Visa') {
    return (
      <span style={pillBase(size, 6)} title="Visa" aria-label="Visa">
        <svg width={Math.round(size * 1.15)} height={Math.round(size * 0.48)} viewBox="0 0 48 16" fill="none">
          <text
            x="2"
            y="13"
            fill="#1A1F71"
            fontFamily="Inter, Arial, sans-serif"
            fontWeight="900"
            fontStyle="italic"
            fontSize="14.5"
            letterSpacing="-0.5"
          >
            VISA
          </text>
        </svg>
      </span>
    );
  }
  if (brand === 'Mastercard') {
    return (
      <span style={pillBase(size, 5)} title="Mastercard" aria-label="Mastercard">
        <svg width={Math.round(size * 0.9)} height={Math.round(size * 0.6)} viewBox="0 0 32 20" fill="none">
          <circle cx="11.5" cy="10" r="7.5" fill="#EB001B" />
          <circle cx="20.5" cy="10" r="7.5" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
      </span>
    );
  }
  return null;
}

export default function PaymentMethodLogo({ methodId, size = 34 }) {
  const imgH = Math.max(16, size - 10);

  if (methodId === 'simulated_gcash') {
    return (
      <span style={pillBase(size, 8)} aria-hidden="true">
        <img
          src={gcashLogo}
          alt="GCash"
          style={{ height: imgH, width: 'auto', maxWidth: size * 2.1, objectFit: 'contain', display: 'block' }}
        />
      </span>
    );
  }

  if (methodId === 'maya') {
    return (
      <span style={pillBase(size, 8)} aria-hidden="true">
        <img
          src={mayaLogo}
          alt="Maya"
          style={{ height: imgH, width: 'auto', maxWidth: size * 2.1, objectFit: 'contain', display: 'block' }}
        />
      </span>
    );
  }

  if (methodId === 'card') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }} aria-hidden="true">
        {/* Visa pill */}
        <span style={pillBase(size, 7)}>
          <svg width={Math.round(size * 1.1)} height={Math.round(size * 0.45)} viewBox="0 0 48 16" fill="none">
            <text
              x="2"
              y="13"
              fill="#1A1F71"
              fontFamily="Inter, Arial, sans-serif"
              fontWeight="900"
              fontStyle="italic"
              fontSize="14.5"
              letterSpacing="-0.5"
            >
              VISA
            </text>
          </svg>
        </span>
        {/* Mastercard pill */}
        <span style={pillBase(size, 6)}>
          <svg width={Math.round(size * 0.85)} height={Math.round(size * 0.56)} viewBox="0 0 32 20" fill="none">
            <circle cx="11.5" cy="10" r="7.5" fill="#EB001B" />
            <circle cx="20.5" cy="10" r="7.5" fill="#F79E1B" fillOpacity="0.9" />
          </svg>
        </span>
      </span>
    );
  }

  if (methodId === 'paypal') {
    return (
      <span style={pillBase(size, 8)} aria-hidden="true">
        <svg width={Math.round(size * 1.95)} height={Math.round(size * 0.6)} viewBox="0 0 74 22" fill="none">
          <path
            d="M7.8 3.2H13.5C16.2 3.2 17.7 4.5 17.3 7.1C16.8 10.2 14.8 11.7 12.1 11.7H9.9L8.9 17.5H5.8L7.8 3.2Z"
            fill="#003087"
          />
          <path
            d="M10.4 6.2H15.2C17.5 6.2 18.8 7.3 18.4 9.6C18 12.2 16.3 13.5 14 13.5H12.1L11.2 18.8H8.6L10.4 6.2Z"
            fill="#0079C1"
          />
          <text
            x="22"
            y="15.5"
            fill="#003087"
            fontFamily="Inter, Arial, sans-serif"
            fontWeight="800"
            fontStyle="italic"
            fontSize="12.5"
          >
            Pay
          </text>
          <text
            x="45"
            y="15.5"
            fill="#0079C1"
            fontFamily="Inter, Arial, sans-serif"
            fontWeight="800"
            fontStyle="italic"
            fontSize="12.5"
          >
            Pal
          </text>
        </svg>
      </span>
    );
  }

  if (methodId === 'bank_transfer') {
    const bankImgH = Math.max(14, size - 12);
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }} aria-hidden="true">
        <span style={pillBase(size, 5)}>
          <img src={bdoLogo} alt="BDO" style={{ height: bankImgH, width: 'auto', maxWidth: size * 1.15, objectFit: 'contain', display: 'block' }} />
        </span>
        <span style={pillBase(size, 5)}>
          <img src={bpiLogo} alt="BPI" style={{ height: bankImgH, width: 'auto', maxWidth: size * 1.15, objectFit: 'contain', display: 'block' }} />
        </span>
        <span style={pillBase(size, 5)}>
          <img src={landbankLogo} alt="LandBank" style={{ height: bankImgH, width: 'auto', maxWidth: size * 1.25, objectFit: 'contain', display: 'block' }} />
        </span>
      </span>
    );
  }

  // Default: Pilot Evaluation Waiver (SINAG yellow book logo)
  return (
    <span style={pillBase(size, 6)} aria-hidden="true">
      <img
        src={sinagBookLogo}
        alt="SINAG"
        style={{ height: imgH + 2, width: 'auto', maxWidth: size * 1.2, objectFit: 'contain', display: 'block' }}
      />
    </span>
  );
}
