import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Info, Trash2, X } from 'lucide-react';
import logo from '../assets/logo-symbol.svg';

export default function ConfirmModal({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type,
  isDanger = false,
}) {
  const resolvedType = type || (isDanger ? 'danger' : 'info');

  const typeConfig = {
    danger: {
      icon: <Trash2 size={20} />,
      color: 'var(--red)',
      bg: 'var(--red-glow)',
      border: 'rgba(239, 68, 68, 0.3)',
      btnClass: 'btn-danger',
      btnStyle: { background: 'var(--red)', color: '#fff', borderColor: 'var(--red)' },
    },
    warning: {
      icon: <AlertTriangle size={20} />,
      color: 'var(--amber)',
      bg: 'var(--amber-glow)',
      border: 'rgba(245, 158, 11, 0.3)',
      btnClass: 'btn-primary',
      btnStyle: {},
    },
    info: {
      icon: <Info size={20} />,
      color: 'var(--blue)',
      bg: 'var(--blue-glow)',
      border: 'rgba(59, 130, 246, 0.3)',
      btnClass: 'btn-primary',
      btnStyle: {},
    },
  };

  const config = typeConfig[resolvedType] || typeConfig.info;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="modal-overlay" style={{ backdropFilter: 'blur(10px)', zIndex: 600 }}>
          <motion.div
            className="modal"
            style={{
              width: 460,
              background: 'var(--glass-surface)',
              backdropFilter: 'blur(20px)',
              border: '1px solid var(--border-strong)',
              boxShadow: '0 24px 60px -15px rgba(0,0,0,0.65)',
            }}
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', damping: 26, stiffness: 340 }}
          >
            {/* Header with SINAG emblem */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="brand-orb-badge">
                  <img className="sinag-brand-image" src={logo} alt="SINAG" />
                </div>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: config.bg,
                    color: config.color,
                    border: `1px solid ${config.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {config.icon}
                </div>
                <div>
                  <h3 style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                    {title}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={onCancel}
                aria-label="Close dialog"
              >
                <X size={15} />
              </button>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
              {message}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-outline" onClick={onCancel}>
                {cancelText}
              </button>
              <button
                type="button"
                className={`btn ${config.btnClass}`}
                style={config.btnStyle}
                onClick={onConfirm}
              >
                {confirmText}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
