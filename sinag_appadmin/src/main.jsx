import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { jwtDecode } from 'jwt-decode';
import './style.css';
const tokenKey = 'sinag_appadmin_token';
const base = import.meta.env.VITE_API_BASE_URL || '';
function savedSession() {
  try {
    const token = sessionStorage.getItem(tokenKey);
    const claims = jwtDecode(token);
    if (claims.is_superuser && claims.exp * 1000 > Date.now()) return token;
  } catch { /* No usable App Admin session. */ }
  sessionStorage.removeItem(tokenKey);
  return null;
}
function App() {
  const [token, setToken] = useState(savedSession);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  function logout() { sessionStorage.removeItem(tokenKey); setToken(null); setMessage(''); setError(''); }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(base + (token ? '/api/v1/admin/invitations/' : '/api/v1/auth/app-admin/login/'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(token ? { ...fields, email_confirmed: fields.email_confirmed === 'on' } : fields)
      });
      const data = await response.json();
      if (!response.ok) {
        if (token && response.status === 401) logout();
        throw new Error(data.error || data.detail || 'Request failed. Please try again.');
      }
      if (token) setMessage(data.message);
      else {
        if (!jwtDecode(data.access).is_superuser) throw new Error('An App Admin account is required.');
        sessionStorage.setItem(tokenKey, data.access); setToken(data.access);
      }
    } catch (err) { setError(err.message || 'Unable to connect to the server.'); }
    finally { setBusy(false); }
  }
  return <div className="shell"><header><a className="brand" href="/">SINAG <span>APP ADMIN</span></a>{token && <button className="secondary" onClick={logout} disabled={busy}>Sign out</button>}</header>
    <main><section className="intro"><span className="eyebrow">PLATFORM MANAGEMENT</span><h1>{token ? 'Welcome schools to SINAG.' : 'App Admin sign in'}</h1>
      <p>{token ? 'Register a school and invite its School Admin. They will manage their teachers and students in the School Admin web app.' : 'Sign in with your App Admin account to register schools and send School Admin invitations.'}</p>
      <div className="steps"><p><b>01</b> Confirm school details and official email</p><p><b>02</b> Send a single-use invitation</p><p><b>03</b> School Admin sets up their account</p></div></section>
    <section className="card"><h2>{token ? 'Invite a School Admin' : 'App Admin account'}</h2><p>{token ? 'The invitation expires in 48 hours. A replacement invalidates the earlier link for the same school and email.' : 'This login is for App Admins only. School Admins sign in through their separate web app.'}</p>
      <form key={token ? 'invite' : 'login'} onSubmit={submit}>
        {(token ? [['school_name','School name'],['school_code','School code'],['region','Region'],['email','Official school email']] : [['username','Email or username'],['password','Password']]).map(([name,label]) => <label key={name}>{label}<input name={name} required type={name === 'password' ? 'password' : name === 'email' ? 'email' : 'text'} autoComplete={name === 'password' ? 'current-password' : name === 'username' ? 'username' : 'off'} maxLength={name === 'school_code' ? 10 : name === 'region' ? 100 : name === 'school_name' ? 150 : undefined} /></label>)}
        {token && <label className="check"><input name="email_confirmed" type="checkbox" required /> I have confirmed this is the official school email.</label>}
        {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
        <button disabled={busy}>{busy ? 'Please wait...' : token ? 'Send School Admin Invitation' : 'Sign in'}</button>
      </form>
    </section></main><footer>SINAG ? App Admin Portal</footer></div>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
