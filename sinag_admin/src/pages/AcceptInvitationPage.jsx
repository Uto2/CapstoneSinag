import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
export default function AcceptInvitationPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [invitation, setInvitation] = useState(null), [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    api.post('/api/v1/admin/invitations/accept/', { token, preview: true }).then(({ data }) => setInvitation(data))
      .catch(err => setError(err.response?.data?.error || 'Unable to load invitation.'));
  }, [token]);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const { data } = await api.post('/api/v1/admin/invitations/accept/', { ...Object.fromEntries(new FormData(event.currentTarget)), token });
      localStorage.setItem('sinag_admin_token', data.access);
      localStorage.setItem('sinag_admin_refresh_token', data.refresh);
      localStorage.setItem('sinag_admin_username', invitation.email);
      window.history.replaceState(null, '', window.location.pathname);
      navigate('/dashboard', { replace: true });
    } catch (err) { setError(err.response?.data?.error || 'Unable to create account.'); }
    finally { setBusy(false); }
  }
  return <main className="section-card" style={{ maxWidth: 520, margin: '60px auto', padding: 32 }}><h1>Set Up School Admin Account</h1>
    {invitation ? <>
      <p>School: <strong>{invitation.school}</strong></p><p>Email: <strong>{invitation.email}</strong></p>
      <form onSubmit={submit}>
        {[['school_code','School code'],['region','Region'],['password','Password'],['confirm_password','Confirm password']].map(([name,label]) => <div className="form-group" key={name}><label className="form-label" htmlFor={name}>{label}</label><input className="form-input" id={name} name={name} type={name.includes('password') ? 'password' : 'text'} autoComplete={name.includes('password') ? 'new-password' : 'off'} maxLength={name === 'school_code' ? 10 : name === 'region' ? 100 : undefined} required /></div>)}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Activating...' : 'Activate Admin Account'}</button>
      </form></> : !error && <p>Checking invitation...</p>}
    {error && <p role="alert">{error}</p>}
  </main>;
}
