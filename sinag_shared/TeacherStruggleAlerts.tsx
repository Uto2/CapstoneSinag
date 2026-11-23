import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { teacherColors } from './teacherTheme';

type Api = {
  get: (url: string, config?: any) => Promise<{ data: any }>;
  post?: (url: string, data?: any) => Promise<{ data: any }>;
};

type PriorityTier = 'critical' | 'mid' | 'ready';

function classifyEvent(event: any, studentAlertCount: number): {
  tier: PriorityTier;
  badgeLabel: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  summary: string;
} {
  if (event.status === 'draft_ready' || event.job_status === 'succeeded') {
    return {
      tier: 'ready',
      badgeLabel: 'DRAFT READY',
      badgeBg: '#ECFDF5',
      badgeBorder: '#6EE7B7',
      badgeText: '#065F46',
      summary: 'Targeted remediation draft is ready for your approval.',
    };
  }
  const trig = String(event.trigger || '').toLowerCase();
  const isHigh =
    studentAlertCount >= 2 ||
    trig.includes('exhaust') ||
    trig.includes('consecutive') ||
    trig.includes('repeat') ||
    event.job_status === 'failed';

  if (isHigh) {
    return {
      tier: 'critical',
      badgeLabel:
        studentAlertCount >= 2
          ? `NEEDS HELP · ${studentAlertCount} STRUGGLES`
          : 'NEEDS HELP · PRIORITY',
      badgeBg: '#FFF1F2',
      badgeBorder: '#FDA4AF',
      badgeText: '#9F1239',
      summary:
        studentAlertCount >= 2
          ? `Struggling across ${studentAlertCount} micro-skills · Immediate help recommended`
          : `Triggered by ${trig.replaceAll('_', ' ') || 'repeated errors'} · Needs targeted intervention`,
    };
  }

  return {
    tier: 'mid',
    badgeLabel: 'MID · DEVELOPING',
    badgeBg: '#FFFBEB',
    badgeBorder: '#FCD34D',
    badgeText: '#92400E',
    summary: `Developing mastery (${trig.replaceAll('_', ' ') || 'needs practice'}) · Guided practice recommended`,
  };
}

export default function TeacherStruggleAlerts({
  api,
  readGet,
  readsCache,
  viewerId,
  classId,
  reteachOnly = false,
  onReview,
}: {
  api: Api;
  readGet?: (url: string, options?: any) => Promise<{ data: any }>;
  readsCache?: { peek: <T = any>(url: string, options?: any) => { data: T } | undefined };
  viewerId: string;
  classId?: string;
  reteachOnly?: boolean;
  onReview?: () => void;
}) {
  const owner = useRef({ viewerId, classId });
  if (owner.current.viewerId !== viewerId || owner.current.classId !== classId) {
    owner.current = { viewerId, classId };
  }
  const client = useMemo(() => new QueryClient(), [viewerId]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [tierFilter, setTierFilter] = useState<'all' | 'critical' | 'mid'>('all');

  useEffect(
    () => () => {
      client.clear();
    },
    [client]
  );

  useEffect(() => {
    setError('');
    setBusy(false);
    setOpen(false);
  }, [viewerId, classId]);

  const queryParams = classId ? { class_id: classId } : undefined;
  const cachedInitial = readsCache?.peek<any>('/struggle-events/', queryParams ? { params: queryParams } : undefined)?.data;

  const query = useQuery(
    {
      queryKey: ['struggle-alerts', viewerId, classId],
      enabled: !!viewerId,
      initialData: cachedInitial && Array.isArray(cachedInitial.events) && Array.isArray(cachedInitial.reteach) ? cachedInitial : undefined,
      staleTime: 45000,
      refetchInterval: 60000,
      retry: false,
      queryFn: async () => {
        const { data } = readGet
          ? await readGet('/struggle-events/', { ...(queryParams ? { params: queryParams } : {}), staleTime: 45000 })
          : await api.get('/struggle-events/', { params: { class_id: classId } });
        if (!Array.isArray(data.events) || !Array.isArray(data.reteach)) {
          throw new Error('Invalid alert response');
        }
        return data;
      },
    },
    client
  );

  const action = async (id: string, kind: string) => {
    const scope = owner.current;
    setError('');
    setBusy(true);
    try {
      await api.post?.(`/struggle-events/${id}/`, { action: kind });
      if (owner.current === scope) await query.refetch();
    } catch (e: any) {
      if (owner.current === scope) {
        setError(
          typeof e.response?.data?.detail === 'string'
            ? e.response.data.detail
            : 'Unable to update this alert. Refresh and try again.'
        );
      }
    } finally {
      if (owner.current === scope) setBusy(false);
    }
  };

  if (query.isError) {
    return (
      <View style={styles.errorCompactPill}>
        <Text accessibilityRole="alert" style={styles.errorAlertText}>
          Skill alerts unavailable. Pull to refresh or reconnect.
        </Text>
      </View>
    );
  }
  if (!query.data) return null;
  if (reteachOnly && !query.data.reteach.length) return null;
  if (!reteachOnly && !query.data.events.length && !query.data.reteach.length) return null;

  const events: any[] = query.data.events || [];
  const reteach: any[] = query.data.reteach || [];

  const countByStudent: Record<string, number> = {};
  for (const ev of events) {
    const key = String(ev.student_id || ev.student_name || '');
    countByStudent[key] = (countByStudent[key] || 0) + 1;
  }

  const enrichedEvents = events
    .map(ev => {
      const key = String(ev.student_id || ev.student_name || '');
      const count = countByStudent[key] || 1;
      const meta = classifyEvent(ev, count);
      const priorityScore =
        meta.tier === 'critical' ? 100 + count * 10 : meta.tier === 'mid' ? 50 + count : 10;
      return { event: ev, count, meta, priorityScore };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const criticalCount = enrichedEvents.filter(e => e.meta.tier === 'critical').length;
  const midCount = enrichedEvents.filter(e => e.meta.tier === 'mid').length;
  const topUrgentStudent = enrichedEvents[0]?.event?.student_name || 'Learner';

  const visibleEvents = enrichedEvents
    .filter(item => {
      if (tierFilter === 'critical') return item.meta.tier === 'critical';
      if (tierFilter === 'mid') return item.meta.tier === 'mid';
      return true;
    })
    .slice(0, 8);

  if (reteachOnly) {
    return (
      <View style={styles.reteachOnlyWrap}>
        {reteach.map((r: any) => (
          <View key={r.class_id + r.micro_skill_id} style={styles.reteachBanner}>
            <View style={styles.reteachBadge}>
              <Text style={styles.reteachBadgeText}>CLASS RETEACH</Text>
            </View>
            <Text style={styles.reteachText}>
              Whole-class reteach suggested: {r.micro_skill_name} ({r.student_count} of{' '}
              {r.class_size} students).
            </Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      {/* Compact Glowing Top Notification Trigger Pill */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[
          styles.notifTriggerBar,
          criticalCount > 0 ? styles.notifTriggerGlowCritical : styles.notifTriggerGlowMid,
        ]}
      >
        <View
          style={[
            styles.notifBellOrb,
            criticalCount > 0 ? styles.notifBellOrbCritical : styles.notifBellOrbMid,
          ]}
        >
          <Text
            style={[
              styles.notifBellGlyph,
              { color: criticalCount > 0 ? '#B42318' : '#B45309' },
            ]}
          >
            !
          </Text>
          <View
            style={[
              styles.notifPulseDot,
              { backgroundColor: criticalCount > 0 ? '#B42318' : '#F5A514' },
            ]}
          />
        </View>

        <View style={{ flex: 1 }}>
          <View style={styles.notifTopLine}>
            <Text style={styles.notifTitleText}>
              {events.length} micro-skill {events.length === 1 ? 'alert' : 'alerts'}
            </Text>
            {criticalCount > 0 && (
              <View style={styles.glowBadgeCritical}>
                <Text style={styles.glowBadgeCriticalText}>
                  {criticalCount} NEEDS HELP · PRIORITY
                </Text>
              </View>
            )}
            {criticalCount === 0 && midCount > 0 && (
              <View style={styles.glowBadgeMid}>
                <Text style={styles.glowBadgeMidText}>{midCount} MID · DEVELOPING</Text>
              </View>
            )}
          </View>
          <Text style={styles.notifSubText} numberOfLines={1}>
            {criticalCount > 0
              ? `Priority: ${topUrgentStudent} needs help · Tap to open learner triage`
              : `${topUrgentStudent} is developing · Tap to view struggle alerts`}
          </Text>
        </View>

        <View style={styles.notifActionPill}>
          <Text style={styles.notifActionPillText}>{open ? 'Hide' : 'Triage'}</Text>
        </View>
      </Pressable>

      {/* Expandable Notification Drawer (Only visible when teacher taps the glowing bell bar) */}
      {open && (
        <View style={styles.drawerCard}>
          {/* Priority Triage Filter Strip */}
          <View style={styles.filterRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTierFilter('all')}
              style={[styles.filterPill, tierFilter === 'all' && styles.filterPillActive]}
            >
              <Text
                style={[styles.filterPillText, tierFilter === 'all' && styles.filterPillTextActive]}
              >
                All ({events.length})
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTierFilter('critical')}
              style={[
                styles.filterPill,
                styles.filterPillCritical,
                tierFilter === 'critical' && styles.filterPillCriticalActive,
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: '#9F1239' },
                  tierFilter === 'critical' && styles.filterPillTextActive,
                ]}
              >
                Needs Help ({criticalCount})
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTierFilter('mid')}
              style={[
                styles.filterPill,
                styles.filterPillMid,
                tierFilter === 'mid' && styles.filterPillMidActive,
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: '#92400E' },
                  tierFilter === 'mid' && styles.filterPillTextActive,
                ]}
              >
                Mid · Developing ({midCount})
              </Text>
            </Pressable>
          </View>

          {reteach.map((r: any) => (
            <View key={r.class_id + r.micro_skill_id} style={styles.reteachBanner}>
              <View style={styles.reteachBadge}>
                <Text style={styles.reteachBadgeText}>CLASS RETEACH</Text>
              </View>
              <Text style={styles.reteachText}>
                Whole-class reteach suggested: {r.micro_skill_name} ({r.student_count} of{' '}
                {r.class_size} students).
              </Text>
            </View>
          ))}

          {visibleEvents.map(({ event, meta }) => {
            const initials = String(event.student_name || 'ST')
              .split(' ')
              .map((part: string) => part.charAt(0))
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <View
                key={event.id}
                style={[
                  styles.eventCard,
                  meta.tier === 'critical' && styles.eventCardCritical,
                ]}
              >
                <View style={styles.eventTopRow}>
                  <View
                    style={[
                      styles.avatarCircle,
                      meta.tier === 'critical'
                        ? { backgroundColor: '#FFE4E6', borderColor: '#FDA4AF' }
                        : { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.avatarText,
                        { color: meta.tier === 'critical' ? '#9F1239' : '#92400E' },
                      ]}
                    >
                      {initials}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={styles.nameAndBadgeRow}>
                      <Text style={styles.studentNameText}>
                        {event.student_name} · {event.micro_skill_name}
                      </Text>
                      <View
                        style={[
                          styles.priorityBadge,
                          {
                            backgroundColor: meta.badgeBg,
                            borderColor: meta.badgeBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.priorityBadgeText, { color: meta.badgeText }]}>
                          {meta.badgeLabel}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.diagnosisText}>{meta.summary}</Text>
                  </View>
                </View>

                {event.job_status && (
                  <View
                    style={[
                      styles.jobStatusBanner,
                      event.job_status === 'failed' && styles.jobStatusBannerFailed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.jobStatusText,
                        event.job_status === 'failed' && { color: '#9F1239' },
                      ]}
                    >
                      {event.job_status === 'failed'
                        ? 'Automatic draft unavailable. Open targeted practice to add a teacher-authored draft.'
                        : `Draft job: ${event.job_status}`}
                    </Text>
                  </View>
                )}

                {api.post && (
                  <View style={styles.actionRow}>
                    <Pressable
                      disabled={busy || !!event.job_status}
                      accessibilityRole="button"
                      onPress={() => action(event.id, 'draft')}
                      style={[
                        styles.draftBtn,
                        (busy || !!event.job_status) && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.draftBtnText}>Draft now</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      accessibilityRole="button"
                      onPress={() => action(event.id, 'dismiss')}
                      style={[styles.dismissBtn, busy && styles.btnDisabled]}
                    >
                      <Text style={styles.dismissBtnText}>Dismiss for 24 hours</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}

          {!!error && (
            <Text accessibilityRole="alert" style={styles.errorAlertText}>
              {error}
            </Text>
          )}

          {onReview && (
            <Pressable accessibilityRole="button" onPress={onReview} style={styles.reviewQueueBtn}>
              <Text style={styles.reviewQueueBtnText}>Open review queue</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 18,
    marginTop: 12,
    marginBottom: 4,
    gap: 10,
  },
  reteachOnlyWrap: {
    marginBottom: 10,
    gap: 8,
  },
  errorCompactPill: {
    marginHorizontal: 18,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  notifTriggerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#3D2230',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  notifTriggerGlowCritical: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FCA5A5',
  },
  notifTriggerGlowMid: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F6D27A',
  },
  notifBellOrb: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBellOrbCritical: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  notifBellOrbMid: {
    backgroundColor: '#FFF3C7',
    borderWidth: 1,
    borderColor: '#F6D27A',
  },
  notifBellGlyph: {
    fontSize: 18,
    fontWeight: '900',
  },
  notifPulseDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  notifTopLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  notifTitleText: {
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink || '#3D2230',
  },
  glowBadgeCritical: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  glowBadgeCriticalText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#B42318',
    letterSpacing: 0.2,
  },
  glowBadgeMid: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: '#FFF3C7',
    borderWidth: 1,
    borderColor: '#F6D27A',
  },
  glowBadgeMidText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.2,
  },
  notifSubText: {
    fontSize: 12,
    fontWeight: '600',
    color: teacherColors.inkSecondary || '#6E535F',
    marginTop: 2,
  },
  notifActionPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: teacherColors.primarySoft || '#F8E2E5',
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder || '#E7BFCA',
  },
  notifActionPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.primary || '#7A304A',
  },
  drawerCard: {
    padding: 14,
    gap: 10,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: teacherColors.border || '#EED9B4',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: teacherColors.surfaceSubtle || '#FAF2E1',
    borderWidth: 1,
    borderColor: teacherColors.border || '#EED9B4',
  },
  filterPillActive: {
    backgroundColor: teacherColors.primary || '#7A304A',
    borderColor: teacherColors.primary || '#7A304A',
  },
  filterPillCritical: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FCA5A5',
  },
  filterPillCriticalActive: {
    backgroundColor: '#B42318',
    borderColor: '#B42318',
  },
  filterPillMid: {
    backgroundColor: '#FFF3C7',
    borderColor: '#F6D27A',
  },
  filterPillMidActive: {
    backgroundColor: '#B45309',
    borderColor: '#B45309',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.ink || '#3D2230',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  reteachBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    backgroundColor: '#FFF3C7',
    borderWidth: 1,
    borderColor: '#F6D27A',
  },
  reteachBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#B45309',
  },
  reteachBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  reteachText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#78350F',
    lineHeight: 17,
  },
  eventCard: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFFDF7',
    borderWidth: 1,
    borderColor: teacherColors.border || '#EED9B4',
    gap: 8,
  },
  eventCardCritical: {
    backgroundColor: '#FFF8F8',
    borderColor: '#FCA5A5',
  },
  eventTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '800',
  },
  nameAndBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  studentNameText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: teacherColors.ink || '#3D2230',
    flexShrink: 1,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  diagnosisText: {
    fontSize: 12,
    fontWeight: '500',
    color: teacherColors.inkSecondary || '#6E535F',
    marginTop: 2,
    lineHeight: 17,
  },
  jobStatusBanner: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  jobStatusBannerFailed: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  jobStatusText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#6D28D9',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  draftBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: teacherColors.primary || '#7A304A',
  },
  draftBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dismissBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: teacherColors.border || '#EED9B4',
  },
  dismissBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.inkSecondary || '#6E535F',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  errorAlertText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B42318',
  },
  reviewQueueBtn: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft || '#F8E2E5',
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder || '#E7BFCA',
    alignItems: 'center',
  },
  reviewQueueBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: teacherColors.primary || '#7A304A',
  },
});
