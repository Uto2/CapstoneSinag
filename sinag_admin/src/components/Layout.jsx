import { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import SinagSolarBackdrop from './SinagSolarBackdrop';

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const isLight = localStorage.getItem('sinag_admin_dark_mode') === 'false';
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  }, []);

  return (
    <div className="app-layout" style={{ position: 'relative', overflow: 'hidden' }}>
      {/* Ambient subtle volumetric solar rays & floating crystal orb watermark */}
      <SinagSolarBackdrop subtle={true} />

      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            zIndex: 95,
          }}
        />
      )}

      <div className="main-content" style={{ position: 'relative', zIndex: 1 }}>
        <Topbar onToggleSidebar={() => setSidebarOpen((v) => !v)} />
        <main className="page-body page-container">{children}</main>
      </div>
    </div>
  );
}
