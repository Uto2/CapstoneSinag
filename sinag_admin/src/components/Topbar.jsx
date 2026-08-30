import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Book, FolderPen, Bell, Settings, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api';

/* ── Debounce helper ── */
function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/* ── Global Search Dropdown ── */
function GlobalSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const debouncedQuery = useDebounce(query, 280);

  /* Close on outside click */
  useEffect(() => {
    function handler(e) {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target) &&
        inputRef.current && !inputRef.current.contains(e.target)
      ) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  /* Keyboard shortcut: Ctrl+K or / */
  useEffect(() => {
    function handler(e) {
      if ((e.ctrlKey && e.key === 'k') || (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA')) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === 'Escape') { setOpen(false); setQuery(''); }
    }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  /* Search when debounced query changes */
  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const q = encodeURIComponent(debouncedQuery);
    Promise.allSettled([
      api.get(`/api/v1/admin/users/?search=${q}`),
      api.get(`/api/v1/admin/classes/?search=${q}`),
      api.get(`/api/v1/admin/problems/?search=${q}`),
    ]).then(([usersRes, classesRes, problemsRes]) => {
      setResults({
        users:    usersRes.status    === 'fulfilled' ? (usersRes.value.data    || []).slice(0, 4) : [],
        classes:  classesRes.status  === 'fulfilled' ? (classesRes.value.data  || []).slice(0, 4) : [],
        problems: problemsRes.status === 'fulfilled' ? (problemsRes.value.data || []).slice(0, 4) : [],
      });
    }).finally(() => setLoading(false));
  }, [debouncedQuery]);

  function go(path) {
    navigate(path);
    setOpen(false);
    setQuery('');
    setResults(null);
  }

  const hasResults = results && (results.users.length + results.classes.length + results.problems.length) > 0;

  return (
    <div style={{ position: 'relative', flex: 1, maxWidth: 480 }}>
      {/* Input */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        background: 'var(--bg-darker, #0a0d14)', border: `1px solid ${open ? 'var(--blue)' : 'var(--border)'}`,
        borderRadius: 10, padding: '0 12px', transition: 'border-color 0.2s',
      }}>
        <span style={{ color: 'var(--text-muted)', fontSize: 14, flexShrink: 0 }}>
          {loading ? '' : ''}
        </span>
        <input
          ref={inputRef}
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Search users, classes, problems… (Ctrl+K)"
          style={{
            flex: 1, background: 'transparent', border: 'none', outline: 'none',
            color: 'var(--text-primary)', fontSize: 13, padding: '9px 0',
            fontFamily: 'inherit',
          }}
        />
        {query && (
          <button onClick={() => { setQuery(''); setResults(null); inputRef.current?.focus(); }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 16, padding: 0, lineHeight: 1 }}>
            ×
          </button>
        )}
        <kbd style={{
          fontSize: 10, color: 'var(--text-muted)', background: 'var(--border)',
          padding: '2px 6px', borderRadius: 5, fontFamily: 'inherit', flexShrink: 0,
          border: '1px solid rgba(255,255,255,0.07)',
        }}>Ctrl+K</kbd>
      </div>

      {/* Dropdown */}
      {open && query.length >= 2 && (
        <div ref={dropdownRef} style={{
          position: 'absolute', top: 'calc(100% + 8px)', left: 0, right: 0,
          background: 'var(--bg-card)', border: '1px solid var(--border)',
          borderRadius: 14, boxShadow: '0 16px 48px rgba(0,0,0,0.6)',
          zIndex: 200, overflow: 'hidden', maxHeight: 420, overflowY: 'auto',
        }}>
          {loading && (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <span style={{ width: 16, height: 16, border: '2px solid var(--border)', borderTopColor: 'var(--blue)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} />
              Searching…
            </div>
          )}

          {!loading && !hasResults && results && (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No results found for <strong style={{ color: 'var(--text-secondary)' }}>"{query}"</strong>
            </div>
          )}

          {!loading && hasResults && (
            <>
              {/* Users */}
              {results.users.length > 0 && (
                <div>
                  <div style={{ padding: '10px 16px 4px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    👤 Users ({results.users.length})
                  </div>
                  {results.users.map(u => {
                    const initials = u.full_name?.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() || '?';
                    const roleColor = u.role === 'student' ? '#3b82f6' : '#22c55e';
                    return (
                      <button key={u.id} onClick={() => go(`/users/${u.id}/view`)}
                        style={{
                          width: '100%', textAlign: 'left', padding: '10px 16px',
                          background: 'transparent', border: 'none', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: 12, transition: 'background 0.1s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card-hover, rgba(255,255,255,0.04))'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <div style={{ width: 30, height: 30, borderRadius: '50%', background: `${roleColor}22`, border: `1.5px solid ${roleColor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: roleColor, flexShrink: 0 }}>{initials}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.full_name}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>@{u.username} · {u.role}</div>
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }}>View →</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Classes */}
              {results.classes.length > 0 && (
                <div style={{ borderTop: results.users.length > 0 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ padding: '10px 16px 4px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Book size={12} /> Classes ({results.classes.length})
                  </div>
                  {results.classes.map(c => (
                    <button key={c.id} onClick={() => go('/classes')}
                      style={{
                        width: '100%', textAlign: 'left', padding: '10px 16px',
                        background: 'transparent', border: 'none', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 12, transition: 'background 0.1s',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card-hover, rgba(255,255,255,0.04))'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={{ width: 30, height: 30, borderRadius: 8, background: 'rgba(34,211,238,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cyan)', flexShrink: 0 }}><Book size={14} /></div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>{c.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Grade {c.grade_level} · {c.invite_code}</div>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }}>Open →</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Problems */}
              {results.problems.length > 0 && (
                <div style={{ borderTop: (results.users.length + results.classes.length) > 0 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ padding: '10px 16px 4px', fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FolderPen size={12} /> Problems ({results.problems.length})
                  </div>
                  {results.problems.map(p => (
                    <button key={p.id} onClick={() => go(`/questions/${p.id}/view`)}
                      style={{
                        width: '100%', textAlign: 'left', padding: '10px 16px',
                        background: 'transparent', border: 'none', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: 12, transition: 'background 0.1s',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card-hover, rgba(255,255,255,0.04))'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={{ width: 30, height: 30, borderRadius: 8, background: 'rgba(99,102,241,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--purple)', flexShrink: 0 }}><FolderPen size={14} /></div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.text?.slice(0, 70)}{p.text?.length > 70 ? '…' : ''}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.skill_name || 'Unknown skill'} · {p.steps?.length || 0} steps</div>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }}>View →</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Footer hint */}
              <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: 16, fontSize: 11, color: 'var(--text-muted)' }}>
                <span>↵ to select</span>
                <span>Esc to close</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function Topbar({ title }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const username = localStorage.getItem('sinag_admin_username') || 'admin_root';

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuRef]);

  function handleLogout() {
    localStorage.removeItem('sinag_admin_token');
    localStorage.removeItem('sinag_admin_username');
    navigate('/login');
  }

  return (
    <header className="topbar">
      <span className="topbar-brand">SINAG Admin</span>

      {/* Global search */}
      <div className="topbar-search" style={{ flex: 1, maxWidth: 480, padding: 0, background: 'transparent', border: 'none' }}>
        <GlobalSearch />
      </div>

      <div className="topbar-actions">
        <button className="topbar-icon-btn" title="Notifications" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => toast('No new notifications.', {
          style: { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 14 },
          duration: 3000,
        })}><Bell size={18} /></button>

        <div style={{ position: 'relative' }} ref={menuRef}>
          <div className="topbar-avatar" title={`Logged in as ${username}`} onClick={() => setMenuOpen(!menuOpen)} style={{ cursor: 'pointer' }}>
            {username[0]?.toUpperCase()}
          </div>

          {menuOpen && (
            <div style={{
              position: 'absolute', top: 45, right: 0, width: 200,
              background: 'var(--bg-card)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius)', boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
              zIndex: 50, padding: '8px 0'
            }}>
              <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--border)', marginBottom: 8 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Signed in as</div>
                <div style={{ fontWeight: 600 }}>{username}</div>
              </div>
              <button
                onClick={() => { setMenuOpen(false); navigate('/settings'); }}
                style={{ width: '100%', textAlign: 'left', padding: '8px 16px', background: 'transparent', color: 'var(--text-primary)', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card-hover)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <Settings size={14} /> Settings
              </button>
              <button
                onClick={handleLogout}
                style={{ width: '100%', textAlign: 'left', padding: '8px 16px', background: 'transparent', color: 'var(--red)', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card-hover)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <LogOut size={14} /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
