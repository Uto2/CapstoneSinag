import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { animate, stagger } from 'animejs';
import logo from '../assets/logo-symbol.svg';

export default function SinagSolarBackdrop({ subtle = false }) {
  const raysGroupRef = useRef(null);

  useEffect(() => {
    if (!raysGroupRef.current) return;
    const rayEls = raysGroupRef.current.querySelectorAll('.solar-ray-line');
    if (!rayEls || rayEls.length === 0) return;

    const anim = animate(rayEls, {
      opacity: subtle ? [0.08, 0.35, 0.08] : [0.15, 0.7, 0.15],
      scale: [0.92, 1.08, 0.92],
      delay: stagger(130),
      duration: 3800,
      loop: true,
      ease: 'inOutSine',
    });

    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, [subtle]);

  const rayAngles = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

  return (
    <div
      className={`solar-backdrop${subtle ? ' solar-backdrop-subtle' : ''}`}
      aria-hidden="true"
    >
      {/* 48s slowly rotating volumetric conic light beam */}
      <div className="solar-conic-beam" />

      {/* Floating ambient SINAG crystal orb watermark */}
      <motion.div
        className="ambient-orb-watermark"
        animate={{
          y: [-18, 18, -18],
          rotate: [-4, 4, -4],
          scale: [0.98, 1.03, 0.98],
        }}
        transition={{
          duration: 9,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <svg className="ambient-rays-svg" viewBox="0 0 540 540">
          <defs>
            <radialGradient id="sinagAdminOrbAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity={subtle ? '0.22' : '0.45'} />
              <stop offset="52%" stopColor="#f59e0b" stopOpacity={subtle ? '0.1' : '0.22'} />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="270" cy="270" r="245" fill="url(#sinagAdminOrbAura)" />
          <circle
            cx="270"
            cy="270"
            r="195"
            fill="none"
            stroke="rgba(56, 189, 248, 0.25)"
            strokeWidth="1.5"
            strokeDasharray="8 8"
          />
          <circle
            cx="270"
            cy="270"
            r="235"
            fill="none"
            stroke="rgba(245, 158, 11, 0.22)"
            strokeWidth="1.2"
            strokeDasharray="12 10"
          />
          <g ref={raysGroupRef}>
            {rayAngles.map((deg) => (
              <line
                key={deg}
                className="solar-ray-line"
                x1="270"
                y1="270"
                x2="270"
                y2="12"
                stroke={deg % 60 === 0 ? 'rgba(245, 158, 11, 0.45)' : 'rgba(56, 189, 248, 0.38)'}
                strokeWidth={deg % 60 === 0 ? '3' : '1.8'}
                strokeLinecap="round"
                transform={`rotate(${deg} 270 270)`}
              />
            ))}
          </g>
        </svg>
        <img className="sinag-brand-image" src={logo} alt="" />
      </motion.div>
    </div>
  );
}
