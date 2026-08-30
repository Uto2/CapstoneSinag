import Layout from '../components/Layout';
import { useState } from 'react';
import { User, Shield, BrainCircuit, Database, Save, Key, Server, Cpu } from 'lucide-react';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const username = localStorage.getItem('sinag_admin_username') || 'admin_root';
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('general');
  
  // Local states for settings
  const [email, setEmail] = useState(localStorage.getItem('sinag_admin_email') || `${username}@sinag.edu.ph`);
  const [darkMode, setDarkMode] = useState(localStorage.getItem('sinag_admin_dark_mode') !== 'false');
  const [alerts, setAlerts] = useState(localStorage.getItem('sinag_admin_alerts') !== 'false');
  const [aiModel, setAiModel] = useState('gpt-4o');
  const [temperature, setTemperature] = useState('0.7');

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

  const tabs = [
    { id: 'general', label: 'General', icon: <User size={16} /> },
    { id: 'ai', label: 'AI Engine', icon: <BrainCircuit size={16} /> },
    { id: 'database', label: 'Database & Storage', icon: <Database size={16} /> },
    { id: 'security', label: 'Security', icon: <Shield size={16} /> },
  ];

  return (
    <Layout>
      <div className="page-header" style={{ marginBottom: 30 }}>
        <h1 className="page-title">Platform Settings</h1>
        <p className="page-subtitle">Configure system parameters, AI models, and access controls.</p>
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        
        {/* Sidebar Tabs */}
        <div style={{ width: 220, display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
              borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600,
              background: activeTab === t.id ? 'var(--blue-glow)' : 'transparent',
              color: activeTab === t.id ? 'var(--blue)' : 'var(--text-secondary)',
              transition: 'all 0.15s'
            }}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div style={{ flex: 1, minWidth: 320, maxWidth: 800 }}>
          <div className="section-card">
            <form onSubmit={handleSave}>
              
              {activeTab === 'general' && (
                <div className="page-fade-in">
                  <div className="section-title" style={{ marginBottom: 20 }}>Profile Information</div>
                  <div className="form-group">
                    <label className="form-label">Admin Username</label>
                    <input className="form-input" value={username} disabled style={{ opacity: 0.7, cursor: 'not-allowed' }} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Contact Email</label>
                    <input className="form-input" value={email} onChange={e => setEmail(e.target.value)} />
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>System alerts will be sent to this address.</p>
                  </div>
                  
                  <div className="section-title" style={{ marginTop: 32, marginBottom: 20 }}>Preferences</div>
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
                </div>
              )}

              {activeTab === 'ai' && (
                <div className="page-fade-in">
                  <div className="section-title" style={{ marginBottom: 20 }}>AI Model Configuration</div>
                  <div className="form-group">
                    <label className="form-label">Primary LLM Provider</label>
                    <select className="form-input" value={aiModel} onChange={e => setAiModel(e.target.value)}>
                      <option value="gpt-4o">OpenAI (GPT-4o)</option>
                      <option value="claude-3.5-sonnet">Anthropic (Claude 3.5 Sonnet)</option>
                      <option value="gemini-1.5-pro">Google (Gemini 1.5 Pro)</option>
                      <option value="llama-3">Meta (Llama 3 70B - Self Hosted)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Model Temperature ({temperature})</label>
                    <input type="range" min="0" max="1" step="0.1" value={temperature} onChange={e => setTemperature(e.target.value)} style={{ width: '100%', marginTop: 8 }} />
                    <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>Higher values make output more creative. Recommended: 0.7</p>
                  </div>
                  <div className="form-group" style={{ marginTop: 24 }}>
                    <label className="form-label">Max Token Limit</label>
                    <input className="form-input" type="number" defaultValue={2048} />
                  </div>
                  <div className="form-group">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                      <input type="checkbox" defaultChecked />
                      <span>Enable strict JSON enforcement for AI tool calls</span>
                    </label>
                  </div>
                </div>
              )}

              {activeTab === 'database' && (
                <div className="page-fade-in">
                  <div className="section-title" style={{ marginBottom: 20 }}>Database & Infrastructure</div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
                    <div style={{ padding: 16, background: 'var(--bg-darker)', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--cyan)', fontWeight: 600, marginBottom: 4 }}><Server size={14} /> PostgreSQL</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Main RDB · Connected</div>
                    </div>
                    <div style={{ padding: 16, background: 'var(--bg-darker)', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--purple)', fontWeight: 600, marginBottom: 4 }}><Database size={14} /> pgvector</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Vector Store · 1.2M Embeddings</div>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Automated Backup Schedule</label>
                    <select className="form-input" defaultValue="daily">
                      <option value="daily">Daily at 02:00 UTC</option>
                      <option value="weekly">Weekly on Sunday</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  
                  <button type="button" className="btn btn-outline" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Cpu size={14} /> Run Manual Garbage Collection
                  </button>
                </div>
              )}

              {activeTab === 'security' && (
                <div className="page-fade-in">
                  <div className="section-title" style={{ marginBottom: 20 }}>Security Settings</div>
                  <div className="form-group">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                      <input type="checkbox" defaultChecked />
                      <span>Require Two-Factor Authentication (2FA) for all Admin accounts</span>
                    </label>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Session Timeout</label>
                    <select className="form-input" defaultValue="24h">
                      <option value="1h">1 Hour</option>
                      <option value="8h">8 Hours</option>
                      <option value="24h">24 Hours</option>
                      <option value="7d">7 Days</option>
                    </select>
                  </div>
                  <div className="section-title" style={{ marginTop: 32, marginBottom: 16 }}>API Keys</div>
                  <div style={{ padding: 16, background: 'var(--bg-darker)', border: '1px solid var(--border)', borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>Production API Key</div>
                      <div style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>sk_prod_*********************8a9b</div>
                    </div>
                    <button type="button" className="btn btn-outline btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Key size={14} /> Rotate</button>
                  </div>
                </div>
              )}

              {/* Form Actions */}
              <div style={{ marginTop: 32, paddingTop: 20, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px' }}>
                  <Save size={16} /> {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
              
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
