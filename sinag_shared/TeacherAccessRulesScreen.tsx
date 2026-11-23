import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { AppAlert as Alert, MobileScreen } from './mobileUI';
import { CompactChoiceField } from './MobileChoiceSheet';
import { StudioBadge, teacherCardShadow, teacherColors } from './teacherTheme';

type Choice = { id: string; name: string };
type Edge = { skill_id: string; required_skill_id: string };
type Grant = {
  id: string;
  student_id: string;
  module_id?: string;
  assignment_id?: string;
  reason: string;
  gates: string[];
  expires_at: string;
  revoked_at?: string;
  placement_attempt_id?: string | null;
};

const gates: [string, string, string][] = [
  [
    'prerequisite_not_mastered',
    'Prerequisite skill mastery',
    'Bypass 95% BKT mastery requirement on prerequisite skills',
  ],
  [
    'prerequisite_incomplete',
    'Prerequisite module completion',
    'Allow opening before completing earlier module items',
  ],
  [
    'scheduled_release',
    'Scheduled module release',
    'Allow access before the scheduled unlock date/time',
  ],
  [
    'term_locked',
    'Term release',
    'Allow access even while the class quarter/term is locked',
  ],
];

const list = (data: any) => (Array.isArray(data) ? data : data?.results || []);

function apiErrorMessage(error: any, fallback: string) {
  const body = error?.response?.data;
  const detail = body?.detail || body?.error;
  return typeof detail === 'string'
    ? [detail, body?.next_action].filter(Boolean).join(' ')
    : fallback;
}

function Select({
  label,
  value,
  choices,
  onChange,
  placeholder = 'Select…',
  contextBanner,
  searchPlaceholder,
}: {
  label: string;
  value: string;
  choices: Choice[];
  onChange: (id: string) => void;
  placeholder?: string;
  contextBanner?: string;
  searchPlaceholder?: string;
}) {
  return (
    <View style={styles.field}>
      <CompactChoiceField
        label={label}
        value={value}
        options={choices.map((c) => ({ id: c.id, name: c.name }))}
        onChange={onChange}
        placeholder={placeholder}
        sheetTitle={label}
        contextBanner={contextBanner}
        searchPlaceholder={searchPlaceholder || `Search ${label.toLowerCase()}…`}
      />
    </View>
  );
}

type Props = {
  api: {
    get: (url: string, config?: any) => Promise<{ data: any }>;
    put: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
    post: (url: string, data?: any, config?: any) => Promise<{ data: any }>;
  };
};

export default function TeacherAccessRulesScreen({ api }: Props) {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState<'prerequisites' | 'overrides' | 'history'>('prerequisites');

  const [skills, setSkills] = useState<Choice[]>([]);
  const [students, setStudents] = useState<Choice[]>([]);
  const [modules, setModules] = useState<Choice[]>([]);
  const [assignments, setAssignments] = useState<Choice[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);

  const [targetSkill, setTargetSkill] = useState('');
  const [requiredSkill, setRequiredSkill] = useState('');
  const [studentId, setStudentId] = useState('');
  const [selectedModuleId, setSelectedModuleId] = useState('');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [targetType, setTargetType] = useState<'module' | 'assignment'>('module');
  const [reason, setReason] = useState('');
  const [selectedGates, setSelectedGates] = useState<string[]>(['prerequisite_not_mastered']);
  const [hours, setHours] = useState(168);
  const [placementRuns, setPlacementRuns] = useState<Choice[]>([]);
  const [placementRun, setPlacementRun] = useState('');
  const [coverageReviewed, setCoverageReviewed] = useState(false);
  const [placementStatus, setPlacementStatus] = useState('Select a student to see recent assessments.');

  const targetSkillName = skills.find((s) => s.id === targetSkill)?.name || '';
  const requiredSkillName = skills.find((s) => s.id === requiredSkill)?.name || '';
  const proposedPrerequisiteBanner = `Proposed rule: ${targetSkillName || 'Select target skill'} requires 95% BKT mastery in ${requiredSkillName || 'Select prerequisite skill'}`;

  useEffect(() => {
    let active = true;
    setPlacementRun(''); setPlacementRuns([]); setCoverageReviewed(false);
    if (!studentId || !classId) {
      setPlacementStatus('Select a student to see recent assessments.');
      return () => { active = false; };
    }
    setPlacementStatus('Loading recent assessments…');
    api.get(`/classes/${classId}/placement-exemptions/?student_id=${studentId}`)
      .then(({ data }) => {
        if (!active) return;
        setPlacementRuns(data.attempts.map((row: any) => ({ id: row.id,
          name: `${row.name} · ${new Date(row.completed_at).toLocaleDateString()}` })));
        setPlacementStatus(data.attempts.length ? 'Choose a completed assessment whose coverage you have reviewed.' : 'No completed independent assessment is available.');
      }).catch(() => { if (active) setPlacementStatus('Assessments could not be loaded. Reselect the student to retry.'); });
    return () => { active = false; };
  }, [api, classId, studentId]);

  useEffect(() => { setCoverageReviewed(false); }, [placementRun, targetId]);

  const grantPlacement = async () => {
    if (busy || !placementRun || !coverageReviewed || targetType !== 'module' || !targetId || reason.trim().length < 8) return;
    setBusy(true);
    try {
      await api.post(`/classes/${classId}/placement-exemptions/`, {
        student_id: studentId, module_id: targetId, attempt_id: placementRun,
        reason: reason.trim(), coverage_reviewed: true,
        expires_at: new Date(Date.now() + hours * 3600000).toISOString(),
      });
      setPlacementRun(''); setCoverageReviewed(false); await load();
      Alert.alert('Placement recorded', 'Only the selected module’s completion prerequisite is exempted. Lessons and rewards are not marked completed.');
    } catch (e: any) {
      Alert.alert('Placement not granted', Array.isArray(e.response?.data) ? e.response.data.join(' ') : apiErrorMessage(e, 'Review the assessment and selected module.'));
    } finally { setBusy(false); }
  };

  const load = useCallback(async () => {
    if (!classId) {
      setError('Select a class.');
      setLoading(false);
      return;
    }
    try {
      const [skillData, roster, moduleData, homework, graph, history] = await Promise.all([
        api.get(`/classes/${classId}/skills/`),
        api.get(`/classes/${classId}/roster/`),
        api.get(`/classes/${classId}/curriculum/`),
        api.get(`/classes/${classId}/educational-quests/`),
        api.get(`/classes/${classId}/skill-prerequisites/`),
        api.get(`/classes/${classId}/access-overrides/`),
      ]);
      setSkills(list(skillData.data));
      setStudents(
        list(roster.data).map((row: any) => ({
          id: row.student.id,
          name: `${row.student.first_name || row.student.username} ${row.student.last_name || ''}`.trim(),
        }))
      );
      setModules(
        list(moduleData.data)
          .filter((row: any) => row.class_ref === classId)
          .map((row: any) => ({ id: row.id, name: row.title }))
      );
      const linked = new Set(
        list(moduleData.data).flatMap((module: any) =>
          (module.items || []).map((item: any) => item.quest_id).filter(Boolean)
        )
      );
      setAssignments(
        homework.data.assigned
          .filter((row: any) => row.assignment_id && !linked.has(row.id))
          .map((row: any) => ({ id: row.assignment_id, name: row.name }))
      );
      setEdges(graph.data.edges);
      setGrants(history.data);
      setError('');
    } catch (e) {
      setError(apiErrorMessage(e, 'Access rules could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [api, classId]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveEdges = async (next: Edge[]) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.put(`/classes/${classId}/skill-prerequisites/`, { edges: next });
      setEdges(res.data.edges);
      setTargetSkill('');
      setRequiredSkill('');
    } catch (e: any) {
      Alert.alert(
        'Rules not saved',
        apiErrorMessage(
          e,
          Array.isArray(e.response?.data)
            ? e.response.data.join(' ')
            : 'Check the prerequisites and try again.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const grant = async () => {
    if (busy || !studentId || !targetId || reason.trim().length < 8 || !selectedGates.length) {
      return;
    }
    setBusy(true);
    try {
      await api.post(`/classes/${classId}/access-overrides/`, {
        student_id: studentId,
        [`${targetType}_id`]: targetId,
        reason: reason.trim(),
        gates: selectedGates,
        expires_at: new Date(Date.now() + hours * 3600000).toISOString(),
      });
      await load();
      Alert.alert(
        'Access granted',
        'The selected gates are overridden for this student until expiry.'
      );
    } catch (e) {
      Alert.alert(
        'Access not granted',
        apiErrorMessage(e, 'Check the student, target, reason and expiry.')
      );
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.post(`/classes/${classId}/access-overrides/${id}/revoke/`);
      await load();
    } catch (e) {
      Alert.alert('Could not revoke access', apiErrorMessage(e, 'Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const activeGrantsCount = grants.filter(
    (item) => !item.revoked_at && Date.parse(item.expires_at) > Date.now(),
  ).length;

  return (
    <MobileScreen style={styles.screen}>
      {/* Clean Studio Top Header */}
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to class" onPress={() => router.back()} style={styles.backBtn}>
          <MaterialIcons name="arrow-back" size={21} color={teacherColors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Access Rules</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Skill prerequisites & temporary learner overrides
          </Text>
        </View>
      </View>

      {/* Clean 3-Section Segmented Switcher */}
      {!loading && !error && (
        <View style={styles.sectionTabsWrap}>
          <View style={styles.sectionTabsTrack}>
            {([
              { id: 'prerequisites', label: `Prerequisites (${edges.length})` },
              { id: 'overrides', label: 'Overrides' },
              { id: 'history', label: `History (${activeGrantsCount})` },
            ] as const).map((tab) => {
              const active = activeSection === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setActiveSection(tab.id)}
                  style={[styles.sectionTab, active && styles.sectionTabActive]}
                >
                  <Text numberOfLines={1} style={[styles.sectionTabText, active && styles.sectionTabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color={teacherColors.primary} />
          <Text style={styles.note}>Loading class progression & override rules…</Text>
        </View>
      ) : error ? (
        <View style={[styles.card, { margin: 20 }]}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.button} onPress={() => void load()}>
            <Text style={styles.white}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Section 1: Skill Prerequisites */}
          {activeSection === 'prerequisites' && (
          <View style={styles.card}>
            <View style={styles.cardTopRow}>
              <View style={styles.cardIconWrap}>
                <MaterialIcons name="account-tree" size={20} color={teacherColors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heading}>Skill prerequisites</Text>
                <Text style={styles.note}>
                  These rules apply only to this class. A skill never requires its own mastery. A prerequisite must reach 95%; module completion is a separate rule.
                </Text>
              </View>
            </View>

            {edges.map((edge, index) => (
              <View key={`${edge.skill_id}:${edge.required_skill_id}`} style={styles.edgeCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.edgeText}>
                    <Text style={{ fontWeight: '800', color: teacherColors.ink }}>
                      {skills.find((s) => s.id === edge.skill_id)?.name || edge.skill_id}
                    </Text>{' '}
                    requires{' '}
                    <Text style={{ fontWeight: '800', color: teacherColors.primary }}>
                      {skills.find((s) => s.id === edge.required_skill_id)?.name ||
                        edge.required_skill_id}
                    </Text>
                  </Text>
                  <Text style={styles.edgeSub}>95% BKT Mastery Gate Active</Text>
                </View>
                <Pressable
                  disabled={busy}
                  onPress={() => void saveEdges(edges.filter((_, i) => i !== index))}
                  style={styles.removeEdgeBtn}
                >
                  <MaterialIcons name="close" size={18} color={teacherColors.danger} />
                </Pressable>
              </View>
            ))}

            {!edges.length && (
              <View style={styles.emptyBanner}>
                <MaterialIcons name="check-circle-outline" size={18} color={teacherColors.success} />
                <Text style={styles.emptyBannerText}>
                  No skill prerequisites configured. First-time learning remains accessible under publication and release rules.
                </Text>
              </View>
            )}

            <Select
              label="Target skill"
              value={targetSkill}
              choices={skills}
              onChange={(nextId) => {
                setTargetSkill(nextId);
                if (nextId === requiredSkill) {
                  setRequiredSkill('');
                }
              }}
              placeholder="Choose skill to gate…"
              contextBanner={proposedPrerequisiteBanner}
            />
            <Select
              label="Required skill"
              value={requiredSkill}
              choices={skills.filter((s) => s.id !== targetSkill)}
              onChange={setRequiredSkill}
              placeholder="Choose required prerequisite skill…"
              contextBanner={proposedPrerequisiteBanner}
            />

            <View
              style={{
                backgroundColor: teacherColors.surfaceWarm,
                borderRadius: 12,
                padding: 12,
                borderWidth: 1,
                borderColor: targetSkill && requiredSkill ? teacherColors.successBorder : teacherColors.border,
                gap: 4,
              }}
            >
              <Text style={{ fontSize: 10.5, fontWeight: '800', color: teacherColors.inkMuted, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Proposed prerequisite rule (both ends)
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '700', color: teacherColors.ink, lineHeight: 19 }}>
                <Text style={{ fontWeight: '800', color: teacherColors.ink }}>
                  {targetSkillName || 'Select target skill'}
                </Text>{' '}
                requires 95% BKT mastery in{' '}
                <Text style={{ fontWeight: '800', color: teacherColors.primary }}>
                  {requiredSkillName || 'Select required prerequisite skill'}
                </Text>
              </Text>
            </View>

            <Pressable
              style={[
                styles.button,
                (busy || !targetSkill || !requiredSkill) && { opacity: 0.5 },
              ]}
              disabled={busy || !targetSkill || !requiredSkill}
              onPress={() =>
                void saveEdges([
                  ...edges,
                  { skill_id: targetSkill, required_skill_id: requiredSkill },
                ])
              }
            >
              <MaterialIcons name="add-link" size={18} color="#FFF" />
              <Text style={styles.white}>Add prerequisite</Text>
            </Pressable>
          </View>
          )}

          {/* Section 2: Individual Access Overrides + Placement */}
          {activeSection === 'overrides' && (
          <>
          <View style={styles.card}>
            <View style={styles.cardTopRow}>
              <View style={styles.cardIconWrap}>
                <MaterialIcons name="vpn-key" size={20} color={teacherColors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heading}>Individual access</Text>
                <Text style={styles.note}>
                  Grant only the gates this student needs. Enrollment, school ownership, publication, assessment deadlines and answer rules remain enforced.
                </Text>
              </View>
            </View>

            <Select
              label="Student"
              value={studentId}
              choices={students}
              onChange={setStudentId}
              placeholder="Select enrolled learner…"
            />

            <Text style={styles.label}>Content Type</Text>
            <View style={styles.segmentedRow}>
              {(['module', 'assignment'] as const).map((type) => {
                const active = targetType === type;
                return (
                  <Pressable
                    key={type}
                    style={[styles.segmentChip, active && styles.segmentChipActive]}
                    onPress={() => {
                      setTargetType(type);
                      setTargetId(type === 'module' ? selectedModuleId : selectedAssignmentId);
                    }}
                  >
                    <MaterialIcons
                      name={type === 'module' ? 'menu-book' : 'assignment'}
                      size={16}
                      color={active ? '#FFF' : teacherColors.inkSecondary}
                    />
                    <Text
                      style={[
                        styles.segmentChipText,
                        active && styles.segmentChipTextActive,
                      ]}
                    >
                      {type === 'module' ? 'Module' : 'Quiz assignment'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Select
              label="Target"
              value={targetId}
              choices={targetType === 'module' ? modules : assignments}
              onChange={(nextId) => {
                setTargetId(nextId);
                if (targetType === 'module') {
                  setSelectedModuleId(nextId);
                } else {
                  setSelectedAssignmentId(nextId);
                }
              }}
              placeholder={
                targetType === 'module' ? 'Select curriculum module…' : 'Select assigned quiz…'
              }
            />

            <Text style={styles.label}>Gates to Override</Text>
            <View style={{ gap: 8 }}>
              {gates.map(([code, label, desc]) => {
                const checked = selectedGates.includes(code);
                return (
                  <Pressable
                    key={code}
                    style={[styles.gateCheckCard, checked && styles.gateCheckCardActive]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() =>
                      setSelectedGates((current) =>
                        current.includes(code)
                          ? current.filter((g) => g !== code)
                          : [...current, code]
                      )
                    }
                  >
                    <MaterialIcons
                      name={checked ? 'check-box' : 'check-box-outline-blank'}
                      size={21}
                      color={checked ? teacherColors.primary : teacherColors.inkMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.gateCheckTitle}>{label}</Text>
                      <Text style={styles.gateCheckDesc}>{desc}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.reasonHeaderRow}>
              <Text style={styles.label}>Reason (at least 8 characters)</Text>
              <Text
                style={[
                  styles.charCounter,
                  reason.trim().length >= 8
                    ? { color: teacherColors.success }
                    : { color: teacherColors.warning },
                ]}
              >
                {reason.trim().length}/8 min
              </Text>
            </View>
            <TextInput
              style={styles.input}
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={500}
              placeholder="Explain why this student needs access"
              placeholderTextColor={teacherColors.inkMuted}
            />

            <Text style={styles.label}>Expires after</Text>
            <View style={styles.segmentedRow}>
              {[1, 24, 168].map((value) => {
                const active = hours === value;
                return (
                  <Pressable
                    key={value}
                    style={[styles.segmentChip, active && styles.segmentChipActive]}
                    onPress={() => setHours(value)}
                  >
                    <Text
                      style={[
                        styles.segmentChipText,
                        active && styles.segmentChipTextActive,
                      ]}
                    >
                      {value === 1 ? '1 hour' : value === 24 ? '1 day' : '7 days'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={[
                styles.button,
                (busy ||
                  !studentId ||
                  !targetId ||
                  reason.trim().length < 8 ||
                  !selectedGates.length) && { opacity: 0.5 },
              ]}
              disabled={
                busy ||
                !studentId ||
                !targetId ||
                reason.trim().length < 8 ||
                !selectedGates.length
              }
              onPress={() => void grant()}
            >
              <MaterialIcons name="verified-user" size={18} color="#FFF" />
              <Text style={styles.white}>Grant access</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <View style={styles.cardTopRow}>
              <View style={[styles.cardIconWrap, { backgroundColor: teacherColors.goldSoft, borderColor: teacherColors.goldBorder }]}>
                <MaterialIcons name="fact-check" size={20} color={teacherColors.accentGoldText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heading}>Placement through assessment</Text>
                <Text style={styles.note}>
                  Uses the student, successor module, reason and expiry selected above. Requires a configured module prerequisite, at least 3 distinct problems, independent accuracy, and ≥95% mastery.
                </Text>
              </View>
            </View>
            <Text style={styles.emptySelectNote}>{placementStatus}</Text>
            <Select label="Supporting assessment" value={placementRun} choices={placementRuns} onChange={setPlacementRun} />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: coverageReviewed }}
              style={[styles.gateCheckCard, coverageReviewed && styles.gateCheckCardActive]}
              onPress={() => setCoverageReviewed(value => !value)}
            >
              <MaterialIcons name={coverageReviewed ? 'check-box' : 'check-box-outline-blank'} size={21} color={coverageReviewed ? teacherColors.primary : teacherColors.inkMuted} />
              <Text style={[styles.gateCheckTitle, { flex: 1, fontWeight: '600', lineHeight: 19 }]}>
                I reviewed the assessment and confirm that its varied problems cover the prerequisite skill.
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={[
                styles.button,
                (busy || !placementRun || !coverageReviewed || targetType !== 'module' || !targetId || reason.trim().length < 8) && { opacity: 0.5 },
              ]}
              disabled={busy || !placementRun || !coverageReviewed || targetType !== 'module' || !targetId || reason.trim().length < 8}
              onPress={() => void grantPlacement()}
            >
              <MaterialIcons name="verified" size={18} color="#FFFFFF" />
              <Text style={styles.white}>Grant reviewed placement</Text>
            </Pressable>
          </View>
          </>
          )}

          {/* Section 3: Recorded Grants History */}
          {activeSection === 'history' && (
          <View style={styles.card}>
            <View style={styles.cardTopRow}>
              <View style={styles.cardIconWrap}>
                <MaterialIcons name="history" size={20} color={teacherColors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heading}>Recorded grants</Text>
                <Text style={styles.note}>
                  Audit log of all temporary access overrides granted in this class.
                </Text>
              </View>
            </View>

            {!grants.length && <Text style={styles.note}>No grants recorded.</Text>}

            {grants.map((item) => {
              const active = !item.revoked_at && Date.parse(item.expires_at) > Date.now();
              const statusLabel = active ? 'Active' : item.revoked_at ? 'Revoked' : 'Expired';
              const statusTone = active ? 'success' : item.revoked_at ? 'danger' : 'neutral';

              return (
                <View key={item.id} style={styles.historyCard}>
                  <View style={styles.historyTopRow}>
                    <Text style={styles.historyStudent}>
                      {students.find((s) => s.id === item.student_id)?.name || 'Former student'} ·{' '}
                      {statusLabel}
                    </Text>
                    <StudioBadge label={statusLabel.toUpperCase()} tone={statusTone} />
                  </View>
                  <Text style={styles.historyTarget}>
                    {(item.module_id ? modules : assignments).find(
                      (t) => t.id === (item.module_id || item.assignment_id)
                    )?.name || 'Learning content'}
                  </Text>
                  <Text style={styles.note}>
                    {item.placement_attempt_id ? 'Reviewed placement · ' : ''}{item.reason} · {item.gates.join(', ')} · Expires{' '}
                    {new Date(item.expires_at).toLocaleString()}
                  </Text>
                  {active && (
                    <Pressable
                      disabled={busy}
                      onPress={() => void revoke(item.id)}
                      style={styles.revokeBtn}
                    >
                      <MaterialIcons name="block" size={15} color={teacherColors.danger} />
                      <Text style={styles.revokeBtnText}>Revoke access</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
          )}
        </ScrollView>
      )}
    </MobileScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: teacherColors.canvas,
  },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: '#FFFDF8',
    borderBottomWidth: 1,
    borderBottomColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: teacherColors.ink,
  },
  headerSub: {
    fontSize: 11.5,
    color: teacherColors.inkMuted,
    marginTop: 1,
  },
  sectionTabsWrap: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 2,
  },
  sectionTabsTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    backgroundColor: teacherColors.surfaceSubtle,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 4,
  },
  sectionTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  sectionTabActive: {
    backgroundColor: teacherColors.surface,
    borderWidth: 1,
    borderColor: teacherColors.borderSubtle,
    ...teacherCardShadow,
  },
  sectionTabText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: teacherColors.inkMuted,
  },
  sectionTabTextActive: {
    color: teacherColors.primary,
    fontWeight: '800',
  },
  loaderBox: {
    padding: 36,
    alignItems: 'center',
    gap: 10,
  },
  content: {
    padding: 20,
    paddingBottom: 52,
    gap: 16,
  },
  card: {
    padding: 18,
    backgroundColor: teacherColors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 12,
    ...teacherCardShadow,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  cardIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: teacherColors.primarySoft,
    borderWidth: 1,
    borderColor: teacherColors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 17,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  note: {
    color: teacherColors.inkSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 3,
  },
  errorText: {
    color: teacherColors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  label: {
    fontWeight: '800',
    fontSize: 12,
    color: teacherColors.ink,
    marginTop: 4,
    marginBottom: 4,
  },
  field: {
    gap: 4,
  },
  select: {
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.canvas,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectOpen: {
    borderColor: teacherColors.primary,
    backgroundColor: teacherColors.primarySoft,
  },
  selectText: {
    fontSize: 14,
    fontWeight: '600',
    color: teacherColors.ink,
    flex: 1,
  },
  optionsDropdown: {
    marginTop: 4,
    padding: 6,
    backgroundColor: teacherColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: teacherColors.borderStrong,
    gap: 4,
  },
  emptySelectNote: {
    padding: 10,
    fontSize: 12,
    color: teacherColors.inkMuted,
    fontStyle: 'italic',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 9,
  },
  optionRowSelected: {
    backgroundColor: teacherColors.primarySoft,
  },
  optionRowText: {
    fontSize: 13,
    color: teacherColors.ink,
    flex: 1,
  },
  optionRowTextSelected: {
    fontWeight: '800',
    color: teacherColors.primary,
  },
  edgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  edgeText: {
    fontSize: 13,
    color: teacherColors.inkSecondary,
    lineHeight: 19,
  },
  edgeSub: {
    fontSize: 11,
    fontWeight: '700',
    color: teacherColors.inkMuted,
    marginTop: 2,
  },
  removeEdgeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: teacherColors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderRadius: 12,
    backgroundColor: teacherColors.successSoft,
    borderWidth: 1,
    borderColor: teacherColors.successBorder,
  },
  emptyBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: teacherColors.success,
    fontWeight: '600',
  },
  segmentedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentChip: {
    flex: 1,
    minWidth: 96,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentChipActive: {
    backgroundColor: teacherColors.primary,
    borderColor: teacherColors.primary,
  },
  segmentChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  segmentChipTextActive: {
    color: '#FFF',
    fontWeight: '800',
  },
  gateCheckCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  gateCheckCardActive: {
    backgroundColor: teacherColors.primarySoft,
    borderColor: teacherColors.primaryBorder,
  },
  gateCheckTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  gateCheckDesc: {
    fontSize: 11,
    color: teacherColors.inkSecondary,
    marginTop: 2,
  },
  reasonHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  charCounter: {
    fontSize: 11,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderColor: teacherColors.border,
    backgroundColor: teacherColors.canvas,
    borderRadius: 12,
    padding: 13,
    minHeight: 76,
    textAlignVertical: 'top',
    color: teacherColors.ink,
    fontSize: 14,
  },
  button: {
    backgroundColor: teacherColors.primary,
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  white: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
  },
  historyCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: teacherColors.canvas,
    borderWidth: 1,
    borderColor: teacherColors.border,
    gap: 6,
  },
  historyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyStudent: {
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink,
    flex: 1,
  },
  historyTarget: {
    fontSize: 13,
    fontWeight: '700',
    color: teacherColors.primary,
  },
  revokeBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: teacherColors.dangerSoft,
    borderWidth: 1,
    borderColor: teacherColors.dangerBorder,
  },
  revokeBtnText: {
    color: teacherColors.danger,
    fontWeight: '800',
    fontSize: 12,
  },
});
