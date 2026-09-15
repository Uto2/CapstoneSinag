import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
export default function AcceptInvitationPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [invitation, setInvitation] = useState(null), [error, setError] = useState('');
  const [done, setDone] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => {
    api.post('/api/v1/admin/invitations/accept/', { token, preview: true }).then(({ data }) => setInvitation(data))
      .catch(err => setError(err.response?.data?.error || 'Unable to load invitation.'));
  }, [token]);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api.post('/api/v1/admin/invitations/accept/', { ...Object.fromEntries(new FormData(event.currentTarget)), token });
      setDone(true); window.history.replaceState(null, '', window.location.pathname);
    } catch (err) { setError(err.response?.data?.error || 'Unable to create account.'); }
    finally { setBusy(false); }
  }
  return <main className="section-card" style={{ maxWidth: 520, margin: '60px auto', padding: 32 }}><h1>Set Up School Admin Account</h1>
    {done ? <p>Your account is ready. <Link to="/login">Sign in with your email and chosen password.</Link></p> : invitation ? <>
      <p>School: <strong>{invitation.school}</strong></p><p>Email: <strong>{invitation.email}</strong></p>
      <form onSubmit={submit}>
        {[['first_name','First name'],['last_name','Last name'],['password','Password'],['confirm_password','Confirm password']].map(([name,label]) => <div className="form-group" key={name}><label className="form-label" htmlFor={name}>{label}</label><input className="form-input" id={name} name={name} type={name.includes('password') ? 'password' : 'text'} autoComplete={name.includes('password') ? 'new-password' : name === 'first_name' ? 'given-name' : 'family-name'} required /></div>)}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating...' : 'Create Admin Account'}</button>
      </form></> : !error && <p>Checking invitation...</p>}
    {error && <p role="alert">{error}</p>}
  </main>;
}
