import React from 'react';
import { AlertTriangle, Info, Trash2 } from 'lucide-react';

export default function ConfirmModal({ 
  isOpen, 
  title, 
  message, 
  onConfirm, 
  onCancel, 
  confirmText = "Confirm", 
  cancelText = "Cancel",
  type = "danger" // danger, warning, info
}) {
  if (!isOpen) return null;

  const typeConfig = {
    danger: {
      icon: <Trash2 size={24} />,
      color: 'var(--red)',
      bg: 'var(--red-glow)',
      border: 'rgba(239,68,68,0.3)',
      btnClass: 'btn-danger',
      btnStyle: { background: 'var(--red)', color: '#fff', borderColor: 'var(--red)' }
    },
    warning: {
      icon: <AlertTriangle size={24} />,
      color: 'var(--amber)',
      bg: 'var(--amber-glow)',
      border: 'rgba(245,158,11,0.3)',
      btnClass: 'btn-primary',
      btnStyle: {}
    },
    info: {
      icon: <Info size={24} />,
      color: 'var(--blue)',
      bg: 'var(--blue-glow)',
      border: 'rgba(59,130,246,0.3)',
      btnClass: 'btn-primary',
      btnStyle: {}
    }
  };

  const config = typeConfig[type] || typeConfig.info;

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(0,0,0,0.75)',
      backdropFilter: 'blur(6px)',
      zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div className="glass-modal" style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        padding: '32px',
        width: '420px',
        maxWidth: '90vw',
        animation: 'fadeUp 0.2s cubic-bezier(0.4,0,0.2,1)',
        boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Top Glow */}
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: '4px',
          background: `linear-gradient(90deg, transparent, ${config.color}, transparent)`
        }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 12,
            background: config.bg, color: config.color, border: `1px solid ${config.border}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            {config.icon}
          </div>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>{title}</h3>
          </div>
        </div>
        
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 28px 0', lineHeight: 1.6 }}>
          {message}
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <button className="btn btn-outline" onClick={onCancel}>
            {cancelText}
          </button>
          <button className={`btn ${config.btnClass}`} style={config.btnStyle} onClick={onConfirm}>
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
