import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderPen, Settings, LogOut, Search, Sun, Moon, X, Menu } from 'lucide-react';
import api, { logoutAdminSession, redirectToLanding } from '../api';

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function GlobalSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const debouncedQuery = useDebounce(query, 260);

  useEffect(() => {
    function handler(e) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        inputRef.current &&
        !inputRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    function handler(e) {
      if (
        (e.ctrlKey && e.key.toLowerCase() === 'k') ||
        (e.key === '/' &&
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'TEXTAREA' &&
          document.activeElement?.tagName !== 'SELECT')
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.trim().length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const q = encodeURIComponent(debouncedQuery.trim());
    Promise.allSettled([
      api.get(`/api/v1/admin/users/?search=${q}`),
      api.get(`/api/v1/admin/problems/?search=${q}`),
    ])
      .then(([usersRes, problemsRes]) => {
        setResults({
          users: usersRes.status === 'fulfilled' ? (usersRes.value.data || []).slice(0, 5) : [],
          problems: problemsRes.status === 'fulfilled' ? (problemsRes.value.data || []).slice(0, 5) : [],
        });
      })
      .finally(() => setLoading(false));
  }, [debouncedQuery]);

  function go(path) {
    navigate(path);
    setOpen(false);
    setQuery('');
    setResults(null);
  }

  const hasResults = results && results.users.length + results.problems.length > 0;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 9,
          background: 'var(--bg-darker)',
          border: `1px solid ${open ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: 'var(--radius)',
          padding: '0 12px',
          transition: 'border-color 0.16s, box-shadow 0.16s',
          boxShadow: open ? '0 0 0 3px var(--accent-soft)' : 'none',
        }}
      >
        <Search size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search students, teachers, or questions..."
          aria-label="Global search"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            fontSize: 13,
            padding: '8px 0',
          }}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults(null);
              inputRef.current?.focus();
            }}
            style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}
            title="Clear search"
          >
            <X size={14} />
          </button>
        ) : (
          <kbd
            className="search-kbd-hint"
            style={{
              fontSize: 10.5,
              fontWeight: 600,
              color: 'var(--text-muted)',
              background: 'var(--bg-card)',
              padding: '2px 6px',
              borderRadius: 5,
              border: '1px solid var(--border)',
              flexShrink: 0,
            }}
          >
            Ctrl K
          </kbd>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div
          ref={dropdownRef}
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            right: 0,
            background: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lg)',
            zIndex: 250,
            overflow: 'hidden',
            maxHeight: 420,
            overflowY: 'auto',
          }}
        >
          {loading && (
            <div
              style={{
                padding: '20px',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <span className="spinner" />
              <span>Searching directory &amp; question bank...</span>
            </div>
          )}

          {!loading && !hasResults && results && (
            <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
              No matching records for <strong style={{ color: 'var(--text-primary)' }}>"{query}"</strong>
            </div>
          )}

          {!loading && hasResults && (
            <>
              {results.users.length > 0 && (
                <div>
                  <div
                    style={{
                      padding: '10px 14px 4px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                    }}
                  >
                    Accounts ({results.users.length})
                  </div>
                  {results.users.map((u) => {
                    const initials =
                      u.full_name
                        ?.split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase() || '?';
                    const isStudent = u.role === 'student';
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => go(`/users/${u.id}/view`)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '9px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          transition: 'background 0.12s',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 7,
                            background: isStudent ? 'var(--blue-glow)' : 'var(--green-glow)',
                            color: isStudent ? 'var(--blue)' : 'var(--green)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {initials}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: 13,
                              color: 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {u.full_name}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            @{u.username} · <span style={{ textTransform: 'capitalize' }}>{u.role}</span>
                          </div>
                        </div>
                        <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>Open →</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {results.problems.length > 0 && (
                <div style={{ borderTop: results.users.length > 0 ? '1px solid var(--border)' : 'none' }}>
                  <div
                    style={{
                      padding: '10px 14px 4px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                    }}
                  >
                    Question Bank ({results.problems.length})
                  </div>
                  {results.problems.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => go(`/questions/${p.id}/view`)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '9px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        transition: 'background 0.12s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 7,
                          background: 'var(--purple-glow)',
                          color: 'var(--purple)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <FolderPen size={14} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: 13,
                            color: 'var(--text-primary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {p.text}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {p.skill_name || 'Curriculum Skill'} · {p.steps?.length || 0} steps
                        </div>
                      </div>
                      <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>Open →</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function Topbar({ onToggleSidebar }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    try {
      const unified = localStorage.getItem('sinag_appadmin_theme');
      if (unified === 'light' || unified === 'dark') return unified === 'dark';
      return localStorage.getItem('sinag_admin_dark_mode') !== 'false';
    } catch {
      return true;
    }
  });
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const [username, setUsername] = useState(
    () => localStorage.getItem('sinag_admin_display_name') || localStorage.getItem('sinag_admin_username') || 'School Admin'
  );

  useEffect(() => {
    const syncName = () => {
      setUsername(
        localStorage.getItem('sinag_admin_display_name') || localStorage.getItem('sinag_admin_username') || 'School Admin'
      );
    };
    window.addEventListener('sinag-profile-updated', syncName);
    return () => window.removeEventListener('sinag-profile-updated', syncName);
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function toggleTheme() {
    const nextDark = !isDark;
    const nextTheme = nextDark ? 'dark' : 'light';
    setIsDark(nextDark);
    try {
      localStorage.setItem('sinag_admin_dark_mode', String(nextDark));
      localStorage.setItem('sinag_appadmin_theme', nextTheme);
    } catch {
      /* Ignore storage restrictions */
    }
    document.documentElement.dataset.theme = nextTheme;
  }

  async function handleLogout() {
    await logoutAdminSession();
    redirectToLanding();
  }

  return (
    <header
      className="topbar"
      style={{
        background: 'var(--glass-surface)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
    >
      {onToggleSidebar && (
        <button
          type="button"
          className="topbar-icon-btn mobile-menu-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation sidebar"
          style={{ display: 'none' }}
        >
          <Menu size={18} />
        </button>
      )}

      <div className="topbar-search">
        <GlobalSearch />
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="topbar-theme-btn"
          onClick={toggleTheme}
          title={isDark ? 'Switch to Light Studio theme' : 'Switch to Dark Obsidian theme'}
          aria-label="Toggle color theme"
        >
          {isDark ? <Sun size={15} /> : <Moon size={15} />}
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>

        <div style={{ position: 'relative' }} ref={menuRef}>
          <button
            type="button"
            className="topbar-avatar"
            title={`Signed in as ${username}`}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {username[0]?.toUpperCase() || 'A'}
          </button>

          {menuOpen && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: 210,
                background: 'var(--bg-card)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-lg)',
                zIndex: 120,
                padding: '6px',
              }}
            >
              <div
                style={{
                  padding: '8px 10px',
                  borderBottom: '1px solid var(--border)',
                  marginBottom: 4,
                }}
              >
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>Signed in as</div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {username}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('/settings');
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '8px 10px',
                  borderRadius: 7,
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <Settings size={14} /> Portal Settings
              </button>
              <button
                type="button"
                onClick={handleLogout}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '8px 10px',
                  borderRadius: 7,
                  color: 'var(--red)',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--red-glow)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <LogOut size={14} /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
