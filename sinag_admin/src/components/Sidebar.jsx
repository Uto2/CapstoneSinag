import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LineChart, Users, Library, Database, FolderPen, Sparkles, Activity, LogOut } from 'lucide-react';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', icon: <LayoutDashboard size={18} />, label: 'Dashboard' },
      { to: '/analytics', icon: <LineChart size={18} />, label: 'BKT Analytics' },
    ]
  },
  {
    label: 'Management',
    items: [
      { to: '/users',      icon: <Users size={18} />, label: 'Manage Users' },
      { to: '/classes',    icon: <Library size={18} />, label: 'Classes & Sections' },
      { to: '/curriculum', icon: <Database size={18} />, label: 'Curriculum Base' },
      { to: '/questions',  icon: <FolderPen size={18} />, label: 'Question Bank' },
    ]
  },
  {
    label: 'System',
    items: [
      { to: '/review', icon: <Sparkles size={18} />, label: 'AI Review Queue' },
      { to: '/health', icon: <Activity size={18} />, label: 'System Health' },
    ]
  },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const username = localStorage.getItem('sinag_admin_username') || 'admin_root';

  function handleLogout() {
    localStorage.removeItem('sinag_admin_token');
    localStorage.removeItem('sinag_admin_username');
    navigate('/login');
  }

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="sidebar-logo">
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: 'linear-gradient(135deg, #3b82f6 0%, #6366f1 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 17, fontWeight: 900, color: '#fff',
          boxShadow: '0 4px 14px rgba(99,102,241,0.4)',
        }}>S</div>
        <div>
          <div className="sidebar-logo-text">SINAG</div>
          <div className="sidebar-logo-sub">Admin Console</div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav" style={{ flex: 1, overflowY: 'auto' }}>
        {NAV_GROUPS.map((group, gi) => (
          <div key={gi} style={{ marginBottom: gi < NAV_GROUPS.length - 1 ? 6 : 0 }}>
            <div style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
              color: 'var(--text-muted)', textTransform: 'uppercase',
              padding: '10px 16px 4px',
            }}>{group.label}</div>
            {group.items.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <span style={{
                  width: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  opacity: 0.85,
                }}>{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="sidebar-footer">
        <div className="sidebar-user" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="sidebar-avatar"
              style={{ background: 'linear-gradient(135deg, #3b82f6, #6366f1)', fontWeight: 800 }}>
              {username[0]?.toUpperCase()}
            </div>
            <div>
              <div className="sidebar-user-name">{username}</div>
              <div className="sidebar-user-role">
                <span className="status-dot" />Superuser
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout} title="Sign out"
            style={{
              background: 'rgba(239,68,68,0.1)', color: 'var(--red)',
              border: '1px solid rgba(239,68,68,0.2)', padding: '6px', borderRadius: 8,
              cursor: 'pointer', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.2)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(239,68,68,0.1)'}
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
