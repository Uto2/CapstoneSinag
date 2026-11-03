import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { animate, stagger } from 'animejs';
import logo from '../assets/logo-symbol.svg';

export default function FloatingHeroSinagEmblem({
  badgeText = 'PHILIPPINE DEPED MATATAG GRADES 7–10',
  subText = 'Official School Administration, Curriculum Control & Mastery Studio',
  size = 96,
}) {
  const spokeRef = useRef(null);

  useEffect(() => {
    if (!spokeRef.current) return;
    const spokes = spokeRef.current.querySelectorAll('.hero-ray-spoke');
    if (!spokes || spokes.length === 0) return;

    const anim = animate(spokes, {
      opacity: [0.3, 1, 0.3],
      strokeDashoffset: [24, 0],
      delay: stagger(90),
      duration: 2400,
      loop: true,
      ease: 'inOutQuad',
    });

    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, []);

  const angles = [0, 45, 90, 135, 180, 225, 270, 315];

  return (
    <div className="hero-emblem-bar">
      <motion.div
        className="hero-floating-orb-wrap"
        style={{ width: size, height: size }}
        animate={{ y: [-7, 7, -7] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        whileHover={{ scale: 1.12, rotate: 8 }}
      >
        <div className="hero-orb-glow" />
        <svg className="hero-orb-rays-svg" viewBox="0 0 140 140" ref={spokeRef}>
          <circle
            cx="70"
            cy="70"
            r="52"
            fill="none"
            stroke="rgba(56, 189, 248, 0.35)"
            strokeWidth="1.5"
            strokeDasharray="5 5"
          />
          {angles.map((angle) => (
            <line
              key={angle}
              className="hero-ray-spoke"
              x1="70"
              y1="14"
              x2="70"
              y2="2"
              stroke={angle % 90 === 0 ? '#f59e0b' : '#38bdf8'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="12 6"
              transform={`rotate(${angle} 70 70)`}
            />
          ))}
        </svg>
        <img
          src={logo}
          alt="SINAG sun and book logo"
          className="sinag-brand-image hero-orb-img"
          style={{ width: size * 0.82, height: size * 0.82 }}
        />
      </motion.div>

      {badgeText && (
        <div style={{ textAlign: 'left' }}>
          <div className="hero-badge">
            <span className="hero-badge-dot" /> {badgeText}
          </div>
          {subText && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              {subText}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
