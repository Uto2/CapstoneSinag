import { NavLink, useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import { motion } from 'motion/react';
import {
  LayoutDashboard,
  LineChart,
  Users,
  Database,
  FolderPen,
  Activity,
  LogOut,
  BookOpen,
  Settings,
  School,
  Sparkles,
} from 'lucide-react';
import logo from '../assets/logo-symbol.svg';
import { logoutAdminSession } from '../api';

const NAV_GROUPS = [
  {
    label: 'Insights',
    items: [
      { to: '/dashboard', icon: <LayoutDashboard size={17} />, label: 'Overview' },
      { to: '/analytics', icon: <LineChart size={17} />, label: 'Mastery Analytics' },
    ],
  },
  {
    label: 'School & Content',
    items: [
      { to: '/users', icon: <Users size={17} />, label: 'User Directory' },
      { to: '/skills', icon: <BookOpen size={17} />, label: 'Curriculum Topics' },
      { to: '/questions', icon: <FolderPen size={17} />, label: 'Question Bank' },
      { to: '/curriculum', icon: <Database size={17} />, label: 'RAG Knowledge Base' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/health', icon: <Activity size={17} />, label: 'System Status' },
      { to: '/settings', icon: <Settings size={17} />, label: 'Settings' },
    ],
  },
];

function getAdminMeta() {
  const fallbackUsername = localStorage.getItem('sinag_admin_username') || 'School Admin';
  try {
    const token = localStorage.getItem('sinag_admin_token');
    if (!token) return { username: fallbackUsername, school: 'Assigned School' };
    const claims = jwtDecode(token);
    return {
      username: claims.username || fallbackUsername,
      school: claims.school_name || claims.school_code || 'Assigned School',
    };
  } catch {
    return { username: fallbackUsername, school: 'Assigned School' };
  }
}

export default function Sidebar({ isOpen = false, onClose }) {
  const navigate = useNavigate();
  const { username, school } = getAdminMeta();

  async function handleLogout() {
    await logoutAdminSession();
    navigate('/login');
  }

  return (
    <aside
      className={`sidebar${isOpen ? ' open' : ''}`}
      style={{
        background: 'var(--glass-surface)',
        backdropFilter: 'blur(20px)',
        borderRight: '1px solid var(--border)',
      }}
    >
      {/* Brand Header with Animated Floating SINAG Orb */}
      <div className="sidebar-logo">
        <motion.div
          className="brand-orb-badge"
          style={{ width: 38, height: 38 }}
          whileHover={{ scale: 1.12, rotate: 6 }}
          transition={{ type: 'spring', damping: 15 }}
        >
          <img className="sinag-brand-image" src={logo} alt="SINAG" style={{ width: 28, height: 28 }} />
        </motion.div>
        <div style={{ minWidth: 0 }}>
          <div className="sidebar-logo-text" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>SINAG</span>
            <span
              style={{
                fontSize: 10,
                padding: '2px 6px',
                borderRadius: 4,
                background: 'rgba(56, 189, 248, 0.15)',
                color: 'var(--accent-cyan)',
                fontWeight: 700,
                letterSpacing: '0.04em',
              }}
            >
              STUDIO
            </span>
          </div>
          <div className="sidebar-logo-sub">School Admin Studio</div>
        </div>
      </div>

      {/* School Scope Badge */}
      <div style={{ padding: '12px 14px 4px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 12px',
            borderRadius: 'var(--radius)',
            background: 'var(--bg-darker)',
            border: '1px solid var(--border)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: 'rgba(56, 189, 248, 0.14)',
              color: 'var(--accent-cyan)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <School size={15} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <span className="pulse-indicator" />
              <span>Verified School Tenant</span>
            </div>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--text-primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={school}
            >
              {school}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} style={{ marginBottom: 12 }}>
            <div className="sidebar-group-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {group.label === 'Insights' && <Sparkles size={11} style={{ color: 'var(--accent-amber)' }} />}
              <span>{group.label}</span>
            </div>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => onClose && onClose()}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                style={{ transition: 'all 0.18s ease' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="sidebar-footer">
        <div className="sidebar-user">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              className="sidebar-avatar"
              style={{
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(245, 158, 11, 0.2))',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                color: 'var(--accent-cyan)',
              }}
            >
              {username[0]?.toUpperCase() || 'A'}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="sidebar-user-name" title={username}>
                {username}
              </div>
              <div className="sidebar-user-role">
                <span className="status-dot" />
                <span>School Admin</span>
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="btn-danger"
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
