import { useEffect, useRef } from 'react';
import { animate } from 'animejs';

export default function AnimatedNumber({ value, suffix = '', prefix = '' }) {
  const spanRef = useRef(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    const target = Number(value);
    if (Number.isNaN(target)) {
      el.textContent = `${prefix}${value ?? 0}${suffix}`;
      return;
    }

    const state = { val: 0 };
    const anim = animate(state, {
      val: target,
      duration: 1050,
      ease: 'outExpo',
      onUpdate: () => {
        if (spanRef.current) {
          spanRef.current.textContent = `${prefix}${Math.round(state.val)}${suffix}`;
        }
      },
    });

    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, [value, suffix, prefix]);

  return <span ref={spanRef}>{`${prefix}${value ?? 0}${suffix}`}</span>;
}
