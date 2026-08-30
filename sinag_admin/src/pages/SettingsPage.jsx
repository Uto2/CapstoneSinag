import Layout from '../components/Layout';
import { useState } from 'react';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const username = localStorage.getItem('sinag_admin_username') || 'admin_root';
  const [saving, setSaving] = useState(false);
  
  // Local states for settings
  const [email, setEmail] = useState(localStorage.getItem('sinag_admin_email') || `${username}@sinag.edu.ph`);
  const [darkMode, setDarkMode] = useState(localStorage.getItem('sinag_admin_dark_mode') !== 'false');
  const [alerts, setAlerts] = useState(localStorage.getItem('sinag_admin_alerts') !== 'false');

  function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setTimeout(() => {
      localStorage.setItem('sinag_admin_email', email);
      localStorage.setItem('sinag_admin_dark_mode', darkMode.toString());
      localStorage.setItem('sinag_admin_alerts', alerts.toString());
      setSaving(false);
      toast.success('Settings saved successfully!');
    }, 800);
  }

  return (
    <Layout>
      <div className="page-header" style={{ marginBottom: 30 }}>
        <h1 className="page-title">Admin Settings</h1>
        <p className="page-subtitle">Manage your account and platform preferences.</p>
      </div>

      <div className="section-card" style={{ maxWidth: 600 }}>
        <form onSubmit={handleSave}>
          <div className="section-title">Profile Information</div>
          <div className="form-group" style={{ marginTop: 15 }}>
            <label className="form-label">Username</label>
            <input className="form-input" value={username} disabled />
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 5 }}>Username cannot be changed.</p>
          </div>
          
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input className="form-input" value={email} onChange={e => setEmail(e.target.value)} />
          </div>

          <div className="section-title" style={{ marginTop: 30, marginBottom: 15 }}>Preferences</div>
          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={darkMode} onChange={e => setDarkMode(e.target.checked)} />
              <span>Enable Dark Mode (Default)</span>
            </label>
          </div>
          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={alerts} onChange={e => setAlerts(e.target.checked)} />
              <span>Receive email alerts for Urgent AI Reviews</span>
            </label>
          </div>

          <div style={{ marginTop: 30, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : '💾 Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
