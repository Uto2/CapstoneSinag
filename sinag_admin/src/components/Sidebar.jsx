import { NavLink } from 'react-router-dom';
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
  CreditCard,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import logo from '../assets/logo-symbol.svg';
import { logoutAdminSession, redirectToLanding } from '../api';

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
      { to: '/billing', icon: <CreditCard size={17} />, label: 'Subscription & Billing' },
      { to: '/health', icon: <Activity size={17} />, label: 'System Status' },
      { to: '/settings', icon: <Settings size={17} />, label: 'Settings' },
    ],
  },
];

function getAdminMeta() {
  const fallbackUsername = localStorage.getItem('sinag_admin_username') || 'School Admin';
  try {
    const token = localStorage.getItem('sinag_admin_token');
    if (!token) return { username: fallbackUsername };
    const claims = jwtDecode(token);
    return {
      username: claims.username || fallbackUsername,
    };
  } catch {
    return { username: fallbackUsername };
  }
}

export default function Sidebar({ isOpen = false, onClose }) {
  const { username } = getAdminMeta();

  async function handleLogout() {
    await logoutAdminSession();
    redirectToLanding();
  }

  return (
    <aside
      className={`sidebar${isOpen ? ' open' : ''}`}
      style={{
        background: 'var(--bg-sidebar)',
        backdropFilter: 'blur(20px)',
        borderRight: '1px solid var(--border)',
      }}
    >
      {/* Brand Header with Animated Floating SINAG Orb */}
      <div className="sidebar-logo">
        <motion.div
          className="brand-orb-badge"
          style={{ width: 38, height: 38 }}
          whileHover={{ scale: 1.08, rotate: 4 }}
          transition={{ type: 'spring', damping: 15 }}
        >
          <img className="sinag-brand-image" src={logo} alt="SINAG" style={{ width: '100%', height: '100%' }} />
        </motion.div>
        <div style={{ minWidth: 0 }}>
          <div className="sidebar-logo-text" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>SINAG</span>
            <span
              style={{
                fontSize: 9.5,
                padding: '2px 7px',
                borderRadius: 999,
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-border)',
                color: 'var(--accent)',
                fontWeight: 700,
                letterSpacing: '0.06em',
              }}
            >
              SCHOOL
            </span>
          </div>
          <div className="sidebar-logo-sub">School Admin Studio</div>
        </div>
        {onClose && (
          <button
            type="button"
            className="topbar-icon-btn sidebar-mobile-close"
            onClick={onClose}
            aria-label="Close navigation sidebar"
          >
            <X size={16} />
          </button>
        )}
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
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.24), rgba(56, 189, 248, 0.14))',
                border: '1px solid var(--accent-border)',
                color: 'var(--accent)',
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
