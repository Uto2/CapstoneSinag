import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';

export type Journey = 'student.library' | 'student.skill-tree' | 'student.learn' | 'teacher.roster' | 'teacher.curriculum' | 'teacher.analytics';
const enabled = process.env.EXPO_PUBLIC_JOURNEY_METRICS === 'true';
const pending = new Map<Journey, { id: number; started: number }>();
let nextId = 0;
const now = () => performance.now();

/** Opt-in, memory-only diagnostics. Fixed names; no IDs, content or credentials. */
export function beginJourney(name: Journey) {
  if (!enabled) return;
  pending.set(name, { id: ++nextId, started: now() });
}

export function contentReady(name: Journey) {
  const entry = enabled ? pending.get(name) : undefined;
  if (!entry) return () => {};
  let first = 0, second = 0;
  // Allow a React commit and two frame opportunities. This is JS readiness,
  // not a claim of pixel presentation or native input-dispatch latency.
  first = requestAnimationFrame(() => {
    second = requestAnimationFrame(() => {
      if (pending.get(name) !== entry) return;
      pending.delete(name);
      console.info('[SINAG_JOURNEY] ' + JSON.stringify({ name, sample: entry.id,
        js_ready_ms: Math.round((now() - entry.started) * 10) / 10 }));
    });
  });
  return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
}

export function useJourneyReady(name: Journey, ready: boolean) {
  // Blur/unmount discards unfinished work, including an account switch.
  useFocusEffect(useCallback(() => () => { pending.delete(name); }, [name]));
  useFocusEffect(useCallback(() => {
    if (ready) return contentReady(name);
  }, [name, ready]));
}
