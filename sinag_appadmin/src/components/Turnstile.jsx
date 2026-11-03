import { useEffect, useRef, useState } from 'react';
export const turnstileEnabled = import.meta.env.VITE_TURNSTILE_ENABLED === 'true';
let loading;
function loadWidget() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const timer = setTimeout(() => fail(), 15000);
    function fail() { clearTimeout(timer); script.remove(); loading = null; reject(new Error('load')); }
    script.onerror = fail;
    script.onload = () => { clearTimeout(timer); if (window.turnstile) resolve(window.turnstile); else fail(); };
    document.head.appendChild(script);
  });
  return loading;
}
export default function Turnstile({ onToken, reset }) {
  const host = useRef(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!turnstileEnabled) return;
    let active = true, id, api;
    onToken('');
    const key = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    setError('');
    if (!key) { setError('Security verification is not configured. Contact your administrator.'); return; }
    loadWidget().then(value => {
      if (!active) return;
      api = value;
      id = api.render(host.current, {
        sitekey: key, action: 'admin_login', theme: 'auto', size: 'flexible',
        'response-field': false,
        callback: token => { if (active) { onToken(token); setError(''); } },
        'expired-callback': () => { if (active) { onToken(''); setError('Verification expired. Please retry.'); } },
        'error-callback': () => { if (active) { onToken(''); setError('Verification failed. Check your connection and retry.'); } },
      });
    }).catch(() => { if (active) setError('Could not load security verification. Check your connection and retry.'); });
    return () => { active = false; if (id !== undefined) api.remove(id); };
  }, [onToken, reset, retry]);
  if (!turnstileEnabled) return null;
  return <div style={{ margin: '16px 0', minHeight: 65 }}>
    <div ref={host} />
    {error && <div role="alert"><p>{error}</p><button type="button" onClick={() => setRetry(n => n + 1)}>Retry verification</button></div>}
  </div>;
}
