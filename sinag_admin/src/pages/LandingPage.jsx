import { useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { BrainCircuit, Bot, Gamepad2, Users, Search, BarChart3 } from 'lucide-react';

const FadeInSection = ({ children, delay = 0 }) => {
  const [isVisible, setVisible] = useState(false);
  const domRef = useRef();

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(domRef.current);
        }
      });
    }, { threshold: 0.1 });
    if (domRef.current) observer.observe(domRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={domRef}
      style={{
        opacity: isVisible ? 1 : 0,
        transform: isVisible ? 'none' : 'translateY(24px)',
        transition: `opacity 0.6s ease-out ${delay}s, transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) ${delay}s`,
        height: '100%',
        width: '100%'
      }}
    >
      {children}
    </div>
  );
};

const FEATURES = [
  { icon: <BrainCircuit size={24} />, title: 'Bayesian Knowledge Tracing', desc: 'Real-time mastery tracking using 4-parameter BKT for every student-skill pair.', color: '#3b82f6' },
  { icon: <Bot size={24} />, title: 'Generative AI Hints', desc: 'Google Gemini generates personalized, curriculum-aligned hints on demand.', color: '#6366f1' },
  { icon: <Gamepad2 size={24} />, title: 'Gamification Engine', desc: 'XP, achievements, streaks, and a reward shop to keep students engaged.', color: '#22d3ee' },
  { icon: <Users size={24} />, title: 'Teacher Dashboard', desc: 'Class management, BKT heatmaps, and AI lesson assignment in one place.', color: '#22c55e' },
  { icon: <Search size={24} />, title: 'Human-in-the-Loop AI', desc: 'Every AI-generated problem is reviewed by a teacher before going live.', color: '#f59e0b' },
  { icon: <BarChart3 size={24} />, title: 'Learning Analytics', desc: 'Track individual and class-level mastery trends over time.', color: '#a855f7' },
];

const STATS = [
  { value: '4-param', label: 'BKT Model' },
  { value: 'Gemini', label: 'AI Engine' },
  { value: 'Real-time', label: 'Telemetry' },
  { value: 'Grade 7–10', label: 'Coverage' },
];

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'Gamification', href: '#gamification' },
  { label: 'Analytics', href: '#analytics' },
  { label: 'Remedials', href: '#remedials' },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const navRef = useRef(null);

  // Sticky navbar shadow on scroll
  useEffect(() => {
    function onScroll() {
      if (navRef.current) {
        navRef.current.style.backdropFilter = window.scrollY > 10 ? 'blur(20px)' : 'none';
        navRef.current.style.background = window.scrollY > 10
          ? 'rgba(10,13,20,0.85)'
          : 'transparent';
        navRef.current.style.borderBottomColor = window.scrollY > 10
          ? 'rgba(255,255,255,0.07)'
          : 'transparent';
      }
    }
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function scrollTo(id) {
    const el = document.querySelector(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', fontFamily: 'Inter, sans-serif' }}>

      {/* ── Sticky Navbar ── */}
      <nav ref={navRef} style={{
        position: 'sticky', top: 0, zIndex: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 64px',
        borderBottom: '1px solid transparent',
        transition: 'background 0.3s, backdrop-filter 0.3s, border-color 0.3s',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 9,
            background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 900, color: '#fff', fontSize: 16,
            boxShadow: '0 4px 14px rgba(99,102,241,0.45)',
          }}>S</div>
          <span style={{ fontWeight: 800, fontSize: 18, letterSpacing: '-0.02em' }}>SINAG</span>
        </div>

        {/* Nav links — now scroll to section */}
        <div style={{ display: 'flex', gap: 4 }}>
          {NAV_LINKS.map(l => (
            <button key={l.label} onClick={() => scrollTo(l.href)} style={{
              background: 'transparent', border: 'none', cursor: 'pointer',
              fontSize: 14, color: 'var(--text-secondary)', padding: '7px 16px',
              borderRadius: 8, fontFamily: 'inherit', fontWeight: 500,
              transition: 'all 0.15s',
            }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.background = 'transparent'; }}
            >{l.label}</button>
          ))}
        </div>

        <button onClick={() => navigate('/login')} style={{
          background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
          border: 'none', borderRadius: 10, cursor: 'pointer',
          fontSize: 14, fontWeight: 700, color: '#fff', fontFamily: 'inherit',
          padding: '9px 20px', boxShadow: '0 4px 14px rgba(99,102,241,0.35)',
          transition: 'all 0.2s',
          display: 'flex', alignItems: 'center', gap: 8,
        }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(99,102,241,0.5)'; }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(99,102,241,0.35)'; }}
        >Enter Admin Portal →</button>
      </nav>

      {/* ── Hero ── */}
      <div style={{
        width: '100%',
        background: 'radial-gradient(ellipse at 50% -20%, rgba(59,130,246,0.15) 0%, transparent 60%)',
      }}>
        <div style={{
          maxWidth: 960, margin: '0 auto', padding: '100px 32px 80px',
        }}>
        {/* Status pill */}
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '5px 16px', borderRadius: 99,
          border: '1px solid rgba(34,211,238,0.3)',
          background: 'rgba(34,211,238,0.06)',
          fontSize: 12, color: 'var(--cyan)', fontWeight: 700, marginBottom: 36,
          letterSpacing: '0.06em',
        }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--cyan)', display: 'inline-block', boxShadow: '0 0 8px var(--cyan)', animation: 'pulse 2s ease-in-out infinite' }} />
          ● System v1.0 Online
        </div>

        <h1 style={{ fontSize: 68, fontWeight: 900, lineHeight: 1.05, margin: '0 0 8px', letterSpacing: '-0.03em' }}>
          Welcome to SINAG.
        </h1>
        <h1 style={{
          fontSize: 68, fontWeight: 900, lineHeight: 1.05, margin: '0 0 32px',
          background: 'linear-gradient(135deg, #3b82f6 30%, #6366f1 70%, #a855f7)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          letterSpacing: '-0.03em',
        }}>
          The Future of Math Education.
        </h1>

        <p style={{
          fontSize: 19, color: 'var(--text-secondary)', lineHeight: 1.7,
          marginBottom: 48, maxWidth: 620,
          borderLeft: '3px solid var(--blue)', paddingLeft: 20,
        }}>
          Powered by Bayesian Knowledge Tracing and Generative AI. Monitor student mastery,
          predict learning outcomes, and deploy auto-generated remedial interventions in real-time.
        </p>

        <div style={{ display: 'flex', gap: 14, marginBottom: 72 }}>
          <button onClick={() => navigate('/login')} style={{
            padding: '14px 32px', fontSize: 15, fontWeight: 700,
            background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
            border: 'none', borderRadius: 12, color: '#fff', cursor: 'pointer', fontFamily: 'inherit',
            boxShadow: '0 4px 20px rgba(99,102,241,0.4)', transition: 'all 0.2s',
          }}
            onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 28px rgba(99,102,241,0.55)'; }}
            onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 20px rgba(99,102,241,0.4)'; }}
          >Enter Admin Portal →</button>
          <button onClick={() => scrollTo('#features')} style={{
            padding: '14px 28px', fontSize: 15, fontWeight: 600,
            background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)',
            borderRadius: 12, color: 'var(--text-primary)', cursor: 'pointer', fontFamily: 'inherit',
            transition: 'all 0.2s',
          }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}
          >Explore Features ↓</button>
        </div>

        {/* Stats bar */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1,
          background: 'var(--border)', borderRadius: 16, overflow: 'hidden',
          border: '1px solid var(--border)',
        }}>
          {STATS.map((s, i) => (
            <div key={i} style={{
              background: 'var(--bg-card)', padding: '20px 24px', textAlign: 'center',
            }}>
              <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>{s.value}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, fontWeight: 500 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>
      </div>

      <div id="features" style={{ maxWidth: 1040, margin: '0 auto', padding: '60px 32px 80px' }}>
        <div style={{ textAlign: 'center', marginBottom: 48 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--blue)', textTransform: 'uppercase', marginBottom: 12 }}>Platform Capabilities</div>
          <FadeInSection delay={0.1}>
            <h2 style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1, margin: '0 0 16px', letterSpacing: '-0.02em' }}>Everything you need to teach smarter</h2>
          </FadeInSection>
        </div>
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24,
        }}>
          {FEATURES.map((f, i) => (
            <FadeInSection key={f.title} delay={i * 0.1}>
              <div style={{
                height: '100%',
                background: 'var(--bg-card)', border: '1px solid var(--border)',
                borderRadius: 16, padding: '28px 24px',
                transition: 'all 0.25s', cursor: 'default',
              }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = f.color + '66';
                  e.currentTarget.style.transform = 'translateY(-4px)';
                  e.currentTarget.style.boxShadow = `0 12px 32px ${f.color}18`;
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border)';
                  e.currentTarget.style.transform = 'none';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div style={{
                  width: 48, height: 48, borderRadius: 12, marginBottom: 16,
                  background: f.color + '18', border: `1px solid ${f.color}33`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', color: f.color
                }}>{f.icon}</div>
                <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8, color: 'var(--text-primary)' }}>{f.title}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.65 }}>{f.desc}</div>
              </div>
            </FadeInSection>
          ))}
        </div>
      </div>

      <div id="gamification" style={{ maxWidth: 1040, margin: '0 auto', padding: '20px 32px 80px' }}>
        <FadeInSection>
        <div style={{
          background: 'linear-gradient(135deg, rgba(34,211,238,0.06) 0%, rgba(99,102,241,0.06) 100%)',
          border: '1px solid rgba(34,211,238,0.15)', borderRadius: 24, padding: '48px 52px',
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 48, alignItems: 'center',
        }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--cyan)', textTransform: 'uppercase', marginBottom: 14 }}>Gamification</div>
            <h2 style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1, margin: '0 0 16px', letterSpacing: '-0.02em' }}>Students love learning when it feels like a game</h2>
            <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>XP rewards, login streaks, achievement badges, and a reward shop keep students intrinsically motivated and coming back every day.</p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {['⚡ XP Rewards', '🔥 Login Streaks', '🏆 Achievements', '🎯 Skill Mastery', '🛍️ Reward Shop', '🎮 Leveling System'].map(tag => (
              <span key={tag} style={{
                padding: '10px 18px', borderRadius: 99, fontSize: 14, fontWeight: 600,
                background: 'rgba(34,211,238,0.1)', border: '1px solid rgba(34,211,238,0.25)',
                color: 'var(--cyan)',
              }}>{tag}</span>
            ))}
          </div>
        </div>
        </FadeInSection>
      </div>

      <div id="analytics" style={{ maxWidth: 1040, margin: '0 auto', padding: '0 32px 80px' }}>
        <FadeInSection>
          <div style={{
            background: 'linear-gradient(135deg, rgba(59,130,246,0.06) 0%, rgba(168,85,247,0.06) 100%)',
            border: '1px solid rgba(59,130,246,0.15)', borderRadius: 24, padding: '48px 52px',
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 48, alignItems: 'center',
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[['Mastery Rate', '74%', 'var(--green)'], ['AI Interactions', '1,240', 'var(--blue)'], ['Active Students', '38', 'var(--purple)']].map(([label, val, color]) => (
                <div key={label} style={{
                  background: 'var(--bg-card)', border: '1px solid var(--border)',
                  borderRadius: 12, padding: '14px 20px',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{label}</span>
                  <span style={{ fontSize: 20, fontWeight: 800, color }}>{val}</span>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--purple)', textTransform: 'uppercase', marginBottom: 14 }}>Analytics</div>
              <h2 style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.1, margin: '0 0 16px', letterSpacing: '-0.02em' }}>Data-driven insights at every level</h2>
              <p style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>BKT mastery heatmaps, per-skill progress charts, and AI usage telemetry give teachers and admins a complete picture of learning outcomes.</p>
            </div>
          </div>
        </FadeInSection>
      </div>

      {/* ── Remedials section ── */}
      <div id="remedials" style={{ maxWidth: 1040, margin: '0 auto', padding: '0 32px 100px' }}>
        <FadeInSection>
          <div style={{ textAlign: 'center', padding: '64px 48px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16, color: 'var(--blue)' }}><Bot size={48} /></div>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--blue)', textTransform: 'uppercase', marginBottom: 14 }}>AI Remedials</div>
            <h2 style={{ fontSize: 36, fontWeight: 900, margin: '0 0 16px', letterSpacing: '-0.02em' }}>Personalized help, every time a student struggles</h2>
            <p style={{ fontSize: 16, color: 'var(--text-secondary)', lineHeight: 1.7, maxWidth: 540, margin: '0 auto 32px' }}>When BKT detects low mastery, Gemini generates scaffolded hints and remedial problems tailored to that specific student and skill — automatically.</p>
            <button onClick={() => navigate('/login')} style={{
              padding: '14px 32px', fontSize: 15, fontWeight: 700,
              background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
              border: 'none', borderRadius: 12, color: '#fff', cursor: 'pointer', fontFamily: 'inherit',
              boxShadow: '0 4px 20px rgba(99,102,241,0.4)',
            }}>Get Started → Enter Admin Portal</button>
          </div>
        </FadeInSection>
      </div>

      {/* ── Footer ── */}
      <footer style={{
        borderTop: '1px solid var(--border)', padding: '28px 64px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: 'rgba(255,255,255,0.01)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 24, height: 24, borderRadius: 6, background: 'linear-gradient(135deg,#3b82f6,#6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, color: '#fff', fontSize: 12 }}>S</div>
          <span style={{ fontWeight: 700, fontSize: 14 }}>SINAG</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 6 }}>© 2025 All rights reserved.</span>
        </div>
        <div style={{ display: 'flex', gap: 24, fontSize: 13, color: 'var(--text-secondary)' }}>
          {['Privacy Policy', 'Terms of Service', 'Contact Support', 'Documentation'].map(l => (
            <span key={l} style={{ cursor: 'pointer', transition: 'color 0.15s' }}
              onMouseEnter={e => e.target.style.color = 'var(--text-primary)'}
              onMouseLeave={e => e.target.style.color = 'var(--text-secondary)'}
            >{l}</span>
          ))}
        </div>
      </footer>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
