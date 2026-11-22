import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import '../../sinag_shared/schoolForms.css';
import App from './App.jsx';

// Sync initial Dark/Light theme seamlessly with the unified SINAG landing portal (/)
try {
  const unifiedTheme = localStorage.getItem('sinag_appadmin_theme');
  let resolvedTheme = 'dark';
  if (unifiedTheme === 'light' || unifiedTheme === 'dark') {
    resolvedTheme = unifiedTheme;
  } else if (localStorage.getItem('sinag_admin_dark_mode') === 'false') {
    resolvedTheme = 'light';
  }
  document.documentElement.dataset.theme = resolvedTheme;
  localStorage.setItem('sinag_appadmin_theme', resolvedTheme);
  localStorage.setItem('sinag_admin_dark_mode', String(resolvedTheme === 'dark'));
} catch {
  document.documentElement.dataset.theme = 'dark';
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
